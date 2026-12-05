import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { RotateCw } from 'lucide-react';
import { api } from '../../lib/api';
import { formatDuration, formatRelative, middleTruncate } from '../../lib/format';
import { Button, Empty, ErrorState, LinkButton, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui';

const FILTERS = ['all', 'queued', 'running', 'succeeded', 'failed', 'cancelled'] as const;
type Filter = (typeof FILTERS)[number];

export function CrawlJobs() {
  const [filter, setFilter] = useState<Filter>('all');
  const q = useQuery({ queryKey: ['jobs', filter], queryFn: () => api.listJobs(filter === 'all' ? undefined : filter), refetchInterval: 5000 });
  const jobs = q.data ?? [];
  return <div className="stack">
    <PageHeader title="Crawler" meta={<span>Single-site crawls, outside any run. Useful for checking how the crawler and relevance judge treat a site.</span>}
      actions={<><Button icon onClick={() => void q.refetch()} aria-label="Refresh crawls" disabled={q.isFetching}><RotateCw size={15} className={q.isFetching ? 'spin' : ''} /></Button><LinkButton to="/crawl/new" variant="primary">New crawl</LinkButton></>} />
    {q.isError && <ErrorState title="Couldn’t load crawls" error={q.error} retry={() => void q.refetch()} />}
    <section className="section">
      <div className="section__head"><Segmented<Filter> label="Status" value={filter} onChange={setFilter} items={FILTERS.map(f => ({ value: f, label: f === 'all' ? 'All' : f[0].toUpperCase() + f.slice(1) }))} /></div>
      {q.isPending ? <LoadingState /> : jobs.length === 0 ? <Empty title={filter === 'all' ? 'No crawls yet' : `No ${filter} crawls`} action={filter === 'all' && <LinkButton to="/crawl/new" variant="primary">Start a crawl</LinkButton>}>{filter === 'all' ? 'Give the crawler a seed URL and some keywords, then watch each keep-or-drop decision as it happens.' : 'Try another status.'}</Empty> :
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Seed URL</th><th>Status</th><th className="r">Kept</th><th className="r">Fetched</th><th className="r">Duration</th><th>Started</th></tr></thead>
          <tbody>{jobs.map(j => <tr key={j.job_id}>
            <td><div className="cell-title"><Link className="cell-title__main data-link" to={`/crawl/${j.job_id}`} title={j.url}>{middleTruncate(j.url.replace(/^https?:\/\//, ''), 64)}</Link><span className="cell-title__sub">{j.job_id}</span></div></td>
            <td><span className="toolbar"><StatusBadge status={j.status} />{j.saturated && <span className="tag" title="Stopped because new pages stopped adding new content">saturated</span>}</span></td>
            <td className="r num"><strong>{j.n_pages}</strong></td>
            <td className="r num muted">{j.pages_fetched}</td>
            <td className="r num muted">{formatDuration(j.duration)}</td>
            <td className="muted">{formatRelative(j.created_at)}</td>
          </tr>)}</tbody>
        </table></div>}
    </section>
  </div>;
}
