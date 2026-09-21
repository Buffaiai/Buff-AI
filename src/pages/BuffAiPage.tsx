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

  // 快捷键 + 点击空白聚焦 + 提交
  useEffect(() => {
    const ta = taRef.current;
    const root = rootRef.current;
    if (!ta || !root) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        submitForm();
      }
    };

    const onRootClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target === ta) return;
      if (target.closest('.model, .attach, .send, .right')) return;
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
      ta.value = '';
    };

    (ta as HTMLTextAreaElement & { _submit?: () => void })._submit = submitForm;

    ta.addEventListener('keydown', onKeyDown);
    root.addEventListener('click', onRootClick);

    return () => {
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
