import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { RotateCw, Search } from 'lucide-react';
import { api, type RunSummaryOut } from '../../lib/api';
import { ACTIVE_RUN_STATUSES, TERMINAL_RUN_STATUSES, runStages } from '../../lib/pipeline';
import { formatDate, formatRelative } from '../../lib/format';
import { StageRail } from '../../components/StageRail';
import { Button, Empty, ErrorState, LinkButton, LoadingState, PageHeader, Segmented, StatusBadge, Stat } from '../../components/ui';

const PAGE_SIZE = 25;
type Filter = 'all' | 'active' | 'review' | 'succeeded' | 'stopped';
const FILTERS: Record<Filter, (r: RunSummaryOut) => boolean> = {
  all: () => true,
  active: r => ACTIVE_RUN_STATUSES.includes(r.status) && r.status !== 'awaiting_approval',
  review: r => r.status === 'awaiting_approval',
  succeeded: r => r.status === 'succeeded',
  stopped: r => r.status === 'failed' || r.status === 'cancelled',
};

export function RunsHome() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const filter = (params.get('show') as Filter) in FILTERS ? (params.get('show') as Filter) : 'all';
  const [page, setPage] = useState(0);
  const query = useQuery({ queryKey: ['runs'], queryFn: api.listRuns, refetchInterval: 5000 });
  const restart = useMutation({
    mutationFn: (runId: string) => api.restartRun(runId),
    onSuccess: fresh => { void client.invalidateQueries({ queryKey: ['runs'] }); navigate(`/runs/${fresh.run_id}`); },
  });

  const runs = useMemo(() => [...(query.data ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)), [query.data]);
  const count = (f: Filter) => runs.filter(FILTERS[f]).length;
  const waiting = runs.filter(FILTERS.review);
  const filtered = runs.filter(r => FILTERS[filter](r) && `${r.job_id} ${r.run_id} ${r.exit_reason ?? ''}`.toLowerCase().includes(search.toLowerCase()));
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const visible = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  function set(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value && value !== 'all') next.set(key, value); else next.delete(key);
    setParams(next, { replace: true }); setPage(0);
  }

  return <div className="stack">
    <PageHeader title="Runs" actions={<Button icon onClick={() => void query.refetch()} disabled={query.isFetching} aria-label="Refresh runs"><RotateCw size={15} className={query.isFetching ? 'spin' : ''} /></Button>} />
    {query.isError && <ErrorState title="Couldn’t load runs" error={query.error} retry={() => void query.refetch()} />}
    {restart.isError && <ErrorState title="Couldn’t restart the run" error={restart.error} />}
    {query.isPending ? <LoadingState label="Loading runs" /> : runs.length === 0 && !query.isError ? <FirstRun /> : <>
      {waiting.length > 0 && <section className="waiting" aria-labelledby="waiting-title">
        <h2 id="waiting-title" className="waiting__title">{waiting.length === 1 ? 'One run is waiting for your review' : `${waiting.length} runs are waiting for your review`}</h2>
        <ul className="waiting__list">{waiting.map(run => <li key={run.run_id} className="waiting__item">
          <div className="cell-title"><Link className="cell-title__main" to={`/runs/${run.run_id}`}>{run.job_id}</Link><span className="cell-title__sub">{run.run_id}</span></div>
          <span className="faint">Sources found {formatRelative(run.updated_at)}</span>
          <LinkButton to={`/runs/${run.run_id}`} size="s" variant="primary">Review sources</LinkButton>
        </li>)}</ul>
      </section>}
      <dl className="stats">
        <Stat label="In flight" value={count('active')} />
        <Stat label="Needs review" value={count('review')} tone={count('review') ? 'human' : undefined} />
        <Stat label="Succeeded" value={count('succeeded')} />
        <Stat label="Failed or cancelled" value={count('stopped')} tone={count('stopped') ? 'bad' : undefined} />
      </dl>
      <section className="section">
        <div className="section__head">
          <Segmented<Filter> label="Show runs" value={filter} onChange={v => set('show', v)} items={[
            { value: 'all', label: `All ${runs.length}` }, { value: 'active', label: 'In flight' }, { value: 'review', label: 'Needs review' },
            { value: 'succeeded', label: 'Succeeded' }, { value: 'stopped', label: 'Stopped' }]} />
          <label className="search"><Search size={15} /><input type="search" aria-label="Search runs" placeholder="Search by job, run ID or exit reason" value={search} onChange={e => set('q', e.target.value)} /></label>
        </div>
        {visible.length === 0 ? <Empty title="No runs match">Change the filter or clear the search.</Empty> :
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Job</th><th>Pipeline</th><th>Status</th><th>Started</th><th>Last update</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{visible.map(run => <tr key={run.run_id}>
              <td><div className="cell-title"><Link className="cell-title__main" to={`/runs/${run.run_id}`}>{run.job_id}</Link><span className="cell-title__sub">{run.run_id}</span></div></td>
              <td><StageRail compact stages={runStages(run.status)} /></td>
              <td><StatusBadge status={run.status} />{run.exit_reason && <div className="faint runs__exit" title={run.error ?? run.exit_reason}>{run.exit_reason.replaceAll('_', ' ')}</div>}</td>
              <td className="muted num">{formatDate(run.created_at)}</td>
              <td className="muted num" title={run.updated_at}>{formatRelative(run.updated_at)}</td>
              <td className="r">{TERMINAL_RUN_STATUSES.includes(run.status)
                ? <Button size="s" variant="ghost" disabled={restart.isPending} onClick={() => restart.mutate(run.run_id)}>{restart.isPending && restart.variables === run.run_id ? 'Restarting…' : 'Run again'}</Button>
                : <LinkButton size="s" variant="ghost" to={`/runs/${run.run_id}`}>Open</LinkButton>}</td>
            </tr>)}</tbody>
          </table></div>}
        {pages > 1 && <div className="pager"><span className="faint num">{current * PAGE_SIZE + 1}–{Math.min((current + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}</span>
          <div className="toolbar"><Button size="s" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button><Button size="s" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</Button></div></div>}
      </section>
    </>}
  </div>;
}

function FirstRun() {
  return <section className="first-run">
    <div className="first-run__copy">
      <h2 className="first-run__title">Describe the dataset you want. Approve the sources. Ship it verified.</h2>
      <p className="muted">A run starts from a job spec. The harness searches for sources and stops for your approval before it gathers anything. Then it generates records, checks them with a verifier and an LLM jury, strips PII, duplicates and eval overlap, and writes Parquet or JSONL with a datasheet.</p>
      <div className="toolbar"><LinkButton to="/runs/new" variant="primary">Write a job spec</LinkButton><LinkButton to="/crawl/new">Try a single crawl</LinkButton></div>
    </div>
    <div className="first-run__rail"><StageRail stages={runStages('awaiting_approval')} /></div>
  </section>;
}
