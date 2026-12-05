import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { RotateCw, Search } from 'lucide-react';
import { api, type RunListItem } from '../../lib/api';
import { ACTIVE_RUN_STATUSES, runStages, statusLabel } from '../../lib/pipeline';
import { addSpend, formatCompact, formatCost, formatDate, formatNumber, formatRelative } from '../../lib/format';
import { describeOutcome } from '../../lib/outcome';
import { Rack } from '../../components/Rack';
import { Button, Empty, ErrorState, LinkButton, LoadingState, PageHeader, Segmented, StatusBadge } from '../../components/ui';

const PAGE_SIZE = 25;
type Filter = 'all' | 'succeeded' | 'stopped';
const isActive = (r: RunListItem) => ACTIVE_RUN_STATUSES.includes(r.status) && r.status !== 'awaiting_approval';
const isWaiting = (r: RunListItem) => r.status === 'awaiting_approval';
/** The history table holds finished runs only; live and waiting runs have their own sections above it. */
const FILTERS: Record<Filter, (r: RunListItem) => boolean> = {
  all: r => r.status === 'succeeded' || r.status === 'failed' || r.status === 'cancelled',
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
  // `records` is null until a dataset is built; an older server that doesn't send it leaves the rack undecided.
  const stagesOf = (r: RunListItem) => runStages(r.status, { hasDataset: r.records === undefined ? null : r.records !== null });
  const count = (f: Filter) => runs.filter(FILTERS[f]).length;
  const waiting = runs.filter(isWaiting);
  const lab = runs.filter(isActive);
  const filtered = runs.filter(r => FILTERS[filter](r) && `${r.job_id} ${r.run_id} ${describeOutcome(r.exit_reason, r.error)?.short ?? ''}`.toLowerCase().includes(search.toLowerCase()));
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
        <div className="lab__grid">{lab.map(run => <Link key={run.run_id} to={`/runs/${run.run_id}`} className="lab__card card card--lift">
          <div className="lab__head"><StatusBadge status={run.status} /><span className="faint">{formatRelative(run.updated_at)}</span></div>
          <p className="lab__name">{run.job_id}</p>
          <p className="lab__note">{LAB_NOTE[run.status] ?? statusLabel(run.status)}</p>
          <SpendNote run={run} />
          <Rack size="s" stages={runStages(run.status)} />
        </Link>)}</div>
      </section>}

      <section className="card" aria-labelledby="all-title">
        <div className="card__head">
          <h2 id="all-title" className="card__title">Finished runs</h2>
          <div className="card__aside runs__filters">
            <Segmented<Filter> size="s" label="Show runs" value={filter} onChange={v => set('show', v)} items={[
              { value: 'all', label: `All ${count('all')}` }, { value: 'succeeded', label: `Succeeded ${count('succeeded')}` }, { value: 'stopped', label: `Stopped ${count('stopped')}` }]} />
            <label className="search"><Search size={15} /><input type="search" aria-label="Search runs" placeholder="Search job or outcome" value={search} onChange={e => set('q', e.target.value)} /></label>
          </div>
        </div>
        <div className="card__body card__body--flush">
          {visible.length === 0 ? (count('all') === 0
            ? <Empty title="No finished runs yet">Runs land here when they succeed, fail or are cancelled.</Empty>
            : <Empty title="No runs match">Change the filter or clear the search.</Empty>) :
            <div className="table-wrap"><table className="table runs__table">
              <thead><tr><th>Job</th><th>Pipeline</th><th>Outcome</th><th className="r">Records</th><th className="r">Spend</th><th>Finished</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{visible.map(run => <HistoryRow key={run.run_id} run={run} stages={stagesOf(run)} restarting={restart.isPending && restart.variables === run.run_id} disabled={restart.isPending} onRestart={() => restart.mutate(run.run_id)} />)}</tbody>
            </table></div>}
          {pages > 1 && <div className="pager"><span className="faint num">{current * PAGE_SIZE + 1}–{Math.min((current + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}</span>
            <div className="toolbar"><Button size="s" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button><Button size="s" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</Button></div></div>}
        </div>
      </section>
    </>}
  </div>;
}

function HistoryRow({ run, stages, restarting, disabled, onRestart }: { run: RunListItem; stages: ReturnType<typeof runStages>; restarting: boolean; disabled: boolean; onRestart: () => void }) {
  const outcome = describeOutcome(run.exit_reason, run.error);
  const notBuilt = run.status === 'succeeded' && run.records === null;
  return <tr>
    <td><Link className="cell-title__main" to={`/runs/${run.run_id}`} title={`Run ${run.run_id}`}>{run.job_id}</Link></td>
    <td><Rack size="xs" stages={stages} /></td>
    <td><StatusBadge status={run.status} />{outcome?.notable && <div className="runs__exit" title={run.error ?? undefined}>{outcome.short}</div>}</td>
    <td className="r num">{run.records != null ? <strong>{formatNumber(run.records)}</strong> : <span className="faint">{notBuilt ? 'Not built' : '—'}</span>}</td>
    <td className="r num"><Spend run={run} /></td>
    <td className="muted num" title={`Started ${formatDate(run.created_at)}, last change ${formatDate(run.updated_at)}`}>{formatRelative(run.updated_at)}</td>
    <td className="r">{notBuilt
      ? <LinkButton size="s" variant="primary" to={`/runs/${run.run_id}?view=dataset`}>Build</LinkButton>
      : <Button size="s" disabled={disabled} onClick={onRestart}>{restarting ? 'Restarting…' : 'Run again'}</Button>}</td>
  </tr>;
}

/** Total spend across gathering and building. Unreported cost shows tokens instead of a made-up dollar figure. */
function Spend({ run }: { run: RunListItem }) {
  const s = addSpend(run.metrics, run.build_metrics);
  const parts = [`Gathering: ${formatCompact(run.metrics?.llm_tokens ?? 0)} tokens, ${formatCost(run.metrics?.cost_usd)}`];
  if (run.build_metrics) parts.push(`Building: ${formatCompact(run.build_metrics.llm_tokens)} tokens, ${formatCost(run.build_metrics.cost_usd)}`);
  if (!s.tokens) return <span className="faint">—</span>;
  return <span title={parts.join('\n')}>{s.cost != null ? formatCost(s.cost) : <span className="muted">{formatCompact(s.tokens)} tokens</span>}</span>;
}

function SpendNote({ run }: { run: RunListItem }) {
  const s = addSpend(run.metrics);
  if (!s.tokens) return null;
  return <p className="lab__spend num">{s.cost != null ? `${formatCost(s.cost)} spent so far` : `${formatCompact(s.tokens)} tokens so far`}</p>;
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
