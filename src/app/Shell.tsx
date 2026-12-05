import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Moon, Plus, Sun } from 'lucide-react';
import { api } from '../lib/api';
import { Button, LinkButton } from '../components/ui';

const NAV = [
  { to: '/runs', label: 'Runs' },
  { to: '/datasets', label: 'Datasets' },
  { to: '/crawl', label: 'Crawler' },
  { to: '/usage', label: 'Usage' },
];

const TITLES: Record<string, string> = { runs: 'Runs', datasets: 'Datasets', crawl: 'Crawler', usage: 'Usage', settings: 'Connection' };

export function Mark() {
  return <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" className="brand__mark">
    <rect x="1" y="9" width="3.4" height="4" rx="1" fill="var(--accent)" />
    <rect x="5.4" y="9" width="3.4" height="4" rx="1" fill="var(--accent)" />
    <rect x="9.8" y="7" width="3.4" height="8" rx="1.2" fill="var(--human-mark)" />
    <rect x="14.2" y="9" width="3.4" height="4" rx="1" fill="var(--line-strong)" />
    <rect x="18.6" y="9" width="2.4" height="4" rx="1" fill="var(--line-strong)" />
  </svg>;
}

function Health() {
  const { data, isPending, isError } = useQuery({ queryKey: ['healthz'], queryFn: api.getHealthz, refetchInterval: 10000 });
  const ok = !isError && data?.status === 'ok';
  const state = isPending ? 'pending' : ok ? 'ok' : 'down';
  const text = isPending ? 'Connecting' : ok ? 'Server online' : 'Server unreachable';
  return <span className={`health health--${state}`} role="status" title={text}><span className="health__dot" aria-hidden="true" /><span className="health__text">{text}</span></span>;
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
        <Link to="/runs" className="brand" aria-label="Dataset Harness home"><Mark /><span className="brand__name">Dataset Harness</span></Link>
        <nav className="nav" aria-label="Main">
          {NAV.map(item => <NavLink key={item.to} to={item.to} className="nav__link">{item.label}</NavLink>)}
        </nav>
        <div className="topbar__right">
          <Health />
          <NavLink to="/settings" className="btn btn--ghost btn--m btn--icon" aria-label="Connection settings" title="Connection settings"><KeyRound size={16} /></NavLink>
          <Button variant="ghost" icon onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`} title="Toggle theme">{theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}</Button>
          <LinkButton to="/runs/new" variant="primary" className="topbar__new"><Plus size={15} />New run</LinkButton>
        </div>
      </div>
    </header>
    {authRequired && location.pathname !== '/settings' && <div className="authbar" role="alert"><div className="authbar__inner">This server needs an API key.<Link to="/settings">Add your key</Link></div></div>}
    <main id="main" ref={main} tabIndex={-1} className="main"><ScreenBoundary key={location.pathname}>{children}</ScreenBoundary></main>
  </div>;
}
