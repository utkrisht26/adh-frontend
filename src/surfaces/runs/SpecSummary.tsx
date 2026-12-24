import type { ReactNode } from 'react';
import { Download } from 'lucide-react';
import { capitalize, downloadFile, formatDollars, formatDuration, plural } from '../../lib/format';
import { Button, Facts, Loading, Problem } from '../../components/ui';
import type { SpecQuery } from './limits';

type Spec = Record<string, unknown>;
const obj = (v: unknown): Spec => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Spec) : {});
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const join = (v: unknown, empty = 'None') => { const l = list(v); return l.length ? l.join(', ') : empty; };

const TIER: Record<number, string> = { 1: 'Automatic tests', 2: 'Judge panel', 3: 'Tests, then judges' };
const MODE: Record<string, string> = { auto: 'Finds them for you', seeded: 'Starts from your links', fixed: 'Only your links' };
const CHANNEL: Record<string, string> = { datasets: 'Datasets', web: 'Web', media: 'Media', synthesis: 'Written by the model' };
const PII: Record<string, string> = { redact: 'Hidden', drop: 'Record dropped', allow: 'Left in' };

function targetText(target: unknown): string {
  const t = obj(target);
  if (typeof t.records === 'number') return plural(t.records, 'record');
  if (typeof t.tokens === 'number') return plural(t.tokens, 'token');
  return 'Not set';
}

/** The run's settings as a person would describe them, beside the exact JSON. */
export function SpecSummary({ runId, spec }: { runId: string; spec: SpecQuery }) {
  if (spec.isError) return <Problem title="Couldn’t load the job spec" error={spec.error} retry={() => void spec.refetch()} />;
  if (spec.isPending) return <Loading label="Loading the job spec" />;
  const s = obj(spec.data);
  const d = obj(s.discovery);
  const judge = s.judge_config ? obj(s.judge_config) : null;
  const limits = obj(s.limits);
  const seeds = list(d.seeds);
  const splits = Object.entries(obj(s.splits)).map(([k, v]) => `${k} ${typeof v === 'number' ? `${Math.round(v * 100)}%` : String(v)}`);
  const num = (v: unknown, f: (n: number) => string = n => n.toLocaleString()) => (typeof v === 'number' ? f(v) : 'No limit');
  const json = JSON.stringify(spec.data, null, 2);
  const groups: [string, [string, ReactNode][]][] = [
    ['What it makes', [
      ['Kind', capitalize(String(s.modality ?? 'Not set'))], ['Target', targetText(s.target_size)], ['Languages', join(s.languages, 'Any')],
      ['Task types', join(s.task_categories, 'Not set')], ['Meant for', join(s.intended_uses, 'Not set')],
    ]],
    ['Where sources come from', [
      ['How to look', MODE[String(d.mode)] ?? String(d.mode ?? 'Not set')], ['Places', list(d.channels).map(c => CHANNEL[c] ?? c).join(', ') || 'Server default'],
      ['Your links', seeds.length ? <span key="seeds">{seeds.map(u => <span key={u} style={{ display: 'block' }}>{u}</span>)}</span> : 'None'],
      ['Licenses', join(s.allowed_licenses, 'Any')], ['Approval', d.approval_gate === false ? 'Does not stop' : 'Stops for you'],
    ]],
    ['How records are checked', [
      ['Checks', TIER[Number(s.verifiability_tier)] ?? 'Not set'], ['Judges', judge ? join(judge.models) : 'None'],
      ['Pass mark', judge && typeof judge.min_score === 'number' ? `${judge.min_score} of 5` : 'None'], ['Writers', join(s.generator_models, 'Server default')],
      ['Personal details', typeof s.pii_policy === 'string' ? PII[s.pii_policy] ?? s.pii_policy : 'Server default'],
      ['Duplicate check', String(obj(s.dedup_policy).method ?? 'None')], ['Test sets kept out', join(s.decontaminate_against)],
    ]],
    ['What gets written', [
      ['Format', String(s.output_format ?? 'Not set')], ['Folder layout', String(s.delivery_layout ?? 'Not set')], ['Splits', splits.join(', ') || 'None'],
      ['License', String(s.output_license ?? 'Not set')], ['Datasheet', s.emit_datasheet === false ? 'No' : 'Yes'],
    ]],
    ['Limits', [
      ['Spend', num(limits.max_cost_usd, formatDollars)], ['Model tokens', num(limits.max_llm_tokens)], ['Time', num(limits.max_runtime_seconds, formatDuration)],
      ['Pages', num(limits.max_pages_scraped)], ['Storage', num(limits.max_storage_mb, n => `${n.toLocaleString()} MB`)],
    ]],
  ];
  return <div className="split split--json">
    <div className="stack">
      {typeof s.description === 'string' && s.description && <p className="lead">{s.description}</p>}
      <div className="cols2">{groups.map(([title, rows]) => <section key={title} aria-label={title}><h2>{title}</h2><Facts rows={rows} /></section>)}</div>
    </div>
    <section><div className="head"><h2>Raw JSON</h2><Button onClick={() => downloadFile(`${runId}-spec.json`, json)}><Download size={18} />Download</Button></div><pre className="code" tabIndex={0}>{json}</pre></section>
  </div>;
}
