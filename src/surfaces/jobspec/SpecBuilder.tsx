import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import type { JobSpec, JobSpecSaved, SpecBuilderSchema, SpecIssue, SpecValidationResult } from '../../lib/api';
import { formatCompact, formatDollars, formatDuration, plural } from '../../lib/format';
import { limitHit } from '../../lib/outcome';
import { STACKED, bringUp, still, useWindow } from '../../lib/window';
import { FailedPage, LoadingPage, Page, type Crumb } from '../../app/Page';
import { KindWagon } from '../../scene/Art';
import { depot } from '../../scene/scenes';
import { Button, Note, Segmented, SendBar } from '../../components/ui';
import { SpecField } from './SpecField';
import { CHOICES, MEDIA_ONLY, labelFor, sectionsOf, type FieldDef } from './fields';
import { NEEDED, changeAt, fieldId, isBlank, schemaValidator, valueAt } from './schema';
import type { Draft, SchemaNode } from './schema';

interface Props { initialSpec?: JobSpec | JobSpecSaved; sourceRunId?: string; }
const DRAFT_KEY = 'adh_jobspec_draft_v1';
const KINDS: Record<string, [string, string]> = { text: ['Text', 'Questions and answers'], code: ['Code', 'Functions with tests'], image: ['Images', 'With checked captions'], video: ['Video', 'With timed captions'] };
const RUNS: Crumb = { label: 'Runs', to: '/runs' };

const crumbsOf = (sourceRunId?: string, name?: string): Crumb[] => (sourceRunId ? [RUNS, { label: name || 'The run', to: `/runs/${sourceRunId}` }, { label: 'Edit and run again' }] : [RUNS, { label: 'New run' }]);

export function SpecBuilder(props: Props) {
  const query = useQuery({ queryKey: ['spec-builder-schema'], queryFn: api.getSpecBuilder, staleTime: 60_000 });
  const crumbs = crumbsOf(props.sourceRunId, props.initialSpec?.name);
  if (query.isPending) return <LoadingPage crumbs={crumbs} />;
  if (!query.data) return <FailedPage title="Couldn’t load the form" gone="Couldn’t load the form" error={query.error} retry={() => void query.refetch()} crumbs={crumbs} back={props.sourceRunId ? { label: 'Back to the run', to: `/runs/${props.sourceRunId}` } : { label: 'Back to your runs', to: '/runs' }} />;
  return <Editor key={props.sourceRunId ?? 'new'} {...props} contract={query.data} />;
}

/** One line on what a part of the plan says now, for the list beside the form. */
function summaries(d: Draft): string[] {
  const words = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  const target = (d.target_size ?? {}) as Draft; const limits = (d.limits ?? {}) as Draft; const discovery = (d.discovery ?? {}) as Draft;
  const tier = CHOICES.verifiability_tier[String(d.verifiability_tier)]?.slice(3).toLowerCase() ?? 'not chosen';
  return [
    KINDS[String(d.modality)]?.[0] ?? String(d.modality ?? 'Not chosen'),
    String(d.name || 'Needs a name'),
    `${targetWords(target)}, ${tier}`,
    `${plural(words(discovery.channels).length, 'place')} to look, ${discovery.approval_gate === false ? 'no stop' : 'stops for you'}`,
    words(d.generator_models).join(', ') || 'No writer model',
    [d.output_format, d.output_license].filter(Boolean).join(', '),
    [typeof limits.max_cost_usd === 'number' && formatDollars(limits.max_cost_usd), typeof limits.max_llm_tokens === 'number' && `${formatCompact(limits.max_llm_tokens)} tokens`, typeof limits.max_runtime_seconds === 'number' && formatDuration(limits.max_runtime_seconds)].filter(Boolean).join(', ') || 'None set',
  ];
}
const targetWords = (t: Draft) => (typeof t.tokens === 'number' ? plural(t.tokens, 'token') : typeof t.records === 'number' ? plural(t.records, 'record') : 'No target yet');

