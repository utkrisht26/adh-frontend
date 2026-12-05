import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { ArrowDown } from 'lucide-react';
import { api, type PageOut } from '../../lib/api';
import { formatDuration, middleTruncate } from '../../lib/format';
import { statusLabel } from '../../lib/pipeline';
import { Button, Callout, CountUp, ErrorState, LoadingState, PageHeader, Section, Segmented, StatusBadge } from '../../components/ui';
import { PageViewer } from './PageViewer';
import { dedupeEvents, describeEvent, readableError, type CrawlEvent } from '../../lib/crawl';

type SortKey = 'score' | 'tokens' | 'depth';

export function CrawlJob() {
  const { jobId = '' } = useParams();
  const [events, setEvents] = useState<CrawlEvent[]>([]);
  const [follow, setFollow] = useState(true);
  const [selected, setSelected] = useState<PageOut | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'score', desc: true });
  const [verdict, setVerdict] = useState<string>('all');
  const cursor = useRef(0);
  const feed = useRef<HTMLDivElement>(null);

  const job = useQuery({
    queryKey: ['job', jobId], queryFn: () => api.getJob(jobId),
    refetchInterval: q => (q.state.data && ['queued', 'running'].includes(q.state.data.status) ? 2000 : false),
  });
  const active = !!job.data && ['queued', 'running'].includes(job.data.status);
  const cancel = useMutation({ mutationFn: () => api.cancelJob(jobId), onSuccess: () => void job.refetch() });

  useEffect(() => { cursor.current = 0; setEvents([]); }, [jobId]);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const data = await api.getJobEvents(jobId, cursor.current);
        if (stopped) return;
        if (data.events.length) { cursor.current = data.next_since; setEvents(prev => dedupeEvents([...prev, ...(data.events as CrawlEvent[])])); }
      } catch { /* the job query surfaces connection errors */ }
      if (!stopped && active) timer = setTimeout(poll, 1000);
    }
    void poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [jobId, active]);
  useEffect(() => { if (follow && feed.current) feed.current.scrollTop = feed.current.scrollHeight; }, [events, follow, verdict]);

  const counts = useMemo(() => events.reduce<Record<string, number>>((acc, e) => { acc[e.verdict] = (acc[e.verdict] ?? 0) + 1; return acc; }, {}), [events]);
  const shownEvents = verdict === 'all' ? events : events.filter(e => e.verdict === verdict);
  const pages = useMemo(() => {
    const val = (p: PageOut) => (sort.key === 'score' ? p.relevance_score ?? 0 : sort.key === 'tokens' ? p.token_estimate ?? 0 : p.depth ?? 0);
    return [...(job.data?.pages ?? [])].sort((a, b) => (sort.desc ? val(b) - val(a) : val(a) - val(b)));
  }, [job.data?.pages, sort]);

  if (job.isPending) return <LoadingState rows={6} />;
  if (!job.data) return <div className="stack"><PageHeader title="Crawl not found" back={{ to: '/crawl', label: 'Crawler' }} /><ErrorState title="Couldn’t load this crawl" error={job.error} retry={() => void job.refetch()} /></div>;
  const j = job.data;
  // Older servers only published kept pages at the end; the event log knows sooner.
  const kept = Math.max(j.n_pages ?? 0, counts.kept ?? 0);
  const dropped = (counts.dropped ?? 0) + (counts.pruned ?? 0);

  return <div className="stack crawl">
    <PageHeader back={{ to: '/crawl', label: 'Crawler' }} title={<span className="crawl-title" title={j.url}>{j.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>}
      meta={<><StatusBadge status={j.status} />{j.saturated && <span className="tag" title="Stopped because new pages stopped adding new content">saturated</span>}<span className="data">{j.job_id}</span></>}
      actions={active && <Button variant="danger" onClick={() => cancel.mutate()} disabled={cancel.isPending}>{cancel.isPending ? 'Stopping…' : 'Stop crawl'}</Button>} />
    {job.isError && <ErrorState title="Couldn’t refresh this crawl" error={job.error} retry={() => void job.refetch()} />}
    {cancel.isError && <ErrorState title="Couldn’t stop the crawl" error={cancel.error} />}
    {j.status === 'failed' && <Callout title="This crawl failed">{readableError(j.error ?? (counts.failed ? events.find(e => e.verdict === 'failed')?.metadata.error : null))}</Callout>}
    {j.status !== 'failed' && j.warning && <Callout tone="human" title={active ? 'Heads up' : 'Finished with a caveat'}>{j.warning}</Callout>}
    <section className="card flow-card" aria-label="Keep or drop">
      <Flow active={active} events={events} />
      <dl className="flow-card__stats">
        <div className="flow-stat flow-stat--kept"><dt>Pages kept</dt><dd className="num"><CountUp value={kept} /></dd></div>
        <div className="flow-stat flow-stat--dropped"><dt>Dropped by judge</dt><dd className="num"><CountUp value={dropped} /></dd></div>
        <div className="flow-stat"><dt>Pages fetched</dt><dd className="num"><CountUp value={j.pages_fetched} />{(j.pages_failed ?? 0) > 0 && <span className="flow-stat__note" title="Pages that failed to load">{j.pages_failed} failed</span>}</dd></div>
        <div className="flow-stat"><dt>Duration</dt><dd className="num">{formatDuration(j.duration ?? 0)}</dd></div>
      </dl>
    </section>
    <div className="crawl-grid">
      <Section title="Every decision" className="crawl-pane" flush aside={<select className="select" aria-label="Filter decisions" value={verdict} onChange={e => setVerdict(e.target.value)}>
        <option value="all">All {events.length}</option>{Object.entries(counts).map(([v, n]) => <option key={v} value={v}>{statusLabel(v)} {n}</option>)}</select>}>
        <div className="decisions" ref={feed} onScroll={() => { const el = feed.current; if (el) setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 40); }}>
          {shownEvents.length === 0 && <p className="trace__empty faint">{active ? 'Waiting for the first decision…' : 'No decisions recorded.'}</p>}
          {shownEvents.map((e, i) => <div key={i} className={`decision-row decision-row--${e.verdict}`}>
            <span className="decision-row__dot" aria-hidden="true" />
            <span className="decision-row__body"><span className="data truncate" title={e.url}>{middleTruncate(e.url.replace(/^https?:\/\//, ''), 70)}</span><span className="decision-row__why">{statusLabel(e.verdict)}. {describeEvent(e)}</span></span>
            <time className="num faint">{new Date(e.timestamp * 1000).toLocaleTimeString(undefined, { hour12: false })}</time>
          </div>)}
        </div>
        {!follow && <div className="trace__foot"><Button size="s" variant="ghost" onClick={() => setFollow(true)}><ArrowDown size={13} />Jump to newest</Button></div>}
      </Section>
      <Section title="Kept pages" className="crawl-pane" aside={<Segmented<SortKey> size="s" label="Sort kept pages" value={sort.key} onChange={k => setSort({ key: k, desc: k !== 'depth' })} items={[{ value: 'score', label: 'Score' }, { value: 'tokens', label: 'Tokens' }, { value: 'depth', label: 'Depth' }]} />}>
        {pages.length === 0 ? <p className="trace__empty faint">{kept > 0 ? `${kept} kept so far. Update the server to list them while the crawl runs.` : 'No pages kept yet.'}</p> : <ul className="kept">{pages.map((p, i) => { let path = p.url; try { const u = new URL(p.url); path = u.pathname + u.search; } catch { /* keep raw */ }
          return <li key={i}><button type="button" className="kept__item" onClick={() => setSelected(p)} title={p.url}>
            <span className="kept__path data">{middleTruncate(path, 52)}</span>
            <span className="kept__meta"><span className="kept__score num">{p.relevance_score == null ? '—' : p.relevance_score.toFixed(2).replace(/^0/, '')}</span><span>{(p.token_estimate ?? 0).toLocaleString()} tokens</span><span>depth {p.depth}</span></span>
          </button></li>; })}</ul>}
      </Section>
    </div>
    {selected && <PageViewer page={selected} onClose={() => setSelected(null)} />}
  </div>;
}

const LANE = [0, 0.55, 1.1, 1.7, 2.2, 2.8, 3.3, 3.9, 4.4];

/** Pages flow through the relevance check: kept ones rise, dropped ones sink. Follows the real ratio of recent decisions. */
function Flow({ active, events }: { active: boolean; events: CrawlEvent[] }) {
  const recent = events.filter(e => e.verdict === 'kept' || e.verdict === 'dropped' || e.verdict === 'pruned').slice(-LANE.length);
  const lane = LANE.map((d, i) => ({ d, keep: recent.length ? recent[i % recent.length].verdict === 'kept' : i % 3 === 0 }));
  return <div className={active ? 'flow flow--active' : 'flow'} role="img" aria-label={active ? 'Pages flowing through the relevance check' : 'Crawl finished'}>
    <span className="flow__in" />
    <span className="flow__gate" />
    <span className="flow__label flow__label--gate">relevance check</span>
    <span className="flow__label flow__label--kept">Kept</span>
    <span className="flow__label flow__label--dropped">Dropped</span>
    {active && lane.map((p, i) => <span key={i} className={p.keep ? 'flow__p flow__p--keep' : 'flow__p flow__p--drop'} style={{ animationDelay: `${p.d}s` }} />)}
  </div>;
}
