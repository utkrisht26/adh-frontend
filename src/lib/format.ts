export { ACTIVE_RUN_STATUSES, TERMINAL_RUN_STATUSES } from './pipeline';

/** Cost is shown only when the provider reported it. Never `$0` for unknown. */
export function formatCost(value: number | null | undefined, digits = 2): string {
  return value == null ? 'unknown' : `$${value.toFixed(digits)}`;
}

export function formatNumber(value: number | null | undefined): string {
  return value == null ? '—' : value.toLocaleString();
}

export function formatCompact(value: number | null | undefined): string {
  return value == null ? '—' : Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  return value == null ? '—' : `${(value * 100).toFixed(digits)}%`;
}

export function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

/** "4m ago", "3h ago", "Dec 2". Falls back to the raw string when unparseable. */
export function formatRelative(value: string | number, now = Date.now()): string {
  const date = typeof value === 'number' ? new Date(value * 1000) : new Date(value);
  const t = date.getTime();
  if (Number.isNaN(t)) return String(value);
  const s = Math.round((now - t) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatDuration(seconds: number): string {
  if (!(seconds > 0)) return '0s';
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m}m ${Math.floor(seconds % 60)}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export function middleTruncate(text: string, max = 48): string {
  if (!text || text.length <= max) return text;
  const half = Math.floor((max - 1) / 2);
  return `${text.slice(0, half)}…${text.slice(text.length - half)}`;
}

export function downloadFile(name: string, data: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = bytes / 1024; let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}

type Spend = { llm_tokens?: number | null; cost_usd?: number | null } | null | undefined;

/**
 * Adds up spend across a run's stages (gathering, then building). A stage that
 * used tokens without the provider reporting a cost makes the total unknown,
 * so `cost` is null; `knownCost` still says what was reported.
 */
export function addSpend(...parts: Spend[]) {
  const used = parts.filter((p): p is NonNullable<Spend> => !!p);
  const tokens = used.reduce((n, p) => n + (p.llm_tokens ?? 0), 0);
  const unknown = used.some(p => p.cost_usd == null && (p.llm_tokens ?? 0) > 0);
  const knownCost = used.reduce((n, p) => n + (p.cost_usd ?? 0), 0);
  return { tokens, cost: unknown ? null : knownCost, knownCost, unknown };
}
