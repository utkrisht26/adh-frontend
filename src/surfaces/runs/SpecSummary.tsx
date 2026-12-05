import { useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { downloadFile, formatCost, formatDuration } from '../../lib/format';
import { Button, ErrorState, LoadingState, Section } from '../../components/ui';

type Spec = Record<string, unknown>;
const obj = (v: unknown): Spec => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Spec) : {});
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const join = (v: unknown, empty = 'None') => { const l = list(v); return l.length ? l.join(', ') : empty; };

const TIER: Record<number, string> = { 1: 'Executable checks', 2: 'LLM judge panel', 3: 'Checks, then a judge panel' };
const MODE: Record<string, string> = { auto: 'Found automatically', seeded: 'Starts from your seed URLs', fixed: 'Only your seed URLs' };

function targetText(target: unknown): string {
  const t = obj(target);
  if (typeof t.records === 'number') return `${t.records.toLocaleString()} records`;
  if (typeof t.tokens === 'number') return `${t.tokens.toLocaleString()} tokens`;
  return 'Not set';
}

/** The run's settings as a person would describe them; the JSON is one click away. */
export function SpecSummary({ runId, spec }: { runId: string; spec: { data?: unknown; isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown } }) {
  const [raw, setRaw] = useState(false);
  const s = obj(spec.data);
  const aside = <>
    <Button size="s" variant="ghost" disabled={!spec.data} onClick={() => setRaw(!raw)} aria-pressed={raw}>{raw ? 'Show summary' : 'View raw JSON'}</Button>
    <Button size="s" disabled={!spec.data} onClick={() => downloadFile(`${runId}-spec.json`, JSON.stringify(spec.data, null, 2))}><Download size={13} />Download JSON</Button>
  </>;
  if (spec.isError) return <Section title="Job spec" aside={aside}><ErrorState title="Couldn’t load the job spec" error={spec.error} retry={() => void spec.refetch()} /></Section>;
  if (spec.isPending) return <Section title="Job spec" aside={aside}><LoadingState rows={4} /></Section>;
  if (raw) return <Section title="Job spec" aside={aside} flush><pre className="code-block">{JSON.stringify(spec.data, null, 2)}</pre></Section>;

  const d = obj(s.discovery);
  const judge = s.judge_config ? obj(s.judge_config) : null;
  const dedup = obj(s.dedup_policy);
  const limits = obj(s.limits);
  const seeds = list(d.seeds);
  const splits = Object.entries(obj(s.splits)).map(([k, v]) => `${k} ${typeof v === 'number' ? `${Math.round(v * 100)}%` : String(v)}`);
  const tier = typeof s.verifiability_tier === 'number' ? s.verifiability_tier : null;
  const num = (v: unknown, f: (n: number) => string = n => n.toLocaleString()) => (typeof v === 'number' ? f(v) : 'No limit');

  return <Section title="Job spec" aside={aside} className="spec-summary">
    {typeof s.description === 'string' && s.description && <p className="spec-summary__lead">{s.description}</p>}
    <div className="spec-summary__grid">
      <Group title="What it makes" rows={[
        ['Kind', String(s.modality ?? '—')],
        ['Target', targetText(s.target_size)],
        ['Languages', join(s.languages, 'Any')],
        ['Task types', join(s.task_categories, 'Not set')],
        ['Intended uses', join(s.intended_uses, 'Not set')],
      ]} />
      <Group title="Where sources come from" rows={[
        ['Discovery', MODE[String(d.mode)] ?? String(d.mode ?? '—')],
        ['Seed URLs', seeds.length ? <ul key="seeds" className="spec-summary__seeds">{seeds.map(u => <li key={u} className="data">{u}</li>)}</ul> : 'None'],
        ['Channels', join(d.channels, 'Default')],
        ['Licenses allowed', join(s.allowed_licenses, 'Any')],
        ['Approval', d.approval_gate === false ? 'Gathers without asking' : 'Waits for you to approve sources'],
      ]} />
      <Group title="How records are checked" rows={[
        ['Verification', tier ? `Tier ${tier}: ${TIER[tier] ?? ''}` : '—'],
        ['Judge models', judge ? `${join(judge.models)}${typeof judge.min_score === 'number' ? `, pass at ${judge.min_score}` : ''}` : 'None'],
        ['Generator models', join(s.generator_models, 'Server default')],
        ['PII', typeof s.pii_policy === 'string' ? s.pii_policy : 'Server default'],
        ['Duplicates', typeof dedup.method === 'string' ? dedup.method : '—'],
        ['Eval overlap checked against', join(s.decontaminate_against)],
      ]} />
      <Group title="What gets written" rows={[
        ['Format', `${String(s.output_format ?? '—')}${s.delivery_layout ? `, ${String(s.delivery_layout)} layout` : ''}`],
        ['Splits', splits.length ? splits.join(', ') : 'None'],
        ['License', String(s.output_license ?? '—')],
        ['Datasheet', s.emit_datasheet === false ? 'Not written' : 'Datasheet, Croissant and README'],
      ]} />
      <Group title="Limits" rows={[
        ['Spend', num(limits.max_cost_usd, n => formatCost(n))],
        ['Model tokens', num(limits.max_llm_tokens)],
        ['Time', num(limits.max_runtime_seconds, formatDuration)],
        ['Pages', num(limits.max_pages_scraped)],
        ['Storage', num(limits.max_storage_mb, n => `${n.toLocaleString()} MB`)],
      ]} />
    </div>
  </Section>;
}

function Group({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
  return <section className="spec-summary__group" aria-label={title}>
    <h3 className="spec-summary__title">{title}</h3>
    <dl className="kv">{rows.map(([k, v]) => <div key={k} className="kv__row"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
  </section>;
}
