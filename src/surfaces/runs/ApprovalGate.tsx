import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ChevronDown, ExternalLink, Keyboard } from 'lucide-react';
import { api, type PlanSourceOut, type RunOut } from '../../lib/api';
import { groupSources } from '../../lib/runs';
import { middleTruncate } from '../../lib/format';
import { Button, CountUp, Empty, ErrorState, Kbd, Meter, Switch } from '../../components/ui';

const isUrl = (s: string) => /^https?:\/\//.test(s);

export function ApprovalGate({ run, refetch, target }: { run: RunOut; refetch: () => void; target?: unknown }) {
  const plan = run.plan;
  const sources = plan?.sources ?? [];
  const synthesis = plan?.synthesis_aspects ?? [];
  const groups = useMemo(() => groupSources(plan), [plan]);
  const ordered = useMemo(() => groups.flatMap(g => g.sources), [groups]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(sources.map(s => s.source_id)));
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [focused, setFocused] = useState<string | null>(ordered[0]?.source_id ?? null);
  const [approveSynthesis, setApproveSynthesis] = useState(true);
  const [reason, setReason] = useState('');
  const rows = useRef<Record<string, HTMLDivElement | null>>({});
  const root = useRef<HTMLDivElement>(null);

  const approve = useMutation({
    mutationFn: () => api.approveRun(run.run_id, { approved_source_ids: [...selected], approve_synthesis: synthesis.length ? approveSynthesis : true, reason }),
    onSuccess: refetch,
  });
  const cancel = useMutation({ mutationFn: () => api.cancelRun(run.run_id), onSuccess: refetch });

  const toggle = (set: Set<string>, id: string, on?: boolean) => { const next = new Set(set); if (on ?? !next.has(id)) next.add(id); else next.delete(id); return next; };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || t?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(t?.tagName ?? '')) return;
      if (t instanceof Node && t !== document.body && !root.current?.contains(t)) return;
      if (!ordered.length) return;
      const i = ordered.findIndex(s => s.source_id === focused);
      const move = (n: number) => { const id = ordered[(n + ordered.length) % ordered.length].source_id; setFocused(id); rows.current[id]?.focus(); rows.current[id]?.scrollIntoView({ block: 'nearest' }); };
      if (e.key === 'j') { e.preventDefault(); move(i + 1); }
      else if (e.key === 'k') { e.preventDefault(); move(i <= 0 ? ordered.length - 1 : i - 1); }
      else if (focused && e.key === 'a') { e.preventDefault(); setSelected(s => toggle(s, focused, true)); }
      else if (focused && e.key === 'x') { e.preventDefault(); setSelected(s => toggle(s, focused, false)); }
      else if (focused && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (e.key === ' ') setSelected(s => toggle(s, focused)); else setExpanded(s => toggle(s, focused)); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ordered, focused]);

  const chosen = sources.filter(s => selected.has(s.source_id));
  const yieldTotal = chosen.reduce((n, s) => n + (s.estimated_yield || 0), 0);
  const licenseIssues = chosen.filter(s => !s.license_ok).length;
  const nothing = chosen.length === 0 && !(synthesis.length && approveSynthesis);
  const t = (target && typeof target === 'object' ? target : {}) as { records?: number | null; tokens?: number | null };
  const targetRecords = typeof t.records === 'number' ? t.records : null;
  const short = targetRecords != null ? targetRecords - yieldTotal : 0;
  const planNotes = plan?.notes ?? [];
  const busy = approve.isPending || cancel.isPending;

  if (!sources.length && !synthesis.length) return <div className="stack">
    {cancel.isError && <ErrorState title="Couldn’t cancel the run" error={cancel.error} />}
    <Empty title="Discovery found nothing to approve" action={<Button variant="danger" onClick={() => cancel.mutate()} disabled={busy}>Cancel run</Button>}>Edit the spec to widen the search, then run it again.</Empty>
  </div>;

  return <div className="gate" ref={root}>
    <div className="gate__list">
      <div className="gate__head">
        <p className="gate__count">{sources.length} {sources.length === 1 ? 'source' : 'sources'} across {groups.length} {groups.length === 1 ? 'topic' : 'topics'}. Skip any you don’t want gathered.</p>
        <details className="gate__help">
          <summary aria-label="Keyboard shortcuts" title="Keyboard shortcuts"><Keyboard size={16} /></summary>
          <dl className="gate__keys">
            <dt><Kbd>J</Kbd><Kbd>K</Kbd></dt><dd>Move between sources</dd>
            <dt><Kbd>space</Kbd></dt><dd>Include or skip</dd>
            <dt><Kbd>A</Kbd><Kbd>X</Kbd></dt><dd>Include, skip</dd>
            <dt><Kbd>enter</Kbd></dt><dd>Show details</dd>
          </dl>
        </details>
      </div>
      {planNotes.length > 0 && <section className="gate__notes" aria-label="Notes from discovery">
        <h3 className="gate__notes-title">Notes from discovery</h3>
        <ul>{planNotes.map((n, i) => <li key={i}>{n}</li>)}</ul>
      </section>}
      {groups.map(({ aspect, sources: list }) => {
        const on = list.filter(s => selected.has(s.source_id)).length;
        return <section key={aspect.aspect_id} className="aspect-group card" aria-label={aspect.topic}>
          <header className="aspect-group__head">
            <div className="aspect-group__titles">
              <h3 className="aspect-group__title">{aspect.topic}</h3>
              {aspect.rationale && <p className="muted aspect-group__why">{aspect.rationale}</p>}
              {!!aspect.keywords?.length && <div className="aspect-group__keys">{aspect.keywords.map(k => <span key={k} className="keyword">{k}</span>)}</div>}
            </div>
            <div className="aspect-group__count">
              <span className="num faint">{on} of {list.length}</span>
              <Button size="s" onClick={() => setSelected(s => { const n = new Set(s); const all = on === list.length; list.forEach(x => (all ? n.delete(x.source_id) : n.add(x.source_id))); return n; })}>{on === list.length ? 'Skip all' : 'Include all'}</Button>
            </div>
          </header>
          {list.map(s => <SourceRow key={s.source_id} source={s} on={selected.has(s.source_id)} open={expanded.has(s.source_id)} focused={focused === s.source_id}
            rowRef={el => { rows.current[s.source_id] = el; }}
            onFocus={() => setFocused(s.source_id)}
            onToggle={() => setSelected(x => toggle(x, s.source_id))}
            onExpand={() => setExpanded(x => toggle(x, s.source_id))} />)}
        </section>;
      })}
    </div>

    <aside className="decision card" aria-label="Approval decision">
      <h2 className="sr-only">Your decision</h2>
      <p className="decision__label">Estimated records</p>
      <p className="big-number big-number--m decision__number"><CountUp value={yieldTotal} /></p>
      {targetRecords != null ? <p className={short > 0 ? 'decision__target decision__target--short' : 'decision__target'}>
        {short > 0
          ? <>About <strong className="num">{short.toLocaleString()}</strong> short of your target of {targetRecords.toLocaleString()}{synthesis.length > 0 && approveSynthesis ? '. Synthesis can make up some of the gap.' : '.'}</>
          : <>Covers your target of <strong className="num">{targetRecords.toLocaleString()}</strong> records.</>}
      </p> : typeof t.tokens === 'number' ? <p className="decision__target">Your target is {t.tokens.toLocaleString()} tokens; estimates here are in records.</p> : null}
      <div className="decision__bar" aria-hidden="true">
        {chosen.map(s => <span key={s.source_id} style={{ flexGrow: Math.max(1, s.estimated_yield) }} />)}
        {synthesis.length > 0 && approveSynthesis && <span className="decision__bar-synth" title="Synthesis, not estimated" />}
      </div>
      <p className="decision__summary"><strong>{chosen.length} of {sources.length}</strong> sources{synthesis.length > 0 && approveSynthesis && <>, plus <strong className="human-text">synthesis</strong> for {synthesis.length} {synthesis.length === 1 ? 'aspect' : 'aspects'}</>}</p>
      {licenseIssues > 0 && <p className="decision__warn">{licenseIssues} included {licenseIssues === 1 ? 'source fails' : 'sources fail'} the license check.</p>}
      {synthesis.length > 0 && <div className="decision__synth">
        <Switch tone="human" checked={approveSynthesis} onChange={setApproveSynthesis} title={`Generate synthetic records for ${synthesis.length} ${synthesis.length === 1 ? 'aspect' : 'aspects'}`} description="Covers topics the sources can’t, using the generator models in the spec." />
        <ul className="decision__synth-list">{synthesis.map(a => <li key={a.aspect_id}>{a.topic}</li>)}</ul>
      </div>}
      <div className="field">
        <label className="field__label" htmlFor="approval-reason">Note for the record</label>
        <textarea id="approval-reason" className="input" rows={3} placeholder="Optional. Saved with the approval." value={reason} onChange={e => setReason(e.target.value)} />
      </div>
      {approve.isError && <ErrorState title="Approval didn’t go through" error={approve.error} />}
      {cancel.isError && <ErrorState title="Couldn’t cancel the run" error={cancel.error} />}
      <Button variant="primary" size="l" className="decision__go" disabled={busy || nothing} onClick={() => approve.mutate()}>
        {approve.isPending ? 'Approving…' : chosen.length === 0 ? 'Approve synthesis only' : `Approve ${chosen.length} ${chosen.length === 1 ? 'source' : 'sources'}`}
      </Button>
      <Button variant="ghost" className="decision__cancel" disabled={busy} onClick={() => cancel.mutate()}>{cancel.isPending ? 'Cancelling…' : 'Cancel this run'}</Button>
      <p className="faint decision__fine">Gathering cost isn’t estimated. The spec’s token and cost ceilings still apply.</p>
    </aside>
  </div>;
}

