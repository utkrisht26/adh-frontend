import type { CSSProperties } from 'react';
import { Copy, Download, Hammer } from 'lucide-react';
import type { DatasetFile, DatasetSummary, MetricsOut } from '../../lib/api';
import { attrition, type Attrition } from '../../lib/pipeline';
import { describeOutcome } from '../../lib/outcome';
import { lossesOf, reportCrate, type Loss } from '../../lib/report';
import type { useBuild } from '../../lib/runs';
import { capitalize, downloadFile, formatBytes, formatCompact, formatCost, formatDuration, formatNumber, formatPercent, plural } from '../../lib/format';
import { cratesFor } from '../../scene/crates';
import { lossAt } from '../../scene/scenes';
import { Sidings } from '../../scene/Art';
import { Bars, Crates } from '../../components/line';
import { Button, Facts, Note, Problem, useCopy } from '../../components/ui';

type Quality = NonNullable<DatasetSummary['quality']>;
/** The final checks. `bad` marks the ones a finished dataset has to pass, with what to do about it. */
const CHECKS: { key: keyof Quality; label: string; shown: (v: number) => string; bad?: (v: number) => string | false }[] = [
  { key: 'schema_validation_pass_rate', label: 'Matches the schema', shown: v => (v === 1 ? 'All records' : formatPercent(v)), bad: v => v < 1 && `${formatPercent(1 - v)} of the records don’t match the schema.` },
  { key: 'pii_residual_count', label: 'Personal details left', shown: v => (v ? plural(v, 'record') : 'None'), bad: v => v > 0 && `${plural(v, 'record')} still ${v === 1 ? 'looks like it holds' : 'look like they hold'} personal details. Read ${v === 1 ? 'it' : 'them'} before you share this.` },
  { key: 'contamination_residual_count', label: 'Overlap with test sets', shown: v => (v ? plural(v, 'record') : 'None'), bad: v => v > 0 && `${plural(v, 'record')} also ${v === 1 ? 'appears' : 'appear'} in a test set you wanted kept out.` },
  { key: 'duplicate_rate', label: 'Duplicates left', shown: v => (v ? formatPercent(v) : 'None') },
  { key: 'license_coverage', label: 'Licenses known', shown: v => (v === 1 ? 'All records' : formatPercent(v)) },
];

const Items = ({ losses, crate, at }: { losses: Loss[]; crate: number; at?: boolean }) => <ol>{losses.map((l, i) => <li key={l.key} style={at ? { '--at': `${lossAt(i, losses.length) * 100}%`, '--room': `${(lossAt(1, losses.length) - lossAt(0, losses.length)) * 100 - 0.8}%` } as CSSProperties : undefined}>
  <b>{l.n.toLocaleString()}</b><span>{l.label}</span>{l.detail && <small>{l.detail}</small>}<Crates gray n={cratesFor(l.n, crate)} />
</li>)}</ol>;

/** The words under the picture of a finished run: each siding, then the platform. */
export function LossesUnderHero({ a }: { a: Attrition }) {
  const crate = reportCrate(a);
  return <section className="losses losses--hero" aria-label="Where the records went" style={{ '--n': lossesOf(a).length } as CSSProperties}>
    <Items losses={lossesOf(a)} crate={crate} at />
    <p><b>{formatNumber(a.shipped)}</b><span>on the platform</span><small>One crate is {plural(crate, 'record')}</small></p>
  </section>;
}

export function LossesRow({ a }: { a: Attrition }) {
  const losses = lossesOf(a); const crate = reportCrate(a);
  if (!losses.length) return null;
  return <section className="losses losses--row" aria-label="Where the records went" style={{ '--n': losses.length } as CSSProperties}>
    <Sidings lost={losses.map(l => cratesFor(l.n, crate))} /><Items losses={losses} crate={crate} />
  </section>;
}

const FILE_KIND: Record<string, string> = {
  'README.md': 'Dataset card', 'datasheet.md': 'Datasheet', 'croissant.json': 'Croissant metadata',
  'quality_report.md': 'Quality report', 'manifest.json': 'Manifest',
};
function fileKind(f: DatasetFile): string {
  if (f.path.endsWith('/')) return plural(f.files ?? 0, 'media file');
  if (FILE_KIND[f.path]) return FILE_KIND[f.path];
  const split = f.path.match(/^([a-z]+)[-_.]/i)?.[1];
  if (/\.(parquet|jsonl|json|arrow|csv)$/i.test(f.path)) return split ? `Records, ${split}` : 'Records';
  return 'About the dataset';
}
const topicName = (id: string) => capitalize(id.replace(/^asp(ect)?[_-]/, '').replaceAll(/[_-]+/g, ' '));

