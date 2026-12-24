/**
 * Demo data shaped exactly like the `adh serve` API, for `npm run dev:mock`,
 * screenshots and tests. spec-schema.json is a real GET /api/specs/schema response.
 */
import specSchema from './spec-schema.json';

const now = Date.now();
const ago = (min: number) => new Date(now - min * 60_000).toISOString();

const spend = (pages: number, tokens: number, cost: number | null = null) => ({ pages_scraped: pages, llm_tokens: tokens, cost_usd: cost });
export const runs = [
  { run_id: 'run_8f3a2c', job_id: 'python-docstring-qa', status: 'awaiting_approval', created_at: ago(42), updated_at: ago(6), exit_reason: null, error: null, metrics: spend(0, 46_200, 0.09), build_metrics: null, records: null },
  { run_id: 'run_71bd09', job_id: 'sql-repair-pairs', status: 'acquiring', created_at: ago(95), updated_at: ago(1), exit_reason: null, error: null, metrics: spend(412, 210_400, 0.38), build_metrics: null, records: null },
  { run_id: 'run_5e0c44', job_id: 'medical-abstract-claims', status: 'building', created_at: ago(300), updated_at: ago(3), exit_reason: null, error: null, metrics: spend(1880, 640_000, 1.12), build_metrics: null, records: null },
  { run_id: 'run_c2a913', job_id: 'rust-borrowck-explanations', status: 'succeeded', created_at: ago(1440), updated_at: ago(1300), exit_reason: 'completed', error: null, metrics: spend(1284, 412_300, 0.71), build_metrics: spend(0, 3_019_900, 4.84), records: 1612 },
  { run_id: 'run_a40e7d', job_id: 'k8s-yaml-fixes', status: 'succeeded', created_at: ago(2000), updated_at: ago(1900), exit_reason: 'completed', error: null, metrics: spend(902, 288_000, 0.52), build_metrics: null, records: null },
  { run_id: 'run_09ff12', job_id: 'legal-clause-summaries', status: 'failed', created_at: ago(3000), updated_at: ago(2950), exit_reason: 'max_llm_tokens', error: "limit 'max_llm_tokens' reached: 2000000.0 >= 2000000.0", metrics: spend(2210, 2_000_000, null), build_metrics: null, records: null },
  { run_id: 'run_3317aa', job_id: 'image-captions-street', status: 'cancelled', created_at: ago(4500), updated_at: ago(4490), exit_reason: 'cancelled', error: null, metrics: spend(64, 31_000, 0.05), build_metrics: null, records: null },
  { run_id: 'run_b1c0de', job_id: 'math-word-problems', status: 'discovering', created_at: ago(4), updated_at: ago(0.5), exit_reason: null, error: null, metrics: spend(0, 18_200, null), build_metrics: null, records: null },
];

const aspects = [
  { aspect_id: 'asp_stdlib', topic: 'Standard library functions', rationale: 'Docstrings from CPython modules give precise, verifiable answers.', keywords: ['itertools', 'functools', 'collections'] },
  { aspect_id: 'asp_numeric', topic: 'Numeric and scientific APIs', rationale: 'NumPy and SciPy docs cover argument semantics people get wrong.', keywords: ['numpy', 'broadcasting', 'dtype'] },
];
const synthesis = [{ aspect_id: 'asp_edge', topic: 'Edge cases and error behaviour', rationale: 'Sources rarely document failure modes; synthesize them.', keywords: [] }];
const src = (id: string, aspect: string, title: string, locator: string, channel: string, score: number, shape: number, quality: number, yieldN: number, extra: Record<string, unknown> = {}) => ({
  source_id: id, aspect_id: aspect, title, locator, channel, score, shape_match: shape, quality, estimated_yield: yieldN,
  license: 'PSF-2.0', license_ok: true, freshness_ok: true, published: '2025-10-07', discovered_via: 'web_search:"python docstring reference"',
  snippet: 'Return an iterator that aggregates elements from each of the iterables. The iterator stops when the shortest input iterable is exhausted.', notes: '', ...extra,
});
export const plan = {
  job_id: 'python-docstring-qa',
  aspects, synthesis_aspects: synthesis, notes: ['Searched web and datasets; ranked 9 candidates and kept the top 6.', 'Dropped 3 candidates with no license information.'],
  sources: [
    src('s1', 'asp_stdlib', 'itertools — Functions creating iterators', 'https://docs.python.org/3/library/itertools.html', 'web', 0.94, 0.88, 0.91, 420),
    src('s2', 'asp_stdlib', 'functools — Higher-order functions', 'https://docs.python.org/3/library/functools.html', 'web', 0.89, 0.84, 0.9, 260),
    src('s3', 'asp_stdlib', 'python/cpython Lib docstrings', 'hf://datasets/codeparrot/github-code-clean', 'datasets', 0.71, 0.62, 0.66, 1800, { license: 'mixed', license_ok: false, notes: 'Mixed licenses across files.' }),
    src('s4', 'asp_numeric', 'NumPy API reference', 'https://numpy.org/doc/stable/reference/index.html', 'web', 0.86, 0.79, 0.88, 640, { license: 'BSD-3-Clause' }),
    src('s5', 'asp_numeric', 'SciPy optimize tutorial', 'https://docs.scipy.org/doc/scipy/tutorial/optimize.html', 'web', 0.64, 0.55, 0.81, 150, { license: 'BSD-3-Clause', freshness_ok: false, published: '2019-02-11' }),
    src('s6', 'asp_numeric', 'Stack Overflow numpy broadcasting answers', 'https://stackoverflow.com/questions/tagged/numpy-broadcasting', 'web', 0.38, 0.41, 0.52, 90, { license: 'CC-BY-SA-4.0' }),
  ],
};

