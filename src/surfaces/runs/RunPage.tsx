import { useEffect, useState, type ReactNode } from 'react';
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, ApiError, type RunOut } from '../../lib/api';
import { ACTIVE_RUN_STATUSES, TERMINAL_RUN_STATUSES, attrition, runStages, type Stage } from '../../lib/pipeline';
import { formatDate, formatRelative, formatSpan, plural, secondsSince } from '../../lib/format';
import { describeOutcome, limitHit } from '../../lib/outcome';
import { arrivedLead, lossesOf, reportCrate } from '../../lib/report';
import { sourceName, useBuild } from '../../lib/runs';
import { useNow } from '../../lib/events';
import { FailedPage, LoadingPage, Page, type Crumb } from '../../app/Page';
import { Rolling } from '../../scene/Art';
import { cratesFor, type Wagon } from '../../scene/crates';
import { ROLLING_ROOM, arrived, blockedLine, building, emptyWagons, parked, quietLine, ready, report, searching, snowedIn, type Room, type Scene } from '../../scene/scenes';
import { StageLine } from '../../components/line';
import { Button, Empty, LinkButton, Loading, Note, Problem } from '../../components/ui';
import { ApprovalGate } from './ApprovalGate';
import { ActivityTrace, RecentActivity } from './ActivityTrace';
import { DatasetReport, LossesRow, LossesUnderHero } from './DatasetReport';
import { RunLimits } from './limits';
import { SourcePlan, Topics } from './SourcePlan';
import { SpecSummary } from './SpecSummary';

export type View = 'review' | 'overview' | 'sources' | 'dataset' | 'activity' | 'spec';
const LABELS: Record<View, string> = { review: 'Review sources', overview: 'Overview', sources: 'Sources', dataset: 'Dataset', activity: 'Activity', spec: 'Job spec' };
const RUNS: Crumb = { label: 'Runs', to: '/runs' };

export function RunPage() {
  const { runId = '' } = useParams();
  // While an approved train drives off, the page keeps showing the run as it was, whatever a poll brings.
  const [leaving, setLeaving] = useState<RunOut | null>(null);
  const query = useQuery({
    queryKey: ['run', runId],
    queryFn: () => api.getRun(runId),
    refetchInterval: q => (q.state.data && ACTIVE_RUN_STATUSES.includes(q.state.data.status) ? 2000 : false),
  });
  if (query.isPending) return <LoadingPage crumbs={[RUNS]} />;
  if (!query.data) return <FailedPage title="Couldn’t load this run" gone="The line ends here" error={query.error} retry={() => void query.refetch()} crumbs={[RUNS]} back={{ label: 'Back to your runs', to: '/runs' }} />;
  return <RunView key={query.data.run_id} run={leaving?.run_id === query.data.run_id ? leaving : query.data} refetch={() => { setLeaving(null); void query.refetch(); }} onLeaving={() => setLeaving(query.data)} refreshError={query.isError ? query.error : null} />;
}

interface Hero { art: Scene | ReactNode; room?: Room; height: number; title: string; lead: ReactNode; actions?: ReactNode; under?: ReactNode }

