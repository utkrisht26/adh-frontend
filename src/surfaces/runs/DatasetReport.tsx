import type { useBuild } from '../../lib/runs';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { Check, Copy, Download, Hammer } from 'lucide-react';
import type { DatasetFile, DatasetSummary } from '../../lib/api';
import { attrition } from '../../lib/pipeline';
import { describeOutcome } from '../../lib/outcome';
import { Sieve } from '../../components/Sieve';
import { downloadFile, formatBytes, formatCompact, formatCost, formatDuration, formatNumber, formatPercent } from '../../lib/format';
import { Button, CountUp, Section, Stat } from '../../components/ui';

type Quality = NonNullable<DatasetSummary['quality']>;
const QUALITY: { key: keyof Quality; label: string; format: (v: number) => string; fails?: (v: number) => boolean }[] = [
  { key: 'schema_validation_pass_rate', label: 'Schema validation', format: v => formatPercent(v), fails: v => v < 1 },
  { key: 'pii_residual_count', label: 'PII left', format: v => formatNumber(v), fails: v => v > 0 },
  { key: 'contamination_residual_count', label: 'Eval overlap left', format: v => formatNumber(v), fails: v => v > 0 },
  { key: 'duplicate_rate', label: 'Duplicate rate', format: v => formatPercent(v) },
  { key: 'license_coverage', label: 'License coverage', format: v => formatPercent(v) },
];

