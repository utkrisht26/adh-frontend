import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { ApiError, isOffline } from '../lib/api';
import { Art } from '../scene/Art';
import { darkStation, endOfLine, quietLine, type Room, type Scene } from '../scene/scenes';
import { Button, Command, LinkButton } from '../components/ui';
import { useConsole } from './console';

export interface Crumb { label: string; to?: string }
interface PageProps {
  title: ReactNode;
  children?: ReactNode;
  /** A scene, or an element that draws its own and says here how much room it needs. */
  art: Scene | ReactNode;
  room?: Room;
  /** Height of the picture on a wide window. */
  height?: number;
  /** The picture is the page: it fills the window, with the words and buttons on the sky. */
  full?: boolean;
  lead?: ReactNode;
  crumbs?: Crumb[];
  /** Small facts after the crumbs. */
  meta?: ReactNode;
  actions?: ReactNode;
  /** Anything else on the sky, under the buttons. */
  extra?: ReactNode;
  /** Drawn right under the picture, across the whole window. */
  under?: ReactNode;
  className?: string;
}

const isScene = (art: PageProps['art']): art is Scene => !!art && typeof art === 'object' && 'draw' in art;

/** Every page: a scene with the headline on its sky, then the content on the snow. */
export function Page({ title, children, art, room = [0, 0, 0], height = 330, full, lead, crumbs, meta, actions, extra, under, className = '' }: PageProps) {
  const { notices } = useConsole();
  const [phone, tablet, laptop] = isScene(art) ? art.room : room;
  return <div className={className || undefined}>
    <header className={`hero${full ? ' hero--full' : ''}`} style={{ '--hero': `${height}px`, '--room-s': `${phone}px`, '--room-m': `${tablet}px`, '--room-l': `${laptop}px` } as CSSProperties}>
      {isScene(art) ? <Art scene={art} /> : art}
      <div className="wrap hero__say">
        {crumbs && <nav className="crumbs" aria-label="You are here">{crumbs.map((c, i) => <span key={i}>{i > 0 && <ChevronRight size={14} aria-hidden="true" />}{c.to ? <Link to={c.to}>{c.label}</Link> : <b aria-current="page">{c.label}</b>}</span>)}{meta && <small>{meta}</small>}</nav>}
        <h1>{title}</h1>
        {lead && <div className="hero__lead" aria-live="polite">{lead}</div>}
        {actions && <div className="btns">{actions}</div>}
        {extra}
      </div>
    </header>
    {under}
    {!full && <div className="body">{notices && <div className="wrap">{notices}</div>}{children}</div>}
  </div>;
}

export function LoadingPage({ crumbs }: { crumbs?: Crumb[] }) {
  return <Page full art={quietLine} title="Checking the line" lead="Asking the server." crumbs={crumbs} />;
}

/** Nothing can be shown: the server is silent, the thing is gone, or it answered with an error. */
export function FailedPage({ title, gone, error, retry, crumbs, back, repeats }: { title: string; gone: string; error: unknown; retry: () => void; crumbs?: Crumb[]; back: Crumb; repeats?: boolean }) {
  if (isOffline(error)) return <Page full art={darkStation} crumbs={crumbs} title="No word from the server"
    lead={<p>Your trains keep running without this page. Check that <b>adh serve</b> is running.{repeats && ' This page also tries again every few seconds.'}</p>}
    actions={<Button kind="go" onClick={retry}>Try again</Button>} extra={<Command>adh serve</Command>} />;
  const missing = error instanceof ApiError && error.status === 404;
  return <Page full art={endOfLine} crumbs={crumbs} title={missing ? gone : title}
    lead={<p className="break">{missing ? 'The link may be old, or it was removed from the server.' : error instanceof Error ? error.message : 'The server answered with an error.'}</p>}
    actions={<>{back.to && <LinkButton kind="go" to={back.to}>{back.label}</LinkButton>}<Button kind="sky" onClick={retry}>Try again</Button></>} />;
}
