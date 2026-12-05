import type { CSSProperties } from 'react';
import type { Attrition } from '../lib/pipeline';
import { formatNumber } from '../lib/format';

const CHANNEL = 200;
const GAP = 56;
const TOP = 76;
const STEP = 76;
const PARTICLES = 16;

interface Bin { key: string; label: string; n: number; tone: 'stain' | 'ochre'; title?: string }

/** Share `slots` between bins by size, largest remainder first, giving every non-empty bin at least one. */
function allocate(weights: number[], slots: number): number[] {
  const total = weights.reduce((s, w) => s + w, 0) || 1;
  const raw = weights.map(w => (w / total) * slots);
  const out = raw.map((r, i) => (weights[i] > 0 ? Math.max(1, Math.floor(r)) : 0));
  let left = slots - out.reduce((s, n) => s + n, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0 && k < order.length; k++) { if (weights[order[k][1]] > 0) { out[order[k][1]]++; left--; } }
  return out;
}

/**
 * Where generated records went, drawn as a sieve. Records fall through one mesh per
 * pipeline check; the ones a mesh catches drift out to its bin, the rest land as shipped.
 */
export function Sieve({ attrition: a, label }: { attrition: Attrition; label: string }) {
  const bins: Bin[] = a.groups.filter(g => g.total > 0).map(g => ({
    key: g.key, label: g.label, n: g.total, tone: g.key === 'cleaning' || g.key === 'dead' ? 'ochre' : 'stain',
    title: g.parts.map(p => `${p.label}: ${p.n.toLocaleString()}`).join(', '),
  }));
  if (a.unaccounted != null && a.unaccounted > 0) bins.push({ key: 'other', label: 'Not itemised', n: a.unaccounted, tone: 'ochre' });
  const shipped = a.shipped ?? 0;
  const height = TOP + bins.length * STEP + 96;
  const floor = height - 54;
  const max = Math.max(shipped, ...bins.map(b => b.n), 1);
  const slots = allocate([...bins.map(b => b.n), shipped], PARTICLES);
  const assignments = slots.flatMap((n, i) => Array.from({ length: n }, () => i));
  // Interleave so consecutive particles land in different places.
  const order = assignments.map((_, i) => assignments[(i * 7) % assignments.length]);

  return <div className="sieve" role="img" aria-label={label} style={{ '--sieve-h': `${height}px` } as CSSProperties}>
    <div className="sieve__channel" aria-hidden="true">
      {bins.map((b, i) => <span key={b.key} className="sieve__mesh" style={{ top: TOP + i * STEP }} />)}
      <span className="sieve__floor" style={{ top: floor + 10 }} />
      {order.map((bin, i) => {
        const x = 18 + ((i * 47) % (CHANNEL - 46));
        const caught = bin < bins.length;
        const y = caught ? TOP + bin * STEP - 6 : floor;
        const style = { left: x, animationDelay: `${(i * 6.4) / order.length}s`, '--y': `${y}px`, '--bx': `${CHANNEL + GAP - x - 8}px`,
          '--c': caught ? `var(--${bins[bin].tone})` : 'var(--reagent)' } as CSSProperties;
        return <span key={i} className={caught ? 'sieve__p sieve__p--caught' : 'sieve__p sieve__p--ship'} style={style} />;
      })}
    </div>
    <ul className="sieve__bins" aria-hidden="true">
      {bins.map((b, i) => <li key={b.key} className={`sieve__bin sieve__bin--${b.tone}`} style={{ top: TOP + i * STEP - 12 }} title={b.title}>
        <span className="sieve__bar" style={{ width: `${Math.max(1, (b.n / max) * 56)}%`, animationDelay: `${0.2 + i * 0.08}s` }} />
        <span className="sieve__n num">{b.n.toLocaleString()}</span>
        <span className="sieve__label">{b.label}</span>
      </li>)}
      <li className="sieve__bin sieve__bin--shipped" style={{ top: floor - 22 }}>
        <span className="sieve__bar" style={{ width: `${Math.max(1, (shipped / max) * 56)}%`, animationDelay: `${0.2 + bins.length * 0.08}s` }} />
        <span className="sieve__n num">{formatNumber(a.shipped)}</span>
        <span className="sieve__label">Shipped</span>
      </li>
    </ul>
  </div>;
}
