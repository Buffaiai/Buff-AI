/**
 * BuffAI — 服务器端 Agnes AI 代理(零依赖,纯 Node 内置模块)
 *
 * 与前端同源部署:Nginx 将 /api/ 反代到本服务(127.0.0.1:8790)。
 * - Agnes API Key 从 .env / 环境变量读取,永远不暴露到前端
 * - 仅允许免费模型(白名单),防止 Key 被用于付费模型
 * - 流式 SSE 与非流式 JSON 原样透传
 *
 * 启动:node proxy.mjs   (建议用 PM2 常驻)
 */
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ===== 读取同目录 .env(不依赖任何第三方包)=====
try {
  const envText = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  for (const line of envText.split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
} catch {
  /* .env 不存在时依赖系统环境变量 */
}

const PORT = Number(process.env.PORT ?? 8790);
const HOST = process.env.HOST ?? '127.0.0.1';

const UPSTREAM_HOST = 'apihub.agnes-ai.com';
const UPSTREAM_PATH = '/v1/chat/completions';

// 免费模型白名单(Agnes 定价页:$0 输入/输出)
const FREE_MODELS = new Set(['agnes-2.5-flash', 'agnes-2.0-flash']);
const DEFAULT_MODEL = 'agnes-2.5-flash';

// 允许跨域调用本接口的来源(给主站 buffapi.cn/buffai 兜底)
const ALLOWED_ORIGINS = new Set([
  'https://ai.buffapi.cn',
  'https://buffapi.cn',
  'https://www.buffapi.cn',
]);

const MAX_BODY = 4 * 1024 * 1024; // 4MB

function sendJson(res, status, obj, origin) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8' };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  headers['Vary'] = 'Origin';
  res.writeHead(status, headers);
  res.end(JSON.stringify(obj));
}

const server = http.createServer((req, res) => {
  const origin = ALLOWED_ORIGINS.has(req.headers.origin ?? '') ? req.headers.origin : null;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
      'Vary': 'Origin',
    });
    res.end();
    return;
  }

  // 健康检查
  if (req.method === 'GET' && req.url === '/api/health') {
    sendJson(res, 200, { ok: true, keyConfigured: !!process.env.AGNES_API_KEY }, origin);
    return;
  }

  if (req.method !== 'POST' || req.url !== '/api/chat') {
    sendJson(res, 404, { error: { message: 'Not found. POST /api/chat' } }, origin);
    return;
  }

  if (!process.env.AGNES_API_KEY) {
    sendJson(res, 500, { error: { message: '服务器未配置 AGNES_API_KEY' } }, origin);
    return;
  }

  // ===== 读取请求体 =====
  const chunks = [];
  let bodySize = 0;
  req.on('data', chunk => {
    bodySize += chunk.length;
    if (bodySize > MAX_BODY) {
      sendJson(res, 413, { error: { message: '请求体过大' } }, origin);
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', () => {
    let payload;
    try {
      payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch {
      sendJson(res, 400, { error: { message: '请求体不是合法 JSON' } }, origin);
      return;
    }

    const rawMessages = payload.messages;
    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      sendJson(res, 400, { error: { message: 'messages 必须是非空数组' } }, origin);
      return;
    }

    // 只保留 role + 字符串 content,丢弃其他字段
    const messages = rawMessages
      .filter(m =>
        m && typeof m === 'object' &&
        ['system', 'user', 'assistant'].includes(m.role) &&
        typeof m.content === 'string')
      .map(m => ({ role: m.role, content: m.content }));

    if (messages.length === 0) {
      sendJson(res, 400, { error: { message: '没有合法消息(需要 role + 字符串 content)' } }, origin);
      return;
    }

    const model = typeof payload.model === 'string' ? payload.model : DEFAULT_MODEL;
    if (!FREE_MODELS.has(model)) {
      sendJson(res, 400, {
        error: { message: `不允许使用该模型。免费模型:${[...FREE_MODELS].join(', ')}` },
      }, origin);
      return;
    }

    const upstreamBodyObj = { model, messages, stream: payload.stream === true };
    for (const field of ['temperature', 'top_p', 'max_tokens']) {
      if (typeof payload[field] === 'number') upstreamBodyObj[field] = payload[field];
    }
    const upstreamBody = Buffer.from(JSON.stringify(upstreamBodyObj));

    // ===== 请求上游 Agnes =====
    const upstreamReq = https.request(
      {
        host: UPSTREAM_HOST,
        path: UPSTREAM_PATH,
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.AGNES_API_KEY}`,
          'Content-Type': 'application/json',
          'Content-Length': upstreamBody.length,
        },
      },
      upstreamRes => {
        const cors = origin ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {};

        if (upstreamRes.statusCode && upstreamRes.statusCode >= 400) {
          // 收集上游错误并透传
          const errChunks = [];
          upstreamRes.on('data', c => errChunks.push(c));
          upstreamRes.on('end', () => {
            res.writeHead(upstreamRes.statusCode ?? 502, {
              'Content-Type': upstreamRes.headers['content-type'] ?? 'application/json',
              ...cors,
            });
            res.end(Buffer.concat(errChunks));
          });
          return;
        }

        // 成功:流式/非流式原样透传
        res.writeHead(upstreamRes.statusCode ?? 200, {
          'Content-Type': upstreamRes.headers['content-type'] ?? 'application/json',
          'Cache-Control': 'no-cache',
          'X-Accel-Buffering': 'no', // 告知 Nginx 不要缓冲(SSE 即时输出)
          ...cors,
        });
        res.flushHeaders?.();
        upstreamRes.on('data', c => {
          res.write(c);
          res.flush?.(); // 无压缩时为空操作,有缓冲时立即下发
        });
        upstreamRes.on('end', () => res.end());
        upstreamRes.on('error', () => res.destroy());
      },
    );

    upstreamReq.on('error', () => {
      sendJson(res, 502, { error: { message: '无法连接上游模型服务' } }, origin);
    });

    // 客户端提前断开 → 中断上游
    res.on('close', () => {
      if (!res.writableEnded) upstreamReq.destroy();
    });

    upstreamReq.end(upstreamBody);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`BuffAI proxy 监听 http://${HOST}:${PORT}`);
});
