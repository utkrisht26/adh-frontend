import type { DatasetSummary } from './api';

export const ACTIVE_RUN_STATUSES = ['discovering', 'awaiting_approval', 'acquiring', 'building'];
export const TERMINAL_RUN_STATUSES = ['succeeded', 'failed', 'cancelled'];

export type StageState = 'done' | 'current' | 'waiting' | 'todo' | 'stopped';
export interface Stage { key: string; label: string; state: StageState; note?: string }

export const STAGE_LABELS = ['Discover', 'Approve', 'Gather', 'Build', 'Ship'] as const;

/**
 * Where a run sits on the five-stage pipeline. `hasDataset` is only known on the
 * run page (from GET /dataset); in lists it is left undefined. `reachedStage` lets
 * a stopped run mark the stage it stopped in when the caller can infer it.
 */
export function runStages(status: string, opts: { hasDataset?: boolean | null; hasPlan?: boolean } = {}): Stage[] {
  const states: StageState[] = ['todo', 'todo', 'todo', 'todo', 'todo'];
  const notes: (string | undefined)[] = [];
  const fill = (n: number) => { for (let i = 0; i < n; i++) states[i] = 'done'; };
  switch (status) {
    case 'discovering': states[0] = 'current'; notes[0] = 'Searching'; break;
    case 'awaiting_approval': fill(1); states[1] = 'waiting'; notes[1] = 'Your review'; break;
    case 'acquiring': fill(2); states[2] = 'current'; notes[2] = 'Fetching'; break;
    case 'building': fill(3); states[3] = 'current'; notes[3] = 'Generating'; break;
    case 'succeeded':
      if (opts.hasDataset) { fill(5); notes[4] = 'Ready'; }
      else if (opts.hasDataset === null) fill(3); // still checking whether a dataset exists
      else { fill(3); states[3] = 'waiting'; notes[3] = 'Ready to build'; }
      break;
    case 'failed':
    case 'cancelled': {
      const at = opts.hasDataset ? 3 : opts.hasPlan ? 2 : 0;
      fill(at); states[at] = 'stopped'; notes[at] = status === 'failed' ? 'Failed' : 'Cancelled';
      break;
    }
  }
  return STAGE_LABELS.map((label, i) => ({ key: label.toLowerCase(), label, state: states[i], note: notes[i] }));
}

export function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    discovering: 'Discovering', awaiting_approval: 'Needs review', acquiring: 'Gathering',
    building: 'Building', succeeded: 'Succeeded', failed: 'Failed', cancelled: 'Cancelled',
    queued: 'Queued', running: 'Running', kept: 'Kept', dropped: 'Dropped', pruned: 'Pruned', saturated: 'Saturated', warning: 'Note',
  };
  return labels[status] ?? status.replaceAll('_', ' ');
}

export type StatusTone = 'active' | 'human' | 'ok' | 'bad' | 'idle';
export function statusTone(status: string): StatusTone {
  if (status === 'awaiting_approval') return 'human';
  if (['discovering', 'acquiring', 'building', 'running', 'queued'].includes(status)) return 'active';
  if (['succeeded', 'kept', 'saturated'].includes(status)) return 'ok';
  if (['failed', 'dropped'].includes(status)) return 'bad';
  return 'idle';
}

/** Where generated records went. Groups follow the build pipeline order. */
export const DROP_GROUPS = [
  { key: 'generation', label: 'Novelty & quality filters', fields: ['dropped_novelty', 'dropped_quality'] },
  { key: 'verifier', label: 'Deterministic verifier', fields: ['dropped_verifier'] },
  { key: 'jury', label: 'LLM jury', fields: ['dropped_jury'] },
  { key: 'cleaning', label: 'Duplicates, PII & eval overlap', fields: ['duplicates', 'pii_dropped', 'contaminated'] },
  { key: 'dead', label: 'Dead-lettered', fields: ['dead_lettered'] },
] as const;

export const DROP_FIELD_LABELS: Record<string, string> = {
  dropped_novelty: 'Not novel', dropped_quality: 'Low quality', dropped_verifier: 'Failed verifier',
  dropped_jury: 'Rejected by jury', duplicates: 'Duplicates', pii_dropped: 'PII removed',
  contaminated: 'Eval overlap', dead_lettered: 'Dead-lettered',
};

export interface Attrition {
  generated: number | null;
  shipped: number | null;
  groups: { key: string; label: string; total: number; parts: { field: string; label: string; n: number }[] }[];
  /** generated − shipped − reported drops. Non-zero means the counts don't reconcile; we show it, never hide it. */
  unaccounted: number | null;
}

export function attrition(summary: DatasetSummary): Attrition {
  const counts = (summary.counts ?? {}) as Record<string, unknown>;
  const n = (k: string) => (typeof counts[k] === 'number' ? (counts[k] as number) : 0);
  const generated = typeof counts.generated === 'number' ? counts.generated : null;
  const shippedRaw = counts.total_records ?? summary.quality?.total_records ?? counts.accepted;
  const shipped = typeof shippedRaw === 'number' ? shippedRaw : null;
  const groups = DROP_GROUPS.map(g => {
    const parts = g.fields.map(f => ({ field: f, label: DROP_FIELD_LABELS[f], n: n(f) })).filter(p => p.n > 0);
    return { key: g.key, label: g.label, total: parts.reduce((s, p) => s + p.n, 0), parts };
  });
  const dropped = groups.reduce((s, g) => s + g.total, 0);
  const unaccounted = generated != null && shipped != null ? generated - shipped - dropped : null;
  return { generated, shipped, groups, unaccounted };
}
