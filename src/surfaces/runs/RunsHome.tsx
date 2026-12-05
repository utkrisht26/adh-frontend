import { useMemo, useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { RotateCw, Search } from 'lucide-react';
import { api, type RunSummaryOut } from '../../lib/api';
import { ACTIVE_RUN_STATUSES, TERMINAL_RUN_STATUSES, runStages, statusLabel } from '../../lib/pipeline';
import { formatDate, formatRelative } from '../../lib/format';
import { Rack } from '../../components/Rack';
import { Button, Empty, ErrorState, LinkButton, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui';

const PAGE_SIZE = 25;
type Filter = 'all' | 'active' | 'review' | 'succeeded' | 'stopped';
const FILTERS: Record<Filter, (r: RunSummaryOut) => boolean> = {
  all: () => true,
  active: r => ACTIVE_RUN_STATUSES.includes(r.status) && r.status !== 'awaiting_approval',
  review: r => r.status === 'awaiting_approval',
  succeeded: r => r.status === 'succeeded',
  stopped: r => r.status === 'failed' || r.status === 'cancelled',
};
const LAB_NOTE: Record<string, string> = { discovering: 'Searching for sources', acquiring: 'Gathering approved sources', building: 'Building and checking records' };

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
  // A succeeded run has either shipped a dataset or is ready to build one; ask so its rack is right.
  const succeeded = runs.filter(r => r.status === 'succeeded').slice(0, 40);
  const summaries = useQueries({ queries: succeeded.map(r => ({ queryKey: ['run-dataset', r.run_id], queryFn: () => api.getDatasetSummary(r.run_id), retry: false, staleTime: 60_000 })) });
  const built = new Map(succeeded.map((r, i) => [r.run_id, summaries[i].isSuccess ? true : summaries[i].isError ? false : null]));
  const stagesOf = (r: RunSummaryOut) => runStages(r.status, { hasDataset: built.get(r.run_id) });
  const count = (f: Filter) => runs.filter(FILTERS[f]).length;
  const waiting = runs.filter(FILTERS.review);
  const lab = runs.filter(FILTERS.active);
  const filtered = runs.filter(r => FILTERS[filter](r) && `${r.job_id} ${r.run_id} ${r.exit_reason ?? ''}`.toLowerCase().includes(search.toLowerCase()));
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const visible = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  function set(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value && value !== 'all') next.set(key, value); else next.delete(key);
    setParams(next, { replace: true }); setPage(0);
  }

  const summary = runs.length ? [
    lab.length && `${lab.length} in the lab`,
    waiting.length && `${waiting.length} waiting for you`,
    count('succeeded') && `${count('succeeded')} succeeded`,
    count('stopped') && `${count('stopped')} stopped`,
  ].filter(Boolean).join(', ') + '.' : undefined;

  return <div className="stack runs">
    <PageHeader title="Runs" meta={summary && <span>{summary}</span>} actions={<Button icon onClick={() => void query.refetch()} disabled={query.isFetching} aria-label="Refresh runs"><RotateCw size={16} className={query.isFetching ? 'spin' : ''} /></Button>} />
    {query.isError && <ErrorState title="Couldn’t load runs" error={query.error} retry={() => void query.refetch()} />}
    {restart.isError && <ErrorState title="Couldn’t restart the run" error={restart.error} />}
    {query.isPending ? <LoadingState label="Loading runs" /> : runs.length === 0 && !query.isError ? <FirstRun /> : <>
      {waiting.length > 0 && <section className="waiting" aria-labelledby="waiting-title">
        <h2 id="waiting-title" className="sr-only">{waiting.length === 1 ? 'One run is waiting for your review' : `${waiting.length} runs are waiting for your review`}</h2>
        {waiting.map(run => <div key={run.run_id} className="waiting__item">
          <span className="waiting__dot" aria-hidden="true" />
          <div className="waiting__text">
            <p className="waiting__title"><Link to={`/runs/${run.run_id}`}>{run.job_id}</Link> is waiting for you</p>
            <p className="waiting__sub">Discovery finished {formatRelative(run.updated_at)}. Choose which sources to gather.</p>
          </div>
          <Rack size="s" stages={runStages(run.status)} />
          <LinkButton to={`/runs/${run.run_id}`} variant="primary">Review sources</LinkButton>
        </div>)}
      </section>}

      {lab.length > 0 && <section aria-labelledby="lab-title" className="lab">
        <h2 id="lab-title" className="block-title">In the lab</h2>
        <div className="lab__grid">{lab.slice(0, 6).map(run => <Link key={run.run_id} to={`/runs/${run.run_id}`} className="lab__card card card--lift">
          <div className="lab__head"><StatusBadge status={run.status} /><span className="faint">{formatRelative(run.updated_at)}</span></div>
          <p className="lab__name">{run.job_id}</p>
          <p className="lab__note">{LAB_NOTE[run.status] ?? statusLabel(run.status)}</p>
          <Rack size="s" stages={runStages(run.status)} />
        </Link>)}</div>
      </section>}

      <section className="card" aria-labelledby="all-title">
        <div className="card__head">
          <h2 id="all-title" className="card__title">All runs</h2>
          <div className="card__aside runs__filters">
            <Segmented<Filter> size="s" label="Show runs" value={filter} onChange={v => set('show', v)} items={[
              { value: 'all', label: `All ${runs.length}` }, { value: 'active', label: 'In the lab' }, { value: 'review', label: 'Waiting' },
              { value: 'succeeded', label: 'Succeeded' }, { value: 'stopped', label: 'Stopped' }]} />
            <label className="search"><Search size={15} /><input type="search" aria-label="Search runs" placeholder="Search job, run or reason" value={search} onChange={e => set('q', e.target.value)} /></label>
          </div>
        </div>
        <div className="card__body card__body--flush">
          {visible.length === 0 ? <Empty title="No runs match">Change the filter or clear the search.</Empty> :
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Job</th><th>Pipeline</th><th>Status</th><th>Started</th><th>Last update</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{visible.map(run => <tr key={run.run_id}>
                <td><div className="cell-title"><Link className="cell-title__main" to={`/runs/${run.run_id}`}>{run.job_id}</Link><span className="cell-title__sub">{run.run_id}</span></div></td>
                <td><Rack size="xs" stages={stagesOf(run)} /></td>
                <td><StatusBadge status={run.status} />{run.exit_reason && <div className="faint runs__exit" title={run.error ?? run.exit_reason}>{run.exit_reason.replaceAll('_', ' ')}</div>}</td>
                <td className="muted num">{formatDate(run.created_at)}</td>
                <td className="muted num" title={run.updated_at}>{formatRelative(run.updated_at)}</td>
                <td className="r">{TERMINAL_RUN_STATUSES.includes(run.status)
                  ? <Button size="s" disabled={restart.isPending} onClick={() => restart.mutate(run.run_id)}>{restart.isPending && restart.variables === run.run_id ? 'Restarting…' : 'Run again'}</Button>
                  : <LinkButton size="s" variant={run.status === 'awaiting_approval' ? 'primary' : 'secondary'} to={`/runs/${run.run_id}`}>{run.status === 'awaiting_approval' ? 'Review' : 'Open'}</LinkButton>}</td>
              </tr>)}</tbody>
            </table></div>}
          {pages > 1 && <div className="pager"><span className="faint num">{current * PAGE_SIZE + 1}–{Math.min((current + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}</span>
            <div className="toolbar"><Button size="s" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button><Button size="s" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</Button></div></div>}
        </div>
      </section>
    </>}
  </div>;
}

function FirstRun() {
  return <section className="first-run card">
    <div className="first-run__copy">
      <h2 className="first-run__title">Describe a dataset. Approve its sources. Ship it checked.</h2>
      <p className="muted">A run starts from a job spec. Harness searches for sources and pauses for your approval before it gathers anything. Then it generates records, checks them with a verifier and a model jury, removes PII, duplicates and eval overlap, and writes Parquet or JSONL with a datasheet.</p>
      <div className="toolbar"><LinkButton to="/runs/new" variant="primary" size="l">Write a job spec</LinkButton><LinkButton to="/crawl/new" size="l">Try a single crawl</LinkButton></div>
    </div>
    <div className="first-run__rack"><Rack size="l" stages={runStages('awaiting_approval')} /></div>
  </section>;
}
