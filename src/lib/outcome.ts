import { formatDollars, formatDuration } from './format';

/**
 * Why a run or build stopped, in plain words, with the action most likely to help.
 * Codes come from the backend: engine_a/engine_b exit reasons and the circuit
 * breaker's limit names (orchestration/limits.py).
 */
export type OutcomeAction = 'edit' | 'rerun' | 'build' | null;

export interface Outcome {
  /** Short label for tables, e.g. "Hit the spend limit". */
  short: string;
  /** Callout title. */
  title: string;
  /** One or two sentences: what happened and what to do. */
  text: string;
  action: OutcomeAction;
  /** Whether this outcome is a problem worth a callout on a run that otherwise succeeded. */
  notable: boolean;
}

const LIMITS: Record<string, { what: string; ranOutOf: string; used: (limit: string) => string; show: (v: number) => string }> = {
  max_pages_scraped: { what: 'page', ranOutOf: 'pages', used: l => `gathered all ${l} pages you allowed`, show: v => v.toLocaleString() },
  max_llm_tokens: { what: 'token', ranOutOf: 'model tokens', used: l => `used all ${l} model tokens you allowed`, show: v => v.toLocaleString() },
  max_cost_usd: { what: 'spend', ranOutOf: 'money to spend', used: l => `spent all ${l} you allowed`, show: formatDollars },
  max_storage_mb: { what: 'storage', ranOutOf: 'storage', used: l => `filled all ${l} you allowed`, show: v => `${v.toLocaleString()} MB` },
  max_runtime_seconds: { what: 'time', ranOutOf: 'time', used: l => `ran for all ${l} you allowed`, show: formatDuration },
};

type SpecLimits = Record<string, unknown> | null | undefined;

/** The limit a run stopped at, with the figure from its own spec when it has one. */
export function limitHit(exitReason: string | null | undefined, limits?: SpecLimits) {
  const limit = exitReason ? LIMITS[exitReason] : undefined;
  if (!exitReason || !limit) return null;
  const value = limits?.[exitReason];
  const shown = typeof value === 'number' ? limit.show(value) : null;
  return { field: exitReason, ranOutOf: limit.ranOutOf, shown, did: shown ? limit.used(shown) : `reached the ${limit.what} limit you set` };
}

const KNOWN: Record<string, Omit<Outcome, 'notable'> & { notable?: boolean }> = {
  completed: { short: 'Finished', title: 'Finished', text: 'Every step ran to the end.', action: null, notable: false },
  cancelled: { short: 'Cancelled', title: 'Parked on the siding', text: 'You cancelled this run. Anything gathered before then is kept.', action: 'rerun', notable: false },
  no_sources: {
    short: 'Nothing gathered', title: 'No sources were gathered',
    text: 'The search found nothing worth fetching, or every source you sent failed. Describe the topic more broadly, or add links you already trust.',
    action: 'edit', notable: true,
  },
  no_records: {
    short: 'No records', title: 'The build produced no records',
    text: 'Every record was taken off on the way. Better sources or lighter checks usually help.',
    action: 'edit', notable: true,
  },
  sources_unreachable: {
    short: 'Sources didn’t answer', title: 'Something blocked the line',
    text: 'None of the sources you sent could be reached. This is often a network problem, so running it again usually works.',
    action: 'rerun', notable: true,
  },
  discovery_error: {
    short: 'The search failed', title: 'Something blocked the line',
    text: 'The search for sources failed before it had a list. Running it again usually works.',
    action: 'rerun', notable: true,
  },
  acquisition_error: {
    short: 'Gathering failed', title: 'Something blocked the line',
    text: 'Fetching the approved sources failed. This is often a network problem or a site that is down, so running it again usually works.',
    action: 'rerun', notable: true,
  },
};

export function describeOutcome(exitReason: string | null | undefined, error?: string | null): Outcome | null {
  if (!exitReason) {
    if (!error) return null;
    const first = error.split('\n')[0];
    return { short: first.length > 48 ? `${first.slice(0, 47)}…` : first, title: 'Something blocked the line', text: 'The server gave an error and the run stopped.', action: 'rerun', notable: true };
  }
  const limit = LIMITS[exitReason];
  if (limit) return {
    short: `Hit the ${limit.what} limit`,
    title: `Stopped at the ${limit.what} limit`,
    text: `It reached the ${limit.what} limit you set. Raise it and run again to go further.`,
    action: 'edit', notable: true,
  };
  const known = KNOWN[exitReason];
  if (known) return { notable: true, ...known };
  const words = exitReason.replaceAll('_', ' ');
  return { short: words[0].toUpperCase() + words.slice(1), title: `Stopped: ${words}`, text: error ? 'The server gave an error and the run stopped.' : 'The server gave this as the reason it stopped.', action: 'rerun', notable: true };
}
