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

const LIMITS: Record<string, { what: string; field: string }> = {
  max_pages_scraped: { what: 'page', field: 'pages gathered' },
  max_llm_tokens: { what: 'token', field: 'model tokens' },
  max_cost_usd: { what: 'spend', field: 'spend' },
  max_storage_mb: { what: 'storage', field: 'storage' },
  max_runtime_seconds: { what: 'time', field: 'run time' },
};

const KNOWN: Record<string, Omit<Outcome, 'notable'> & { notable?: boolean }> = {
  completed: { short: 'Finished', title: 'Finished', text: 'Every step ran to the end.', action: null, notable: false },
  cancelled: { short: 'Cancelled', title: 'Cancelled', text: 'This run was cancelled. Anything gathered before then is kept.', action: 'rerun', notable: false },
  no_sources: {
    short: 'Nothing gathered', title: 'No sources were gathered',
    text: 'Discovery found nothing worth fetching, or every approved source failed. Use Edit and run again to widen the description or add seed URLs.',
    action: 'edit', notable: true,
  },
  no_records: {
    short: 'No records', title: 'The build produced no records',
    text: 'Nothing survived generation and checks. See where records went in the dataset report; better sources or a looser verification tier usually help.',
    action: 'edit', notable: true,
  },
  acquisition_error: {
    short: 'Gathering failed', title: 'Gathering failed',
    text: 'Fetching the approved sources hit an error. This is often a network or site problem, so running again usually works.',
    action: 'rerun', notable: true,
  },
};

export function describeOutcome(exitReason: string | null | undefined, error?: string | null): Outcome | null {
  if (!exitReason) {
    if (!error) return null;
    const first = error.split('\n')[0];
    return { short: first.length > 48 ? `${first.slice(0, 47)}…` : first, title: 'This run failed', text: 'The server reported the error below.', action: 'rerun', notable: true };
  }
  const limit = LIMITS[exitReason];
  if (limit) return {
    short: `Hit the ${limit.what} limit`,
    title: `Stopped at the ${limit.what} limit`,
    text: `The run reached the most ${limit.field} its limits allow. Use Edit and run again to raise that limit.`,
    action: 'edit', notable: true,
  };
  const known = KNOWN[exitReason];
  if (known) return { notable: true, ...known };
  const words = exitReason.replaceAll('_', ' ');
  return { short: words[0].toUpperCase() + words.slice(1), title: `Stopped: ${words}`, text: error ? 'The server reported the error below.' : 'The server gave this as the reason it stopped.', action: 'rerun', notable: true };
}
