import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type PlanAspectOut, type RunOut, type TelemetryEvent } from './api';

/** Group sources under their aspect, in plan order, with a bucket for unknown aspects. */
export function groupSources(plan: RunOut['plan']) {
  const sources = plan?.sources ?? [];
  const aspects: PlanAspectOut[] = [...new Map([...(plan?.aspects ?? []), ...(plan?.synthesis_aspects ?? [])].map(a => [a.aspect_id, a])).values()];
  const known = new Set(aspects.map(a => a.aspect_id));
  for (const s of sources) {
    const id = s.aspect_id || 'uncategorized';
    if (!known.has(id)) { aspects.push({ aspect_id: id, topic: id === 'uncategorized' ? 'Other sources' : id, rationale: '', keywords: [] }); known.add(id); }
  }
  return aspects.map(a => ({ aspect: a, sources: sources.filter(s => (s.aspect_id || 'uncategorized') === a.aspect_id) })).filter(g => g.sources.length);
}

export const isIssue = (e: Pick<TelemetryEvent, 'status' | 'event'>) => /fail|error|reject|blocked/i.test(`${e.status} ${e.event}`);

export function useBuild(runId: string, refetchRun: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.buildRun(runId),
    onSuccess: run => {
      client.setQueryData(['run', runId], (old: Record<string, unknown> | undefined) => (old ? { ...old, ...run } : undefined));
      void client.invalidateQueries({ queryKey: ['runs'] });
      refetchRun();
    },
  });
}