function RunView({ run, refetch, onLeaving, refreshError }: { run: RunOut; refetch: () => void; onLeaving: () => void; refreshError: unknown }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const id = run.run_id;
  const live = ACTIVE_RUN_STATUSES.includes(run.status);
  const terminal = TERMINAL_RUN_STATUSES.includes(run.status);
  const reviewing = run.status === 'awaiting_approval';
  const now = useNow(5000, live);

  const spec = useQuery({ queryKey: ['run-spec', id], queryFn: () => api.getRunSpec(id), staleTime: Infinity });
  const dataset = useQuery({ queryKey: ['run-dataset', id], queryFn: () => api.getDatasetSummary(id), enabled: terminal, retry: false });
  // Kept by the approval on this page. The server doesn't say which sources were sent, so after a reload it isn't known.
  const sent = useQuery<string[]>({ queryKey: ['run-sent', id], queryFn: skipToken }).data;
  const noDataset = dataset.error instanceof ApiError && dataset.error.status === 404;
  const summary = terminal ? dataset.data : undefined;
  useEffect(() => { if (run.status !== 'building') void client.invalidateQueries({ queryKey: ['run-dataset', id] }); }, [run.status, id, client]);

  const cancel = useMutation({ mutationFn: () => api.cancelRun(id), onSuccess: () => { refetch(); void client.invalidateQueries({ queryKey: ['runs'] }); } });
  const restart = useMutation({ mutationFn: () => api.restartRun(id), onSuccess: fresh => { void client.invalidateQueries({ queryKey: ['runs'] }); navigate(`/runs/${fresh.run_id}`); } });
  const build = useBuild(id, refetch);

  const nothing = run.exit_reason === 'no_sources';
  const stages = runStages(run.status, { hasDataset: summary ? true : terminal && !noDataset ? null : false, hasPlan: !!run.plan, nothing });
  const arrivedNow = run.status === 'succeeded' && !!summary;
  const views: View[] = reviewing ? ['review', 'activity', 'spec'] : arrivedNow ? ['overview', 'sources', 'activity', 'spec'] : ['overview', 'sources', 'dataset', 'activity', 'spec'];
  const requested = params.get('view') as View | null;
  const view = requested && views.includes(requested) ? requested : views[0];

  const buildIt = <Button kind="go" onClick={() => build.mutate()} disabled={build.isPending}>{build.isPending ? 'Starting…' : 'Build the dataset'}</Button>;
  const edit = (label: string, kind?: 'go' | 'sky') => <LinkButton kind={kind} to={`/runs/${id}/edit`}>{label}</LinkButton>;
  const again = (label: string, kind?: 'go' | 'sky') => <Button kind={kind} onClick={() => restart.mutate()} disabled={restart.isPending}>{restart.isPending ? 'Starting…' : label}</Button>;

  const tabs = <Tabs views={views} view={view} onChange={v => setParams(v === views[0] ? {} : { view: v }, { replace: true })} side={arrivedNow && <>{edit('Edit and run again')}{again('Run again')}</>} />;
  const page = {
    crumbs: [RUNS, { label: spec.data?.name || run.job_id }],
    meta: <span title={`Started ${formatDate(run.created_at)}, last change ${formatDate(run.updated_at)}`}>{id}, started {formatRelative(run.created_at, now)}</span>,
  };
  const problems = <>
    {refreshError != null && <Problem title="Couldn’t refresh this run" error={refreshError} retry={refetch} />}
    {cancel.isError && <Problem title="Couldn’t cancel the run" error={cancel.error} />}
    {restart.isError && <Problem title="Couldn’t start a new run" error={restart.error} />}
    {build.isError && !summary && <Problem title="The build didn’t start" error={build.error} />}
  </>;
  const activity = <ActivityTrace runId={id} status={run.status} />;
  const jobSpec = <SpecSummary runId={id} spec={spec} />;

  if (reviewing) return <ApprovalGate run={run} refetch={refetch} onLeaving={onLeaving} target={spec.data?.target_size} page={page} tabs={tabs} problems={problems}>
    {view === 'activity' ? activity : view === 'spec' ? jobSpec : null}
  </ApprovalGate>;

  const gathered = run.metrics?.pages_scraped ?? 0;
  const pages = plural(gathered, 'page');
  const kept = gathered > 0 ? `${gathered === 1 ? 'The page' : `The ${pages}`} it already has ${gathered === 1 ? 'is' : 'are'} kept.` : '';
  const outcome = describeOutcome(run.exit_reason, run.error);

  function hero(): Hero {
    if (run.status === 'discovering') return {
      art: searching, height: 330, title: `Looking for sources, ${formatSpan(secondsSince(run.created_at, now))} in`,
      lead: spec.data?.discovery?.approval_gate === false ? 'When it has a list, it goes on by itself and starts gathering.' : 'When it has a list, the train stops at the signal and asks you which ones to take.',
      actions: <CancelRun cancel={cancel} />,
    };
    if (run.status === 'acquiring') return {
      art: <Rolling wagons={wagonsOf(run, sent)} />, room: ROLLING_ROOM, height: 390, title: `${pages} gathered so far`,
      lead: `It is fetching ${sent?.length ? `the ${plural(sent.length, 'source')} you sent` : 'the sources on this train'}. Then it waits for you to build.`,
      actions: <CancelRun cancel={cancel} />,
    };
    if (run.status === 'building') return { art: building, height: 390, title: 'In the shed, being built', lead: 'Rough pages go in and checked records come out.' };
    if (run.status === 'succeeded') {
      if (summary) {
        const a = attrition(summary); const crate = reportCrate(a);
        const lost = lossesOf(a).map(l => cratesFor(l.n, crate));
        const title = a.shipped === 0 ? 'It arrived empty' : a.shipped == null ? 'It arrived' : `${plural(a.shipped, 'record')} arrived`;
        const lead = `${arrivedLead(a)} It finished ${formatRelative(run.updated_at, now)}.`;
        if (a.shipped === 0) return { art: arrived(0), height: 390, title, lead: arrivedLead(a), actions: <>{edit('Edit the plan and run again', 'go')}</> };
        if (view !== 'overview') return { art: arrived(cratesFor(a.shipped ?? 0, crate)), height: 300, title, lead };
        return { art: report(cratesFor(a.shipped ?? 0, crate), lost), height: 440, title, lead, under: (a.shipped != null || lost.length > 0) && <LossesUnderHero a={a} /> };
      }
      if (nothing) return { art: emptyWagons, height: 390, title: 'It came back with nothing', lead: outcome?.text, actions: <>{edit('Edit the plan and run again', 'go')}{again('Run again as it was', 'sky')}</> };
      if (noDataset) return {
        art: ready, height: 390, title: 'Ready for the shed',
        lead: `${gathered ? `${pages} ${gathered === 1 ? 'is' : 'are'} in.` : 'Everything is in.'} Building writes the records, checks them and makes the files. It is the part that costs the most.`,
        actions: <>{buildIt}{edit('Edit and run again', 'sky')}{again('Run again', 'sky')}</>,
      };
      return { art: quietLine, height: 390, title: dataset.isError ? 'This run finished' : 'Checking what arrived', lead: dataset.isError ? 'Its report didn’t load.' : 'Asking the server for the report.', actions: <>{edit('Edit and run again', 'sky')}{again('Run again', 'sky')}</> };
    }
    if (run.status === 'cancelled') return {
      art: parked, height: 420, title: 'Parked on the siding',
      lead: gathered ? `You cancelled this run after ${pages}. ${gathered === 1 ? 'It is' : 'They are'} kept.` : 'You cancelled this run before it gathered anything.',
      actions: <>{again('Run it again', 'go')}{edit('Edit the plan first', 'sky')}</>,
    };
    const hit = limitHit(run.exit_reason, spec.data?.limits);
    if (hit) return {
      art: snowedIn, height: 420, title: 'Stopped in the snow', lead: `It ${hit.did}, so it stopped while ${summary ? 'building' : run.plan ? 'gathering' : 'looking for sources'}. ${kept}`,
      actions: <>{edit('Raise the limit and run again', 'go')}{again('Run again as it was', 'sky')}</>,
    };
    return {
      art: blockedLine, height: 420, title: outcome?.title ?? 'Something blocked the line', lead: outcome?.text ?? 'The run stopped, and the server gave no reason.',
      actions: outcome?.action === 'edit' ? <>{edit('Edit the plan and run again', 'go')}{again('Run again as it was', 'sky')}</> : <>{again('Run it again', 'go')}{edit('Edit the plan first', 'sky')}</>,
    };
  }

  const topics = new Map([...(run.plan?.aspects ?? []), ...(run.plan?.synthesis_aspects ?? [])].map(a => [a.aspect_id, a.topic]));
  const empty = !!summary && attrition(summary).shipped === 0;
  const reportBody = summary && <>{empty && arrivedNow && <LossesRow a={attrition(summary)} />}<DatasetReport runId={id} status={run.status} summary={summary} build={build} gathering={run.metrics} topics={topics} /></>;
  const limits = <RunLimits run={run} spec={spec} build={summary?.metrics} />;

  return <Page {...page} {...hero()}>
    <div className="wrap stack">
      {tabs}
      {problems}
      {view === 'overview' && <Overview run={run} stages={stages} sent={sent} limits={limits} arrived={arrivedNow ? reportBody : null} datasetError={terminal && dataset.isError && !noDataset ? dataset.error : null} retryDataset={() => void dataset.refetch()} />}
      {view === 'sources' && <><SourcePlan run={run} sent={sent} /><Topics run={run} /></>}
      {view === 'dataset' && (run.status === 'building' ? <Empty title="Still in the shed">The report opens here when the build finishes.</Empty>
        : !terminal ? <Empty title="The dataset comes later">Once the pages are in, you can build it here.</Empty>
        : dataset.isPending ? <Loading label="Loading the dataset" />
        : summary ? <><p className="lead">{attrition(summary).shipped == null ? 'This is what it had when it stopped.' : <><b>{plural(attrition(summary).shipped!, 'record')}</b> had arrived when it stopped.</>} {arrivedLead(attrition(summary))}</p><LossesRow a={attrition(summary)} />{reportBody}</>
        : !noDataset ? <Problem title="Couldn’t load the report" error={dataset.error} retry={() => void dataset.refetch()} />
        : run.status === 'succeeded' && !nothing ? <Empty title="Not built yet" action={buildIt}>{gathered ? `The ${pages} ${gathered === 1 ? 'is' : 'are'} kept until you build.` : 'What it gathered is kept until you build.'}</Empty>
        : <Empty title="No dataset was made">{nothing ? 'Nothing was gathered to build from.' : `This run stopped before the build. ${kept}`}</Empty>)}
      {view === 'activity' && activity}
      {view === 'spec' && jobSpec}
    </div>
  </Page>;
}

