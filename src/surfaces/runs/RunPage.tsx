import { useEffect, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Hammer, PencilLine, RotateCcw } from 'lucide-react';
import { api, ApiError, type DatasetSummary, type RunOut } from '../../lib/api';
import { ACTIVE_RUN_STATUSES, TERMINAL_RUN_STATUSES, runStages } from '../../lib/pipeline';
import { formatCompact, formatCost, formatDate, formatDuration, formatRelative } from '../../lib/format';
import { describeOutcome } from '../../lib/outcome';
import { LiveVial, Rack } from '../../components/Rack';
import { Button, Callout, CountUp, Empty, ErrorState, LoadingState, PageHeader, Section, StatusBadge, Tabs, VialGauge } from '../../components/ui';
import { useNow } from '../../lib/events';
import { ApprovalGate } from './ApprovalGate';
import { ActivityTrace, RecentActivity } from './ActivityTrace';
import { DatasetReport } from './DatasetReport';
import { useBuild } from '../../lib/runs';
import { SourcePlan } from './SourcePlan';
import { SpecSummary } from './SpecSummary';

type View = 'review' | 'overview' | 'sources' | 'dataset' | 'activity' | 'spec';

export function RunPage() {
  const { runId = '' } = useParams();
  const query = useQuery({
    queryKey: ['run', runId],
    queryFn: () => api.getRun(runId),
    refetchInterval: q => (q.state.data && ACTIVE_RUN_STATUSES.includes(q.state.data.status) ? 2000 : false),
  });
  if (query.isPending) return <LoadingState label="Loading run" rows={6} />;
  if (!query.data) return <div className="stack"><PageHeader title="Run not found" back={{ to: '/runs', label: 'Runs' }} /><ErrorState title="Couldn’t load this run" error={query.error} retry={() => void query.refetch()} /></div>;
  return <RunView key={query.data.run_id} run={query.data} refetch={() => void query.refetch()} refreshError={query.isError ? query.error : null} />;
}

