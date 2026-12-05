import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import type { JobSpec, JobSpecSaved, SpecBuilderSchema, SpecIssue, SpecValidationResult } from '../../lib/api';
import { Button, Callout, ErrorState, LoadingState, PageHeader, Segmented } from '../../components/ui';
import { Vial } from '../../components/Rack';
import { SpecField } from './SpecField';
import { changeAt, fieldId, schemaValidator } from './schema';
import type { Draft, SchemaNode } from './schema';

interface Props { initialSpec?: JobSpec | JobSpecSaved; sourceRunId?: string; }
const DRAFT_KEY = 'adh_jobspec_draft_v1';
const PROFILE_GLYPH: Record<string, string> = { text: 'Aa', code: '{ }', image: '◩', video: '▷' };
const PROFILE_HINT: Record<string, string> = { text: 'Questions with grounded answers', code: 'Functions that must pass tests', image: 'Pictures with checked captions', video: 'Clips with timed captions' };
const SECTIONS = [
  { title: 'Goal', fields: ['name', 'description', 'motivation', 'intended_uses', 'out_of_scope_uses', 'task_categories', 'languages', 'modality'] },
  { title: 'Records and verification', fields: ['target_size', 'verifiability_tier', 'record_schema_ref', 'judge_config'] },
  { title: 'Sources', fields: ['discovery', 'allowed_licenses', 'pii_policy'] },
  { title: 'Generation', fields: ['generator_models', 'generation_params', 'diversity_strategy', 'dedup_policy'] },
  { title: 'Delivery', fields: ['splits', 'decontaminate_against', 'output_format', 'delivery_layout', 'output_license', 'distribution_target', 'maintainer', 'emit_datasheet'] },
  { title: 'Budget', fields: ['limits', 'job_id'] },
];

