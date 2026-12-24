import { useMemo, useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { RotateCw } from 'lucide-react';
import { api, type RunListItem, type RunOut } from '../../lib/api';
import { listStages, runStages } from '../../lib/pipeline';
import { addSpend, formatCompact, formatCost, formatDate, formatNumber, formatRelative, formatSpan, plural, capitalize, secondsSince } from '../../lib/format';
import { describeOutcome } from '../../lib/outcome';
import { FailedPage, Page } from '../../app/Page';
import { LaneTrack } from '../../scene/Art';
import { cratesFor } from '../../scene/crates';
import { emptyPlatform, night } from '../../scene/scenes';
import { Flap, StageBoards, StageDots } from '../../components/line';
import { Button, Find, IconButton, LinkButton, Problem, Segmented } from '../../components/ui';

const PAGE_SIZE = 25;
type Filter = 'all' | 'succeeded' | 'stopped';
const MOVING = ['discovering', 'acquiring', 'building'];
const STAGE_AT: Record<string, number> = { discovering: 0, awaiting_approval: 1, acquiring: 2, building: 3 };
/** The board holds finished runs only; live and waiting runs are on the map above it. */
const FILTERS: Record<Filter, (r: RunListItem) => boolean> = {
  all: r => r.status === 'succeeded' || r.status === 'failed' || r.status === 'cancelled',
  succeeded: r => r.status === 'succeeded',
  stopped: r => r.status === 'failed' || r.status === 'cancelled',
};

export function RunsHome() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ['runs'], queryFn: api.listRuns, refetchInterval: 5000 });
  const restart = useMutation({
    mutationFn: (runId: string) => api.restartRun(runId),
    onSuccess: fresh => { void client.invalidateQueries({ queryKey: ['runs'] }); navigate(`/runs/${fresh.run_id}`); },
  });
  const runs = useMemo(() => [...(query.data ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)), [query.data]);
  // Held runs first, the one that has waited longest on top.
  const held = runs.filter(r => r.status === 'awaiting_approval').sort((a, b) => a.updated_at.localeCompare(b.updated_at));
  const moving = runs.filter(r => MOVING.includes(r.status));
  // The list has no source counts, so the held runs' plans are read on their own. Few runs ever wait at once.
  const plans = useQueries({ queries: held.slice(0, 8).map(r => ({ queryKey: ['run', r.run_id], queryFn: () => api.getRun(r.run_id), staleTime: 60_000 })) });

  if (query.isPending) return <Waiting />;
  if (!query.data) return <FailedPage title="Couldn’t load your runs" gone="Couldn’t load your runs" error={query.error} retry={() => void query.refetch()} back={{ to: '', label: '' }} repeats />;
  if (!runs.length) return <FirstRun />;

  const [title, lead] = headline(held, moving);
  const active = held.length + moving.length > 0;
  return <Page art={night} height={300} sky="bare" className="runs" title={title} lead={lead}
    actions={!active && <LinkButton kind="go" to="/runs/new">Plan a train</LinkButton>}>
    {active && <StageBoards />}
    {active && <section className="map wrap" aria-label="Runs on the line">
      <Strips />
      {held.map((run, i) => <HeldLane key={run.run_id} run={run} plan={plans[i]?.data?.plan} />)}
      {moving.map(run => <Lane key={run.run_id} run={run} note={movingNote(run)}><LinkButton to={`/runs/${run.run_id}`} tabIndex={-1} aria-hidden="true">Open</LinkButton></Lane>)}
    </section>}
    {(query.isError || restart.isError) && <div className="wrap">
      {query.isError && <Problem title="Couldn’t refresh your runs" error={query.error} retry={() => void query.refetch()} />}
      {restart.isError && <Problem title="Couldn’t start a new run" error={restart.error} />}
    </div>}
    <History runs={runs} busy={query.isFetching} refresh={() => void query.refetch()} restarting={restart.isPending ? restart.variables : null} onRestart={id => restart.mutate(id)} />
  </Page>;
}

function headline(held: RunListItem[], moving: RunListItem[]): [string, string] {
  const n = moving.length;
  if (held.length > 1) return [`${held.length} trains are held at the signal`, `Start with ${held[0].job_id}, it came first.`];
  if (held.length === 1) return ['One train is held at the signal', n === 0 ? 'Choose which of its sources to take.' : n === 1 ? 'One more is moving, and it doesn’t need you.' : `${n} more are moving, and they don’t need you.`];
  if (n) return ['Every signal is green', n === 1 ? 'One train is moving, and nothing needs you.' : `${n} trains are moving, and nothing needs you.`];
  return ['The line is clear', 'No train is on its way right now.'];
}