function Editor({ initialSpec, sourceRunId, contract }: Props & { contract: SpecBuilderSchema }) {
  const [draft, setDraft] = useState<Draft>(() => structuredClone(initialSpec ?? contract.defaults) as Draft);
  const [raw, setRaw] = useState<Record<string, string>>({});
  const [jsonErrors, setJsonErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<SpecValidationResult | null>(null);
  const [issues, setIssues] = useState<SpecIssue[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState('');
  const [yaml, setYaml] = useState('');
  const [mode, setMode] = useState<'form' | 'yaml'>('form');
  const [epoch, setEpoch] = useState(0);
  const [here, setHere] = useState(0);
  const generation = useRef(0);
  const typedYaml = useRef(false);
  const messages = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLElement>(null);
  const stacked = useWindow(STACKED);
  const navigate = useNavigate();
  const queries = useQueryClient();
  const validateClient = useMemo(() => schemaValidator(contract.json_schema), [contract.json_schema]);
  const root = contract.json_schema as SchemaNode;
  const sections = useMemo(() => sectionsOf(root), [root]);
  const old = useQuery({ queryKey: ['run', sourceRunId], queryFn: () => api.getRun(sourceRunId!), enabled: !!sourceRunId, staleTime: 60_000, retry: false });
  const hit = limitHit(old.data?.exit_reason, initialSpec?.limits);

  // The list beside the form marks the part being read.
  useEffect(() => {
    if (mode === 'yaml') return;
    const onScroll = () => {
      let at = 0;
      for (let i = 0; i <= sections.length; i++) { const el = document.getElementById(`sec-${i}`); if (el && el.getBoundingClientRect().top < 160) at = i; }
      setHere(at);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [mode, sections.length]);

  // On a smaller window that list is a row which scrolls sideways, so the marked part is kept in view.
  useEffect(() => {
    const row = list.current; const button = row?.children[here] as HTMLElement | undefined;
    if (row && button && row.scrollWidth > row.clientWidth) row.scrollTo?.({ left: button.offsetLeft - 16, behavior: still() ? 'auto' : 'smooth' });
  }, [here]);

  function resetValidation() {
    generation.current += 1;
    setResult(null); setIssues([]); setFailure(''); setNotice('');
  }
  function update(path: string[], value: unknown) {
    resetValidation(); setDraft(d => changeAt(d, path, value));
  }
  function replaceDraft(next: Draft) {
    resetValidation(); setDraft(structuredClone(next)); setRaw({}); setJsonErrors({}); setEpoch(v => v + 1); typedYaml.current = false;
  }
  function editJson(path: string[], text: string) {
    const key = path.join('.');
    setRaw(v => ({ ...v, [key]: text }));
    resetValidation();
    try {
      const value = JSON.parse(text);
      setDraft(d => changeAt(d, path, value));
      setJsonErrors(v => { const next = { ...v }; delete next[key]; return next; });
    } catch { setJsonErrors(v => ({ ...v, [key]: 'This isn’t valid JSON yet' })); }
  }
  /** Goes to the setting, or to the nearest group around it that is on the page. */
  function focusPath(path: (string | number)[]) {
    setMode('form');
    requestAnimationFrame(() => {
      let node: HTMLElement | null = null;
      for (let n = path.length; n > 0 && !node; n--) node = document.getElementById(fieldId(path.slice(0, n)));
      if (!node) return;
      node.scrollIntoView?.({ behavior: 'auto', block: 'center' });
      const control = node.matches('input,textarea,select,button') ? node : node.querySelector('input,textarea,select,button');
      if (control instanceof HTMLElement) control.focus({ preventScroll: true });
    });
  }
  const goTo = (i: number) => { setMode('form'); requestAnimationFrame(() => bringUp(document.getElementById(`sec-${i}`))); };
  const showMessages = () => requestAnimationFrame(() => messages.current?.scrollIntoView?.({ behavior: still() ? 'auto' : 'smooth', block: 'center' }));

  /** An empty setting only needs saying so, whatever the check calls it. */
  const plain = (list: SpecIssue[]) => list.map(e => ((e.path ?? []).length && isBlank(valueAt(draft, e.path!)) ? { ...e, message: NEEDED } : e));

  async function check(action: 'validate' | 'export' | 'start') {
    const local = [...validateClient(draft), ...Object.entries(jsonErrors).map(([key, message]) => ({ path: key.split('.'), message }))];
    if (local.length) { setIssues(plain(local)); setResult(null); setMode('form'); showMessages(); return; }
    const revision = generation.current;
    setBusy(true); setFailure(''); setNotice('');
    try {
      const report = await api.validateSpec(draft);
      if (revision !== generation.current) return;
      setResult(report); setIssues(plain(report.errors ?? []));
      if (!report.valid || !report.spec) { setMode('form'); showMessages(); return; }
      setYaml(report.yaml_text ?? ''); typedYaml.current = false;
      if (action === 'validate') showMessages();
      if (action === 'export') {
        const url = URL.createObjectURL(new Blob([report.yaml_text ?? ''], { type: 'application/yaml' }));
        const a = document.createElement('a'); a.href = url; a.download = `${String(draft.name || 'job-spec').replace(/[^a-z0-9_-]+/gi, '-')}.yaml`; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000); setNotice('The YAML file is downloaded');
      }
      if (action === 'start') {
        const validated = report.spec as JobSpec;
        const run = sourceRunId ? await api.restartRun(sourceRunId, { spec: validated }) : await api.createRun(validated);
        try { localStorage.setItem(`adh_run_limits_${run.run_id}`, JSON.stringify(validated.limits)); } catch { /* Run monitor also reads the saved spec. */ }
        await queries.invalidateQueries({ queryKey: ['runs'] });
        navigate(`/runs/${run.run_id}`);
      }
    } catch (e) { setFailure((e as Error).message); showMessages(); }
    finally { setBusy(false); }
  }
  /** Opens the plan as text. The server writes the YAML once the plan checks out; until then it shows as JSON, which it reads too. */
  async function openYaml() {
    setMode('yaml');
    if (typedYaml.current) return;
    setYaml(JSON.stringify(draft, null, 2));
    if (Object.keys(jsonErrors).length || validateClient(draft).length) return;
    const revision = generation.current;
    try {
      const report = await api.validateSpec(draft);
      if (revision === generation.current && !typedYaml.current && report.yaml_text) setYaml(report.yaml_text);
    } catch { /* The JSON stays. */ }
  }
  async function importYaml() {
    const revision = generation.current;
    setBusy(true); setFailure('');
    try {
      const report = await api.importSpec(yaml);
      if (revision !== generation.current) return;
      if (report.draft) { replaceDraft(report.draft); setMode('form'); }
      setResult(report); setIssues(report.errors ?? []);
      setNotice(report.valid ? 'The form now holds your YAML' : 'Your YAML needs a few fixes');
      showMessages();
    } catch (e) { setFailure((e as Error).message); showMessages(); }
    finally { setBusy(false); }
  }
  function saveDraft() {
    if (Object.keys(jsonErrors).length) { setFailure('Some JSON in the form isn’t valid yet. Fix it, then save.'); showMessages(); return; }
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); setNotice('Your draft is saved in this browser'); }
    catch { setFailure('This browser won’t store drafts. Download the YAML to keep a copy.'); }
    showMessages();
  }
  function restoreDraft() {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (!saved) { setNotice('There is no saved draft in this browser'); return; }
      const value = JSON.parse(saved);
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
      replaceDraft(value); setNotice('Your draft is back in the form');
    } catch { setFailure('The saved draft can’t be read. If you have a YAML file of it, open that instead.'); }
  }
  async function openFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 200_000) setFailure('That file is larger than 200 KB, so it probably isn’t a plan.');
    else try { setYaml(await file.text()); typedYaml.current = true; } catch { setFailure('Couldn’t read that file.'); }
    input.value = '';
  }

  function applyProfile(modality: string) {
    const profile = contract.profiles.find(p => p.modality === modality);
    if (!profile) return;
    const media = ['image', 'video'].includes(profile.modality);
    const discovery = (draft.discovery ?? {}) as Draft;
    replaceDraft({ ...draft, modality: profile.modality, record_schema_ref: profile.record_schema_ref,
      verifiability_tier: profile.verifiability_tier,
      judge_config: profile.verifiability_tier >= 2 ? draft.judge_config ?? contract.defaults.judge_config : null,
      discovery: { ...discovery, channels: media ? ['media'] : ['datasets', 'web', 'synthesis'] },
    });
  }

  const discovery = (draft.discovery ?? {}) as Draft;
  const channels = Array.isArray(discovery.channels) ? (discovery.channels as string[]) : [];
  const limits = (draft.limits ?? {}) as Draft;
  const media = channels.includes('media');
  const visible = (f: FieldDef) => {
    const key = f.path.join('.');
    if (key.startsWith(MEDIA_ONLY) && !media && isBlank(valueAt(draft, f.path))) return false;
    // A group that is switched off hides its settings.
    return !(f.path.length > 1 && valueAt(draft, f.path.slice(0, -1)) === null);
  };
  const parts = ['What it carries', ...sections.map(s => s.title)];
  const partOf = (e: SpecIssue) => { const p = (e.path ?? []).join('.'); const top = p.split('.')[0]; const i = sections.findIndex(s => s.fields.some(f => f.path.join('.') === p)); return i >= 0 ? i + 1 : top === 'modality' ? 0 : sections.findIndex(s => s.fields.some(f => f.path[0] === top)) + 1; };
  const sums = summaries(draft);
  const splits = draft.splits && typeof draft.splits === 'object' ? Object.keys(draft.splits as object) : [];
  const route = [
    ['Discover', channels.length ? `Looks in ${plural(channels.length, 'place')}` : 'Nowhere to look yet'],
    ['Approve', discovery.approval_gate === false ? 'Does not stop' : 'Stops for you'],
    ['Gather', typeof limits.max_pages_scraped === 'number' && limits.max_pages_scraped > 0 ? `Up to ${plural(limits.max_pages_scraped, 'page')}` : 'The sources you send'],
    ['Build', targetWords((draft.target_size ?? {}) as Draft)],
    ['Ship', `${String(draft.output_format || 'Files')}${splits.length > 1 ? `, split into ${splits.join(', ')}` : ''}`],
  ];
  const caps = [typeof limits.max_cost_usd === 'number' && formatDollars(limits.max_cost_usd), typeof limits.max_llm_tokens === 'number' && `${formatCompact(limits.max_llm_tokens)} tokens`, typeof limits.max_runtime_seconds === 'number' && formatDuration(limits.max_runtime_seconds)].filter(Boolean) as string[];
  const overrides = Object.entries(contract.model_overrides).filter(([, v]) => v.length);
  const kindIssues = issues.filter(e => (e.path ?? [])[0] === 'modality');

  const next = busy ? 'Checking…' : !result?.valid ? 'Check the plan' : sourceRunId ? 'Start the new run' : 'Start looking for sources';

  return <Page art={depot(String(draft.modality ?? ''))} height={270} className="has-send" crumbs={crumbsOf(sourceRunId, old.data?.job_id ?? initialSpec?.name)}
    title={sourceRunId ? 'Send it out again' : 'Plan a new train'}
    lead={sourceRunId ? 'This makes a new run. The old one stays as it was.' : discovery.approval_gate === false ? 'It looks for sources first, then goes on by itself.' : 'It looks for sources first, then stops for you.'}>
    <form id="plan" className="wrap plan" noValidate onSubmit={e => { e.preventDefault(); if (mode === 'form') void check(result?.valid ? 'start' : 'validate'); }}>
      <nav className="secs" aria-label="Parts of the plan" ref={list}>{parts.map((t, i) => {
        const n = issues.filter(e => partOf(e) === i).length;
        return <button key={t} type="button" className={[mode === 'form' && here === i && 'is-here', n > 0 && 'is-bad'].filter(Boolean).join(' ') || undefined} onClick={() => goTo(i)}><i aria-hidden="true" /><b>{t}</b><small>{n ? `${n} to fix` : sums[i]}</small></button>;
      })}</nav>

      <div className="form">
        <div className="form__notes" ref={messages}>
          {failure && <Note tone="bad" title="That didn’t work" onDismiss={() => setFailure('')}><p className="break">{failure}</p></Note>}
          {notice && <Note tone={issues.length ? 'warn' : 'good'} title={notice} onDismiss={() => setNotice('')} />}
          {overrides.length > 0 && <Note title="The server picks some models itself">{overrides.map(([key, values]) => <p key={key}>{key === 'generator_models' ? 'Writer models' : key === 'judge_models' ? 'Judge models' : key.replaceAll('_', ' ')}: <b className="break">{values.join(', ')}</b></p>)}<p>It uses these instead of the ones in the form.</p></Note>}
          {issues.length > 0 && <Note tone="bad" title={`Fix ${issues.length} ${issues.length === 1 ? 'thing' : 'things'} first`}>
            <div className="chips">{issues.map((e, i) => { const path = e.path ?? []; return path.length ? <button key={i} type="button" className="chip" title={e.message} onClick={() => focusPath(path)}>{labelFor(path)}</button> : <p key={i} className="break">{e.message}</p>; })}</div>
          </Note>}
          {result?.valid && <Note tone="good" title="The plan checks out"><p>Look over the route, then start.</p></Note>}
          {!!result?.warnings?.length && <Note title="Worth a look first">{result.warnings.map((w, i) => <p key={i} className="break">{w}</p>)}</Note>}
          {hit && <Note title={`It ran out of ${hit.ranOutOf} last time`} action={<button type="button" className="link" onClick={() => focusPath(['limits', hit.field])}>Go to that limit</button>}><p>{hit.shown ? `The limit was ${hit.shown}. ` : ''}Raise it under Limits to get further.</p></Note>}
        </div>

        <fieldset disabled={busy}>
          <section id="sec-0">
            <div className="head"><h2>What will it carry?</h2><Button onClick={restoreDraft}>Restore my draft</Button>
              <Segmented<'form' | 'yaml'> label="Edit as" value={mode} onChange={m => (m === 'yaml' ? void openYaml() : setMode('form'))} items={[{ value: 'form', label: 'Form' }, { value: 'yaml', label: 'YAML' }]} /></div>
            <div className="kinds" id={fieldId(['modality'])} role="group" aria-label="What will it carry?" aria-describedby="spec-modality-errors">{contract.profiles.map(p => <button key={p.modality} type="button" aria-pressed={draft.modality === p.modality} title={p.label} onClick={() => applyProfile(p.modality)}>
              <KindWagon kind={p.modality} on={draft.modality === p.modality} /><b>{KINDS[p.modality]?.[0] ?? p.label}</b><small>{KINDS[p.modality]?.[1] ?? p.label}</small></button>)}</div>
            {!contract.profiles.some(p => p.modality === draft.modality) && <p className="hint">This plan carries “{String(draft.modality)}”, which has no wagon here. It is kept unless you pick another.</p>}
            <div id="spec-modality-errors" className="field">{kindIssues.map((e, i) => <em key={i}>{e.message}</em>)}</div>
          </section>

          {mode === 'yaml' ? <section>
            <div className="head"><h2>The plan as YAML</h2><span className="btn file-open">Open a YAML or JSON file<input id="spec-yaml-file" type="file" aria-label="Open a YAML or JSON file" accept=".yaml,.yml,.json" onChange={e => void openFile(e.target)} /></span></div>
            <div className="field"><textarea id="spec-yaml" rows={24} className="mono" aria-label="YAML" spellCheck={false} value={yaml} onChange={e => { typedYaml.current = true; setYaml(e.target.value); }} /><small>Using this replaces everything in the form.</small></div>
            <div className="btns"><Button kind="go" disabled={!yaml.trim()} onClick={() => void importYaml()}>Use this YAML</Button></div>
          </section> : sections.map((s, i) => <section key={s.title} id={`sec-${i + 1}`}><h2>{s.title}</h2><div className="fields">
            {s.fields.filter(visible).map((f, n, list) => { const parent = f.path.length > 1 ? f.path.slice(0, -1) : null; const first = parent && list.findIndex(x => x.path.slice(0, -1).join('.') === parent.join('.')) === n; const own = parent ? issues.filter(e => (e.path ?? []).join('.') === parent.join('.')) : [];
              const isGroup = parent && s.fields.some(x => x.path.join('.') === parent.join('.'));
              return <Fragment key={`${epoch}-${f.path.join('.')}`}>
                {first && !isGroup && own.length > 0 && <div id={fieldId(parent)} className="field field--full">{own.map((e, k) => <em key={k}>{e.message}</em>)}</div>}
                <SpecField def={f} root={root} draft={draft} onChange={update} onJson={editJson} raw={raw} issues={issues} groupDefault={valueAt(contract.defaults, f.path)} />
              </Fragment>; })}
          </div></section>)}
        </fieldset>
      </div>

      <aside className="ticket" aria-label="Its route">
        <h2>Its route</h2>
        <ol className="route">{route.map(([stage, text]) => <li key={stage} className={stage === 'Approve' && discovery.approval_gate !== false ? 'route__stop' : undefined}><i aria-hidden="true" /><b>{stage}</b><small className="break">{text}</small></li>)}</ol>
        {!stacked && <Button type="submit" kind="go" big disabled={busy || mode === 'yaml'}>{next}</Button>}
        <div className="two"><Button disabled={busy} onClick={saveDraft}>Save a draft</Button><Button disabled={busy || mode === 'yaml'} onClick={() => void check('export')}>Download YAML</Button></div>
        <p className="hint">{mode === 'yaml' ? 'Use the YAML first, then check the plan.' : caps.length ? `It stops at ${caps.length > 1 ? `${caps.slice(0, -1).join(', ')} or ${caps[caps.length - 1]}, whichever comes first` : caps[0]}.` : 'It has no limits, so it runs until it is done.'}</p>
      </aside>
    </form>
    {stacked && <SendBar bad={issues.length > 0} total={mode === 'yaml' ? 'Use the YAML first' : issues.length ? `${issues.length} to fix` : result?.valid ? 'Checks out' : 'Not checked yet'}>
      <Button type="submit" form="plan" kind="go" disabled={busy || mode === 'yaml'}>{next}</Button>
    </SendBar>}
  </Page>;
}
