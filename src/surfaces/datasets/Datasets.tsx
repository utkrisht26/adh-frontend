import { useMemo, useRef, useState } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { api, ApiError, type RunListItem } from '../../lib/api';
import { formatRelative, plural } from '../../lib/format';
import { attrition } from '../../lib/pipeline';
import { arrivedLead } from '../../lib/report';
import { useBuild } from '../../lib/runs';
import { STACKED, bringUp } from '../../lib/window';
import { FailedPage, LoadingPage, Page } from '../../app/Page';
import { crateSize, cratesFor } from '../../scene/crates';
import { emptyPlatform, goodsStation } from '../../scene/scenes';
import { Crates } from '../../components/line';
import { Button, Find, LinkButton, Loading, Problem } from '../../components/ui';
import { DatasetReport, LossesRow } from '../runs/DatasetReport';
import { RunLimits } from '../runs/limits';

export function Datasets() {
  const runs = useQuery({ queryKey: ['runs'], queryFn: api.listRuns, refetchInterval: 5000 });
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const detail = useRef<HTMLDivElement>(null);
  // A run belongs here once its pages are in. One that gathered nothing never will.
  const eligible = useMemo(() => (runs.data ?? []).filter(r => r.status === 'building' || (r.status === 'succeeded' && !(r.exit_reason === 'no_sources' && r.records == null))).sort((a, b) => b.updated_at.localeCompare(a.updated_at)), [runs.data]);
  // Servers from before record counts were in the list need one look at each report.
  const uncounted = eligible.filter(r => r.status === 'succeeded' && r.records === undefined).slice(0, 40);
  const summaries = useQueries({ queries: uncounted.map(r => ({ queryKey: ['run-dataset', r.run_id], queryFn: () => api.getDatasetSummary(r.run_id), retry: false, staleTime: 30_000 })) });
  const counted = new Map(uncounted.map((r, i) => { const q = summaries[i]; return [r.run_id, q.data ? attrition(q.data).shipped : q.error instanceof ApiError && q.error.status === 404 ? null : undefined]; }));
  /** Records in the finished dataset, null when there is none, undefined while it isn't known. */
  const recordsOf = (r: RunListItem) => (r.status === 'building' ? null : r.records !== undefined ? r.records : counted.get(r.run_id));

  if (runs.isPending) return <LoadingPage />;
  if (!runs.data) return <FailedPage title="Couldn’t load your datasets" gone="Couldn’t load your datasets" error={runs.error} retry={() => void runs.refetch()} back={{ label: '' }} repeats />;
  if (!eligible.length) return <Page full art={emptyPlatform} title="The platform is empty" lead="A run shows up here once its pages are in. Then you can build it, or read its report." actions={<LinkButton kind="go" to="/runs/new">Plan a train</LinkButton>} />;

  const here = eligible.filter(r => recordsOf(r) != null);
  const ordered = [...here, ...eligible.filter(r => recordsOf(r) == null)];
  const total = here.reduce((n, r) => n + (recordsOf(r) ?? 0), 0);
  const coming = eligible.length - here.length;
  const crate = crateSize(total, 100);
  const visible = ordered.filter(r => `${r.job_id} ${r.run_id}`.toLowerCase().includes(search.trim().toLowerCase()));
  const selected = eligible.find(r => r.run_id === params.get('run')) ?? visible[0] ?? ordered[0];
  const title = !here.length ? 'Nothing on the platform yet' : here.length === 1 ? 'One dataset is on the platform' : `${here.length} datasets are on the platform`;
  const more = coming === 1 ? 'one more' : `${coming} more`;
  const lead = !here.length ? `${coming === 1 ? 'One is' : `${coming} are`} on the way.` : `${plural(total, 'record')}${coming ? `, and ${more} on the way` : ''}.`;

  return <Page art={goodsStation(cratesFor(total, crate), coming > 0)} title={title} lead={lead}>
    {runs.isError && <div className="wrap"><Problem title="Couldn’t refresh your datasets" error={runs.error} retry={() => void runs.refetch()} /></div>}
    <div className="wrap shelf">
      <nav aria-label="Datasets">
        <Find label="Find a dataset" value={search} onChange={setSearch} />
        {visible.map(r => { const n = recordsOf(r); return <button key={r.run_id} type="button" className="bay" aria-current={selected.run_id === r.run_id} onClick={() => { setParams({ run: r.run_id }, { replace: true }); if (window.matchMedia(STACKED).matches) requestAnimationFrame(() => bringUp(detail.current)); }}>
          <b>{r.job_id}</b><strong className="num">{r.status === 'building' ? 'Building' : n == null ? (n === null ? 'Not built' : '…') : n.toLocaleString()}</strong>
          <small>{r.status === 'building' ? 'In the shed now' : n == null ? `${plural(r.metrics?.pages_scraped ?? 0, 'page')} in, ${formatRelative(r.updated_at)}` : n ? `Arrived ${formatRelative(r.updated_at)}` : `Arrived empty, ${formatRelative(r.updated_at)}`}</small>
          {!!n && <Crates n={cratesFor(n, crate)} />}
        </button>; })}
        {!visible.length && <p className="hint">No dataset matches.</p>}
        {here.length > 0 && <p className="hint">One crate is {plural(crate, 'record')}.</p>}
      </nav>
      <div ref={detail} className="lands"><Detail key={selected.run_id} run={selected} /></div>
    </div>
  </Page>;
}