export const spec = { ...(specSchema.defaults as Record<string, unknown>), name: 'Python docstring QA', job_id: 'python-docstring-qa' };

export const datasetSummary = {
  job_id: 'rust-borrowck-explanations', engine: 'B', exit_reason: 'completed', output_format: 'parquet',
  metrics: { pages_scraped: 0, llm_tokens: 3_019_900, cost_usd: 4.84 },
  counts: { generated: 2400, generation_errors: 14, skipped_grounding: 37, accepted: 1612, accept_rate: 0.672, dropped_novelty: 210, dropped_quality: 96, dropped_verifier: 188, dropped_jury: 141, duplicates: 92, dead_lettered: 12, pii_dropped: 31, pii_redacted: 44, contaminated: 18, total_records: 1612, tokens_per_accepted_record: 1873.4, cost_per_accepted_record: 0.003002, thin_aspects: ['asp_lifetimes'] },
  counts_by_split: { train: 1290, validation: 161, test: 161 },
  coverage: { per_aspect: { asp_moves: 612, asp_borrows: 540, asp_lifetimes: 214, asp_async: 246 }, target_per_aspect: 400, thin_aspects: ['asp_lifetimes'] },
  quality: { total_records: 1612, duplicate_rate: 0.004, contamination_residual_count: 0, license_coverage: 1, schema_validation_pass_rate: 1, pii_residual_count: 2, n_media_assets: 0, total_media_seconds: 0, warnings: ['2 records still match PII patterns after redaction.'] },
  notes: ['generator skipped 37/2451 seed(s): grounding not substantive (navigation, index or unrelated pages) — improve crawl quality to raise yield'],
  dataset_dir: '/srv/adh/runs/run_c2a913/dataset',
  files: [
    { path: 'README.md', bytes: 6_120 }, { path: 'croissant.json', bytes: 9_843 }, { path: 'datasheet.md', bytes: 11_406 },
    { path: 'manifest.json', bytes: 1_204 }, { path: 'quality_report.md', bytes: 2_310 },
    { path: 'test-00000.parquet', bytes: 402_118 }, { path: 'train-00000.parquet', bytes: 3_181_772 }, { path: 'validation-00000.parquet', bytes: 398_904 },
  ],
};