/** Everything the build wrote down about a finished dataset. The losses are drawn by whoever shows this. */
export function DatasetReport({ runId, status, summary, build, gathering, topics }: { runId: string; status: string; summary: DatasetSummary; build?: ReturnType<typeof useBuild>; gathering?: MetricsOut | null; topics?: Map<string, string> }) {
  const [copied, copy] = useCopy();
  const c = summary.counts ?? {};
  const quality = summary.quality ?? null;
  const a = attrition(summary);
  const num = (k: keyof Quality) => (typeof quality?.[k] === 'number' ? (quality[k] as number) : null);
  const failing = CHECKS.map(q => { const v = num(q.key); return v == null ? false : q.bad?.(v) ?? false; }).filter((x): x is string => !!x);
  const outcome = describeOutcome(summary.exit_reason);
  const spent = summary.metrics;
  const spend = (m?: Partial<MetricsOut> | null) => (!m || !m.llm_tokens ? 'Nothing' : m.cost_usd != null ? formatCost(m.cost_usd) : `${formatCompact(m.llm_tokens)} tokens`);

  const per = Object.entries(summary.coverage?.per_aspect ?? {});
  const target = summary.coverage?.target_per_aspect;
  const thin = new Set([...(summary.coverage?.thin_aspects ?? []), ...(c.thin_aspects ?? [])]);
  const most = Math.max(target ?? 0, 1, ...per.map(([, n]) => n));
  const splits = Object.entries(summary.counts_by_split ?? quality?.counts_by_split ?? {});
  const inSplits = splits.reduce((n, [, v]) => n + v, 0);
  const files = summary.files ?? [];
  const media = quality?.n_media_assets ?? 0;
  const skipped = c.skipped_grounding ?? 0; const errors = c.generation_errors ?? 0; const hidden = c.pii_redacted ?? 0;

  return <div className="report">
    {outcome?.notable && summary.exit_reason !== 'no_records' && <Note title={outcome.title}><p>{outcome.text}</p></Note>}
    {a.unaccounted != null && a.unaccounted < 0 && <Note title="The counts don’t add up"><p>The build counted {plural(-a.unaccounted, 'record')} more than once, so the losses add up to more than went missing.</p></Note>}
    <div className="cols3">
      <section><h2>What it covers</h2>{per.length
        ? <Bars rows={per.map(([id, n]) => ({ id, label: topics?.get(id) ?? topicName(id), value: n, of: most, shown: n.toLocaleString(), warn: thin.has(id) ? `Thin${target ? `, the target was ${Math.round(target).toLocaleString()}` : ''}` : undefined }))} />
        : <p className="hint">The build didn’t record this.</p>}
        {inSplits > 0 && <Facts rows={splits.map(([k, n]) => [`In ${k}`, `${n.toLocaleString()}, ${Math.round((n / inSplits) * 100)}%`] as const)} />}
      </section>
      <section><h2>Checks at the end</h2>{!quality ? <p className="hint">The build didn’t record any checks.</p> : <>
        {failing.length > 0 ? <Note title={failing.length === 1 ? 'One check failed' : `${failing.length} checks failed`}>{failing.map(f => <p key={f}>{f}</p>)}</Note> : <Note tone="good" title="Every check passed" />}
        <Facts rows={CHECKS.map(q => { const v = num(q.key); return [q.label, v == null ? 'Not checked' : q.shown(v)] as const; })} />
        {!!quality.warnings?.length && <ul className="bullets">{quality.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
      </>}</section>
      <section><h2>What it cost</h2><Facts rows={[
        gathering && ['Gathering', spend(gathering)], ['Building', spend(spent)],
        ['Per record, to build', c.cost_per_accepted_record != null ? formatCost(c.cost_per_accepted_record, c.cost_per_accepted_record < 0.1 ? 4 : 2) : 'Not reported'],
        ['Tokens per record', c.tokens_per_accepted_record != null ? Math.round(c.tokens_per_accepted_record).toLocaleString() : 'Not recorded'],
        ['Records kept', c.accept_rate != null ? formatPercent(c.accept_rate) : 'Not recorded'],
      ]} /></section>
    </div>
    <section>
      <div className="head"><h2>Files</h2>
        {summary.dataset_dir && <Button title={summary.dataset_dir} onClick={() => copy(summary.dataset_dir!)}><Copy size={18} />{copied ? 'Copied' : 'Copy the folder path'}</Button>}
        <Button onClick={() => downloadFile(`${runId}-dataset-summary.json`, JSON.stringify(summary, null, 2))}><Download size={18} />Download the summary</Button>
        {status === 'succeeded' && build && <Button onClick={() => build.mutate()} disabled={build.isPending}><Hammer size={18} />{build.isPending ? 'Starting…' : 'Continue the build'}</Button>}
      </div>
      {build?.isError && <Problem title="The build didn’t start" error={build.error} />}
      <p className="hint break">{summary.output_format ? `Written as ${summary.output_format}` : 'The build didn’t record its format'}{media > 0 && `, with ${plural(media, 'media file')}${quality?.total_media_seconds ? ` that play for ${formatDuration(quality.total_media_seconds)}` : ''}`}{files.length > 0 && `, ${formatBytes(files.reduce((n, f) => n + f.bytes, 0))} in all`}.{summary.dataset_dir && <> On the server, in <code>{summary.dataset_dir}</code>.</>}</p>
      {files.length ? <div className="scroll-x"><table className="table files">
        <thead><tr><th scope="col">File</th><th scope="col">Holds</th><th scope="col" className="r">Size</th></tr></thead>
        <tbody>{files.map(f => <tr key={f.path}><td><b className="break">{f.path}</b></td><td>{fileKind(f)}</td><td className="r">{formatBytes(f.bytes)}</td></tr>)}</tbody>
      </table></div> : <p className="hint">This build didn’t record its files. Build again with the current server to list them.</p>}
    </section>
    {(skipped > 0 || errors > 0 || hidden > 0) && <p className="hint">
      {(skipped > 0 || errors > 0) && `Before the first check, ${[skipped > 0 && `${plural(skipped, 'passage')} ${skipped === 1 ? 'was' : 'were'} unusable`, errors > 0 && `${errors.toLocaleString()} failed while being written`].filter(Boolean).join(' and ')}. `}
      {hidden > 0 && `In ${plural(hidden, 'record')}, personal details were hidden.`}
    </p>}
    {!!summary.notes?.length && <section><h2>Notes from the build</h2><ul className="bullets">{summary.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></section>}
  </div>;
}
