import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { ArrowDown, ArrowUpDown } from 'lucide-react';
import { api, type PageOut } from '../../lib/api';
import { formatDuration, middleTruncate } from '../../lib/format';
import { statusLabel } from '../../lib/pipeline';
import { Button, ErrorState, LoadingState, PageHeader, Section, Stat, StatusBadge } from '../../components/ui';
import { PageViewer } from './PageViewer';
import { describeEvent, type CrawlEvent } from '../../lib/crawl';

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
        if (data.events.length) { cursor.current = data.next_since; setEvents(prev => [...prev, ...(data.events as CrawlEvent[])]); }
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
  const SortBtn = ({ k, label }: { k: SortKey; label: string }) => <button type="button" className="th-sort" aria-pressed={sort.key === k} onClick={() => setSort(s => ({ key: k, desc: s.key === k ? !s.desc : true }))}>{label}<ArrowUpDown size={11} /></button>;

  return <div className="stack">
    <PageHeader back={{ to: '/crawl', label: 'Crawler' }} title={<span className="crawl-title" title={j.url}>{j.url.replace(/^https?:\/\//, '')}</span>}
      meta={<><StatusBadge status={j.status} />{j.saturated && <span className="tag">saturated</span>}<span className="data">{j.job_id}</span></>}
      actions={active && <Button variant="danger" onClick={() => cancel.mutate()} disabled={cancel.isPending}>{cancel.isPending ? 'Cancelling…' : 'Cancel crawl'}</Button>} />
    {job.isError && <ErrorState title="Couldn’t refresh this crawl" error={job.error} retry={() => void job.refetch()} />}
    {cancel.isError && <ErrorState title="Couldn’t cancel the crawl" error={cancel.error} />}
    <dl className="stats">
      <Stat label="Pages kept" value={j.n_pages} />
      <Stat label="Pages fetched" value={j.pages_fetched} />
      <Stat label="Dropped by judge" value={counts.dropped ?? 0} />
      <Stat label="Duration" value={formatDuration(j.duration ?? 0)} />
    </dl>
    <div className="crawl-grid">
      <Section title="Decisions" className="crawl-pane" flush aside={<select className="select" aria-label="Filter decisions" value={verdict} onChange={e => setVerdict(e.target.value)}>
        <option value="all">All {events.length}</option>{Object.entries(counts).map(([v, n]) => <option key={v} value={v}>{statusLabel(v)} {n}</option>)}</select>}>
        <div className="decisions" ref={feed} onScroll={() => { const el = feed.current; if (el) setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 40); }}>
          {shownEvents.length === 0 && <p className="trace__empty faint">{active ? 'Waiting for the first decision…' : 'No decisions recorded.'}</p>}
          {shownEvents.map((e, i) => <div key={i} className={`decision-row decision-row--${e.verdict}`}>
            <time className="num faint">{new Date(e.timestamp * 1000).toLocaleTimeString(undefined, { hour12: false })}</time>
            <span className="decision-row__verdict">{statusLabel(e.verdict)}</span>
            <span className="decision-row__body"><span className="data truncate" title={e.url}>{middleTruncate(e.url.replace(/^https?:\/\//, ''), 70)}</span><span className="faint">{describeEvent(e)}</span></span>
          </div>)}
        </div>
        {!follow && <div className="trace__foot"><Button size="s" variant="ghost" onClick={() => setFollow(true)}><ArrowDown size={13} />Jump to newest</Button></div>}
      </Section>
      <Section title="Kept pages" aside={`${pages.length}`} className="crawl-pane" flush>
        {pages.length === 0 ? <p className="trace__empty faint">No pages kept yet.</p> : <div className="table-wrap crawl-pages"><table className="table">
          <thead><tr><th>Page</th><th className="r"><SortBtn k="score" label="Score" /></th><th className="r"><SortBtn k="tokens" label="Tokens" /></th><th className="r"><SortBtn k="depth" label="Depth" /></th></tr></thead>
          <tbody>{pages.map((p, i) => { let path = p.url; try { const u = new URL(p.url); path = u.pathname + u.search; } catch { /* keep raw */ }
            return <tr key={i} className="clickable" onClick={() => setSelected(p)}>
              <td><button type="button" className="link data truncate page-link" title={p.url} onClick={e => { e.stopPropagation(); setSelected(p); }}>{middleTruncate(path, 56)}</button></td>
              <td className="r num">{p.relevance_score == null ? '—' : p.relevance_score.toFixed(2)}</td>
              <td className="r num muted">{(p.token_estimate ?? 0).toLocaleString()}</td>
              <td className="r num muted">{p.depth}</td>
            </tr>; })}</tbody>
        </table></div>}
      </Section>
    </div>
    {selected && <PageViewer page={selected} onClose={() => setSelected(null)} />}
  </div>;
}
