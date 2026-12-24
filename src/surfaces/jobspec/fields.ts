import { resolveNode, type SchemaNode } from './schema';

/** The form's parts, and which settings each holds. Anything the server adds later joins the part of its group. */
export const SECTIONS = [
  { title: 'Goal', fields: ['name', 'description', 'motivation', 'intended_uses', 'out_of_scope_uses', 'task_categories', 'languages'] },
  { title: 'Records and checks', fields: ['target_size', 'verifiability_tier', 'record_schema_ref', 'judge_config', 'judge_config.models', 'judge_config.min_score', 'judge_config.position_swap', 'judge_config.rubric_ref'] },
  { title: 'Sources', fields: ['discovery.approval_gate', 'discovery.mode', 'discovery.seeds', 'discovery.channels', 'allowed_licenses', 'discovery.allow_unknown_licenses', 'pii_policy', 'discovery.constraints.include_domains', 'discovery.constraints.exclude_domains', 'discovery.constraints.recency_after', 'discovery.constraints.respect_robots_txt', 'discovery.constraints.media_types', 'discovery.constraints.media_orientation', 'discovery.constraints.media_min_duration_s', 'discovery.constraints.media_max_duration_s'] },
  { title: 'Writing', fields: ['generator_models', 'diversity_strategy', 'dedup_policy.method', 'dedup_policy.jaccard', 'dedup_policy.ngram', 'dedup_policy.scope', 'generation_params'] },
  { title: 'Delivery', fields: ['output_format', 'delivery_layout', 'splits', 'decontaminate_against', 'output_license', 'distribution_target', 'maintainer', 'emit_datasheet'] },
  { title: 'Limits', fields: ['limits.max_cost_usd', 'limits.max_llm_tokens', 'limits.max_runtime_seconds', 'limits.max_pages_scraped', 'limits.max_storage_mb', 'job_id'] },
] as const;

export const LABELS: Record<string, string> = {
  modality: 'What it carries', name: 'Job name', description: 'What should the dataset teach?', motivation: 'Why this dataset?', intended_uses: 'Meant for', out_of_scope_uses: 'Not meant for',
  task_categories: 'Task types', languages: 'Languages',
  target_size: 'How many?', 'target_size.records': 'How many?', 'target_size.tokens': 'How many?', verifiability_tier: 'How records are checked', record_schema_ref: 'Record schema file',
  judge_config: 'Ask a panel of judges', 'judge_config.models': 'Judge models', 'judge_config.min_score': 'Pass mark, out of 5', 'judge_config.position_swap': 'Ask each judge twice, with the order swapped', 'judge_config.rubric_ref': 'Judging guide file',
  discovery: 'Sources', 'discovery.approval_gate': 'Stop for me to approve sources', 'discovery.mode': 'How to look', 'discovery.seeds': 'Your links', 'discovery.channels': 'Where to look', allowed_licenses: 'Licenses allowed',
  'discovery.allow_unknown_licenses': 'Allow sources with no known license', pii_policy: 'Personal details', 'discovery.constraints': 'Source rules', 'discovery.constraints.include_domains': 'Only these sites', 'discovery.constraints.exclude_domains': 'Never these sites',
  'discovery.constraints.recency_after': 'Published after', 'discovery.constraints.respect_robots_txt': 'Respect robots.txt', 'discovery.constraints.media_types': 'Kinds of media', 'discovery.constraints.media_orientation': 'Picture shape',
  'discovery.constraints.media_min_duration_s': 'Shortest clip, in seconds', 'discovery.constraints.media_max_duration_s': 'Longest clip, in seconds',
  generator_models: 'Writer models', diversity_strategy: 'How to vary records', dedup_policy: 'Duplicate check', 'dedup_policy.method': 'Duplicate check', 'dedup_policy.jaccard': 'Too similar above', 'dedup_policy.ngram': 'Words compared at a time', 'dedup_policy.scope': 'Compare within', generation_params: 'Extra settings (JSON)',
  output_format: 'File format', delivery_layout: 'Folder layout', splits: 'Splits (JSON)', decontaminate_against: 'Test sets to keep out', output_license: 'Dataset license', distribution_target: 'Where it will be published', maintainer: 'Maintainer', emit_datasheet: 'Write a datasheet',
  limits: 'Limits', 'limits.max_cost_usd': 'Spend, in dollars', 'limits.max_llm_tokens': 'Model tokens', 'limits.max_runtime_seconds': 'Running time, in hours', 'limits.max_pages_scraped': 'Pages', 'limits.max_storage_mb': 'Storage, in MB', job_id: 'Job ID',
};
export const HINTS: Record<string, string> = {
  languages: 'Codes such as en or hi.', record_schema_ref: 'A JSON Schema file on the server. Automatic tests also need a checker named in it.',
  judge_config: 'The judge panel needs this, and so do tests followed by judges.', 'judge_config.models': 'Use at least two different model families.',
  'discovery.allow_unknown_licenses': 'Finding them here doesn’t give you the right to publish them.', 'discovery.constraints.recency_after': 'Year, month, day, like 2024-01-31.',
  generator_models: 'As provider:model, like openai:gpt-4o-mini.', 'dedup_policy.jaccard': 'From 0 to 1. Lower removes more.',
  splits: 'Shares must add up to 1.', decontaminate_against: 'Files on the server. Needed when you add a test or validation split.', job_id: 'Leave empty to make one from the name.',
};
export const WIDE = new Set(['name', 'description', 'motivation', 'discovery.channels', 'judge_config']);
export const TALL = new Set(['description', 'motivation']);
/** Shown only when the run looks for media, or when a value is already set. */
export const MEDIA_ONLY = 'discovery.constraints.media_';

