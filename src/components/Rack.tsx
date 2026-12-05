import type { Stage, StageState } from '../lib/pipeline';

const STATE_TEXT: Record<StageState, string> = { done: 'done', current: 'in progress', waiting: 'waiting for you', stopped: 'stopped', todo: 'not started' };

function Wave() {
  return <svg className="vial__wave" viewBox="0 0 200 10" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 5 Q12.5 0 25 5 T50 5 T75 5 T100 5 T125 5 T150 5 T175 5 T200 5 V10 H0Z" />
  </svg>;
}

/** One pipeline stage as a vial: it fills as the stage completes and ripples while it works. */
export function Vial({ state, delay = 0 }: { state: StageState; delay?: number }) {
  return <span className={`vial vial--${state}`} aria-hidden="true">
    <span className="vial__liquid" style={{ animationDelay: `${delay}s` }}><Wave /></span>
  </span>;
}

/**
 * The five-stage pipeline every run travels, as a rack of vials.
 * Teal is the machine at work, ochre waits on a person, rose marks where a run stopped.
 */
export function Rack({ stages, size = 'm' }: { stages: Stage[]; size?: 'xs' | 's' | 'm' | 'l' }) {
  const label = stages.map(s => `${s.label}: ${s.note ?? STATE_TEXT[s.state]}`).join(', ');
  if (size === 'xs') {
    return <span className="rack rack--xs" role="img" aria-label={label}>
      {stages.map(s => <span key={s.key} title={`${s.label}${s.note ? `: ${s.note}` : ''}`}><Vial state={s.state} /></span>)}
    </span>;
  }
  return <ol className={`rack rack--${size}`} aria-label="Pipeline">
    {stages.map((s, i) => <li key={s.key} className={`rack__stage rack__stage--${s.state}`} aria-current={s.state === 'current' || s.state === 'waiting' ? 'step' : undefined} title={s.note}>
      <Vial state={s.state} delay={i * 0.1} />
      <span className="rack__label">{s.label}</span>
      <span className="sr-only">{s.note ?? STATE_TEXT[s.state]}</span>
    </li>)}
  </ol>;
}

const BUBBLES = [[18, 0, 8], [52, 0.7, 6], [34, 1.3, 10], [70, 1.9, 7], [26, 2.5, 5], [60, 2.9, 9]] as const;

/** The stage a live run is in, drawn large: liquid at `level` (0–1), bubbling while `active`. */
export function LiveVial({ level, tone = 'reagent', active = true, label }: { level: number; tone?: 'reagent' | 'ochre' | 'stain'; active?: boolean; label: string }) {
  const pct = Math.max(0.06, Math.min(1, level)) * 100;
  return <span className={`live-vial live-vial--${tone}${active ? ' live-vial--active' : ''}`} role="img" aria-label={label}>
    <span className="live-vial__liquid" style={{ height: `${pct}%` }}>
      <Wave />
      {active && BUBBLES.map(([x, d, s], i) => <span key={i} className="live-vial__bubble" style={{ left: x, animationDelay: `${d}s`, width: s, height: s }} />)}
    </span>
  </span>;
}
