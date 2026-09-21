import { useEffect, useRef, useState } from 'react';
import './BuffAiPage.css';

type Role = 'user' | 'assistant';
type ChatMessage = { id: number; role: Role; content: string; error?: boolean };

// 可用模型(按厂商分组),hint 标注特点
const MODELS = [
  // Agnes AI
  { id: 'agnes-2.5-flash', label: 'Agnes 2.5 Flash', hint: '免费 · 快速' },
  { id: 'agnes-2.0-flash', label: 'Agnes 2.0 Flash', hint: '免费 · 旧版' },
  // DeepSeek
  { id: 'deepseek-chat', label: 'DeepSeek V3', hint: '通用对话' },
  { id: 'deepseek-reasoner', label: 'DeepSeek R1', hint: '深度推理' },
  // 通义千问
  { id: 'qwen-turbo', label: 'Qwen Turbo', hint: '快速响应' },
  { id: 'qwen-plus', label: 'Qwen Plus', hint: '均衡能力' },
  { id: 'qwen-max', label: 'Qwen Max', hint: '最强能力' },
  // 智谱
  { id: 'glm-4-flash', label: 'GLM-4 Flash', hint: '免费 · 快速' },
  { id: 'glm-4-plus', label: 'GLM-4 Plus', hint: '增强能力' },
  // Moonshot
  { id: 'moonshot-v1-8k', label: 'Kimi 8K', hint: '长文本' },
  { id: 'moonshot-v1-32k', label: 'Kimi 32K', hint: '超长文本' },
];
const DEFAULT_MODEL = MODELS[0].id;

// 新手示例问题:点击即可直接发问,覆盖写作、知识、生活、学习等常见场景
const SUGGESTIONS = [
  '帮我写一份周末两日旅行计划',
  '用大白话解释什么是人工智能',
  '给我三个提升工作效率的方法',
  '帮我写一段温馨的生日祝福',
];

// 接口地址:
// - 线上 AI 独立站:同域相对路径 /api/chat(构建时注入,无跨域问题)
// - 本地开发:默认 wrangler dev (8787),可用 VITE_API_URL 覆盖
const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8787';

export default function BuffAiPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [input, setInput] = useState("");

  const taRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const idRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  // 新消息/流式更新时滚动到底部
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // 点击下拉框外部关闭
  useEffect(() => {
    if (!dropdownOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [dropdownOpen]);

  // textarea 随内容自动撑高
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;
  }, [input]);

  // 卸载时中断未完成的请求
  useEffect(() => () => abortRef.current?.abort(), []);

  const stopStreaming = () => abortRef.current?.abort();

  const sendMessage = async (text: string) => {
    const prompt = text.trim();
    if (!prompt || streaming) return;

    const history: ChatMessage[] = [
      ...messages,
      { id: idRef.current++, role: 'user', content: prompt },
    ];
    const assistantId = idRef.current++;
    setMessages([...history, { id: assistantId, role: 'assistant', content: '' }]);
    setInput("");
    setStreaming(true);

    const payloadMessages = history.map(m => ({ role: m.role, content: m.content }));

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages: payloadMessages, stream: true }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const detail = await res.text().catch(() => '');
        let message = `请求失败 (${res.status})`;
        try {
          const parsed = JSON.parse(detail) as { error?: { message?: string } };
          if (parsed.error?.message) message = parsed.error.message;
        } catch {
          if (detail) message = detail.slice(0, 300);
        }
        throw new Error(message);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let acc = '';

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? ''; // 最后一行可能不完整

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const data = trimmed.slice(5).trim();
          if (data === '[DONE]') continue;
          try {
            const json = JSON.parse(data) as {
              choices?: { delta?: { content?: string } }[];
            };
            const piece = json.choices?.[0]?.delta?.content ?? '';
            if (piece) {
              acc += piece;
              const current = acc;
              setMessages(prev =>
                prev.map(m => (m.id === assistantId ? { ...m, content: current } : m)),
              );
            }
          } catch {
            // 忽略无法解析的心跳/空行
          }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '未知错误';
      const aborted = err instanceof DOMException && err.name === 'AbortError';
      setMessages(prev =>
        prev.map(m => {
          if (m.id !== assistantId) return m;
          if (aborted) {
            return { ...m, content: m.content + (m.content ? '\n\n（已停止）' : '（已停止）') };
          }
          return { ...m, content: m.content || msg, error: !m.content };
        }),
      );
    } finally {
      setStreaming(false);
      abortRef.current = null;
      taRef.current?.focus();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const currentModel = MODELS.find(m => m.id === model) ?? MODELS[0];

  return (
    <div className="buff-ai">
      <div className="stage">
        <video
          className="stage-video"
          autoPlay
          muted
          loop
          playsInline
          src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260826_124724_bc041163-d651-425f-aea3-2acc1efc2c96.mp4"
        />
        <div className="shade" />
        <div className="frame">
          <div className="chat">
            <div className="messages" ref={scrollRef}>
              {messages.length === 0 ? (
                <div className="empty">
                  <h1 className="h1">有什么问题,尽管问我</h1>
                  <p className="sub">写作、学习、生活、工作……点一个下面的例子试试</p>
                  <div className="suggestions">
                    {SUGGESTIONS.map(q => (
                      <button
                        key={q}
                        type="button"
                        className="suggestion"
                        onClick={() => sendMessage(q)}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map(m => (
                  <div key={m.id} className={`msg msg--${m.role}`}>
                    <div className="msg-role">{m.role === 'user' ? '我' : 'AI'}</div>
                    <div className={`msg-bubble${m.error ? ' msg-bubble--error' : ''}`}>
                      {m.content || (streaming && m.role === 'assistant' ? '思考中…' : '')}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form className="composer card" ref={formRef} onSubmit={handleSubmit}>
              <textarea
                ref={taRef}
                className="ph"
                rows={1}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="输入你的问题,按回车发送……"
              />
              <div className="toolbar">
                <div className="model-select" ref={dropdownRef}>
                  <button
                    type="button"
                    className={`model-trigger${dropdownOpen ? ' is-open' : ''}`}
                    onClick={() => setDropdownOpen(o => !o)}
                    aria-haspopup="listbox"
                    aria-expanded={dropdownOpen}
                  >
                    <span>{currentModel.label}</span>
                    <svg className="chev" viewBox="0 0 8 6" fill="currentColor" aria-hidden="true">
                      <path d="M0 0l4 6 4-6z" />
                    </svg>
                  </button>
                  {dropdownOpen && (
                    <div className="model-menu" role="listbox">
                      {MODELS.map(m => (
                        <button
                          key={m.id}
                          type="button"
                          role="option"
                          aria-selected={m.id === model}
                          className={`model-option${m.id === model ? ' is-selected' : ''}`}
                          onClick={() => {
                            setModel(m.id);
                            setDropdownOpen(false);
                          }}
                        >
                          <span className="model-option-label">{m.label}</span>
                          <span className="model-option-hint">{m.hint}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {streaming ? (
                  <button type="button" className="stop" onClick={stopStreaming} aria-label="停止生成">
                    <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                      <rect x="2" y="2" width="8" height="8" rx="1.5" />
                    </svg>
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="send"
                    aria-label="发送"
                    disabled={!input.trim()}
                  >
                    <svg viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6 10V2" />
                      <path d="M2.5 5.5L6 2l3.5 3.5" />
                    </svg>
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
