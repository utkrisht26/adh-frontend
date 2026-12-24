import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type PlanAspectOut, type PlanSourceOut, type RunOut, type TelemetryEvent } from './api';
import { splitUrl } from './crawl';
import { capitalize } from './format';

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

/** Where a source comes from, in words: its site, or the collection it belongs to. */
export function originOf(s: Pick<PlanSourceOut, 'locator' | 'channel'>): string {
  if (/^https?:/.test(s.locator)) return splitUrl(s.locator).site;
  if (s.locator.startsWith('hf:')) return 'Hugging Face dataset';
  return capitalize(s.channel.replaceAll('_', ' '));
}
export const sourceName = (s: Pick<PlanSourceOut, 'title' | 'locator'>) => s.title || s.locator;

/** What to check before taking a source. Clean licenses and recent dates are the expected case and get no flag. */
export function sourceFlags(s: PlanSourceOut): string[] {
  const flags: string[] = [];
  if (!s.license_ok) flags.push(!s.license ? 'License unknown, check first' : /mixed/i.test(s.license) ? 'Mixed licenses, check first' : `${s.license}, check the license first`);
  if (!s.freshness_ok) flags.push(s.published ? `Old, from ${s.published.slice(0, 4)}` : 'May be out of date');
  return flags;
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