/** A realistic slice of a run's telemetry: spans as started/completed pairs, bursts of tool and model calls. */
function buildEvents() {
  type Ev = { phase: string; event: string; status: string; op?: string; parent?: string; ms?: number; attributes?: Record<string, unknown> };
  const list: Ev[] = [
    { phase: 'run', event: 'run.created', status: 'started', attributes: { status: 'discovering' } },
    { phase: 'discovery', event: 'worker.started', status: 'started', op: 'w1' },
    { phase: 'discovery', event: 'phase.started', status: 'started', op: 'p1', parent: 'w1' },
  ];
  const call = (phase: string, kind: 'model' | 'tool', i: number, extra: Partial<Ev> = {}) => {
    const op = `${kind}${i}`;
    const tool = kind === 'tool' ? { tool: extra.attributes?.tool ?? 'web_search' } : { model: 'openai:gpt-4.1-mini' };
    list.push({ phase, event: `${kind}.started`, status: 'started', op, parent: 'p1', attributes: tool });
    list.push({ phase, event: `${kind}.completed`, status: extra.status ?? 'succeeded', op, parent: 'p1', ms: 400 + ((i * 397) % 2600), attributes: { ...tool, ...(extra.attributes ?? {}) } });
  };
  call('discovery', 'model', 1);
  for (let i = 0; i < 6; i++) call('discovery', 'tool', 10 + i, { attributes: { tool: 'web_search', input: `python docstring ${['itertools', 'functools', 'numpy', 'scipy', 'collections', 'typing'][i]}` } });
  call('discovery', 'model', 2);
  for (let i = 0; i < 4; i++) call('discovery', 'tool', 20 + i, { attributes: { tool: 'fetch_page' }, status: i === 2 ? 'failed' : 'succeeded' });
  list.push({ phase: 'discovery', event: 'research.batch.completed', status: 'info', attributes: { action: 'continue' } });
  call('discovery', 'model', 3);
  call('planning', 'tool', 30, { attributes: { tool: 'submit_search_plan' } });
  list.push({ phase: 'discovery', event: 'phase.completed', status: 'succeeded', op: 'p1', parent: 'w1', ms: 38_400 });
  list.push({ phase: 'discovery', event: 'worker.completed', status: 'succeeded', op: 'w1', ms: 39_100 });
  list.push({ phase: 'run', event: 'run.status_changed', status: 'info', attributes: { from: 'discovering', to: 'awaiting_approval' } });
  return list.map((e, i) => ({
    schema_version: 1, sequence: i + 1, event_id: `ev${i}`, timestamp: ago(42 - i * 0.6), run_id: 'run_8f3a2c', job_id: 'python-docstring-qa',
    phase: e.phase, event: e.event, status: e.status, operation_id: e.op ?? null, parent_operation_id: e.parent ?? null,
    duration_ms: e.ms ?? null, attributes: e.attributes ?? {},
  }));
}
export const events = buildEvents();

export const crawlJobs = [
  { job_id: 'crawl_1a2b', url: 'https://docs.djangoproject.com/en/5.0/topics/http/views/', status: 'running', n_pages: 5, pages_fetched: 14, duration: 38.2, created_at: now / 1000 - 60, saturated: false },
  { job_id: 'crawl_9f8e', url: 'https://fastapi.tiangolo.com/tutorial/', status: 'succeeded', n_pages: 8, pages_fetched: 21, duration: 71.9, created_at: now / 1000 - 7200, saturated: true },
  { job_id: 'crawl_77aa', url: 'https://docs.python.org/3/library/', status: 'failed', n_pages: 0, pages_fetched: 2, duration: 4.1, created_at: now / 1000 - 90000, saturated: false },
];
const page = (path: string, score: number, tokens: number, depth: number) => ({
  url: `https://docs.djangoproject.com/en/5.0${path}`, markdown: `# ${path.split('/').filter(Boolean).pop()}\n\nA view function, or *view* for short, is a Python function that takes a web request and returns a web response.\n\n## Example\n\n\`\`\`python\nfrom django.http import HttpResponse\n\ndef current_datetime(request):\n    return HttpResponse("ok")\n\`\`\`\n`,
  license_hint: 'BSD-3-Clause', relevance_score: score, depth, token_estimate: tokens, fetched_at: now / 1000 - 30,
});
export const crawlJob = { ...crawlJobs[0], pages: [page('/topics/http/views/', 0.91, 2310, 0), page('/topics/class-based-views/', 0.84, 3120, 1), page('/ref/request-response/', 0.77, 5400, 1), page('/topics/http/shortcuts/', 0.62, 1490, 1), page('/topics/http/decorators/', 0.48, 980, 2)] };
export const crawlEvents = [
  { timestamp: now / 1000 - 38, url: crawlJob.url, verdict: 'running', metadata: { depth: 0 } },
  ...crawlJob.pages.map((p, i) => ({ timestamp: now / 1000 - 35 + i * 5, url: p.url, verdict: 'kept', metadata: { score: p.relevance_score } })),
  { timestamp: now / 1000 - 20, url: 'https://docs.djangoproject.com/en/5.0/releases/', verdict: 'dropped', metadata: { judge: 'bm25', score: 0.12, threshold: 0.35 } },
  { timestamp: now / 1000 - 18, url: 'https://docs.djangoproject.com/fr/5.0/topics/http/views/', verdict: 'pruned', metadata: { reason: 'locale not allowed' } },
  { timestamp: now / 1000 - 12, url: 'https://docs.djangoproject.com/en/5.0/internals/', verdict: 'dropped', metadata: { judge: 'bm25', score: 0.21, threshold: 0.35 } },
  { timestamp: now / 1000 - 6, url: 'https://code.djangoproject.com/timeline', verdict: 'failed', metadata: { error: 'HTTP 503' } },
];

