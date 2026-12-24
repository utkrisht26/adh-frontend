import type { DatasetSummary, RunListItem } from './api';

export const ACTIVE_RUN_STATUSES = ['discovering', 'awaiting_approval', 'acquiring', 'building'];
export const TERMINAL_RUN_STATUSES = ['succeeded', 'failed', 'cancelled'];

export type StageState = 'done' | 'current' | 'waiting' | 'todo' | 'stopped';
export interface Stage { key: string; label: string; state: StageState; note?: string }

export const STAGE_LABELS = ['Discover', 'Approve', 'Gather', 'Build', 'Ship'] as const;

/**
 * Where a run sits on the five-stage line. `hasDataset` null means it isn't known yet.
 * A stopped run is placed at the furthest stage it is known to have reached: `hasPlan`
 * says discovery finished and gathering began, `hasDataset` that it got to the build.
 * `nothing` is a run that ended normally without a single source gathered.
 */
export function runStages(status: string, opts: { hasDataset?: boolean | null; hasPlan?: boolean; nothing?: boolean } = {}): Stage[] {
  const states: StageState[] = ['todo', 'todo', 'todo', 'todo', 'todo'];
  const notes: (string | undefined)[] = [];
  const fill = (n: number) => { for (let i = 0; i < n; i++) states[i] = 'done'; };
  switch (status) {
    case 'discovering': states[0] = 'current'; break;
    case 'awaiting_approval': fill(1); states[1] = 'waiting'; break;
    case 'acquiring': fill(2); states[2] = 'current'; break;
    case 'building': fill(3); states[3] = 'current'; break;
    case 'succeeded':
      if (opts.hasDataset) fill(5);
      else if (opts.nothing) { fill(2); states[2] = 'stopped'; notes[2] = 'Nothing came in'; }
      else if (opts.hasDataset === null) fill(3); // still checking whether a dataset exists
      else { fill(3); states[3] = 'waiting'; }
      break;
    case 'failed':
    case 'cancelled': {
      const at = opts.hasDataset ? 3 : opts.hasPlan ? 2 : 0;
      fill(at); states[at] = 'stopped';
      if (status === 'cancelled') notes[at] = 'Cancelled here';
      break;
    }
  }
  return STAGE_LABELS.map((label, i) => ({ key: label.toLowerCase(), label, state: states[i], note: notes[i] }));
}

/** The same for a row of the runs list, which carries no plan: pages gathered, or gathering that failed, say how far it got. */
export function listStages(run: RunListItem): Stage[] {
  return runStages(run.status, {
    hasDataset: run.records === undefined ? null : run.records !== null,
    hasPlan: (run.metrics?.pages_scraped ?? 0) > 0 || run.exit_reason === 'acquisition_error',
    nothing: run.exit_reason === 'no_sources',
  });
}

export function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    discovering: 'Discovering', awaiting_approval: 'Needs review', acquiring: 'Gathering',
    building: 'Building', succeeded: 'Succeeded', failed: 'Failed', cancelled: 'Cancelled',
    queued: 'Queued', running: 'Running', kept: 'Kept', dropped: 'Dropped', pruned: 'Pruned', saturated: 'Saturated', warning: 'Note',
  };
  return labels[status] ?? status.replaceAll('_', ' ');
}

/** Where generated records went. Groups follow the build pipeline order. */
export const DROP_GROUPS = [
  { key: 'generation', label: 'Not new, or weak writing', fields: ['dropped_novelty', 'dropped_quality'] },
  { key: 'verifier', label: 'Failed the automatic checks', fields: ['dropped_verifier'] },
  { key: 'jury', label: 'Turned down by the judges', fields: ['dropped_jury'] },
  { key: 'cleaning', label: 'Duplicates, personal details, test overlap', fields: ['duplicates', 'pii_dropped', 'contaminated'] },
  { key: 'dead', label: 'Could not be processed', fields: ['dead_lettered'] },
] as const;

export const DROP_FIELD_LABELS: Record<string, string> = {
  dropped_novelty: 'not new', dropped_quality: 'weak', dropped_verifier: 'failed a check',
  dropped_jury: 'turned down', duplicates: 'duplicates', pii_dropped: 'with personal details',
  contaminated: 'in a test set', dead_lettered: 'not processed',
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