export function SpecBuilder(props: Props) {
  const query = useQuery({ queryKey: ['spec-builder-schema'], queryFn: api.getSpecBuilder, staleTime: 60_000 });
  if (query.isPending) return <LoadingState label="Loading the job spec form" rows={8} />;
  if (query.isError) return <div className="stack"><PageHeader title={props.sourceRunId ? 'Edit and run again' : 'New run'} back={{ to: '/runs', label: 'Runs' }} /><ErrorState title="Couldn’t load the job spec form from the server" error={query.error} retry={() => void query.refetch()} /></div>;
  return <Editor key={props.sourceRunId ?? 'new'} {...props} contract={query.data} />;
}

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
  const generation = useRef(0);
  const navigate = useNavigate();
  const queries = useQueryClient();
  const validateClient = useMemo(() => schemaValidator(contract.json_schema), [contract.json_schema]);
  const root = contract.json_schema as SchemaNode;
  const limits = (draft.limits ?? {}) as Draft;

  function resetValidation() {
    generation.current += 1;
    setResult(null); setIssues([]); setFailure(''); setNotice('');
  }
  function update(path: string[], value: unknown) {
    resetValidation(); setDraft((d) => changeAt(d, path, value));
  }
  function replaceDraft(next: Draft) {
    resetValidation(); setDraft(structuredClone(next)); setRaw({}); setJsonErrors({}); setEpoch((v) => v + 1);
  }
  function editJson(path: string[], text: string) {
    const key = path.join('.');
    setRaw((v) => ({ ...v, [key]: text }));
    resetValidation();
    try {
      const value = JSON.parse(text);
      setDraft((d) => changeAt(d, path, value));
      setJsonErrors((v) => { const next = { ...v }; delete next[key]; return next; });
    } catch { setJsonErrors((v) => ({ ...v, [key]: 'Enter valid JSON.' })); }
  }
  function focusIssue(issue: SpecIssue) {
    setMode('form');
    requestAnimationFrame(() => {
      const node = document.getElementById(fieldId(issue.path ?? []));
      if (!node) return;
      let parent = node.parentElement;
      while (parent) { if (parent instanceof HTMLDetailsElement) parent.open = true; parent = parent.parentElement; }
      node.scrollIntoView({ behavior: 'auto', block: 'center' });
      const control = node.matches('input,textarea,select') ? node : node.querySelector('input,textarea,select');
      if (control instanceof HTMLElement) control.focus();
    });
  }
  async function check(action: 'validate' | 'export' | 'start') {
    const local = [...validateClient(draft), ...Object.entries(jsonErrors).map(([key, message]) => ({ path: key.split('.'), message }))];
    if (local.length) { setIssues(local); setResult(null); focusIssue(local[0]); return; }
    const revision = generation.current;
    setBusy(true); setFailure(''); setNotice('');
    try {
      const report = await api.validateSpec(draft);
      if (revision !== generation.current) return;
      setResult(report); setIssues(report.errors ?? []);
      if (!report.valid || !report.spec) { if (report.errors?.[0]) focusIssue(report.errors[0]); return; }
      setYaml(report.yaml_text ?? '');
      if (action === 'export') {
        const url = URL.createObjectURL(new Blob([report.yaml_text ?? ''], { type: 'application/yaml' }));
        const a = document.createElement('a'); a.href = url; a.download = `${String(draft.name || 'job-spec').replace(/[^a-z0-9_-]+/gi, '-')}.yaml`; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000); setNotice('Spec is valid. YAML downloaded.');
      }
      if (action === 'start') {
        const validated = report.spec as JobSpec;
        const run = sourceRunId ? await api.restartRun(sourceRunId, { spec: validated }) : await api.createRun(validated);
        try { localStorage.setItem(`adh_run_limits_${run.run_id}`, JSON.stringify(validated.limits)); } catch { /* Run monitor also reads the saved spec. */ }
        await queries.invalidateQueries({ queryKey: ['runs'] });
        navigate(`/runs/${run.run_id}`);
      }
    } catch (e) { setFailure((e as Error).message); }
    finally { setBusy(false); }
  }
  async function importYaml() {
    const revision = generation.current;
    setBusy(true); setFailure('');
    try {
      const report = await api.importSpec(yaml);
      if (revision !== generation.current) return;
      if (report.draft) { replaceDraft(report.draft); setMode('form'); }
      setResult(report); setIssues(report.errors ?? []);
      setNotice(report.valid ? 'YAML imported and validated.' : 'YAML needs correction. Review the errors below.');
    } catch (e) { setFailure((e as Error).message); }
    finally { setBusy(false); }
  }
  function saveDraft() {
    if (Object.keys(jsonErrors).length) { setFailure('Correct invalid JSON before saving the draft.'); return; }
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); setNotice('Draft saved in this browser.'); }
    catch { setFailure('Browser storage is unavailable. Export YAML to keep a copy.'); }
  }
  function restoreDraft() {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (!saved) { setNotice('No saved draft in this browser.'); return; }
      const value = JSON.parse(saved);
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
      replaceDraft(value); setNotice('Saved draft restored. Validate it before starting.');
    } catch { setFailure('The saved draft could not be restored. Import a YAML file instead.'); }
  }

  function applyProfile(modality: string) {
    const profile = contract.profiles.find((p) => p.modality === modality);
    if (!profile) return;
    const media = ['image', 'video'].includes(profile.modality);
    const discovery = (draft.discovery ?? {}) as Draft;
    replaceDraft({ ...draft, modality: profile.modality, record_schema_ref: profile.record_schema_ref,
      verifiability_tier: profile.verifiability_tier,
      judge_config: profile.verifiability_tier >= 2 ? draft.judge_config ?? contract.defaults.judge_config : null,
      discovery: { ...discovery, channels: media ? ['media'] : ['datasets', 'web', 'synthesis'] },
    });
  }

  const sectionErrors = (fields: readonly string[]) => issues.filter((e) => fields.includes(String((e.path ?? [])[0]))).length;
  const startLabel = sourceRunId ? 'Start new run' : 'Start discovery';
  const discovery = (draft.discovery ?? {}) as Draft;
  const channels = Array.isArray(discovery.channels) ? (discovery.channels as string[]) : [];
  const target = (draft.target_size ?? {}) as Draft;
  const splits = draft.splits && typeof draft.splits === 'object' ? Object.keys(draft.splits as object) : [];
  const steps = [
    { label: 'Discover', text: channels.length ? `Searches ${channels.join(', ')}.` : 'Searches the channels in the spec.' },
    { label: 'Approve', text: discovery.approval_gate === false ? 'Skipped. Every source found is gathered.' : 'Waits for you to choose sources.' },
    { label: 'Gather', text: limits.max_pages_scraped ? `Up to ${Number(limits.max_pages_scraped).toLocaleString()} pages.` : 'Fetches the approved sources.' },
    { label: 'Build', text: target.records ? `${Number(target.records).toLocaleString()} records, verified and judged.` : target.tokens ? `${Number(target.tokens).toLocaleString()} tokens of records.` : 'Generates and checks records.' },
    { label: 'Ship', text: `${String(draft.output_format ?? 'Files')}${splits.length ? ` with ${splits.join(', ')} splits` : ''}.` },
  ];
  return <div className="spec">
    <PageHeader
      title={sourceRunId ? 'Edit and run again' : 'New run'}
      back={sourceRunId ? { to: `/runs/${sourceRunId}`, label: 'Back to run' } : { to: '/runs', label: 'Runs' }}
      meta={sourceRunId ? <span>Starts a new run from <span className="data">{sourceRunId}</span>. The original stays as it was.</span> : <span>Describe the dataset. Discovery runs first and waits for your approval before gathering anything.</span>}
      actions={<>
        <Button variant="ghost" disabled={busy} onClick={saveDraft}>Save draft</Button>
        <Button variant="ghost" disabled={busy} onClick={restoreDraft}>Restore draft</Button>
        <Segmented<'form' | 'yaml'> label="Editor" value={mode} onChange={(m) => !busy && setMode(m)} items={[{ value: 'form', label: 'Form' }, { value: 'yaml', label: 'YAML' }]} />
      </>}
    />
    <div className="spec__messages">
      {failure && <Callout title="Something went wrong" onDismiss={() => setFailure('')}>{failure}</Callout>}
      {notice && <Callout tone="info" title={notice} onDismiss={() => setNotice('')} />}
      {Object.values(contract.model_overrides).some((v) => v.length) && <Callout tone="human" title="The server overrides some model settings">
        {Object.entries(contract.model_overrides).filter(([, v]) => v.length).map(([key, values]) => <p key={key}>{key.replaceAll('_', ' ')}: <span className="data">{values.join(', ')}</span></p>)}
        <p>These take precedence over the model fields below.</p>
      </Callout>}
      {issues.length > 0 && <Callout title={`Fix ${issues.length} ${issues.length === 1 ? 'problem' : 'problems'} before starting`}>
        <ul className="issues">{issues.map((e, i) => <li key={i}><button type="button" className="link" onClick={() => focusIssue(e)}>{(e.path ?? []).length ? <span className="data">{(e.path ?? []).join('.')}</span> : null} {e.message}</button></li>)}</ul>
      </Callout>}
      {result?.valid && <Callout tone="ok" title="Spec is valid">Schema and verification checks passed. Review the warnings, then start.</Callout>}
      {result?.warnings?.length ? <Callout tone="human" title="Worth a look before starting"><ul className="issues">{result.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></Callout> : null}
    </div>
    <form noValidate onSubmit={(e) => { e.preventDefault(); void check(result?.valid ? 'start' : 'validate'); }}>
      {mode === 'form' && <div className="profiles" role="group" aria-label="Start from">
        <p className="profiles__label" aria-hidden="true">Start from</p>
        <div className="profiles__grid">{contract.profiles.map((p) => <button key={p.modality} type="button" className="profile" aria-label={p.label} aria-pressed={draft.modality === p.modality} aria-describedby={`profile-${p.modality}`} disabled={busy} onClick={() => applyProfile(p.modality)}>
          <span className="profile__glyph" aria-hidden="true">{PROFILE_GLYPH[p.modality] ?? p.modality.slice(0, 2)}</span>
          <span className="profile__name">{p.label}</span>
          <span className="profile__hint" id={`profile-${p.modality}`}>{PROFILE_HINT[p.modality] ?? `Tier ${p.verifiability_tier} checks`}</span>
        </button>)}</div>
        <p className="field__hint">Sets modality, record schema, verification tier and channels. Keeps everything else.</p>
      </div>}
      {mode === 'yaml' ? <fieldset disabled={busy} className="card spec__yaml">
        <div className="field">
          <label className="field__label" htmlFor="spec-yaml-file">Open a YAML or JSON file</label>
          <input id="spec-yaml-file" type="file" accept=".yaml,.yml,.json" onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            if (file.size > 200_000) { setFailure('Choose a spec file smaller than 200 KB.'); return; }
            try { setYaml(await file.text()); } catch { setFailure('Couldn’t read that file.'); }
            e.target.value = '';
          }} />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="spec-yaml">YAML</label>
          <textarea id="spec-yaml" rows={24} className="code-input" spellCheck={false} value={yaml} onChange={(e) => setYaml(e.target.value)} />
          <p className="field__hint">Applying replaces everything in the form. Validating the form refreshes this view.</p>
        </div>
        <div><Button variant="primary" disabled={!yaml.trim()} onClick={importYaml}>Apply YAML to form</Button></div>
      </fieldset> : <div className="spec__layout">
        <nav className="spec__nav" aria-label="Spec sections">
          <ol className="spec__toc">{SECTIONS.map((section) => { const n = sectionErrors(section.fields); return <li key={section.title}><a href={`#sec-${section.title}`} className={n > 0 ? 'spec__toc-bad' : undefined} onClick={(e) => { e.preventDefault(); document.getElementById(`sec-${section.title}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}><span className="spec__toc-dot" aria-hidden="true" />{section.title}{n > 0 && <span className="tab-count bad-count">{n}</span>}</a></li>; })}</ol>
        </nav>
        <fieldset disabled={busy} className="spec__sections">
          {SECTIONS.map((section) => <section className="card spec__section" key={section.title} id={`sec-${section.title}`}>
            <div className="card__head"><h2 className="card__title spec__section-title">{section.title}</h2></div>
            <div className="card__body spec__fields">{section.fields.map((name) => root.properties?.[name] && <SpecField key={`${epoch}-${name}`} root={root} node={root.properties[name]} path={[name]} value={draft[name]} onChange={update} onJson={editJson} raw={raw} issues={issues} required={root.required?.includes(name)} />)}</div>
          </section>)}
        </fieldset>
        <aside className="spec__next card" aria-label="What happens next">
          <h2 className="card__title">What happens next</h2>
          <ol className="next-steps">{steps.map((step) => <li key={step.label}><Vial state="todo" /><span><span className="next-steps__label">{step.label}</span><span className="next-steps__text">{step.text}</span></span></li>)}</ol>
          <p className="spec__ceilings">Stops at {limits.max_cost_usd != null ? `$${Number(limits.max_cost_usd).toLocaleString()}` : 'no cost ceiling'}{limits.max_runtime_seconds ? ` or ${Math.round(Number(limits.max_runtime_seconds) / 60).toLocaleString()} minutes` : ''}, whichever comes first.</p>
        </aside>
      </div>}
      <div className="actionbar">
        <div className="actionbar__inner">
          <div className="actionbar__status">{issues.length > 0
            ? <span className="actionbar__msg actionbar__msg--bad"><span className="actionbar__dot" aria-hidden="true" />{issues.length} {issues.length === 1 ? 'problem' : 'problems'} to fix</span>
            : result?.valid ? <span className="actionbar__msg actionbar__msg--ok"><span className="actionbar__dot" aria-hidden="true" />Valid. Ready to start.</span>
            : <span className="actionbar__msg"><span className="faint">Ceilings</span> <strong className="num">{Number(limits.max_llm_tokens ?? 0).toLocaleString()} tokens</strong> <strong className="num">${Number(limits.max_cost_usd ?? 0).toLocaleString()}</strong></span>}</div>
          <div className="toolbar">
            <Button variant="ghost" disabled={busy} onClick={() => check('validate')}>Validate</Button>
            <Button disabled={busy} onClick={() => check('export')}>Download YAML</Button>
            <Button type="submit" variant="primary" disabled={busy || mode === 'yaml'}>{busy ? 'Working…' : !result?.valid ? 'Validate and review' : startLabel}</Button>
          </div>
        </div>
      </div>
    </form>
  </div>;
}