/** The server's codes as words. Codes that aren't here show as they are. */
export const CHOICES: Record<string, Record<string, string>> = {
  verifiability_tier: { 1: '1. Automatic tests', 2: '2. Judge panel', 3: '3. Tests, then judges' },
  'discovery.mode': { auto: 'Find them for me', seeded: 'Start from my links', fixed: 'Only my links' },
  'discovery.channels': { datasets: 'Datasets', web: 'Web', media: 'Media', synthesis: 'Written by the model' },
  pii_policy: { redact: 'Hide them', drop: 'Drop the record', allow: 'Leave them' },
};
export const SUGGESTIONS: Record<string, string[]> = { output_format: ['parquet', 'jsonl'] };

/** A setting's name on the page. Settings this app doesn't know yet get theirs from the server's key. */
export function labelFor(path: (string | number)[]): string {
  for (let n = path.length; n > 0; n--) { const l = LABELS[path.slice(0, n).join('.')]; if (l) return l; }
  const words = String(path[path.length - 1] ?? 'The plan').replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export interface FieldDef { path: string[]; node: SchemaNode; required: boolean }

/** Every setting in the server's schema, flattened: groups are opened up, and optional groups also appear as their own switch. */
export function flattenSchema(root: SchemaNode): FieldDef[] {
  const out: FieldDef[] = [];
  const walk = (node: SchemaNode, path: string[]) => {
    for (const [name, child] of Object.entries(node.properties ?? {})) {
      const at = [...path, name]; const resolved = resolveNode(child, root);
      const def = { path: at, node: child, required: node.required?.includes(name) ?? false };
      if (at.join('.') === 'modality') continue; // the wagon picker
      if (at.join('.') === 'target_size') { out.push(def); continue; }
      if (resolved.type === 'object' && resolved.properties) { if (child.anyOf?.some(n => n.type === 'null')) out.push(def); walk(resolved, at); }
      else out.push(def);
    }
  };
  walk(root, []);
  return out;
}

export function sectionsOf(root: SchemaNode): { title: string; fields: FieldDef[] }[] {
  const all = new Map(flattenSchema(root).map(f => [f.path.join('.'), f]));
  const known = new Set<string>(SECTIONS.flatMap(s => [...s.fields]));
  const home = (key: string) => SECTIONS.findIndex(s => s.fields.some(f => f.split('.')[0] === key.split('.')[0]));
  const extra = [...all.keys()].filter(k => !known.has(k));
  return SECTIONS.map((s, i) => ({ title: s.title, fields: [...s.fields, ...extra.filter(k => { const h = home(k); return h === i || (h < 0 && s.title === 'Delivery'); })].map(k => all.get(k)).filter(f => !!f) }));
}