export function DatasetReport({ runId, status, summary, brief, build }: { runId: string; status: string; summary: DatasetSummary; brief?: boolean; build?: ReturnType<typeof useBuild> }) {
  const c = summary.counts ?? {};
  const quality = summary.quality ?? null;
  const failing = quality ? QUALITY.filter(q => typeof quality[q.key] === 'number' && q.fails?.(quality[q.key] as number)) : [];

  if (brief) return <Section title="Dataset" aside={<Link to={`/runs/${runId}?view=dataset`}>Full report</Link>}>
    <div className="stack stack--tight">
      <Attrition summary={summary} />
      {failing.length > 0 && <p className="bad-text">Quality gate failed: {failing.map(f => f.label).join(', ')}.</p>}
    </div>
  </Section>;

  const a = attrition(summary);
  const losses = a.groups.filter(g => g.total > 0);
  const sieveLabel = `${a.shipped ?? 0} shipped; ${losses.map(g => `${g.total} lost to ${g.label}`).join('; ')}`;
  const outcome = describeOutcome(summary.exit_reason);
  const media = quality?.n_media_assets ?? 0;
  const skipped = c.skipped_grounding ?? 0;
  const errors = c.generation_errors ?? 0;
  const spent = summary.metrics;
  return <div className="stack report">
    <div className="report__strip">
      <p className="muted">{summary.output_format ? <>Written as <strong>{summary.output_format}</strong></> : 'Output format not recorded'}
        {media > 0 && <>, with <strong className="num">{media.toLocaleString()}</strong> media {media === 1 ? 'file' : 'files'}{quality?.total_media_seconds ? <> totalling <strong className="num">{formatDuration(quality.total_media_seconds)}</strong></> : null}</>}
.{outcome?.notable && <> <strong>{outcome.title}.</strong> {outcome.text}</>}</p>
      <span className="toolbar__spacer" />
      <Button size="s" onClick={() => downloadFile(`${runId}-dataset-summary.json`, JSON.stringify(summary, null, 2))}><Download size={13} />Download summary</Button>
      {status === 'succeeded' && build && <Button size="s" onClick={() => build.mutate()} disabled={build.isPending}><Hammer size={13} />{build.isPending ? 'Starting…' : 'Resume build'}</Button>}
    </div>
    <section className="card sieve-card" aria-label="Where the records went">
      <div className="sieve-card__intro">
        <h2 className="card__title">Where the records went</h2>
        <p className="big-number"><CountUp value={a.shipped} fromZero /></p>
        <p className="sieve-card__of">records shipped{a.generated != null && <> of {formatNumber(a.generated)} generated</>}</p>
        <p className="muted sieve-card__text">Every record falls through the same checks in order. Each mesh catches what fails it.</p>
        {(skipped > 0 || errors > 0) && <div className="sieve-card__before">
          <p className="sieve-card__before-title">Never generated</p>
          <ul>
            {skipped > 0 && <li><span className="num">{skipped.toLocaleString()}</span> source {skipped === 1 ? 'passage was' : 'passages were'} skipped as unusable (navigation, index or off-topic pages).</li>}
            {errors > 0 && <li><span className="num">{errors.toLocaleString()}</span> failed when the model was asked to write {errors === 1 ? 'it' : 'them'}.</li>}
          </ul>
        </div>}
        <dl className="stats sieve-card__stats">
          <Stat label="Accept rate" value={formatPercent(c.accept_rate)} />
          <Stat label="Cost per record" value={formatCost(c.cost_per_accepted_record, 4)} />
          <Stat label="Tokens per record" value={formatNumber(c.tokens_per_accepted_record != null ? Math.round(c.tokens_per_accepted_record) : null)} />
          <Stat label="Build spend" value={spent?.cost_usd != null ? formatCost(spent.cost_usd) : spent?.llm_tokens ? `${formatCompact(spent.llm_tokens)} tokens` : '—'} />
        </dl>
      </div>
      {a.generated == null && a.shipped == null ? <p className="faint">This summary has no record counts.</p> : <Sieve attrition={a} label={sieveLabel} />}
    </section>
    {(a.unaccounted != null && a.unaccounted < 0 || (c.pii_redacted ?? 0) > 0) && <div className="report__fine faint">
      {a.unaccounted != null && a.unaccounted < 0 && <p>Reported drops exceed generated minus shipped by {Math.abs(a.unaccounted).toLocaleString()}; some records were counted at more than one stage.</p>}
      {(c.pii_redacted ?? 0) > 0 && <p>{(c.pii_redacted ?? 0).toLocaleString()} shipped records had PII redacted rather than removed.</p>}
    </div>}
    {quality && <section aria-label="Quality gate" className="qgate-wrap">
      <div className="block-head"><h2 className="block-title">Quality gate</h2>{failing.length ? <span className="bad-text">{failing.length} failed</span> : <span className="ok-text">Passed</span>}</div>
      <dl className="qgate">{QUALITY.map(q => { const v = quality[q.key]; const n = typeof v === 'number' ? v : null; const bad = n != null && !!q.fails?.(n);
        return <div key={q.key} className={bad ? 'qgate__cell qgate__cell--bad' : 'qgate__cell'}><dt>{q.label}</dt><dd className="num">{n == null ? '—' : q.format(n)}</dd>{bad && <dd className="qgate__note">Failed the gate</dd>}</div>; })}</dl>
      {!!quality.warnings?.length && <ul className="warnings">{quality.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
    </section>}
    <div className="run-grid run-grid--even">
      <Files summary={summary} />
      <Section title="Splits"><Splits counts={summary.counts_by_split ?? quality?.counts_by_split ?? {}} /></Section>
    </div>
    <CoverageBars summary={summary} />
    {!!summary.notes?.length && <Section title="Build notes"><ul className="notes">{summary.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></Section>}
  </div>;
}

/** One bar the width of everything generated: shipped first, then each loss in pipeline order. */
export function Attrition({ summary }: { summary: DatasetSummary }) {
  const a = attrition(summary);
  const piiRedacted = summary.counts?.pii_redacted ?? 0;
  if (a.generated == null && a.shipped == null) return <p className="faint">This summary has no record counts.</p>;
  const losses = a.groups.filter(g => g.total > 0);
  const extra = a.unaccounted != null && a.unaccounted > 0 ? a.unaccounted : 0;
  const total = Math.max(1, (a.shipped ?? 0) + losses.reduce((s, g) => s + g.total, 0) + extra);
  const pct = (n: number) => `${(n / total) * 100}%`;
  return <div className="attrition">
    <p className="attrition__headline num"><strong>{formatNumber(a.shipped)}</strong> shipped <span className="faint">of {formatNumber(a.generated)} generated</span></p>
    <div className="attrition__bar" role="img" aria-label={`${a.shipped ?? 0} shipped; ${losses.map(g => `${g.total} lost to ${g.label}`).join('; ')}`}>
      {(a.shipped ?? 0) > 0 && <span className="attrition__seg attrition__seg--shipped" style={{ width: pct(a.shipped!) }} />}
      {losses.map(g => <span key={g.key} className={`attrition__seg attrition__seg--${g.key}`} style={{ width: pct(g.total) }} title={`${g.label}: ${g.total.toLocaleString()}`} />)}
      {extra > 0 && <span className="attrition__seg attrition__seg--other" style={{ width: pct(extra) }} title={`Not itemised: ${extra.toLocaleString()}`} />}
    </div>
    <ul className="attrition__legend">
      <li><span className="swatch attrition__seg--shipped" />Shipped<span className="num">{formatNumber(a.shipped)}</span></li>
      {losses.map(g => <li key={g.key} title={g.parts.map(p => `${p.label}: ${p.n.toLocaleString()}`).join(', ')}><span className={`swatch attrition__seg--${g.key}`} />{g.label}<span className="num">{g.total.toLocaleString()}</span></li>)}
      {extra > 0 && <li><span className="swatch attrition__seg--other" />Not itemised<span className="num">{extra.toLocaleString()}</span></li>}
    </ul>
    {a.unaccounted != null && a.unaccounted < 0 && <p className="faint attrition__fine">Reported drops exceed generated minus shipped by {Math.abs(a.unaccounted).toLocaleString()}; some records were counted at more than one stage.</p>}
    {piiRedacted > 0 && <p className="faint attrition__fine">{piiRedacted.toLocaleString()} shipped records had PII redacted rather than removed.</p>}
  </div>;
}

const FILE_KIND: Record<string, string> = {
  'README.md': 'Dataset card', 'datasheet.md': 'Datasheet', 'croissant.json': 'Croissant metadata',
  'quality_report.md': 'Quality report', 'manifest.json': 'Manifest',
};
function fileKind(f: DatasetFile): string {
  if (f.path.endsWith('/')) return `${(f.files ?? 0).toLocaleString()} media ${f.files === 1 ? 'file' : 'files'}`;
  if (FILE_KIND[f.path]) return FILE_KIND[f.path];
  const split = f.path.match(/^([a-z]+)[-_.]/i)?.[1];
  if (/\.(parquet|jsonl|json|arrow|csv)$/i.test(f.path)) return split ? `Records, ${split}` : 'Records';
  return '';
}

/** Where the dataset is on the server and what's in it. */
function Files({ summary }: { summary: DatasetSummary }) {
  const [copied, setCopied] = useState(false);
  const files = summary.files ?? [];
  const total = files.reduce((n, f) => n + f.bytes, 0);
  const copy = () => { if (!summary.dataset_dir) return; void navigator.clipboard?.writeText(summary.dataset_dir).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }); };
  return <Section title="Files" aside={files.length ? formatBytes(total) : undefined} className="files">
    {!files.length ? <p className="faint">This build didn’t record its files. Rebuild with the current server to list them.</p> : <>
      {summary.dataset_dir && <div className="files__where">
        <span className="data files__path" title={summary.dataset_dir}>{summary.dataset_dir}</span>
        <Button size="s" variant="ghost" onClick={copy} aria-label="Copy folder path">{copied ? <Check size={13} /> : <Copy size={13} />}{copied ? 'Copied' : 'Copy path'}</Button>
      </div>}
      <ul className="files__list">{files.map(f => <li key={f.path}>
        <span className="data files__name">{f.path}</span>
        <span className="faint files__kind">{fileKind(f)}</span>
        <span className="num muted files__size">{formatBytes(f.bytes)}</span>
      </li>)}</ul>
    </>}
  </Section>;
}

function Splits({ counts }: { counts: Record<string, number> }) {
  const entries = Object.entries(counts);
  const total = entries.reduce((s, [, n]) => s + n, 0);
  if (!total) return <p className="faint">No split counts recorded.</p>;
  return <div className="splits">
    <div className="splits__bar">{entries.map(([k, n], i) => <span key={k} style={{ width: `${(n / total) * 100}%`, background: `var(--split-${(i % 4) + 1})` }} title={`${k}: ${n.toLocaleString()}`} />)}</div>
    <dl className="splits__legend">{entries.map(([k, n], i) => <div key={k}><dt><span className="swatch" style={{ background: `var(--split-${(i % 4) + 1})` }} />{k}</dt><dd className="num">{n.toLocaleString()} <span className="faint">{((n / total) * 100).toFixed(0)}%</span></dd></div>)}</dl>
  </div>;
}

function CoverageBars({ summary }: { summary: DatasetSummary }) {
  const per = Object.entries(summary.coverage?.per_aspect ?? {});
  if (!per.length) return null;
  const target = summary.coverage?.target_per_aspect;
  const thin = new Set([...(summary.coverage?.thin_aspects ?? []), ...(summary.counts?.thin_aspects ?? [])]);
  const max = Math.max(target ?? 0, ...per.map(([, n]) => n), 1);
  return <Section title="Coverage by aspect" aside={target ? `Target ${Math.round(target).toLocaleString()} each` : undefined}>
    <ul className="coverage">{per.map(([id, n]) => <li key={id} className={thin.has(id) ? 'coverage__row coverage__row--thin' : 'coverage__row'}>
      <span className="coverage__id truncate" title={id}>{id}</span>
      <span className="coverage__track">{target ? <span className="coverage__target" style={{ left: `${(target / max) * 100}%` }} /> : null}<span className="coverage__fill" style={{ width: `${(n / max) * 100}%` }} /></span>
      <span className="num coverage__n">{n.toLocaleString()}</span>
      <span className="coverage__flag">{thin.has(id) ? 'Thin' : ''}</span>
    </li>)}</ul>
  </Section>;
}