function spendSoFar(run: RunListItem) {
  const s = addSpend(run.metrics, run.build_metrics);
  if (!s.tokens) return '';
  return s.cost != null ? `, ${formatCost(s.cost)} so far` : `, ${formatCompact(s.tokens)} tokens so far`;
}
function movingNote(run: RunListItem) {
  if (run.status === 'discovering') return `Looking for sources, ${formatSpan(secondsSince(run.created_at))} in`;
  if (run.status === 'building') return `Writing records${spendSoFar(run)}`;
  return `${plural(run.metrics?.pages_scraped ?? 0, 'page')}${spendSoFar(run)}`;
}

const Strips = () => <div className="lanes strips" aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <i key={i} />)}</div>;

function Lane({ run, note, held, loads, children }: { run: RunListItem; note: string; held?: boolean; loads?: number[]; children: React.ReactNode }) {
  return <div className={held ? 'lane lane--held' : 'lane'}>
    <LaneTrack stage={STAGE_AT[run.status] ?? 0} held={held} loads={loads} />
    <div className="lane__who"><Link to={`/runs/${run.run_id}`} title={run.job_id}>{run.job_id}</Link><small>{note}</small></div>
    {children}
    <StageDots stages={runStages(run.status)} />
  </div>;
}

function HeldLane({ run, plan }: { run: RunListItem; plan?: RunOut['plan'] }) {
  const waited = `waiting ${formatSpan(secondsSince(run.updated_at))}`;
  const found = plan?.sources;
  const note = found ? `${found.length ? plural(found.length, 'source') : 'No sources'} found, ${waited}` : capitalize(waited);
  return <Lane run={run} held note={note} loads={found?.map(s => cratesFor(s.estimated_yield, 100))}>
    <LinkButton kind="go" to={`/runs/${run.run_id}`} aria-label={`Check the wagons of ${run.job_id}`}>Check its wagons</LinkButton>
  </Lane>;
}

type Word = { word: string; tone?: 'bad' | 'wait' };
/** One word for how a finished run ended. */
function outcomeWord(run: RunListItem): Word {
  if (run.status === 'cancelled') return { word: 'Cancelled', tone: 'bad' };
  if (run.status === 'failed') return { word: run.exit_reason?.startsWith('max_') ? 'Stopped' : 'Failed', tone: 'bad' };
  if (run.records === 0 || (run.records == null && run.exit_reason === 'no_sources')) return { word: 'Empty', tone: 'bad' };
  if (run.records === null) return { word: 'Ready', tone: 'wait' };
  return { word: 'Arrived' };
}

