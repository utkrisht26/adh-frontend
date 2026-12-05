import { useMemo, useState } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Hammer, Search } from 'lucide-react';
import { api, ApiError, type DatasetSummary, type RunSummaryOut } from '../../lib/api';
import { formatNumber, formatRelative } from '../../lib/format';
import { Button, Empty, ErrorState, LinkButton, LoadingState, PageHeader, StatusBadge } from '../../components/ui';
import { DatasetReport } from '../runs/DatasetReport';
import { useBuild } from '../../lib/runs';

export function Datasets() {
  const runs = useQuery({ queryKey: ['runs'], queryFn: api.listRuns, refetchInterval: 5000 });
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const eligible = useMemo(() => (runs.data ?? []).filter(r => ['succeeded', 'building'].includes(r.status)).sort((a, b) => b.updated_at.localeCompare(a.updated_at)), [runs.data]);
  const summaries = useQueries({ queries: eligible.slice(0, 40).map(r => ({
    queryKey: ['run-dataset', r.run_id], queryFn: () => api.getDatasetSummary(r.run_id), enabled: r.status === 'succeeded', retry: false, staleTime: 30_000,
  })) });
  const byRun = new Map(eligible.slice(0, 40).map((r, i) => [r.run_id, summaries[i]]));
  const visible = eligible.filter(r => `${r.job_id} ${r.run_id}`.toLowerCase().includes(search.toLowerCase()));
  const selected = eligible.find(r => r.run_id === params.get('run')) ?? visible[0];

  return <div className="stack">
    <PageHeader title="Datasets" meta={<span>Runs that finished gathering. Build a dataset from any of them, or read the report for one already built.</span>} />
    {runs.isError && <ErrorState title="Couldn’t load runs" error={runs.error} retry={() => void runs.refetch()} />}
    {runs.isPending ? <LoadingState rows={6} /> : eligible.length === 0 ? <Empty title="No gathered corpora yet" action={<LinkButton to="/runs/new" variant="primary">Start a run</LinkButton>}>A run shows up here once its approved sources have been gathered.</Empty> :
      <div className="master">
        <div className="master__list section">
          <div className="section__head"><label className="search"><Search size={15} /><input type="search" aria-label="Search datasets" placeholder="Search" value={search} onChange={e => setSearch(e.target.value)} /></label></div>
          <ul>{visible.map(r => { const q = byRun.get(r.run_id); return <li key={r.run_id}>
            <button type="button" className="master__item" aria-current={selected?.run_id === r.run_id} onClick={() => setParams({ run: r.run_id }, { replace: true })}>
              <span className="master__name truncate">{r.job_id}</span>
              <DatasetState run={r} summary={q?.data} missing={q?.error instanceof ApiError && q.error.status === 404} />
              <span className="faint master__when">{formatRelative(r.updated_at)}</span>
            </button>
          </li>; })}
          {!visible.length && <li className="faint master__none">No matches.</li>}</ul>
        </div>
        <div className="master__detail">{selected && <Detail key={selected.run_id} run={selected} />}</div>
      </div>}
  </div>;
}

function DatasetState({ run, summary, missing }: { run: RunSummaryOut; summary?: DatasetSummary; missing: boolean }) {
  if (run.status === 'building') return <StatusBadge status="building" />;
  if (summary) return <span className="master__records num">{formatNumber(summary.counts?.total_records ?? summary.quality?.total_records)} records</span>;
  if (missing) return <span className="tag tag--human">Not built</span>;
  return <span className="faint">…</span>;
}

function Detail({ run }: { run: RunSummaryOut }) {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['run-dataset', run.run_id], queryFn: () => api.getDatasetSummary(run.run_id), enabled: run.status === 'succeeded', retry: false });
  const build = useBuild(run.run_id, () => void client.invalidateQueries({ queryKey: ['runs'] }));
  const missing = q.error instanceof ApiError && q.error.status === 404;
  return <div className="stack">
    <div className="master__head"><h2 className="master__title">{run.job_id}</h2><Link className="link" to={`/runs/${run.run_id}`}>Open run</Link></div>
    {run.status === 'building' ? <div className="building" role="status"><Hammer size={18} className="building__icon" aria-hidden="true" /><div><p className="building__title">Building the dataset</p><p className="muted">This updates on its own when the build finishes.</p></div></div>
      : q.isPending ? <LoadingState rows={5} />
      : q.data ? <DatasetReport runId={run.run_id} status={run.status} summary={q.data} build={build} />
      : missing ? <Empty title="Not built yet" action={<Button variant="primary" onClick={() => build.mutate()} disabled={build.isPending}><Hammer size={15} />{build.isPending ? 'Starting…' : 'Build dataset'}</Button>}>The corpus is gathered. Building generates records, verifies them, cleans them and writes the files.</Empty>
      : <ErrorState title="Couldn’t load the dataset summary" error={q.error} retry={() => void q.refetch()} />}
    {build.isError && <ErrorState title="Build didn’t start" error={build.error} />}
  </div>;
}
