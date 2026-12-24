import { capitalize, formatNumber, plural } from './format';
import type { Attrition } from './pipeline';
import { crateSize } from '../scene/crates';

export interface Loss { key: string; label: string; n: number; detail?: string }
/** What was taken off between writing and arriving, in pipeline order. Counts that don't add up get their own entry. */
export function lossesOf(a: Attrition): Loss[] {
  const list: Loss[] = a.groups.filter(g => g.total > 0).map(g => ({ key: g.key, label: g.label, n: g.total, detail: g.parts.length > 1 ? capitalize(g.parts.map(p => `${p.n.toLocaleString()} ${p.label}`).join(', ')) : undefined }));
  if (a.unaccounted && a.unaccounted > 0) list.push({ key: 'other', label: 'Not itemised', n: a.unaccounted, detail: 'The build didn’t say where these went' });
  return list;
}
/** Records per crate for a report's picture and its lists, so both use one scale. */
export const reportCrate = (a: Attrition) => Math.max(crateSize(a.shipped ?? 0, 81), crateSize(Math.max(0, ...lossesOf(a).map(l => l.n)), 24));

/** The line under a finished run's headline. */
export function arrivedLead(a: Attrition) {
  if (a.generated == null) return 'The build didn’t say how many it wrote.';
  if (!a.shipped) {
    const [most, next] = [...lossesOf(a)].sort((x, y) => y.n - x.n);
    return `${a.generated ? `All ${plural(a.generated, 'record')} it wrote were taken off on the way${most && next ? `, most of them here: “${most.label}”` : ''}. ` : 'It wrote nothing. '}Better sources or lighter checks usually help.`;
  }
  return lossesOf(a).length ? `Of ${formatNumber(a.generated)} written. The rest was taken off on the way.` : `Of ${formatNumber(a.generated)} written. Nothing was taken off on the way.`;
}
