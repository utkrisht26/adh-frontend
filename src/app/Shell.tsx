import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Moon, Plus, Sun } from 'lucide-react';
import { api } from '../lib/api';
import { browserNotice } from '../lib/crawl';
import { quietLine, snowedIn } from '../scene/scenes';
import { Button, Command, LinkButton, Note } from '../components/ui';
import { ConsoleContext, type Theme } from './console';
import { Page } from './Page';

const NAV = [
  { to: '/runs', label: 'Runs' },
  { to: '/datasets', label: 'Datasets' },
  { to: '/crawl', label: 'Crawler' },
];
const TITLES: Record<string, string> = { runs: 'Runs', datasets: 'Datasets', crawl: 'Crawler', settings: 'Connection' };
/** Pages that hold unsent work. A missing key is announced there without taking the page away. */
const FORMS = /^\/(runs\/new|runs\/[^/]+\/edit|crawl\/new)\/?$/;

/** The yellow engine, as a mark. */
export function Mark() {
  return <svg width="34" height="24" viewBox="0 0 34 24" aria-hidden="true">
    <path d="M0,18V4q0,-3 3,-3H20q4,0 6,3l5,8q2,2 2,4v2Z" fill="#FFC629" /><path d="M0,11H29.5l1.5,3H0Z" fill="#10203F" />
    <rect x="4" y="4" width="6" height="5" rx="1.5" fill="#fff" /><rect x="13" y="4" width="8" height="5" rx="1.5" fill="#fff" />
    <circle cx="8" cy="20" r="3.5" fill="#fff" /><circle cx="24" cy="20" r="3.5" fill="#fff" />
  </svg>;
}

function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    try { const saved = localStorage.getItem('adh_theme'); if (saved === 'light' || saved === 'dark') return saved; } catch { /* storage unavailable */ }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try { localStorage.setItem('adh_theme', theme); } catch { /* applies for this visit */ }
  }, [theme]);
  return [theme, setTheme] as const;
}

class PageBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <Page full art={snowedIn} title="This page broke down" lead={<p role="alert">Your trains keep running on the server. Loading the page again usually fixes it.</p>} actions={<Button kind="go" onClick={() => window.location.reload()}>Load it again</Button>} />;
    return this.props.children;
  }
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const client = useQueryClient();
  const [theme, setTheme] = useTheme();
  const [keyNeeded, setKeyNeeded] = useState(false);
  const health = useQuery({ queryKey: ['healthz'], queryFn: api.getHealthz, refetchInterval: 10000 });
  const browser = browserNotice(health.data?.browser);

  useEffect(() => {
    const required = () => setKeyNeeded(true);
    const changed = () => { setKeyNeeded(false); void client.cancelQueries().then(() => client.resetQueries()); };
    window.addEventListener('adh:auth-required', required);
    window.addEventListener('adh:credentials-changed', changed);
    return () => { window.removeEventListener('adh:auth-required', required); window.removeEventListener('adh:credentials-changed', changed); };
  }, [client]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    document.title = `${TITLES[pathname.split('/')[1]] ?? 'Console'} · Dataset Harness`;
  }, [pathname]);

  const online = !health.isError && health.data?.status === 'ok';
  const [lamp, word] = health.isPending ? ['idle', 'Connecting'] : !online ? ['red', 'Server offline'] : keyNeeded ? ['amber', 'Key needed'] : browser ? ['amber', 'Online, no browser'] : ['green', 'Server online'];
  const onForm = FORMS.test(pathname);
  const onSettings = pathname === '/settings';
  const value = useMemo(() => ({ theme, setTheme, notices: ((keyNeeded && onForm) || browser) && <>
    {keyNeeded && onForm && <Note tone="bad" title="This server needs an API key" action={<LinkButton to="/settings">Add your key</LinkButton>}><p>Save your draft first. Opening the key page leaves this one.</p></Note>}
    {browser && <Note tone={browser.tone === 'bad' ? 'bad' : 'warn'} title={browser.title}><p>{browser.text}</p>{browser.command && <Command>{browser.command}</Command>}</Note>}
  </> }), [theme, setTheme, keyNeeded, onForm, browser?.title, browser?.command]); // eslint-disable-line react-hooks/exhaustive-deps

  return <ConsoleContext.Provider value={value}><div className="site">
    <a href="#main" className="skip">Skip to content</a>
    <header className="top"><div className="wrap">
      <Link to="/runs" className="logo" aria-label="Harness, all runs"><Mark />Harness</Link>
      <nav aria-label="Main">{NAV.map(item => <NavLink key={item.to} to={item.to}>{item.label}</NavLink>)}</nav>
      <NavLink to="/settings" className="server" title="Connection and appearance"><i className={`lamp lamp--${lamp}`} aria-hidden="true" /><span role="status">{word}</span></NavLink>
      <button type="button" className="sky-icon" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}>{theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}</button>
      <LinkButton to="/runs/new" kind="sky" className="top__new" aria-label="New run"><Plus size={18} aria-hidden="true" /><span>New run</span></LinkButton>
    </div></header>
    <main id="main" tabIndex={-1} className="main"><PageBoundary key={pathname}>
      {keyNeeded && !onForm && !onSettings
        ? <Page full art={quietLine} title="The server wants a key" lead={<p role="alert">Your trains keep running. You just can’t see them until the server knows it’s you.</p>}
            actions={<><LinkButton kind="go" to="/settings">Add your key</LinkButton><Button kind="sky" onClick={() => { setKeyNeeded(false); void client.resetQueries(); }}>Try again</Button></>} />
        : children}
    </PageBoundary></main>
  </div></ConsoleContext.Provider>;
}