function Detail({ run }: { run: RunListItem }) {
  const client = useQueryClient();
  const id = run.run_id;
  const building = run.status === 'building';
  const q = useQuery({ queryKey: ['run-dataset', id], queryFn: () => api.getDatasetSummary(id), enabled: !building, retry: false });
  const spec = useQuery({ queryKey: ['run-spec', id], queryFn: () => api.getRunSpec(id), staleTime: Infinity });
  // Only for the topics' names; the report shows their ids without it.
  const full = useQuery({ queryKey: ['run', id], queryFn: () => api.getRun(id), enabled: !!q.data, staleTime: 60_000, retry: false });
  const build = useBuild(id, () => { void client.invalidateQueries({ queryKey: ['runs'] }); });
  const missing = q.error instanceof ApiError && q.error.status === 404;
  const topics = new Map([...(full.data?.plan?.aspects ?? []), ...(full.data?.plan?.synthesis_aspects ?? [])].map(a => [a.aspect_id, a.topic]));
  const a = q.data && attrition(q.data);
  const pages = run.metrics?.pages_scraped ?? 0;

  return <div className="detail">
    <div className="head"><h2 className="detail__title">{run.job_id}</h2><LinkButton to={`/runs/${id}`}>Open its run</LinkButton></div>
    {building ? <>
      <p className="lead">It is in the shed. The report opens here when it finishes.</p>
      <div className="btns"><LinkButton kind="go" to={`/runs/${id}`}>Watch the build</LinkButton></div>
      <RunLimits run={run} spec={spec} />
    </> : q.isPending ? <Loading label="Loading the dataset" /> : q.data && a ? <>
      <p className="lead">{a.shipped == null ? <b>It arrived.</b> : a.shipped === 0 ? <b>It arrived empty.</b> : <b>{plural(a.shipped, 'record')} arrived.</b>} {arrivedLead(a)}</p>
      <LossesRow a={a} />
      <DatasetReport runId={id} status={run.status} summary={q.data} build={build} gathering={run.metrics} topics={topics} />
    </> : missing ? <>
      <p className="lead">{pages ? `${plural(pages, 'page')} ${pages === 1 ? 'is' : 'are'} gathered.` : 'Everything is gathered.'} Building writes and checks the records, and costs the most.</p>
      {build.isError && <Problem title="The build didn’t start" error={build.error} />}
      <div className="btns"><Button kind="go" disabled={build.isPending} onClick={() => build.mutate()}>{build.isPending ? 'Starting…' : 'Build the dataset'}</Button></div>
      <RunLimits run={run} spec={spec} />
    </> : <Problem title="Couldn’t load the report" error={q.error} retry={() => void q.refetch()} />}
  </div>;
}
