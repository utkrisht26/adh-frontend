import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ExternalLink } from 'lucide-react';
import { api, type PlanSourceOut, type RunOut } from '../../lib/api';
import { groupSources, originOf, sourceFlags, sourceName } from '../../lib/runs';
import { formatDay, formatScore, plural } from '../../lib/format';
import { STACKED, still, useWindow } from '../../lib/window';
import { Page, type Crumb } from '../../app/Page';
import { Yard } from '../../scene/Art';
import { wagonCrate } from '../../scene/crates';
import { YARD_ROOM, emptyWagons } from '../../scene/scenes';
import { Bars } from '../../components/line';
import { Button, Facts, LinkButton, Problem, SendBar, Switch } from '../../components/ui';
import { Score } from './SourcePlan';

/** How long the train takes to drive off once it is sent. */
const LEAVING_MS = 1900;
const isUrl = (s: string) => /^https?:\/\//.test(s);
const flip = (set: Set<string>, id: string, on = !set.has(id)) => { const next = new Set(set); if (on) next.add(id); else next.delete(id); return next; };

interface Props {
  run: RunOut;
  refetch: () => void;
  /** Called when the train starts to drive off, so the page behind it holds still. */
  onLeaving?: () => void;
  target?: unknown;
  page?: { crumbs: Crumb[]; meta: ReactNode };
  tabs?: ReactNode;
  problems?: ReactNode;
  /** Another view of the run. The choice stays as it is while someone reads it. */
  children?: ReactNode;
}