/** Wagons for a moving train. Names are drawn only when it is known which sources were sent. */
function wagonsOf(run: RunOut, sent?: string[]): Wagon[] {
  const all = run.plan?.sources ?? [];
  return all.filter(s => !sent || sent.includes(s.source_id)).map(s => ({ id: s.source_id, name: sent || all.length === 1 ? sourceName(s) : '', records: s.estimated_yield }));
}

function CancelRun({ cancel }: { cancel: { isPending: boolean; mutate: () => void } }) {
  return <Button kind="sky" disabled={cancel.isPending} onClick={() => cancel.mutate()}>{cancel.isPending ? 'Cancelling…' : 'Cancel this run'}</Button>;
}

function Tabs({ views, view, onChange, side }: { views: View[]; view: View; onChange: (v: View) => void; side?: ReactNode }) {
  const move = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = views[(views.indexOf(view) + step + views.length) % views.length];
    onChange(next);
    (e.currentTarget.querySelector(`[data-view=${next}]`) as HTMLElement | null)?.focus();
  };
  return <div className="tabs">
    <div className="tabs__list" role="tablist" aria-label="Parts of this run" onKeyDown={move}>{views.map(v => <button key={v} type="button" role="tab" data-view={v} aria-selected={v === view} tabIndex={v === view ? 0 : -1} onClick={() => onChange(v)}>{LABELS[v]}</button>)}</div>
    {side && <div className="tabs__side">{side}</div>}
  </div>;
}

