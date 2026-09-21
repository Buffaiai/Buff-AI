import { useEffect, useRef } from 'react';
import './BuffAiPage.css';

export default function BuffAiPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  // 入场动画:挂载时加 anim,2.6s 后摘除(尊重 reduced-motion)
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    root.classList.add('anim');
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      root.classList.remove('anim');
    };
    const timer = window.setTimeout(finish, 2600);
    return () => {
      window.clearTimeout(timer);
      root.classList.remove('anim');
    };
  }, []);

  // textarea 自适应高度 + 快捷键 + 点击空白聚焦 + 提交
  useEffect(() => {
    const ta = taRef.current;
    const root = rootRef.current;
    if (!ta || !root) return;

    const resize = () => {
      ta.style.height = 'auto';
      const h = Math.min(ta.scrollHeight, 80);
      ta.style.height = h + 'px';
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        submitForm();
      }
    };

    const onRootClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target === ta) return;
      if (target.closest('.chip, .model, .attach, .send, .right')) return;
      ta.focus();
    };

    const submitForm = () => {
      const val = ta.value.trim();
      if (!val) {
        ta.focus();
        return;
      }
      // eslint-disable-next-line no-console
      console.log('Fastshot prompt:', val);
      // TODO: 接入真实后端 API
      alert(`Prompt submitted:\n\n${val}\n\n(Connect your backend to handle this)`);
    };

    // 通过 dataset 把 submitForm 暴露给 send 按钮的 onClick handler
    (ta as HTMLTextAreaElement & { _submit?: () => void })._submit = submitForm;

    ta.addEventListener('input', resize);
    ta.addEventListener('focus', resize);
    ta.addEventListener('keydown', onKeyDown);
    root.addEventListener('click', onRootClick);
    resize();

    return () => {
      ta.removeEventListener('input', resize);
      ta.removeEventListener('focus', resize);
      ta.removeEventListener('keydown', onKeyDown);
      root.removeEventListener('click', onRootClick);
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ta = taRef.current;
    if (!ta) return;
    const submit = (ta as HTMLTextAreaElement & { _submit?: () => void })._submit;
    submit?.();
  };

  return (
    <div className="buff-ai" ref={rootRef}>
      <div className="stage">
        <video
          className="stage-video"
          autoPlay
          muted
          loop
          playsInline
          src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260826_124724_bc041163-d651-425f-aea3-2acc1efc2c96.mp4"
        />
        <div className="frame">
          <main className="hero">
            <h1 className="h1">Describe an app. We'll build it.</h1>
            <form className="card" onSubmit={handleSubmit}>
              <textarea
                className="ph"
                rows={1}
                ref={taRef}
                placeholder="Build a fintech tracking app with bank level privacy and..."
              />
              <div className="tools">
                <div className="chips">
                  <div className="chip" style={{ '--cw': 107, '--pl': 12, '--ig': 3.7 } as React.CSSProperties}>
                    <svg viewBox="0 0 24 24" style={{ '--iw': 15.06 } as React.CSSProperties} fill="currentColor" aria-hidden="true">
                      <path d="M4 4h7v7H4V4zm9 0h7v7h-7V4zM4 13h7v7H4v-7zm9 0h7v7h-7v-7z" />
                    </svg>
                    <span>Attach Screens</span>
                  </div>
                  <div className="chip" style={{ '--cw': 108, '--pl': 16, '--ig': 3.9 } as React.CSSProperties}>
                    <svg viewBox="0 0 24 24" style={{ '--iw': 11.8 } as React.CSSProperties} fill="currentColor" aria-hidden="true">
                      <path d="M3 3h18v18H3V3zm2 2v14h14V5H5z" />
                      <path d="M7 17l3-4 2 2 3-5 4 7H7z" />
                    </svg>
                    <span>Attach a Figma</span>
                  </div>
                  <div className="chip" style={{ '--cw': 107, '--pl': 15.8, '--ig': 2.9 } as React.CSSProperties}>
                    <svg viewBox="0 0 24 24" style={{ '--iw': 12.13 } as React.CSSProperties} fill="currentColor" aria-hidden="true">
                      <path d="M12 2l2.6 6.3 6.4.4-5 4.2 1.7 6.3L12 16.9 6.3 19.6 8 13.3 3 9.1l6.4-.4z" />
                    </svg>
                    <span>Today's Theme</span>
                  </div>
                </div>
                <div className="right">
                  <div className="model">
                    <span>Sonnet 4.5</span>
                    <svg className="chev" viewBox="0 0 8 6" fill="currentColor" aria-hidden="true">
                      <path d="M0 0l4 6 4-6z" />
                    </svg>
                  </div>
                  <button className="attach" type="button" aria-label="Attach file">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                    </svg>
                  </button>
                  <button className="send" type="submit" aria-label="Build it">
                    <svg viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6 10V2" />
                      <path d="M2.5 5.5L6 2l3.5 3.5" />
                    </svg>
                  </button>
                </div>
              </div>
            </form>
          </main>
        </div>
      </div>
    </div>
  );
}