/** The held train: every source is a wagon. Leave it on the train or send it to the siding, then send the train. */
export function ApprovalGate({ run, refetch, onLeaving, target, page, tabs, problems, children }: Props) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const plan = run.plan;
  const written = plan?.synthesis_aspects ?? [];
  const groups = useMemo(() => groupSources(plan), [plan]);
  const ordered = useMemo(() => groups.flatMap(g => g.sources), [groups]);
  const wagons = useMemo(() => ordered.map(s => ({ id: s.source_id, name: sourceName(s), records: s.estimated_yield })), [ordered]);
  const [taken, setTaken] = useState<Set<string>>(() => new Set(ordered.map(s => s.source_id)));
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [at, setAt] = useState<string | null>(ordered[0]?.source_id ?? null);
  const [hover, setHover] = useState<string | null>(null);
  const [synthesis, setSynthesis] = useState(true);
  const [reason, setReason] = useState('');
  const [leaving, setLeaving] = useState(false);
  const stacked = useWindow(STACKED);
  const rows = useRef<Record<string, HTMLTableRowElement | null>>({});
  const desk = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const approve = useMutation({
    mutationFn: () => api.approveRun(run.run_id, { approved_source_ids: [...taken], approve_synthesis: written.length ? synthesis : true, reason }),
    onSuccess: () => {
      client.setQueryData(['run-sent', run.run_id], [...taken]);
      void client.invalidateQueries({ queryKey: ['runs'] });
      if (still()) return refetch();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      onLeaving?.(); setLeaving(true);
      timer.current = setTimeout(refetch, LEAVING_MS);
    },
  });
  const cancel = useMutation({
    mutationFn: (_then: 'stay' | 'edit') => api.cancelRun(run.run_id),
    onSuccess: (_, then) => { void client.invalidateQueries({ queryKey: ['runs'] }); if (then === 'edit') { void client.invalidateQueries({ queryKey: ['run', run.run_id] }); navigate(`/runs/${run.run_id}/edit`); } else refetch(); },
  });

  const reviewing = !children;
  useEffect(() => {
    if (!reviewing) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || t?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(t?.tagName ?? '')) return;
      if (t instanceof Node && t !== document.body && !desk.current?.contains(t)) return;
      if (!ordered.length) return;
      const i = ordered.findIndex(s => s.source_id === at);
      const move = (n: number) => { const id = ordered[(n + ordered.length) % ordered.length].source_id; setAt(id); rows.current[id]?.focus(); rows.current[id]?.scrollIntoView?.({ block: 'nearest' }); };
      if (e.key === 'j') { e.preventDefault(); move(i + 1); }
      else if (e.key === 'k') { e.preventDefault(); move(i <= 0 ? ordered.length - 1 : i - 1); }
      else if (at && e.key === 'a') { e.preventDefault(); setTaken(s => flip(s, at, true)); }
      else if (at && e.key === 'x') { e.preventDefault(); setTaken(s => flip(s, at, false)); }
      else if (at && e.key === ' ') { e.preventDefault(); setTaken(s => flip(s, at)); }
      else if (at && e.key === 'Enter') { e.preventDefault(); setOpen(s => flip(s, at)); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ordered, at, reviewing]);

  const busy = approve.isPending || leaving || cancel.isPending;
  const cancelProblem = cancel.isError && <Problem title="Couldn’t cancel the run" error={cancel.error} />;

  if (!ordered.length && !written.length) return <Page {...page} full={reviewing} art={emptyWagons} height={420} title="Every wagon is empty"
    lead="The search found nothing worth taking. Describe the topic more broadly, allow more licenses, or add links you already trust."
    actions={<><Button kind="go" disabled={busy} onClick={() => cancel.mutate('edit')}>Cancel it and edit the plan</Button><Button kind="sky" disabled={busy} onClick={() => cancel.mutate('stay')}>{cancel.isPending ? 'Cancelling…' : 'Cancel this run'}</Button><LinkButton kind="sky" to="?view=activity">See what it searched</LinkButton></>}
    extra={reviewing && <>{cancelProblem}{!!plan?.notes?.length && <ul className="hero__notes">{plan.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}</>}>
    <div className="wrap stack">{tabs}{problems}{cancelProblem}{children}</div>
  </Page>;

  const chosen = ordered.filter(s => taken.has(s.source_id));
  const likely = chosen.reduce((n, s) => n + (s.estimated_yield || 0), 0);
  const check = chosen.filter(s => !s.license_ok).length;
  const writes = written.length > 0 && synthesis;
  const nothing = !chosen.length && !writes;
  const goal = (target && typeof target === 'object' ? target : {}) as { records?: number | null; tokens?: number | null };
  const records = typeof goal.records === 'number' ? goal.records : null;
  const short = records != null ? records - likely : 0;
  const verdict = nothing ? 'Nothing chosen yet.' : records == null ? (typeof goal.tokens === 'number' ? `Your target is ${goal.tokens.toLocaleString()} tokens. This estimate is in records.` : `${chosen.length} of ${plural(ordered.length, 'source')} chosen.`)
    : short > 0 ? `${short.toLocaleString()} short of your target of ${records.toLocaleString()}.` : `Enough for your target of ${records.toLocaleString()}.`;
  const crate = wagonCrate(wagons);
  const send = approve.isPending || leaving ? 'Sending the train…' : chosen.length ? `Send the train with ${plural(chosen.length, 'source')}` : writes ? 'Send it with model-written records only' : 'Choose a source first';

  return <Page {...page} className={reviewing ? 'has-send' : ''} room={YARD_ROOM} height={470} title={ordered.length ? 'Which wagons should go?' : 'No outside sources to choose from'}
    lead={leaving ? 'The signal is green. Your train is on its way.' : ordered.length ? `One crate is ${plural(crate, 'record')}. Switch a source off and its wagon rolls to the siding.` : 'The model can write all of these records itself, if you let it.'}
    art={<Yard wagons={wagons} taken={taken} hover={hover ?? null} onHover={setHover} light={leaving ? 'green' : 'red'} leaving={leaving} />}>
    <div className="wrap stack">{tabs}{problems}{cancelProblem}
      {children ?? <div className="desk" ref={desk}>
        <div>
          <table className="table pick">
            <thead><tr><th scope="col"><span className="sr-only">Take it</span></th><th scope="col">Source</th><th scope="col">License</th><th scope="col">Published</th><th scope="col">On topic</th><th scope="col" className="r">Records</th><th scope="col"><span className="sr-only">Details</span></th></tr></thead>
            {groups.map(({ aspect, sources }) => {
              const all = sources.every(s => taken.has(s.source_id));
              return <tbody key={aspect.aspect_id}>
                <tr className="topic"><th colSpan={5} scope="colgroup"><b>{aspect.topic}</b>{aspect.rationale && <span>{aspect.rationale}</span>}{!!aspect.keywords?.length && <small>Searched for {aspect.keywords.join(', ')}</small>}</th>
                  <td colSpan={2} className="end"><button type="button" className="link" aria-label={`${all ? 'Leave' : 'Take'} all of ${aspect.topic}`} onClick={() => setTaken(t => { const n = new Set(t); sources.forEach(s => (all ? n.delete(s.source_id) : n.add(s.source_id))); return n; })}>{all ? 'Leave all' : 'Take all'}</button></td></tr>
                {sources.map(s => <SourceRow key={s.source_id} source={s} on={taken.has(s.source_id)} open={open.has(s.source_id)} at={at === s.source_id} lit={hover === s.source_id}
                  rowRef={el => { rows.current[s.source_id] = el; }} onHover={setHover} onAt={() => setAt(s.source_id)}
                  onTake={() => setTaken(t => flip(t, s.source_id))} onOpen={() => setOpen(o => flip(o, s.source_id))} />)}
              </tbody>;
            })}
            {written.length > 0 && <tbody>
              <tr className="topic"><th colSpan={7} scope="colgroup"><b>Written by the model</b><span>For what the sources rarely cover.</span></th></tr>
              <tr className={synthesis ? 'source' : 'source source--off'} onClick={e => { if (!(e.target as HTMLElement).closest('button')) setSynthesis(!synthesis); }}>
                <td><Switch checked={synthesis} onChange={setSynthesis} label="Take model-written records" /></td>
                <td><b>{written.map(a => a.topic).join(', ')}</b><small>Written by the generator models in your job spec</small></td>
                <td /><td /><td /><td className="r dim">Not counted</td><td />
              </tr>
            </tbody>}
          </table>
          <div className="cols2 under"><SearchNotes notes={plan?.notes} />
            {ordered.length > 0 && <section className="keys-help"><h2>Quicker with the keyboard</h2><p className="keys"><kbd>J</kbd><kbd>K</kbd> move <kbd>Space</kbd> take or leave <kbd>A</kbd> take <kbd>X</kbd> leave <kbd>Enter</kbd> details</p></section>}
          </div>
        </div>

        <aside className="ticket" aria-label="This train">
          <h2>This train</h2>
          <p className="ticket__total"><b>{likely.toLocaleString()}</b> records likely</p>
          {records != null && <div className="goal" aria-hidden="true"><i style={{ width: `${Math.min(100, (likely / Math.max(1, records)) * 50)}%` }} /><span>Target {records.toLocaleString()}</span></div>}
          <p className="hint" aria-live="polite">{verdict}{short > 0 && writes && ' Model-written records can fill some of the gap.'}</p>
          {check > 0 && <p className="ticket__warn">{plural(check, 'source')} on this train {check === 1 ? 'needs its' : 'need their'} license checked.</p>}
          <div className="field"><label htmlFor="approval-reason">Note for later</label><textarea id="approval-reason" rows={2} placeholder="Why you chose these" value={reason} onChange={e => setReason(e.target.value)} /></div>
          {approve.isError && <Problem title="The train didn’t leave" error={approve.error} />}
          {!stacked && <Button kind="go" big disabled={busy || nothing} onClick={() => approve.mutate()}>{send}</Button>}
          <Button kind="red" disabled={busy} onClick={() => cancel.mutate('stay')}>{cancel.isPending ? 'Cancelling…' : 'Cancel this run'}</Button>
          <p className="hint">Gathering isn’t priced ahead. Your limits still apply.</p>
        </aside>
      </div>}
    </div>
    {stacked && reviewing && <SendBar bad={approve.isError} total={approve.isError ? 'The train didn’t leave' : likely.toLocaleString()} note={approve.isError ? (approve.error as Error).message : `records likely. ${verdict}`}>
      <Button kind="go" disabled={busy || nothing} onClick={() => approve.mutate()}>{send}</Button>
    </SendBar>}
  </Page>;
}

