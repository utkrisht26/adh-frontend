import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { RotateCw } from 'lucide-react';
import { api } from '../../lib/api';
import { readableError } from '../../lib/crawl';
import { formatCompact, formatDuration, formatNumber, formatRelative, middleTruncate } from '../../lib/format';
import { Button, Empty, ErrorState, LinkButton, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui';

const FILTERS = ['all', 'queued', 'running', 'succeeded', 'failed', 'cancelled'] as const;
type Filter = (typeof FILTERS)[number];

export function CrawlJobs() {
  const [filter, setFilter] = useState<Filter>('all');
  const q = useQuery({ queryKey: ['jobs', filter], queryFn: () => api.listJobs(filter === 'all' ? undefined : filter), refetchInterval: 5000 });
  const usage = useQuery({ queryKey: ['usage'], queryFn: api.getUsage, refetchInterval: 10000 });
  const jobs = q.data ?? [];
  const counts = usage.data?.jobs ?? {};
  const total = Object.values(counts).reduce((n, v) => n + v, 0);
  const label = (f: Filter) => { const name = f === 'all' ? 'All' : f[0].toUpperCase() + f.slice(1); const n = f === 'all' ? total : counts[f]; return usage.data && n ? `${name} ${n}` : name; };
  return <div className="stack">
    <PageHeader title="Crawler" meta={<span>Single-site crawls, outside any run. Useful for checking how the crawler and relevance judge treat a site.</span>}
      actions={<><Button icon onClick={() => void q.refetch()} aria-label="Refresh crawls" disabled={q.isFetching}><RotateCw size={15} className={q.isFetching ? 'spin' : ''} /></Button><LinkButton to="/crawl/new" variant="primary">New crawl</LinkButton></>} />
    {q.isError && <ErrorState title="Couldn’t load crawls" error={q.error} retry={() => void q.refetch()} />}
    <CrawlerUsage usage={usage.data} />
    <section className="card">
      <div className="card__head"><Segmented<Filter> label="Status" value={filter} onChange={setFilter} items={FILTERS.map(f => ({ value: f, label: label(f) }))} /></div>
      {q.isPending ? <LoadingState /> : jobs.length === 0 ? <Empty title={filter === 'all' ? 'No crawls yet' : `No ${filter} crawls`} action={filter === 'all' && <LinkButton to="/crawl/new" variant="primary">Start a crawl</LinkButton>}>{filter === 'all' ? 'Give the crawler a seed URL and some keywords, then watch each keep-or-drop decision as it happens.' : 'Try another status.'}</Empty> :
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Seed URL</th><th>Status</th><th className="r">Kept</th><th className="r">Fetched</th><th className="r">Duration</th><th>Started</th></tr></thead>
          <tbody>{jobs.map(j => <tr key={j.job_id}>
            <td><Link className="cell-title__main data-link" to={`/crawl/${j.job_id}`} title={`${j.url}\nCrawl ${j.job_id}`}>{middleTruncate(j.url.replace(/^https?:\/\//, ''), 64)}</Link></td>
            <td><span className="toolbar" title={j.error ? readableError(j.error) : j.warning ?? undefined}><StatusBadge status={j.status} />{j.saturated && <span className="tag" title="Stopped because new pages stopped adding new content">saturated</span>}{j.status !== 'failed' && j.warning && <span className="tag tag--warn">caveat</span>}</span>
              {j.status === 'failed' && j.error && <span className="cell-note">{readableError(j.error)}</span>}</td>
            <td className="r num"><strong>{j.n_pages}</strong></td>
            <td className="r num muted">{j.pages_fetched}</td>
            <td className="r num muted">{formatDuration(j.duration)}</td>
            <td className="muted">{formatRelative(j.created_at)}</td>
          </tr>)}</tbody>
        </table></div>}
    </section>
  </div>;
}

/** Model spend by the crawler's LLM judge since the server started. Runs report their own spend. */
function CrawlerUsage({ usage }: { usage?: Awaited<ReturnType<typeof api.getUsage>> }) {
  const llm = usage?.llm;
  if (!llm) return null;
  if (!llm.calls) return <p className="crawl-usage faint">The LLM judge hasn’t been used since the server started, so crawls have cost nothing in model tokens.</p>;
  const inShare = llm.total_tokens ? Math.round((llm.total_input_tokens / llm.total_tokens) * 100) : 0;
  return <p className="crawl-usage">
    Since the server started, the LLM judge made <strong className="num">{formatNumber(llm.calls)}</strong> calls using <strong className="num">{formatCompact(llm.total_tokens)}</strong> tokens
    <span className="faint"> ({inShare}% input, {100 - inShare}% output)</span>.
  </p>;
}
