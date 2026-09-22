import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import './hero.css';

const VIDEO_URL = '/videos/hero.mp4';

const NAV_LINKS = [
  { label: '首页', path: '/' },
  { label: '创视界', path: 'https://aigc.buffapi.cn/' },
  { label: 'BuffAI', path: 'https://ai.buffapi.cn/' },
  { label: 'K3试验场', path: 'https://k3.buffapi.cn' },
  { label: '关于', path: 'https://love.buffapi.cn/' },
];

function BrandMark() {
  return <img src="/logo.png?v=1" alt="Buff AI" draggable={false} />;
}

export default function Index() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth / window.innerHeight > 1.1) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <section className={`nxl-stage${open ? ' is-open' : ''}`}>
      <div className="nxl-plate">
        <video
          className="nxl-plate-video"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
        >
          <source src={VIDEO_URL} type="video/mp4" />
        </video>
      </div>

      <header className="nxl-topbar">
        <Link className="nxl-brand" to="/" aria-label="Home">
          <BrandMark />
        </Link>
        <nav className="nxl-links" aria-label="Primary">
          {NAV_LINKS.map((link) =>
            link.path.startsWith('http') ? (
              <a key={link.label} href={link.path}>
                {link.label}
              </a>
            ) : (
              <Link key={link.label} to={link.path}>
                {link.label}
              </Link>
            )
          )}
        </nav>
        <a className="nxl-pill nxl-pill-nav" href="https://sub.buffapi.cn/login">
          <span>立即开始</span>
        </a>
        <button
          className="nxl-burger"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <i />
          <i />
        </button>
      </header>

      <nav className="nxl-menu" aria-label="Menu" aria-hidden={!open}>
        <p className="nxl-menu-eyebrow">Menu</p>
        <ul className="nxl-menu-list">
          {NAV_LINKS.map((link) =>
            link.path.startsWith('http') ? (
              <li key={link.label}>
                <a href={link.path} onClick={() => setOpen(false)}>
                  {link.label}
                </a>
              </li>
            ) : (
              <li key={link.label}>
                <Link to={link.path} onClick={() => setOpen(false)}>
                  {link.label}
                </Link>
              </li>
            )
          )}
        </ul>
        <div className="nxl-menu-foot">
          <a className="nxl-pill nxl-menu-cta" href="https://sub.buffapi.cn/login">
            <span>立即开始</span>
          </a>
        </div>
      </nav>

      <div className="nxl-hero">
        <h1 className="nxl-headline">
          <span>驱动 AI 的</span>
          <span>下一代基础设施</span>
        </h1>
        <p className="nxl-sub">
          <span>智能 API 中转与 AIGC 全栈引擎，</span>
          <span>让 AI 能力触手可及、随需而动。</span>
        </p>
        <div className="nxl-actions">
          <a className="nxl-pill nxl-pill-cta" href="https://sub.buffapi.cn/login">
            <span>立即开始</span>
          </a>
        </div>
      </div>

    </section>
  );
}
