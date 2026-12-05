import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Moon, Plus, Sun } from 'lucide-react';
import { api } from '../lib/api';
import { browserNotice } from '../lib/crawl';
import { Button, LinkButton } from '../components/ui';

const NAV = [
  { to: '/runs', label: 'Runs' },
  { to: '/datasets', label: 'Datasets' },
  { to: '/crawl', label: 'Crawler' },
];

const TITLES: Record<string, string> = { runs: 'Runs', datasets: 'Datasets', crawl: 'Crawler', settings: 'Connection' };

/** Three meshes narrowing to one drop: the sieve, as a mark. */
export function Mark() {
  return <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" className="brand__mark">
    <rect x="2" y="4" width="22" height="3" rx="1.5" fill="currentColor" />
    <rect x="5.5" y="10.5" width="15" height="3" rx="1.5" fill="currentColor" opacity=".7" />
    <rect x="9" y="17" width="8" height="3" rx="1.5" fill="currentColor" opacity=".45" />
    <circle className="brand__drop" cx="13" cy="23.5" r="2" fill="var(--reagent)" />
    <circle cx="23.5" cy="12" r="2" fill="var(--stain)" />
  </svg>;
}

function Health() {
  const { data, isPending, isError } = useQuery({ queryKey: ['healthz'], queryFn: api.getHealthz, refetchInterval: 10000 });
  const ok = !isError && data?.status === 'ok';
  const state = isPending ? 'pending' : ok ? 'ok' : 'down';
  const browser = ok ? browserNotice(data?.browser) : null;
  const text = isPending ? 'Connecting' : ok ? (browser ? 'Online, no browser' : 'Server online') : 'Server unreachable';
  return <span className={`health health--${browser ? 'warn' : state}`} role="status" title={browser ? `${browser.title}. ${browser.command ?? ''}`.trim() : text}><span className="health__dot" aria-hidden="true" /><span className="health__text">{text}</span></span>;
}

/** Says so, with the exact fix, when the server can't find the browser the crawler drives. */
function BrowserBar() {
  const { data } = useQuery({ queryKey: ['healthz'], queryFn: api.getHealthz, refetchInterval: 10000 });
  const [copied, setCopied] = useState(false);
  const notice = browserNotice(data?.browser);
  if (!notice) return null;
  const copy = () => { if (notice.command) void navigator.clipboard?.writeText(notice.command).then(() => setCopied(true)); };
  return <div className="authbar browserbar" role={notice.tone === 'bad' ? 'alert' : 'status'}><div className="authbar__inner">
    <span><strong>{notice.title}.</strong> {notice.text}</span>
    {notice.command && <code className="browserbar__cmd data" title={notice.command}>{notice.command}</code>}
    {notice.command && <button type="button" className="browserbar__copy" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>}
  </div></div>;
}

function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try { const saved = localStorage.getItem('adh_theme'); if (saved === 'light' || saved === 'dark') return saved; } catch { /* storage unavailable */ }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try { localStorage.setItem('adh_theme', theme); } catch { /* applies for this visit */ }
  }, [theme]);
  return [theme, () => setTheme(t => (t === 'light' ? 'dark' : 'light'))] as const;
}

class ScreenBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <div className="empty" role="alert"><h1 className="empty__title">This screen hit an error</h1><p className="empty__text">Reload to try again. Runs keep going on the server.</p><div className="empty__action"><Button variant="primary" onClick={() => window.location.reload()}>Reload</Button></div></div>;
    return this.props.children;
  }
}

export function Shell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const client = useQueryClient();
  const main = useRef<HTMLElement>(null);
  const [theme, toggleTheme] = useTheme();
  const [authRequired, setAuthRequired] = useState(false);

  useEffect(() => {
    const required = () => setAuthRequired(true);
    const changed = () => { setAuthRequired(false); void client.cancelQueries().then(() => client.resetQueries()); };
    window.addEventListener('adh:auth-required', required);
    window.addEventListener('adh:credentials-changed', changed);
    return () => { window.removeEventListener('adh:auth-required', required); window.removeEventListener('adh:credentials-changed', changed); };
  }, [client]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    const section = location.pathname.split('/')[1];
    document.title = `${TITLES[section] ?? 'Console'} · Dataset Harness`;
  }, [location.pathname]);

  return <div className="shell">
    <a href="#main" className="skip">Skip to content</a>
    <header className="topbar">
      <div className="topbar__inner">
        <Link to="/runs" className="brand" aria-label="Dataset Harness home"><Mark /><span className="brand__name">harness</span></Link>
        <nav className="nav" aria-label="Main">
          {NAV.map(item => <NavLink key={item.to} to={item.to} className="nav__link">{item.label}</NavLink>)}
        </nav>
        <div className="topbar__right">
          <Health />
          <NavLink to="/settings" className="btn btn--ghost btn--m btn--icon" aria-label="Connection settings" title="Connection settings"><KeyRound size={17} /></NavLink>
          <Button variant="ghost" icon onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`} title="Toggle theme">{theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}</Button>
          <LinkButton to="/runs/new" variant="primary" className="topbar__new"><Plus size={15} />New run</LinkButton>
        </div>
      </div>
    </header>
    <BrowserBar />
    {authRequired && location.pathname !== '/settings' && <div className="authbar" role="alert"><div className="authbar__inner">This server needs an API key.<Link to="/settings">Add your key</Link></div></div>}
    <main id="main" ref={main} tabIndex={-1} className="main"><ScreenBoundary key={location.pathname}><div className="page-in">{children}</div></ScreenBoundary></main>
  </div>;
}
