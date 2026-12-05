import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, Download, Pause, Play, Search } from 'lucide-react';
import type { TelemetryEvent } from '../../lib/api';
import { MAX_EVENTS, useRunEvents } from '../../lib/events';
import { downloadFile } from '../../lib/format';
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
  const shown = useMemo(() => events.filter(e => (phase === 'all' || e.phase === phase) && (!issuesOnly || isIssue(e)) &&
    `${e.sequence} ${e.event} ${e.phase} ${e.status} ${e.operation_id ?? ''}`.toLowerCase().includes(search.toLowerCase())), [events, phase, issuesOnly, search]);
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
      {shown.map(e => <TraceRow key={e.sequence} event={e} />)}
    </div>}
    <div className="trace__foot faint"><span className="num">{shown.length.toLocaleString()} shown{events.length === MAX_EVENTS ? `, newest ${MAX_EVENTS} kept` : ''}</span>
      {!follow && <Button size="s" variant="ghost" onClick={() => { setFollow(true); if (feed.current) feed.current.scrollTop = feed.current.scrollHeight; }}><ArrowDown size={13} />Jump to newest</Button>}</div>
  </section>;
}

function TraceRow({ event: e }: { event: TelemetryEvent }) {
  const [open, setOpen] = useState(false);
  const bad = isIssue(e);
  const t = new Date(e.timestamp);
  return <details className={bad ? 'tr tr--bad' : 'tr'} onToggle={ev => setOpen(ev.currentTarget.open)}>
    <summary>
      <span className="tr__seq num faint">{e.sequence}</span>
      <time className="tr__time num faint" dateTime={e.timestamp}>{Number.isNaN(t.getTime()) ? e.timestamp : t.toLocaleTimeString(undefined, { hour12: false })}</time>
      <span className="tr__phase">{e.phase}</span>
      <span className="tr__event">{e.event}</span>
      <span className={bad ? 'tr__status bad-text' : 'tr__status faint'}>{e.status}</span>
      <span className="tr__dur num faint">{e.duration_ms == null ? '' : `${Math.round(e.duration_ms).toLocaleString()} ms`}</span>
    </summary>
    {open && <div className="tr__detail">
      <dl className="kv"><dt>Operation</dt><dd className="data">{e.operation_id || '—'}</dd><dt>Parent</dt><dd className="data">{e.parent_operation_id || '—'}</dd><dt>Time</dt><dd className="data">{e.timestamp}</dd></dl>
      <pre className="code-block code-block--inset">{JSON.stringify(e.attributes, null, 2)}</pre>
    </div>}
  </details>;
}

const tone = (e: TelemetryEvent) => (isIssue(e) ? 'bad' : /ok|succe|complete|done|finish/i.test(e.status) ? 'ok' : 'idle');

/** The newest few events, newest first, for a live run's overview. */
export function RecentActivity({ runId, status, limit = 7 }: { runId: string; status: string; limit?: number }) {
  const { events, error, loading, live, retry } = useRunEvents(runId, status);
  const recent = events.slice(-limit).reverse();
  return <section className="card log" aria-label="Recent activity">
    <div className="card__head"><h2 className="card__title">Activity</h2><div className="card__aside"><span className={live ? 'live live--on' : 'live'}>{live ? 'Live' : 'Finished'}</span><Link to="?view=activity" replace>See all</Link></div></div>
    {error != null && <div className="card__body"><ErrorState title="Couldn’t load activity" error={error} retry={retry} /></div>}
    {loading ? <div className="card__body"><LoadingState rows={3} /></div> : <ol className="log__list">
      {recent.length === 0 && <li className="log__empty faint">{live ? 'Waiting for the first event…' : 'No events were recorded.'}</li>}
      {recent.map(e => { const t = new Date(e.timestamp); return <li key={e.sequence} className={`log__row log__row--${tone(e)}`}>
        <time className="log__time" dateTime={e.timestamp}>{Number.isNaN(t.getTime()) ? '' : t.toLocaleTimeString(undefined, { hour12: false })}</time>
        <span className="log__dot" aria-hidden="true" />
        <span className="log__text"><span className="log__event">{e.event.replaceAll('_', ' ')}</span><span className="tag">{e.phase}</span></span>
        <span className="log__meta">{isIssue(e) ? e.status : e.duration_ms != null ? `${Math.round(e.duration_ms).toLocaleString()} ms` : ''}</span>
      </li>; })}
    </ol>}
  </section>;
}
