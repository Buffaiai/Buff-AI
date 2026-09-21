/**
 * BuffAI — Agnes AI 代理 Worker
 *
 * 浏览器只调用本 Worker;Agnes API Key 作为 Secret 保存,永远不暴露到前端。
 * - 仅允许调用免费模型(白名单),防止 Key 被用于付费模型
 * - 仅放行白名单来源(CORS)
 * - 透传流式 SSE 与非流式 JSON
 */

export interface Env {
  AGNES_API_KEY: string;
  ALLOWED_ORIGINS: string;
}

const UPSTREAM = 'https://apihub.agnes-ai.com/v1/chat/completions';

// 仅允许免费模型(见 Agnes 定价页:$0 输入/输出)
const FREE_MODELS = new Set(['agnes-2.5-flash', 'agnes-2.0-flash']);
const DEFAULT_MODEL = 'agnes-2.5-flash';

// 允许从客户端透传的参数白名单
const PASSTHROUGH_FIELDS = ['temperature', 'top_p', 'max_tokens'] as const;

function pickOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const allowed = env.ALLOWED_ORIGINS.split(',').map(s => s.trim()).filter(Boolean);
  return allowed.includes(origin) ? origin : null;
}

function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

function jsonError(status: number, message: string, origin: string | null): Response {
  return new Response(
    JSON.stringify({ error: { message } }),
    { status, headers: { 'Content-Type': 'application/json', ...corsHeaders(origin) } },
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = pickOrigin(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method !== 'POST') {
      // 简单健康检查;不泄露任何内部信息
      return new Response('BuffAI proxy. POST / to chat.', {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', ...corsHeaders(origin) },
      });
    }

    // 非白名单来源直接拒绝
    const reqOrigin = request.headers.get('Origin');
    if (reqOrigin && !origin) {
      return jsonError(403, 'Origin not allowed', reqOrigin);
    }

    if (!env.AGNES_API_KEY) {
      return jsonError(500, 'Upstream API key is not configured', origin);
    }

    // 解析并校验请求体
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return jsonError(400, 'Invalid JSON body', origin);
    }

    const body = (payload ?? {}) as Record<string, unknown>;
    const rawMessages = body.messages;
    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      return jsonError(400, 'messages must be a non-empty array', origin);
    }

    // 校验消息结构(只保留 role/content,丢弃其他字段)
    const messages = rawMessages
      .filter((m): m is { role: string; content: unknown } =>
        !!m && typeof m === 'object' &&
        ['system', 'user', 'assistant'].includes((m as { role?: unknown }).role as string) &&
        typeof (m as { content?: unknown }).content === 'string')
      .map(m => ({ role: m.role, content: m.content as string }));

    if (messages.length === 0) {
      return jsonError(400, 'No valid messages (need role + string content)', origin);
    }

    // 模型白名单:客户端传了非免费模型则拒绝,缺省用默认免费模型
    const requestedModel = typeof body.model === 'string' ? body.model : DEFAULT_MODEL;
    if (!FREE_MODELS.has(requestedModel)) {
      return jsonError(400, `Model not allowed. Free models: ${[...FREE_MODELS].join(', ')}`, origin);
    }

    const upstreamBody: Record<string, unknown> = {
      model: requestedModel,
      messages,
      stream: body.stream === true,
    };
    for (const field of PASSTHROUGH_FIELDS) {
      if (typeof body[field] === 'number') upstreamBody[field] = body[field];
    }

    // 请求上游 Agnes API
    let upstream: Response;
    try {
      upstream = await fetch(UPSTREAM, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${env.AGNES_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(upstreamBody),
      });
    } catch {
      return jsonError(502, 'Failed to reach upstream model API', origin);
    }

    const baseHeaders = corsHeaders(origin);

    if (!upstream.ok || !upstream.body) {
      // 透传上游错误,便于前端展示真实原因(密钥不会出现在错误体中)
      const text = await upstream.text();
      return new Response(text || JSON.stringify({ error: { message: `Upstream ${upstream.status}` } }), {
        status: upstream.status,
        headers: { 'Content-Type': upstream.headers.get('Content-Type') ?? 'application/json', ...baseHeaders },
      });
    }

    // 成功:原样透传(流式 SSE / JSON)
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('Content-Type') ?? 'application/json',
        'Cache-Control': 'no-cache',
        ...baseHeaders,
      },
    });
  },
} satisfies ExportedHandler<Env>;