function Overview({ run, stages, sent, limits, arrived: finished, datasetError, retryDataset }: { run: RunOut; stages: Stage[]; sent?: string[]; limits: ReactNode; arrived: ReactNode; datasetError: unknown; retryDataset: () => void }) {
  const outcome = describeOutcome(run.exit_reason, run.error);
  const limited = !!run.exit_reason?.startsWith('max_');
  const notes = !!run.notes?.length && <section><h2>Notes from the run</h2><ul className="bullets">{run.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></section>;
  const said = run.error && !(run.status === 'failed' && limited) ? run.error : null;
  if (finished) return <>
    {outcome?.notable && run.exit_reason !== 'no_records' && <Note title={outcome.title}><p>{outcome.text}</p></Note>}
    {finished}
    <div className="cols2">{limits}{notes}</div>
  </>;
  const live = ACTIVE_RUN_STATUSES.includes(run.status);
  return <>
    <StageLine stages={stages} />
    {datasetError != null && <Problem title="Couldn’t load the report" error={datasetError} retry={retryDataset} />}
    {run.status === 'succeeded' && outcome?.notable && run.exit_reason !== 'no_sources' && <Note title={outcome.title}><p>{outcome.text}</p></Note>}
    <div className="split">
      <div>
        {live ? <RecentActivity runId={run.run_id} status={run.status} since={run.created_at} /> : <SourcePlan run={run} sent={sent} brief />}
        {notes}
      </div>
      <div>
        {said && <section><h2>What the server said</h2><pre className="code">{said}</pre><p className="hint">The Activity tab has each step up to the end.</p></section>}
        {limits}
        {run.status === 'building' && <section><h2>What the shed does</h2><ul className="bullets"><li>Writes each record from the pages.</li><li>Tests it, then asks the judges.</li><li>Removes duplicates and personal details.</li></ul></section>}
      </div>
    </div>
  </>;
}
