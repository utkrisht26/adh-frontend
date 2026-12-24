import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Download } from 'lucide-react';
import type { TelemetryEvent } from '../../lib/api';
import { MAX_EVENTS, useRunEvents } from '../../lib/events';
import { downloadFile, formatDuration, plural } from '../../lib/format';
import { formatMs, groupActivity, lineMeta, lineTone, stageName, type ActivityLine } from '../../lib/activity';
import { isIssue } from '../../lib/runs';
import { Button, Find, LinkButton, Loading, Problem, Segmented } from '../../components/ui';

const clock = (ts: string) => { const t = new Date(ts); return Number.isNaN(t.getTime()) ? ts : t.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };

/** Everything a run did, one readable line per step, with the raw events inside each. */
export function ActivityTrace({ runId, status }: { runId: string; status: string }) {
  const [paused, setPaused] = useState(false);
  const [search, setSearch] = useState('');
  const [phase, setPhase] = useState('all');
  const [problems, setProblems] = useState(false);
  const [follow, setFollow] = useState(true);
  const feed = useRef<HTMLDivElement>(null);
  const { events, error, loading, live, retry } = useRunEvents(runId, status, paused);

  const phases = useMemo(() => [...new Set(events.map(e => e.phase))], [events]);
  const lines = useMemo(() => groupActivity(events), [events]);
  const failed = lines.filter(l => l.failed > 0).length;
  const shown = useMemo(() => lines.filter(l => (phase === 'all' || l.phase === phase) && (!problems || l.failed > 0) &&
    `${l.label} ${l.phase} ${l.events.map(e => `${e.event} ${e.status}`).join(' ')}`.toLowerCase().includes(search.trim().toLowerCase())), [lines, phase, problems, search]);

  // Only a live feed follows its end. A finished run opens at the start, like a log read from the top.
  useEffect(() => { if (live && follow && feed.current) feed.current.scrollTop = feed.current.scrollHeight; }, [shown, follow, live]);
  const toNewest = () => { setFollow(true); if (feed.current) feed.current.scrollTop = feed.current.scrollHeight; };

  return <section className="activity" aria-label="Activity">
    <div className="bar">
      <Find label="Find a step" value={search} onChange={setSearch} />
      <Segmented label="Stage" value={phase} onChange={setPhase} items={[{ value: 'all', label: 'All' }, ...phases.map(p => ({ value: p, label: stageName(p) }))]} />
      <button type="button" className="chip" aria-pressed={problems} onClick={() => setProblems(!problems)}>Problems only{failed > 0 && <b>{failed}</b>}</button>
      <span className="gap" />
      {live && <button type="button" className="chip" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? 'Paused, go live' : 'Live, pause it'}</button>}
      <Button disabled={!events.length} onClick={() => downloadFile(`${runId}-events.jsonl`, events.map(e => JSON.stringify(e)).join('\n') + '\n', 'application/x-ndjson')}><Download size={18} />Download the full log</Button>
    </div>
    {error != null && <Problem title="Couldn’t load the activity" error={error} retry={retry} />}
    {loading ? <Loading label="Loading activity" /> : !shown.length ? <p className="empty dim">{events.length ? 'No step matches.' : live ? 'Waiting for the first step.' : 'Nothing was recorded for this run.'}</p>
      : <div className="feed" ref={feed} tabIndex={0} role="region" aria-label="Steps" onScroll={() => { const el = feed.current; if (el) setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 40); }}>
        <table className="table wire">
          <thead><tr><th scope="col">Time</th><th scope="col">Stage</th><th scope="col">What happened</th><th scope="col">Took</th><th scope="col"><span className="sr-only">Details</span></th></tr></thead>
          <tbody>{shown.map(l => <Step key={l.key} line={l} />)}</tbody>
        </table>
      </div>}
    <div className="foot"><span className="num">{plural(shown.length, 'step')}, from {plural(events.length, 'event')}{events.length === MAX_EVENTS ? `, the newest ${MAX_EVENTS} kept` : ''}</span>
      {live && !follow && <Button onClick={toNewest}>Jump to newest</Button>}</div>
  </section>;
}

