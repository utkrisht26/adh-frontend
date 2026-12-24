import type { UseQueryResult } from '@tanstack/react-query';
import { LimitLines, type LimitRow } from '../../components/line';
import { Loading, Problem } from '../../components/ui';
import type { DatasetSummary, JobSpecSaved, RunListItem, RunOut } from '../../lib/api';
import { useNow } from '../../lib/events';
import { ACTIVE_RUN_STATUSES, formatCompact, formatCost, formatDollars, formatDuration, secondsSince } from '../../lib/format';

export type SpecQuery = Pick<UseQueryResult<JobSpecSaved>, 'data' | 'isPending' | 'isError' | 'error' | 'refetch'>;

/** What the run has used of each limit in its own spec. Without a limit the figure stands alone. */
export function RunLimits({ run, spec, build }: { run: RunOut | RunListItem; spec: SpecQuery; build?: DatasetSummary['metrics'] }) {
  const live = ACTIVE_RUN_STATUSES.includes(run.status);
  const now = useNow(1000, live);
  const limits = spec.data?.limits;
  const m = run.metrics;
  const rows: LimitRow[] = [
    { label: 'Spent', value: m?.cost_usd ?? 0, unknown: m?.cost_usd == null && (m?.llm_tokens ?? 0) > 0, limit: limits?.max_cost_usd, show: v => (v === limits?.max_cost_usd ? formatDollars(v) : formatCost(v)) },
    { label: 'Model tokens', value: m?.llm_tokens ?? 0, limit: limits?.max_llm_tokens, show: formatCompact },
    { label: 'Running time', value: secondsSince(run.created_at, live ? now : Date.parse(run.updated_at)), limit: limits?.max_runtime_seconds, show: formatDuration },
    { label: 'Pages', value: m?.pages_scraped ?? 0, limit: limits?.max_pages_scraped, show: v => v.toLocaleString() },
  ];
  return <section>
    <h2>How far to each limit</h2>
    {spec.isPending ? <Loading rows={3} /> : <>
      {spec.isError && <Problem title="Couldn’t load the limits" error={spec.error} retry={() => void spec.refetch()} />}
      <LimitLines rows={rows} />
      {(limits?.max_storage_mb != null || build) && <p className="hint">
        {limits?.max_storage_mb != null && `Storage may grow to ${limits.max_storage_mb.toLocaleString()} MB. `}
        {build && <>Building used {formatCompact(build.llm_tokens ?? 0)} more tokens{build.cost_usd != null && `, ${formatCost(build.cost_usd)}`}.</>}
      </p>}
    </>}
  </section>;
}