function SearchNotes({ notes }: { notes?: string[] | null }) {
  if (!notes?.length) return null;
  return <section><h2>Notes from the search</h2><ul className="bullets">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul></section>;
}

function SourceRow({ source: s, on, open, at, lit, rowRef, onHover, onAt, onTake, onOpen }: { source: PlanSourceOut; on: boolean; open: boolean; at: boolean; lit: boolean; rowRef: (el: HTMLTableRowElement | null) => void; onHover: (id: string | null) => void; onAt: () => void; onTake: () => void; onOpen: () => void }) {
  const name = sourceName(s);
  return <Fragment>
    <tr ref={rowRef} tabIndex={0} aria-label={name} className={`source${on ? '' : ' source--off'}${at ? ' source--at' : ''}${lit ? ' source--lit' : ''}`}
      onFocus={onAt} onMouseEnter={() => onHover(s.source_id)} onMouseLeave={() => onHover(null)} onClick={e => { onAt(); if (!(e.target as HTMLElement).closest('button')) onOpen(); }}>
      <td><Switch checked={on} onChange={onTake} label={`Take ${name}`} /></td>
      <td><b className="break">{name}</b><small className="break">{originOf(s)}</small>{sourceFlags(s).map(f => <em key={f}>{f}</em>)}</td>
      <td>{s.license || 'Unknown'}</td>
      <td>{s.published ? formatDay(s.published) : 'Not given'}</td>
      <td><Score value={s.score} label="on topic" /></td>
      <td className="r"><b>{s.estimated_yield.toLocaleString()}</b></td>
      <td className="end"><button type="button" className="twist" aria-expanded={open} aria-label={`Details of ${name}`} onClick={onOpen}><ChevronDown size={20} /></button></td>
    </tr>
    {open && <tr className="steps"><td /><td colSpan={6}><div className="more">
      <blockquote>{s.snippet ? `“${s.snippet}”` : 'No sample text was kept for this source.'}</blockquote>
      <Bars rows={([['On topic', s.score], ['Fits your records', s.shape_match], ['Quality', s.quality]] as const).map(([label, v]) => ({ id: label, label, value: v ?? 0, of: 1, shown: formatScore(v) }))} />
      <Facts rows={[
        ['Found by', s.discovered_via || 'Not recorded'], ['License', s.license || 'Unknown'], ['Published', s.published ? formatDay(s.published) : 'Not given'], !!s.notes && ['Notes', s.notes],
        ['Address', isUrl(s.locator) ? <a key="a" href={s.locator} target="_blank" rel="noreferrer noopener" className="ext break">{s.locator}<ExternalLink size={14} aria-hidden="true" /></a> : <span key="a" className="break">{s.locator}</span>],
      ]} />
    </div></td></tr>}
  </Fragment>;
}
