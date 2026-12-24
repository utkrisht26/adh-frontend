import type { TelemetryEvent } from './api';
import { isIssue } from './runs';
import { statusLabel } from './pipeline';

/**
 * Turns the raw telemetry stream into readable lines.
 *
 * Spans arrive as `x.started` then `x.completed`/`x.failed` with the same
 * operation id; a finished pair becomes one line. Back-to-back operations of
 * the same kind (fifteen web searches, forty model calls) fold into one line
 * with a count, so the trace reads like a log a person would write.
 */
export interface ActivityLine {
  key: string;
  phase: string;
  label: string;
  /** Operations folded into this line. */
  count: number;
  failed: number;
  /** True while the newest operation in the line has started but not finished. */
  running: boolean;
  /** Summed duration of finished operations, if any reported one. */
  durationMs: number | null;
  timestamp: string;
  events: TelemetryEvent[];
}

const FINISH = /\.(completed|failed)$/;
const SUFFIX = /\.(started|completed|failed)$/;

const PHASES: Record<string, string> = { discovery: 'Discovery', planning: 'Planning', acquisition: 'Gathering', build: 'Building', run: 'Run' };
/** Phases under the names the five stages use on screen. */
const STAGES: Record<string, string> = { discovery: 'Discover', planning: 'Plan', acquisition: 'Gather', build: 'Build', run: 'Run' };
const TOOLS: Record<string, string> = { web_search: 'Searched the web', fetch_page: 'Opened a page', submit_search_plan: 'Wrote the source plan' };
const TOOLS_MANY: Record<string, string> = { fetch_page: 'Opened pages' };
const NAMES: Record<string, string> = {
  'run.created': 'Run created',
  phase: '', // filled per phase below
  worker: 'Search worker',
  agent: 'Search agent',
  search_plan: 'Search plan',
  model: 'Asked the model',
  'research.batch.completed': 'Finished a round of research',
  'guard.review_pending': 'Paused for a self-check',
  'guard.no_progress': 'Research stopped making progress',
};

const humanTool = (name: string) => name.replaceAll('_', ' ').replace(/^\w/, c => c.toUpperCase());

/** What kind of operation an event belongs to; same kind folds together. */
function kindOf(e: TelemetryEvent): string {
  const base = e.event.startsWith('model.') ? 'model' : e.event.replace(SUFFIX, '');
  const tool = base === 'tool' && typeof e.attributes?.tool === 'string' ? `:${e.attributes.tool}` : '';
  return `${e.phase}|${base}${tool}`;
}

function labelOf(e: TelemetryEvent, count: number): string {
  const base = e.event.startsWith('model.') ? 'model' : e.event.replace(SUFFIX, '');
  if (e.event === 'run.status_changed') {
    const to = typeof e.attributes?.to === 'string' ? statusLabel(e.attributes.to).toLowerCase() : null;
    return to === 'needs review' ? 'Stopped at the signal for you' : to ? `Now ${to}` : 'Status changed';
  }
  let name: string;
  if (base === 'phase') name = PHASES[e.phase] ?? humanTool(e.phase);
  else if (base === 'tool') {
    const tool = typeof e.attributes?.tool === 'string' ? e.attributes.tool : 'tool';
    name = (count > 1 && TOOLS_MANY[tool]) || TOOLS[tool] || humanTool(tool);
  }
  else name = NAMES[e.event] ?? NAMES[base] ?? humanTool(base.replaceAll('.', ' '));
  if (count > 1) return name;
  if (/\.failed$/.test(e.event)) return `${name} failed`;
  if (/\.started$/.test(e.event)) return `${name} started`;
  if (base === 'phase' || base === 'worker' || base === 'agent') return `${name} finished`;
  return name;
}

export function groupActivity(events: TelemetryEvent[]): ActivityLine[] {
  const finished = new Set(events.filter(e => e.operation_id && FINISH.test(e.event)).map(e => e.operation_id));
  // A start whose finish we have says nothing new; the finish carries the duration.
  const meaningful = events.filter(e => !(e.event.endsWith('.started') && e.operation_id && finished.has(e.operation_id)));
  const lines: ActivityLine[] = [];
  let last: { kind: string; line: ActivityLine; ops: Set<string> } | null = null;
  for (const e of meaningful) {
    const kind = kindOf(e);
    // Phase boundaries and status changes stay on their own line; they are the landmarks.
    const foldable = !e.event.startsWith('phase.') && !e.event.startsWith('run.');
    if (last && foldable && last.kind === kind) {
      const { line, ops } = last;
      line.events.push(e);
      const op = e.operation_id ?? e.event_id;
      if (!ops.has(op)) { ops.add(op); line.count++; }
      if (isIssue(e)) line.failed++;
      if (e.duration_ms != null) line.durationMs = (line.durationMs ?? 0) + e.duration_ms;
      line.running = e.event.endsWith('.started');
      line.timestamp = e.timestamp;
      line.label = labelOf(e, line.count);
      continue;
    }
    const line: ActivityLine = {
      key: String(e.sequence), phase: e.phase, label: labelOf(e, 1), count: 1, failed: isIssue(e) ? 1 : 0,
      running: e.event.endsWith('.started') && !!e.operation_id && e.event !== 'run.created',
      durationMs: e.duration_ms ?? null, timestamp: e.timestamp, events: [e],
    };
    lines.push(line);
    last = { kind, line, ops: new Set([e.operation_id ?? e.event_id]) };
  }
  return lines;
}

export const lineTone = (l: ActivityLine) => (l.failed > 0 ? 'bad' : l.running ? 'live' : 'ok');

export function lineMeta(l: ActivityLine): string {
  const parts: string[] = [];
  if (l.count > 1) parts.push(`${l.count.toLocaleString()} times`);
  if (l.failed) parts.push(l.count > 1 ? `${l.failed} failed` : l.events[l.events.length - 1].status);
  if (l.running) parts.push('running');
  if (l.durationMs != null) parts.push(formatMs(l.durationMs));
  return parts.join(', ');
}

export function formatMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const s = ms / 1000;
  if (s < 60) return `${s < 10 ? s.toFixed(1) : Math.round(s)} s`;
  const m = Math.floor(s / 60);
  return `${m} min ${Math.round(s % 60)} s`;
}

export const stageName = (phase: string) => STAGES[phase] ?? humanTool(phase);