function RunView({ run, refetch, refreshError }: { run: RunOut; refetch: () => void; refreshError: unknown }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const reviewing = run.status === 'awaiting_approval';
  const spec = useQuery({ queryKey: ['run-spec', run.run_id], queryFn: () => api.getRunSpec(run.run_id), staleTime: Infinity });
  const datasetEnabled = ['succeeded', 'failed', 'cancelled'].includes(run.status);
  const dataset = useQuery({ queryKey: ['run-dataset', run.run_id], queryFn: () => api.getDatasetSummary(run.run_id), enabled: datasetEnabled, retry: false });
  const noDataset = dataset.error instanceof ApiError && dataset.error.status === 404;
  const hasDataset = !!dataset.data;
  useEffect(() => { if (run.status !== 'building') void client.invalidateQueries({ queryKey: ['run-dataset', run.run_id] }); }, [run.status, run.run_id, client]);

  const views: { value: View; label: string }[] = [
    ...(reviewing ? [{ value: 'review' as View, label: 'Review sources' }] : [{ value: 'overview' as View, label: 'Overview' }]),
    ...(!reviewing ? [{ value: 'sources' as View, label: `Sources ${run.plan?.sources?.length ?? ''}`.trim() }] : []),
    { value: 'dataset', label: 'Dataset' }, { value: 'activity', label: 'Activity' }, { value: 'spec', label: 'Job spec' },
  ];
  const requested = params.get('view') as View | null;
  const view: View = views.some(v => v.value === requested) ? requested! : views[0].value;

  const cancel = useMutation({ mutationFn: () => api.cancelRun(run.run_id), onSuccess: () => { refetch(); void client.invalidateQueries({ queryKey: ['runs'] }); } });
  const restart = useMutation({ mutationFn: () => api.restartRun(run.run_id), onSuccess: fresh => { void client.invalidateQueries({ queryKey: ['runs'] }); navigate(`/runs/${fresh.run_id}`); } });
  const build = useBuild(run.run_id, refetch);
  const terminal = TERMINAL_RUN_STATUSES.includes(run.status);
  // The stop reason picks which header action is the likely fix; that one is drawn as primary.
  const fix = terminal ? describeOutcome(run.exit_reason, run.error) : null;
  const fixAction = fix?.notable ? fix.action : null;
  const canCancel = ['discovering', 'acquiring'].includes(run.status);

  return <div className="stack">
    <PageHeader
      back={{ to: '/runs', label: 'Runs' }}
      title={spec.data?.name || run.job_id}
      meta={<><StatusBadge status={run.status} /><span className="data">{run.run_id}</span><span>Started {formatDate(run.created_at)}</span><span title={run.updated_at}>Updated {formatRelative(run.updated_at)}</span></>}
      visual={<Rack size="l" stages={runStages(run.status, { hasDataset, hasPlan: !!run.plan })} />}
      actions={<>
        {canCancel && <Button variant="danger" disabled={cancel.isPending} onClick={() => cancel.mutate()}>{cancel.isPending ? 'Cancelling…' : 'Cancel run'}</Button>}
        {terminal && <><Button variant={fixAction === 'edit' ? 'primary' : undefined} onClick={() => navigate(`/runs/${run.run_id}/edit`)}><PencilLine size={15} />Edit and run again</Button>
          <Button variant={fixAction === 'rerun' ? 'primary' : undefined} onClick={() => restart.mutate()} disabled={restart.isPending}><RotateCcw size={15} />{restart.isPending ? 'Starting…' : 'Run again'}</Button></>}
      </>}
    />

    {refreshError != null && <ErrorState title="Couldn’t refresh this run" error={refreshError} retry={refetch} />}
    {terminal && <StopReason run={run} />}
    {cancel.isError && <ErrorState title="Couldn’t cancel the run" error={cancel.error} />}
    {restart.isError && <ErrorState title="Couldn’t start a new run" error={restart.error} />}

    <Tabs<View> label="Run views" value={view} onChange={v => setParams({ view: v }, { replace: true })} items={views} />

    {view === 'review' && <ApprovalGate run={run} refetch={refetch} target={(spec.data as { target_size?: unknown } | undefined)?.target_size} />}
    {view === 'overview' && <div className="run-grid">
      <div className="stack">
        {ACTIVE_RUN_STATUSES.includes(run.status) ? <LiveHero run={run} limits={limitsOf(spec.data)} /> : <NextStep run={run} hasDataset={hasDataset} noDataset={noDataset} build={build} />}
        {hasDataset && <DatasetReport runId={run.run_id} status={run.status} summary={dataset.data!} brief />}
        {ACTIVE_RUN_STATUSES.includes(run.status) && <RecentActivity runId={run.run_id} status={run.status} />}
        {!!run.notes?.length && <Section title="Notes" aside={`${run.notes.length}`}><ul className="notes">{run.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></Section>}
      </div>
      <div className="stack">
        <Budgets run={run} spec={spec} build={dataset.data} />
        <Coverage run={run} />
      </div>
    </div>}
    {view === 'sources' && <SourcePlan run={run} />}
    {view === 'dataset' && (run.status === 'building'
      ? <Building />
      : !datasetEnabled ? <Empty title="The dataset comes after gathering">Once sources are approved and gathered, you can build the dataset here.</Empty>
      : dataset.isPending ? <LoadingState label="Loading dataset" />
      : hasDataset ? <DatasetReport runId={run.run_id} status={run.status} summary={dataset.data!} build={build} />
      : noDataset ? <Empty title={run.status === 'succeeded' ? 'No dataset yet' : 'No dataset was saved'} action={run.status === 'succeeded' && <Button variant="primary" onClick={() => build.mutate()} disabled={build.isPending}><Hammer size={15} />{build.isPending ? 'Starting…' : 'Build dataset'}</Button>}>
          {run.status === 'succeeded' ? 'The corpus is gathered. Building generates records, verifies them, cleans them and writes the files.' : 'This run stopped before a dataset summary was written.'}
        </Empty>
      : <ErrorState title="Couldn’t load the dataset summary" error={dataset.error} retry={() => void dataset.refetch()} />)}
    {build.isError && view === 'dataset' && <ErrorState title="Build didn’t start" error={build.error} />}
    {view === 'activity' && <ActivityTrace runId={run.run_id} status={run.status} />}
    {view === 'spec' && <SpecSummary runId={run.run_id} spec={spec} />}
  </div>;
}

function Building() {
  return <div className="building card" role="status"><LiveVial level={0.5} label="Building" /><div><p className="building__title">Building the dataset</p><p className="muted">Generating records, running the verifier and jury, then removing PII, duplicates and eval overlap. This page updates on its own.</p></div></div>;
}

type Limits = { max_pages_scraped?: number | null; max_llm_tokens?: number | null; max_cost_usd?: number | null; max_storage_mb?: number | null; max_runtime_seconds?: number | null };
const limitsOf = (spec?: { limits?: Record<string, unknown> | null }) => (spec?.limits ?? null) as Limits | null;

const HERO: Record<string, { title: string; text: string }> = {
  discovering: { title: 'Searching for sources', text: 'When discovery finishes, the run pauses so you can choose what to gather.' },
  acquiring: { title: 'Gathering sources', text: 'Fetching the pages and files you approved.' },
  building: { title: 'Building records', text: 'Generating records, then the verifier, the jury and the cleaners check each one.' },
};

/** The stage a live run is in, as one large vial with the number that matters most right now. */
function LiveHero({ run, limits }: { run: RunOut; limits: Limits | null }) {
  const now = useNow(1000);
  const m = run.metrics;
  const elapsed = Math.max(0, (now - Date.parse(run.created_at)) / 1000);
  const hero = HERO[run.status] ?? HERO.discovering;
  let big: ReactNode; let unit: string;
  if (run.status === 'acquiring') {
    big = <CountUp value={m?.pages_scraped ?? 0} fromZero />; unit = limits?.max_pages_scraped ? `pages of ${limits.max_pages_scraped.toLocaleString()} allowed` : 'pages gathered';
  } else if (run.status === 'building') {
    big = <CountUp value={m?.llm_tokens ?? 0} fromZero format={formatCompact} />; unit = limits?.max_llm_tokens ? `model tokens of ${formatCompact(limits.max_llm_tokens)} allowed` : 'model tokens used';
  } else {
    big = formatDuration(elapsed); unit = 'searching so far';
  }
  return <section className="hero card" aria-label="Run progress">
    <LiveVial level={0.58} label={`${hero.title}, in progress`} />
    <div className="hero__body">
      <p className="hero__eyebrow"><span className="hero__dot" aria-hidden="true" />{hero.title}</p>
      <p className="big-number">{big}</p>
      <p className="hero__unit">{unit}</p>
      <p className="hero__text">{hero.text}</p>
    </div>
  </section>;
}

function NextStep({ run, hasDataset, noDataset, build }: { run: RunOut; hasDataset: boolean; noDataset: boolean; build: ReturnType<typeof useBuild> }) {
  const s = run.status;
  if (s === 'building') return <Building />;
  if (s === 'discovering') return <Callout tone="info" title="Searching for sources">When discovery finishes, this run will pause so you can choose which sources to gather.</Callout>;
  if (s === 'acquiring') return <Callout tone="info" title="Gathering approved sources">Pages and files are being fetched. Watch the Activity tab for each step.</Callout>;
  if (s === 'succeeded' && noDataset) return <div className="next">
    <div><p className="next__title">The corpus is ready to build</p><p className="muted">Building generates records, verifies them, cleans them and writes the dataset files.</p></div>
    <Button variant="primary" onClick={() => build.mutate()} disabled={build.isPending}><Hammer size={15} />{build.isPending ? 'Starting…' : 'Build dataset'}</Button>
    {build.isError && <ErrorState title="Build didn’t start" error={build.error} />}
  </div>;
  if (s === 'succeeded' && hasDataset) return null;
  return null;
}

/**
 * What the run has used, against its ceilings. This is the one place spend lives on the
 * overview, so every metric shows even when the spec sets no limit for it.
 */
function Budgets({ run, spec, build }: { run: RunOut; spec: { data?: { limits?: Record<string, unknown> | null }; isPending: boolean; isError: boolean; error: unknown }; build?: DatasetSummary }) {
  const limits = limitsOf(spec.data) ?? {};
  const live = ACTIVE_RUN_STATUSES.includes(run.status);
  const now = useNow(1000, live);
  const m = run.metrics;
  const elapsed = Math.max(0, ((live ? now : Date.parse(run.updated_at)) - Date.parse(run.created_at)) / 1000);
  const b = build?.metrics;
  return <Section title="Budget" aside={live ? 'Stops at the first limit it reaches' : 'Discovery and gathering'} className="budget">
    {spec.isPending ? <LoadingState rows={3} /> : <div className="budget__list">
      {spec.isError && <ErrorState title="Couldn’t load limits" error={spec.error} />}
      <VialGauge label="Spend" value={m?.cost_usd ?? 0} unknown={m?.cost_usd == null && (m?.llm_tokens ?? 0) > 0} limit={limits.max_cost_usd} format={v => formatCost(v)} note={m?.cost_usd == null && (m?.llm_tokens ?? 0) > 0 ? 'The model provider didn’t report cost' : undefined} />
      <VialGauge label="Model tokens" value={m?.llm_tokens ?? 0} limit={limits.max_llm_tokens} format={formatCompact} />
      <VialGauge label={live ? 'Running for' : 'Took'} value={elapsed} limit={limits.max_runtime_seconds} format={formatDuration} />
      <VialGauge label="Pages gathered" value={m?.pages_scraped ?? 0} limit={limits.max_pages_scraped} />
      {limits.max_storage_mb != null && <p className="faint budget__fine">Storage limit {limits.max_storage_mb.toLocaleString()} MB</p>}
      {b && <p className="budget__build">Building the dataset used <strong className="num">{formatCompact(b.llm_tokens ?? 0)}</strong> more tokens{b.cost_usd != null ? <>, <strong className="num">{formatCost(b.cost_usd)}</strong></> : ''}.</p>}
    </div>}
  </Section>;
}

/** Why a finished run stopped, in plain words. The header's matching action is highlighted as the fix. */
function StopReason({ run }: { run: RunOut }) {
  const outcome = describeOutcome(run.exit_reason, run.error);
  if (!outcome?.notable) return null;
  const isLimit = run.exit_reason?.startsWith('max_');
  return <Callout tone={run.status === 'succeeded' ? 'human' : 'bad'} title={outcome.title}>
    <p>{outcome.text}</p>
    {run.error && !isLimit && <p className="data callout__error">{run.error}</p>}
  </Callout>;
}

function Coverage({ run }: { run: RunOut }) {
  const aspects = [...new Map([...(run.plan?.aspects ?? []), ...(run.plan?.synthesis_aspects ?? [])].map(a => [a.aspect_id, a])).values()];
  const synth = new Set((run.plan?.synthesis_aspects ?? []).map(a => a.aspect_id));
  return <Section title="Coverage plan" className="coverage-plan" aside={aspects.length ? `${aspects.length} aspects` : undefined}>
    {aspects.length ? <ul className="aspects">{aspects.map(a => <li key={a.aspect_id}>
      <p className="aspects__topic">{a.topic}{synth.has(a.aspect_id) && <span className="tag">synthesis</span>}</p>
      {a.rationale && <p className="muted aspects__why">{a.rationale}</p>}
    </li>)}</ul> : <p className="faint">Aspects appear when discovery finishes.</p>}
  </Section>;
}

