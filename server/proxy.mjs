/**
 * BuffAI — 多厂商 AI 代理(零依赖,纯 Node 内置模块)
 *
 * 与前端同源部署:Nginx 将 /api/ 反代到本服务(127.0.0.1:8790)。
 * - 各厂商 API Key 从 .env 读取,永远不暴露到前端
 * - 支持多厂商:Agnes / DeepSeek / 通义千问 / 智谱 / Moonshot
 * - 流式 SSE 与非流式 JSON 原样透传
 *
 * 启动:node proxy.mjs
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

// ===== 多厂商配置 =====
// 每个厂商:host、path、env 中的密钥变量名、模型前缀
const PROVIDERS = {
  agnes: {
    host: 'apihub.agnes-ai.com',
    path: '/v1/chat/completions',
    keyEnv: 'AGNES_API_KEY',
    label: 'Agnes AI',
  },
  deepseek: {
    host: 'api.deepseek.com',
    path: '/v1/chat/completions',
    keyEnv: 'DEEPSEEK_API_KEY',
    label: 'DeepSeek',
  },
  qwen: {
    host: 'dashscope.aliyuncs.com',
    path: '/compatible-mode/v1/chat/completions',
    keyEnv: 'QWEN_API_KEY',
    label: '通义千问',
  },
  zhipu: {
    host: 'open.bigmodel.cn',
    path: '/api/paas/v4/chat/completions',
    keyEnv: 'ZHIPU_API_KEY',
    label: '智谱',
  },
  moonshot: {
    host: 'api.moonshot.cn',
    path: '/v1/chat/completions',
    keyEnv: 'MOONSHOT_API_KEY',
    label: 'Moonshot',
  },
};

// ===== 模型 → 厂商路由表 =====
// 前缀匹配:模型 ID 以指定前缀开头则路由到对应厂商
const MODEL_ROUTES = [
  // DeepSeek
  { prefix: 'deepseek', provider: 'deepseek' },
  // 通义千问
  { prefix: 'qwen', provider: 'qwen' },
  // 智谱 GLM
  { prefix: 'glm', provider: 'zhipu' },
  { prefix: 'chatglm', provider: 'zhipu' },
  // Moonshot / Kimi
  { prefix: 'moonshot', provider: 'moonshot' },
  { prefix: 'kimi', provider: 'moonshot' },
  // Agnes(默认)
  { prefix: 'agnes', provider: 'agnes' },
];

function routeProvider(modelId) {
  for (const r of MODEL_ROUTES) {
    if (modelId.startsWith(r.prefix)) return r.provider;
  }
  return 'agnes'; // 默认走 Agnes
}

const DEFAULT_MODEL = 'agnes-2.5-flash';

// 允许跨域调用本接口的来源
const ALLOWED_ORIGINS = new Set([
  'https://ai.buffapi.cn',
  'https://buffapi.cn',
  'https://www.buffapi.cn',
]);

const MAX_BODY = 4 * 1024 * 1024;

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

  // 健康检查:返回各厂商密钥配置状态(不泄露密钥本身)
  if (req.method === 'GET' && req.url === '/api/health') {
    const providers = {};
    for (const [id, p] of Object.entries(PROVIDERS)) {
      providers[id] = { label: p.label, keyConfigured: !!process.env[p.keyEnv] };
    }
    sendJson(res, 200, { ok: true, providers }, origin);
    return;
  }

  if (req.method !== 'POST' || req.url !== '/api/chat') {
    sendJson(res, 404, { error: { message: 'Not found. POST /api/chat' } }, origin);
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

    // 只保留 role + 字符串 content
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
    const providerId = routeProvider(model);
    const provider = PROVIDERS[providerId];

    if (!provider) {
      sendJson(res, 400, { error: { message: `无法识别模型 "${model}" 对应的厂商` } }, origin);
      return;
    }

    const apiKey = process.env[provider.keyEnv];
    if (!apiKey) {
      sendJson(res, 500, {
        error: { message: `服务器未配置 ${provider.label} 的 API Key(${provider.keyEnv})` },
      }, origin);
      return;
    }

    const upstreamBodyObj = { model, messages, stream: payload.stream === true };
    for (const field of ['temperature', 'top_p', 'max_tokens']) {
      if (typeof payload[field] === 'number') upstreamBodyObj[field] = payload[field];
    }
    const upstreamBody = Buffer.from(JSON.stringify(upstreamBodyObj));

    // ===== 请求上游 =====
    const upstreamReq = https.request(
      {
        host: provider.host,
        path: provider.path,
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Content-Length': upstreamBody.length,
        },
      },
      upstreamRes => {
        const cors = origin ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {};

        if (upstreamRes.statusCode && upstreamRes.statusCode >= 400) {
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

        res.writeHead(upstreamRes.statusCode ?? 200, {
          'Content-Type': upstreamRes.headers['content-type'] ?? 'application/json',
          'Cache-Control': 'no-cache',
          'X-Accel-Buffering': 'no',
          ...cors,
        });
        res.flushHeaders?.();
        upstreamRes.on('data', c => {
          res.write(c);
          res.flush?.();
        });
        upstreamRes.on('end', () => res.end());
        upstreamRes.on('error', () => res.destroy());
      },
    );

    upstreamReq.on('error', () => {
      sendJson(res, 502, { error: { message: `无法连接 ${provider.label} 服务` } }, origin);
    });

    res.on('close', () => {
      if (!res.writableEnded) upstreamReq.destroy();
    });

    upstreamReq.end(upstreamBody);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`BuffAI 多厂商代理监听 http://${HOST}:${PORT}`);
  for (const [id, p] of Object.entries(PROVIDERS)) {
    const status = process.env[p.keyEnv] ? '✓' : '✗';
    console.log(`  ${status} ${p.label}(${id}) — 密钥变量 ${p.keyEnv}`);
  }
});