function Step({ line: l }: { line: ActivityLine }) {
  const [open, setOpen] = useState(false);
  const tone = lineTone(l);
  const flip = (e: React.MouseEvent) => { if (!(e.target as HTMLElement).closest('button')) setOpen(!open); };
  return <Fragment>
    <tr className={`opens${tone === 'bad' ? ' is-bad' : tone === 'live' ? ' is-live' : ''}`} onClick={flip}>
      <td className="dim num"><i aria-hidden="true" /><time dateTime={l.timestamp}>{clock(l.timestamp)}</time></td>
      <td>{stageName(l.phase)}</td><td><b>{l.label}</b></td><td className="took">{lineMeta(l)}</td>
      <td className="end"><button type="button" className="twist" aria-expanded={open} aria-label={`Details of ${l.label}`} onClick={() => setOpen(!open)}><ChevronDown size={20} /></button></td>
    </tr>
    {open && <tr className="steps"><td /><td colSpan={4}><ul>{l.events.map(e => <li key={e.sequence}><EventDetail event={e} /></li>)}</ul></td></tr>}
  </Fragment>;
}

function EventDetail({ event: e }: { event: TelemetryEvent }) {
  return <>
    <dl><dt>Event</dt><dd className="mono">{e.event}</dd><dt>Status</dt><dd>{e.status}</dd>{e.duration_ms != null && <><dt>Took</dt><dd>{formatMs(e.duration_ms)}</dd></>}<dt>Time</dt><dd className="mono">{e.timestamp}</dd>{e.operation_id && <><dt>Operation</dt><dd className="mono">{e.operation_id}{e.parent_operation_id ? ` (in ${e.parent_operation_id})` : ''}</dd></>}</dl>
    {Object.keys(e.attributes ?? {}).length > 0 && <pre className="code">{JSON.stringify(e.attributes, null, 2)}</pre>}
  </>;
}

/** The detail worth reading at a glance: what was searched or opened, or what went wrong. */
function gist(l: ActivityLine): string {
  for (const e of [...l.events].reverse()) {
    const a = e.attributes ?? {};
    const text = [isIssue(e) && a.error, a.input, a.query, a.url].find(v => typeof v === 'string' && v);
    if (text) return String(text);
  }
  return '';
}

/** The newest few steps, newest first, for a live run's overview. */
export function RecentActivity({ runId, status, since, limit = 7 }: { runId: string; status: string; since: string; limit?: number }) {
  const { events, error, loading, live, retry } = useRunEvents(runId, status);
  const recent = useMemo(() => groupActivity(events).slice(-limit).reverse(), [events, limit]);
  const into = (ts: string) => formatDuration(Math.max(0, (Date.parse(ts) - Date.parse(since)) / 1000));
  return <section>
    <div className="head"><h2>Just now</h2><LinkButton to="?view=activity" replace>See every step</LinkButton></div>
    {error != null && <Problem title="Couldn’t load the activity" error={error} retry={retry} />}
    {loading ? <Loading rows={3} /> : !recent.length ? <p className="dim">{live ? 'Waiting for the first step.' : 'Nothing was recorded.'}</p>
      : <div className="scroll-x"><table className="table log">
        <thead><tr><th scope="col"><span className="not-phone">Into the run</span><span className="only-phone">Time</span></th><th scope="col">What</th><th scope="col">Detail</th></tr></thead>
        <tbody>{recent.map(l => <tr key={l.key}><td className="dim num">{into(l.timestamp)}</td><td><b>{l.label}</b></td><td className="break">{[gist(l), lineMeta(l)].filter(Boolean).join(', ')}</td></tr>)}</tbody>
      </table></div>}
  </section>;
}