function SourceRow({ source: s, on, open, focused, rowRef, onFocus, onToggle, onExpand }: { source: PlanSourceOut; on: boolean; open: boolean; focused: boolean; rowRef: (el: HTMLDivElement | null) => void; onFocus: () => void; onToggle: () => void; onExpand: () => void }) {
  const name = s.title || s.locator;
  return <div className={`source${on ? '' : ' source--off'}${focused ? ' source--focus' : ''}${open ? ' source--open' : ''}`}>
    <div className="source__row" ref={rowRef} tabIndex={0} onFocus={onFocus} onClick={onToggle} role="group" aria-label={name}>
      <span onClick={e => e.stopPropagation()} className="source__check"><input type="checkbox" checked={on} onChange={onToggle} aria-label={`Include ${name}`} /></span>
      <span className="source__id">
        <span className="source__title">{name}</span>
        <span className="source__loc"><span className="tag">{s.channel}</span><span className="data" title={s.locator}>{middleTruncate(s.locator, 64)}</span></span>
        {/* Only problems get a flag; a clean license and a recent date are the expected case. */}
        {(!s.license_ok || !s.freshness_ok) && <span className="source__checks">
          {!s.license_ok && <span className="flag flag--bad" title={s.license ? `License: ${s.license}` : 'License unknown'}>{s.license ? `${s.license}, check the license` : 'License unknown'}</span>}
          {!s.freshness_ok && <span className="flag flag--warn" title={s.published ? `Published ${s.published}` : undefined}>{s.published ? `Old, from ${s.published.slice(0, 4)}` : 'May be out of date'}</span>}
        </span>}
      </span>
      <span className="source__meters">
        <Meter value={s.score} label="relevance" />
      </span>
      <span className="r num source__yield">{s.estimated_yield.toLocaleString()}</span>
      <button type="button" className="source__more" aria-expanded={open} aria-label={`Details for ${name}`} onClick={e => { e.stopPropagation(); onExpand(); }}><ChevronDown size={16} /></button>
    </div>
    {open && <div className="source__detail">
      <blockquote className="source__snippet">{s.snippet || 'No snippet was captured for this source.'}</blockquote>
      <div className="source__scores">
        <Meter value={s.score} label="relevance" />
        <Meter value={s.shape_match} label="fits the record shape" />
        <Meter value={s.quality} label="quality" />
      </div>
      <dl className="kv">
        <dt>Found via</dt><dd>{s.discovered_via || '—'}</dd>
        <dt>License</dt><dd>{s.license || 'unknown'}</dd>
        {s.published && <><dt>Published</dt><dd>{s.published}</dd></>}
        {s.notes && <><dt>Notes</dt><dd>{s.notes}</dd></>}
        <dt>Locator</dt><dd className="data">{isUrl(s.locator) ? <a href={s.locator} target="_blank" rel="noreferrer noopener" className="ext">{s.locator}<ExternalLink size={12} /></a> : s.locator}</dd>
      </dl>
    </div>}
  </div>;
}
