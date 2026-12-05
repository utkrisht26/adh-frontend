import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, Download, Pause, Play, Search } from 'lucide-react';
import { api, type TelemetryEvent } from '../../lib/api';
import { ACTIVE_RUN_STATUSES } from '../../lib/pipeline';
import { downloadFile } from '../../lib/format';
import { isIssue } from '../../lib/runs';
import { Button, ErrorState, LoadingState } from '../../components/ui';

const MAX_EVENTS = 600;

export function ActivityTrace({ runId, status }: { runId: string; status: string }) {
  const [events, setEvents] = useState<TelemetryEvent[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState('');
  const [phase, setPhase] = useState('all');
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [follow, setFollow] = useState(true);
  const cursor = useRef(0);
  const feed = useRef<HTMLDivElement>(null);
  const live = ACTIVE_RUN_STATUSES.includes(status);

  useEffect(() => {
    if (paused) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const batch = await api.getRunEvents(runId, cursor.current, controller.signal);
        if (controller.signal.aborted) return;
        const fresh = batch.filter(e => e.sequence > cursor.current).sort((a, b) => a.sequence - b.sequence);
        if (fresh.length) { cursor.current = fresh[fresh.length - 1].sequence; setEvents(prev => [...prev, ...fresh].slice(-MAX_EVENTS)); }
        setError(null); setLoading(false);
        // Drain the stored backlog even after the run has finished.
        if (batch.length === 200 || live) timer = setTimeout(poll, batch.length === 200 ? 100 : 2000);
      } catch (cause) {
        if (controller.signal.aborted) return;
        setError(cause); setLoading(false);
        if (live) timer = setTimeout(poll, 5000);
      }
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [runId, live, paused, revision]);

  const phases = useMemo(() => [...new Set(events.map(e => e.phase))], [events]);
  const shown = useMemo(() => events.filter(e => (phase === 'all' || e.phase === phase) && (!issuesOnly || isIssue(e)) &&
    `${e.sequence} ${e.event} ${e.phase} ${e.status} ${e.operation_id ?? ''}`.toLowerCase().includes(search.toLowerCase())), [events, phase, issuesOnly, search]);
  const issues = useMemo(() => events.filter(isIssue).length, [events]);

  useEffect(() => { if (follow && feed.current) feed.current.scrollTop = feed.current.scrollHeight; }, [shown, follow]);

  return <section className="section trace" aria-label="Activity">
    <div className="section__head">
      <div className="toolbar">
        <label className="search"><Search size={15} /><input type="search" aria-label="Search activity" placeholder="Search events" value={search} onChange={e => setSearch(e.target.value)} /></label>
        <select className="select" aria-label="Phase" value={phase} onChange={e => setPhase(e.target.value)}><option value="all">All phases</option>{phases.map(p => <option key={p}>{p}</option>)}</select>
        <label className="check"><input type="checkbox" checked={issuesOnly} onChange={e => setIssuesOnly(e.target.checked)} />Problems only{issues > 0 && <span className="tab-count bad-count">{issues}</span>}</label>
      </div>
      <div className="section__aside">
        <span className={live && !paused ? 'live live--on' : 'live'} role="status">{paused ? 'Paused' : live ? 'Live' : 'Finished run'}</span>
        {live && <Button size="s" variant="ghost" icon onClick={() => setPaused(!paused)} aria-label={paused ? 'Resume live updates' : 'Pause live updates'}>{paused ? <Play size={14} /> : <Pause size={14} />}</Button>}
        <Button size="s" variant="ghost" disabled={!events.length} onClick={() => downloadFile(`${runId}-events.jsonl`, events.map(e => JSON.stringify(e)).join('\n') + '\n', 'application/x-ndjson')}><Download size={13} />JSONL</Button>
      </div>
    </div>
    {error != null && <div className="section__body"><ErrorState title="Couldn’t load activity" error={error} retry={() => setRevision(v => v + 1)} /></div>}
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
