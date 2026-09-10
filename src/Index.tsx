import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import './hero.css';

const VIDEO_URL = '/videos/hero.mp4';

const NAV_LINKS = [
  { label: '首页', path: '/' },
  { label: '创视界', path: '#' },
  { label: 'Skill', path: '/skill' },
  { label: '关于', path: '/about' },
];

function BrandMark() {
  return (
    <svg viewBox="0 0 31.5 48.5" fill="none" aria-hidden="true">
      <defs>
        <linearGradient
          id="nxl-bg1"
          x1="8"
          y1="0"
          x2="34.1"
          y2="28.9"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#9e9e9e" />
          <stop offset="0.28" stopColor="#a6a6a6" />
          <stop offset="0.34" stopColor="#a3a3a3" />
          <stop offset="0.4" stopColor="#3a3a3a" />
          <stop offset="0.55" stopColor="#414141" />
          <stop offset="0.6" stopColor="#7a7a7a" />
          <stop offset="0.68" stopColor="#8e8e8e" />
          <stop offset="0.8" stopColor="#a9a9a9" />
          <stop offset="0.95" stopColor="#c4c4c4" />
          <stop offset="1" stopColor="#cccccc" />
        </linearGradient>
      </defs>
      <path
        d="M21.5 0 L21.5 19.5 L31.5 19.5 L31.5 29 L10 48.5 L10 28.5 L0.5 28.5 L0.5 18.5 Z"
        fill="url(#nxl-bg1)"
      />
      <rect x="0.5" y="18.5" width="9" height="10" fill="#fdfdfd" />
      <rect x="22" y="19.5" width="9.5" height="9.5" fill="#fdfdfd" />
    </svg>
  );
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
          {NAV_LINKS.map((link) => (
            <Link key={link.label} to={link.path}>
              {link.label}
            </Link>
          ))}
        </nav>
        <a className="nxl-pill nxl-pill-nav" href="https://sub.buffapi.cn/login">
          <span>Get Started</span>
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
          {NAV_LINKS.map((link) => (
            <li key={link.label}>
              <Link to={link.path} onClick={() => setOpen(false)}>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="nxl-menu-foot">
          <a className="nxl-pill nxl-menu-cta" href="https://sub.buffapi.cn/login">
            <span>Get Started</span>
          </a>
          <Link className="nxl-menu-ghost" to="/">
            View Architecture
          </Link>
        </div>
      </nav>

      <div className="nxl-hero">
        <h1 className="nxl-headline">
          <span>The Next Layer</span>
          <span>of Intelligence</span>
        </h1>
        <p className="nxl-sub">
          <span>A unified infrastructure platform to help teams build,</span>
          <span>ship, and scale AI systems with confidence.</span>
        </p>
        <div className="nxl-actions">
          <a className="nxl-pill nxl-pill-cta" href="https://sub.buffapi.cn/login">
            <span>Get Started</span>
          </a>
          <Link className="nxl-ghost" to="/">
            View Architecture
          </Link>
        </div>
      </div>

    </section>
  );
}