function History({ runs, busy, refresh, restarting, onRestart }: { runs: RunListItem[]; busy: boolean; refresh: () => void; restarting: string | null | undefined; onRestart: (id: string) => void }) {
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(0);
  const search = params.get('q') ?? '';
  const filter = (params.get('show') as Filter) in FILTERS ? (params.get('show') as Filter) : 'all';
  const total = runs.filter(FILTERS.all).length;
  const found = runs.filter(r => FILTERS[filter](r) && `${r.job_id} ${r.run_id} ${outcomeWord(r).word} ${describeOutcome(r.exit_reason, r.error)?.short ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const visible = found.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  function set(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value && value !== 'all') next.set(key, value); else next.delete(key);
    setParams(next, { replace: true }); setPage(0);
  }
  const shown = pages > 1 ? `${current * PAGE_SIZE + 1} to ${Math.min((current + 1) * PAGE_SIZE, found.length)} of ${plural(found.length, 'finished run')}`
    : found.length === total ? (total === 1 ? 'One finished run' : `All ${total} finished runs`) : `${found.length} of ${total} finished runs`;

  return <section className="wrap" aria-labelledby="history"><div className="depart">
    <div className="bar">
      <h2 id="history">Arrived or stopped</h2>
      <Segmented<Filter> label="Show" value={filter} onChange={v => set('show', v)} items={[{ value: 'all', label: 'All' }, { value: 'succeeded', label: 'Arrived' }, { value: 'stopped', label: 'Stopped' }]} />
      <Find label="Find a run" value={search} onChange={v => set('q', v)} />
      <IconButton label="Refresh runs" onClick={refresh} disabled={busy}><RotateCw size={18} className={busy ? 'spin' : ''} /></IconButton>
    </div>
    {!visible.length ? <p className="depart__none">{total ? 'No run matches. Clear the search or pick All.' : 'No run has finished yet. They land here when they arrive, stop or are cancelled.'}</p>
      : <div className="scroll-x"><table className="table board">
        <thead><tr><th scope="col">Run</th><th scope="col">How far it got</th><th scope="col">Outcome</th><th scope="col">Records</th><th scope="col">Spend</th><th scope="col">Finished</th><th scope="col"><span className="sr-only">Next step</span></th></tr></thead>
        <tbody>{visible.map(run => <Row key={run.run_id} run={run} restarting={restarting === run.run_id} disabled={!!restarting} onRestart={() => onRestart(run.run_id)} />)}</tbody>
      </table></div>}
    <div className="depart__foot"><span className="num">{shown}</span><span>
      <Button disabled={current === 0} onClick={() => setPage(current - 1)}>Newer</Button><Button disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Older</Button>
    </span></div>
  </div></section>;
}

function Row({ run, restarting, disabled, onRestart }: { run: RunListItem; restarting: boolean; disabled: boolean; onRestart: () => void }) {
  const navigate = useNavigate();
  const outcome = describeOutcome(run.exit_reason, run.error);
  const { word, tone } = outcomeWord(run);
  const to = `/runs/${run.run_id}`;
  const gathered = run.metrics?.pages_scraped ?? 0;
  const open = (e: React.MouseEvent) => { if (!(e.target as HTMLElement).closest('a,button')) navigate(to); };
  return <tr onClick={open}>
    <td><Link to={to} title={`Run ${run.run_id}`}>{run.job_id}</Link></td>
    <td><StageDots stages={listStages(run)} /></td>
    <td><Flap word={word} tone={tone} />{outcome?.notable && <small title={run.error ?? undefined}>{outcome.short}</small>}</td>
    <td><b className="num">{run.records != null ? formatNumber(run.records) : word === 'Ready' ? 'Not built' : 'None'}</b>
      {gathered > 0 && <small>{word === 'Ready' ? `${plural(gathered, 'page')} ${gathered === 1 ? 'is' : 'are'} in` : run.records != null ? `from ${plural(gathered, 'page')}` : `${plural(gathered, 'page')} kept`}</small>}</td>
    <td className="num"><Spend run={run} /></td>
    <td title={`Started ${formatDate(run.created_at)}, last change ${formatDate(run.updated_at)}`}>{capitalize(formatRelative(run.updated_at))}</td>
    <td className="end">{word === 'Ready' ? <LinkButton kind="go" to={`${to}?view=dataset`}>Build it</LinkButton>
      : word === 'Arrived' ? <LinkButton to={to}>Open report</LinkButton>
      : word === 'Stopped' ? <LinkButton to={`${to}/edit`}>Raise the limit</LinkButton>
      : word === 'Empty' || outcome?.action === 'edit' ? <LinkButton to={`${to}/edit`}>Edit and rerun</LinkButton>
      : <Button disabled={disabled} onClick={onRestart}>{restarting ? 'Starting…' : 'Run again'}</Button>}</td>
  </tr>;
}

/** Total spend across gathering and building. Unreported cost shows the tokens instead of a made-up dollar figure. */
function Spend({ run }: { run: RunListItem }) {
  const s = addSpend(run.metrics, run.build_metrics);
  if (!s.tokens) return <span className="dim">None</span>;
  const parts = [`Gathering: ${formatCompact(run.metrics?.llm_tokens ?? 0)} tokens, ${formatCost(run.metrics?.cost_usd)}`];
  if (run.build_metrics) parts.push(`Building: ${formatCompact(run.build_metrics.llm_tokens)} tokens, ${formatCost(run.build_metrics.cost_usd)}`);
  return <span title={parts.join('\n')}>{formatCost(s.cost)}{s.cost == null && <small className="dim"><br />{formatCompact(s.tokens)} tokens</small>}</span>;
}

function Waiting() {
  return <Page art={night} height={300} sky="bare" title="Checking the line" lead="Asking the server where every train is.">
    <StageBoards />
    <section className="map wrap load" role="status" aria-label="Loading runs"><Strips />{[60, 74, 52].map(w => <div className="lane" key={w}><LaneTrack stage={-1} /><div className="lane__who"><span className="sk" style={{ width: `${w}%` }} /><span className="sk" style={{ width: `${w - 12}%`, height: 11, marginTop: 9 }} /></div></div>)}</section>
    <section className="wrap load" aria-hidden="true"><div className="depart"><div className="bar"><h2>Arrived or stopped</h2></div>
      <table className="table board"><tbody>{[21, 24, 18, 27].map(w => <tr key={w}><td><span className="sk" style={{ width: `${w * 6}px` }} /></td><td><Flap word="       " /></td><td><span className="sk" style={{ width: 90 }} /></td></tr>)}</tbody></table></div></section>
  </Page>;
}

const STEPS = [
  ['Discover', 'It searches the web and public datasets for sources.'],
  ['Approve', 'It stops, and you choose which sources to take.'],
  ['Gather', 'It fetches the pages you chose.'],
  ['Build', 'It writes records, checks each one, and removes duplicates and personal details.'],
  ['Ship', 'You get the files, with a report on what was left out.'],
];
function FirstRun() {
  return <Page art={emptyPlatform} height={470} title="No trains yet" lead="Describe a dataset and send the first one."
    actions={<><LinkButton kind="go" to="/runs/new">Plan the first train</LinkButton><LinkButton kind="sky" to="/crawl/new">Try one site first</LinkButton></>}>
    <section className="wrap"><h2>What happens on the way</h2>
      <ol className="stops stops--tell">{STEPS.map(([name, text]) => <li key={name} className={name === 'Approve' ? 'stop--waiting' : undefined}><i aria-hidden="true" /><b>{name}</b><small>{text}</small></li>)}</ol>
    </section>
  </Page>;
}
