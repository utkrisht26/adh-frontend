import { Check, X } from 'lucide-react';
import type { Stage } from '../lib/pipeline';

/** The five-stage pipeline every run travels. Amber marks a stage waiting on a person. */
export function StageRail({ stages, compact }: { stages: Stage[]; compact?: boolean }) {
  const label = stages.map(s => `${s.label}: ${s.state === 'todo' ? 'not started' : s.state}`).join(', ');
  if (compact) {
    return <span className="mini-rail" role="img" aria-label={label}>
      {stages.map(s => <span key={s.key} className={`mini-rail__seg mini-rail__seg--${s.state}`} title={`${s.label}${s.note ? ` (${s.note})` : ''}`} />)}
    </span>;
  }
  return <ol className="rail" aria-label="Pipeline">
    {stages.map((s, i) => <li key={s.key} className={`rail__stage rail__stage--${s.state}`} aria-current={s.state === 'current' || s.state === 'waiting' ? 'step' : undefined}>
      <span className="rail__node" aria-hidden="true">
        {s.state === 'done' ? <Check size={12} strokeWidth={3} /> : s.state === 'stopped' ? <X size={12} strokeWidth={3} /> : i + 1}
      </span>
      <span className="rail__text"><span className="rail__label">{s.label}</span><span className="rail__note">{s.note ?? (s.state === 'done' ? 'Done' : '')}</span></span>
    </li>)}
  </ol>;
}
