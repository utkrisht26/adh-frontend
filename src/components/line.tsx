import type { Stage, StageState } from '../lib/pipeline';
import { STAGE_LABELS } from '../lib/pipeline';

const WORDS: Record<StageState, string> = { done: 'Done', current: 'Now', waiting: 'Waiting for you', stopped: 'Stopped here', todo: 'Later' };

/** The five stops of a run as one line across the page. */
export function StageLine({ stages }: { stages: Stage[] }) {
  return <ol className="stops" aria-label="How far this run is">{stages.map(s => <li key={s.key} className={`stop--${s.state}`} aria-current={s.state === 'current' || s.state === 'waiting' ? 'step' : undefined}>
    <i aria-hidden="true" /><b>{s.label}</b><small>{s.note ?? WORDS[s.state]}</small>
  </li>)}</ol>;
}

/** The same line small, for a table row. */
export function StageDots({ stages }: { stages: Stage[] }) {
  const at = stages.find(s => s.state !== 'done');
  const label = !at ? 'Reached the end' : at.state === 'stopped' ? `Stopped at ${at.label}` : `Got as far as ${at.label}`;
  return <span className="dots" role="img" aria-label={label}>{stages.map(s => <i key={s.key} className={`stop--${s.state}`} />)}</span>;
}

/** Name boards over the five columns of the map. */
export function StageBoards() {
  return <div className="boards wrap" aria-hidden="true"><div className="lanes">{STAGE_LABELS.map(s => <b key={s}>{s}</b>)}</div></div>;
}

/** A word in split-flap letters, as on a departure board. */
export function Flap({ word, tone }: { word: string; tone?: 'bad' | 'wait' }) {
  return <span className={`flap${tone ? ` flap--${tone}` : ''}`}>
    <span className="sr-only">{word}</span>
    {[...word].map((c, i) => <i key={i} aria-hidden="true" style={{ animationDelay: `${i * 40}ms` }}>{c === ' ' ? '\u00a0' : c}</i>)}
  </span>;
}

/** Crates in a row. `n` is already in crates: see scene/crates.ts. */
export function Crates({ n, gray }: { n: number; gray?: boolean }) {
  return <span className={gray ? 'crates crates--gray' : 'crates'} aria-hidden="true">{Array.from({ length: Math.min(n, 400) }, (_, i) => <u key={i} />)}</span>;
}

export interface LimitRow { label: string; value: number; limit?: number | null; show: (v: number) => string; unknown?: boolean }

/** Limits drawn as journeys: the small engine is how far along the line this run is. */
export function LimitLines({ rows }: { rows: LimitRow[] }) {
  return <ul className="limits">{rows.map(r => {
    const capped = r.limit != null && r.limit > 0;
    const share = capped && !r.unknown ? r.value / r.limit! : 0;
    return <li key={r.label} className={share >= 1 ? 'limits__hit' : undefined}>
      <span>{r.label}</span>
      {capped
        ? <i role="meter" aria-label={r.label} aria-valuemin={0} aria-valuemax={r.limit!} aria-valuenow={r.unknown ? undefined : Math.min(r.value, r.limit!)} aria-valuetext={r.unknown ? 'Not reported' : `${r.show(r.value)} of ${r.show(r.limit!)}`}>{!r.unknown && <u style={{ left: `${Math.min(100, share * 100)}%` }} />}</i>
        : <i className="limits__open" aria-hidden="true" />}
      <b className="num">{r.unknown ? 'Not reported' : r.show(r.value)}</b>
      <small>{capped ? `of ${r.show(r.limit!)}` : 'no limit'}</small>
    </li>;
  })}</ul>;
}

export interface Bar { id: string; label: string; value: number; of: number; shown: string; warn?: string }
export function Bars({ rows }: { rows: Bar[] }) {
  return <ul className="bars">{rows.map(r => <li key={r.id}><span className="break">{r.label}</span><i aria-hidden="true"><u style={{ width: `${r.of ? Math.min(100, (r.value / r.of) * 100) : 0}%` }} /></i><b className="num">{r.shown}</b>{r.warn && <em>{r.warn}</em>}</li>)}</ul>;
}
