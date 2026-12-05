import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, Download, Pause, Play, Search } from 'lucide-react';
import type { TelemetryEvent } from '../../lib/api';
import { MAX_EVENTS, useRunEvents } from '../../lib/events';
import { downloadFile } from '../../lib/format';
import { formatMs, groupActivity, lineMeta, lineTone, type ActivityLine } from '../../lib/activity';
import { isIssue } from '../../lib/runs';
import { Button, ErrorState, LoadingState } from '../../components/ui';

export function ActivityTrace({ runId, status }: { runId: string; status: string }) {
  const [paused, setPaused] = useState(false);
  const [search, setSearch] = useState('');
  const [phase, setPhase] = useState('all');
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [follow, setFollow] = useState(true);
  const feed = useRef<HTMLDivElement>(null);
  const { events, error, loading, live, retry } = useRunEvents(runId, status, paused);

  const phases = useMemo(() => [...new Set(events.map(e => e.phase))], [events]);
  const lines = useMemo(() => groupActivity(events), [events]);
  const shown = useMemo(() => lines.filter(l => (phase === 'all' || l.phase === phase) && (!issuesOnly || l.failed > 0) &&
    `${l.label} ${l.phase} ${l.events.map(e => `${e.event} ${e.status}`).join(' ')}`.toLowerCase().includes(search.toLowerCase())), [lines, phase, issuesOnly, search]);
  const issues = useMemo(() => events.filter(isIssue).length, [events]);

  useEffect(() => { if (follow && feed.current) feed.current.scrollTop = feed.current.scrollHeight; }, [shown, follow]);

  return <section className="card trace" aria-label="Activity">
    <div className="card__head trace__head">
      <div className="toolbar">
        <label className="search"><Search size={15} /><input type="search" aria-label="Search activity" placeholder="Search events" value={search} onChange={e => setSearch(e.target.value)} /></label>
        <select className="select" aria-label="Phase" value={phase} onChange={e => setPhase(e.target.value)}><option value="all">All phases</option>{phases.map(p => <option key={p}>{p}</option>)}</select>
        <label className="check"><input type="checkbox" checked={issuesOnly} onChange={e => setIssuesOnly(e.target.checked)} />Problems only{issues > 0 && <span className="tab-count bad-count">{issues}</span>}</label>
      </div>
      <div className="card__aside">
        <span className={live && !paused ? 'live live--on' : 'live'} role="status">{paused ? 'Paused' : live ? 'Live' : 'Finished run'}</span>
        {live && <Button size="s" variant="ghost" icon onClick={() => setPaused(!paused)} aria-label={paused ? 'Resume live updates' : 'Pause live updates'}>{paused ? <Play size={14} /> : <Pause size={14} />}</Button>}
        <Button size="s" variant="ghost" disabled={!events.length} onClick={() => downloadFile(`${runId}-events.jsonl`, events.map(e => JSON.stringify(e)).join('\n') + '\n', 'application/x-ndjson')}><Download size={13} />JSONL</Button>
      </div>
    </div>
    {error != null && <div className="card__body"><ErrorState title="Couldn’t load activity" error={error} retry={retry} /></div>}
    {loading ? <LoadingState label="Loading activity" /> : <div className="trace__feed" ref={feed} onScroll={() => { const el = feed.current; if (el) setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 40); }}>
      {!shown.length && <p className="trace__empty faint">{events.length ? 'No events match.' : live ? 'Waiting for the first event…' : 'No events were recorded for this run.'}</p>}
      {shown.map(l => <LineRow key={l.key} line={l} />)}
    </div>}
    <div className="trace__foot faint"><span className="num">{shown.length.toLocaleString()} {shown.length === 1 ? 'line' : 'lines'} from {events.length.toLocaleString()} events{events.length === MAX_EVENTS ? `, newest ${MAX_EVENTS} kept` : ''}</span>
      {!follow && <Button size="s" variant="ghost" onClick={() => { setFollow(true); if (feed.current) feed.current.scrollTop = feed.current.scrollHeight; }}><ArrowDown size={13} />Jump to newest</Button>}</div>
  </section>;
}