export { specSchema };

/** Route a mock request. Returns [status, body] or null when unhandled. */
export function route(method: string, url: string): [number, unknown] | null {
  const { pathname } = new URL(url, 'http://x');
  const m = (re: RegExp) => pathname.match(re);
  if (pathname === '/api/healthz') return [200, { status: 'ok', auth_enabled: false, crawl_jobs: { running: 1 } }];
  if (pathname === '/api/specs/schema') return [200, specSchema];
  if (pathname === '/api/specs/validate' || pathname === '/api/specs/import') return [200, { valid: true, errors: [], warnings: [], spec, draft: spec, yaml_text: 'name: Python docstring QA\n' }];
  if (pathname === '/api/runs' && method === 'GET') return [200, runs];
  if (pathname === '/api/runs' && method === 'POST') return [202, runs[7]];
  let r;
  if ((r = m(/^\/api\/runs\/([^/]+)$/))) {
    const run = runs.find(x => x.run_id === r![1]);
    if (!run) return [404, { detail: 'Run not found' }];
    const hasPlan = !['discovering'].includes(run.status) && !(run.status === 'cancelled');
    const { build_metrics: _b, records: _r, ...summary } = run;
    return [200, { ...summary, plan: hasPlan ? { ...plan, job_id: run.job_id } : null, notes: hasPlan ? ['Approved 5 of 6 sources.', 'Acquired 1,284 pages into corpus/.'] : [] }];
  }
  if ((r = m(/^\/api\/runs\/([^/]+)\/events$/))) {
    const after = Number(new URL(url, 'http://x').searchParams.get('after') ?? 0);
    return [200, events.filter(e => e.sequence > after)];
  }
  if ((r = m(/^\/api\/runs\/([^/]+)\/spec$/))) {
    const base = (spec as Record<string, unknown>).limits as Record<string, unknown>;
    const limits = r[1] === 'run_09ff12' ? { ...base, max_llm_tokens: 2_000_000 } : base;
    return [200, { ...spec, limits, job_id: runs.find(x => x.run_id === r![1])?.job_id ?? spec.job_id }];
  }
  if ((r = m(/^\/api\/runs\/([^/]+)\/dataset$/))) return r[1] === 'run_c2a913' ? [200, datasetSummary] : [404, { detail: 'No dataset summary' }];
  if ((r = m(/^\/api\/runs\/([^/]+)\/(approve|cancel|build|restart)$/))) return [202, { ...runs.find(x => x.run_id === r![1]), status: r[2] === 'build' ? 'building' : r[2] === 'cancel' ? 'cancelled' : 'acquiring' }];
  if (pathname === '/api/crawl/jobs' && method === 'GET') return [200, crawlJobs];
  if (pathname === '/api/crawl/jobs' && method === 'POST') return [202, { job_id: 'crawl_1a2b' }];
  if (pathname === '/api/crawl/usage') return [200, { llm: { calls: 214, total_tokens: 398_420, total_input_tokens: 352_100, total_output_tokens: 46_320 }, jobs: { running: 1, succeeded: 14, failed: 2, cancelled: 1 } }];
  if ((r = m(/^\/api\/crawl\/jobs\/([^/]+)\/events$/))) {
    const since = Number(new URL(url, 'http://x').searchParams.get('since') ?? 0);
    const log = crawlJobs.find(j => j.job_id === r![1])?.status === 'failed' ? [] : crawlEvents;
    return [200, { events: log.slice(since), next_since: log.length }];
  }
  if ((r = m(/^\/api\/crawl\/jobs\/([^/]+)\/cancel$/))) return [200, { cancelled: true }];
  if ((r = m(/^\/api\/crawl\/jobs\/([^/]+)$/))) {
    const row = crawlJobs.find(j => j.job_id === r![1]);
    if (!row) return [404, { detail: 'Job not found' }];
    return [200, { ...row, pages: row.status === 'failed' ? [] : crawlJob.pages, n_pages: row.status === 'failed' ? 0 : crawlJob.pages.length }];
  }
  return null;
}