const clock = (ts: string) => { const t = new Date(ts); return Number.isNaN(t.getTime()) ? ts : t.toLocaleTimeString(undefined, { hour12: false }); };

/** One readable line; open it to see the events behind it. */
function LineRow({ line: l }: { line: ActivityLine }) {
  const [open, setOpen] = useState(false);
  const tone = lineTone(l);
  return <details className={`tr tr--${tone}`} onToggle={ev => setOpen(ev.currentTarget.open)}>
    <summary>
      <time className="tr__time num faint" dateTime={l.timestamp}>{clock(l.timestamp)}</time>
      <span className="tr__phase">{l.phase}</span>
      <span className="tr__event">{l.label}{l.count > 1 && <span className="tr__count num">×{l.count.toLocaleString()}</span>}</span>
      <span className={tone === 'bad' ? 'tr__status bad-text' : 'tr__status faint'}>{lineMeta(l)}</span>
    </summary>
    {open && <div className="tr__detail">
      {l.events.map(e => <EventDetail key={e.sequence} event={e} single={l.events.length === 1} />)}
    </div>}
  </details>;
}

function EventDetail({ event: e, single }: { event: TelemetryEvent; single: boolean }) {
  const body = <>
    <dl className="kv"><dt>Event</dt><dd className="data">{e.event}</dd><dt>Status</dt><dd>{e.status}</dd>{e.duration_ms != null && <><dt>Took</dt><dd>{formatMs(e.duration_ms)}</dd></>}<dt>Time</dt><dd className="data">{e.timestamp}</dd><dt>Operation</dt><dd className="data">{e.operation_id || '—'}{e.parent_operation_id ? ` (in ${e.parent_operation_id})` : ''}</dd></dl>
    {Object.keys(e.attributes ?? {}).length > 0 && <pre className="code-block code-block--inset">{JSON.stringify(e.attributes, null, 2)}</pre>}
  </>;
  if (single) return body;
  return <details className={isIssue(e) ? 'tr__sub tr__sub--bad' : 'tr__sub'}>
    <summary><time className="num faint" dateTime={e.timestamp}>{clock(e.timestamp)}</time><span>{e.event}</span><span className={isIssue(e) ? 'bad-text' : 'faint'}>{e.status}</span><span className="num faint">{e.duration_ms == null ? '' : formatMs(e.duration_ms)}</span></summary>
    <div className="tr__sub-body">{body}</div>
  </details>;
}

/** The newest few lines, newest first, for a live run's overview. */
export function RecentActivity({ runId, status, limit = 7 }: { runId: string; status: string; limit?: number }) {
  const { events, error, loading, live, retry } = useRunEvents(runId, status);
  const recent = useMemo(() => groupActivity(events).slice(-limit).reverse(), [events, limit]);
  return <section className="card log" aria-label="Recent activity">
    <div className="card__head"><h2 className="card__title">Activity</h2><div className="card__aside"><span className={live ? 'live live--on' : 'live'}>{live ? 'Live' : 'Finished'}</span><Link to="?view=activity" replace>See all</Link></div></div>
    {error != null && <div className="card__body"><ErrorState title="Couldn’t load activity" error={error} retry={retry} /></div>}
    {loading ? <div className="card__body"><LoadingState rows={3} /></div> : <ol className="log__list">
      {recent.length === 0 && <li className="log__empty faint">{live ? 'Waiting for the first event…' : 'No events were recorded.'}</li>}
      {recent.map(l => { const tone = lineTone(l); return <li key={l.key} className={`log__row log__row--${tone === 'live' ? 'idle' : tone}`}>
        <time className="log__time" dateTime={l.timestamp}>{clock(l.timestamp)}</time>
        <span className="log__dot" aria-hidden="true" />
        <span className="log__text"><span className="log__event">{l.label}{l.count > 1 && <span className="tr__count num">×{l.count.toLocaleString()}</span>}</span><span className="tag">{l.phase}</span></span>
        <span className="log__meta">{lineMeta(l)}</span>
      </li>; })}
    </ol>}
  </section>;
}
