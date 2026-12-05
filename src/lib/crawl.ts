export interface CrawlEvent {
  timestamp: number;
  url: string;
  verdict: string;
  metadata: { depth?: number; reason?: string; score?: number; threshold?: number; error?: string; judge?: string };
}

export function describeEvent(e: CrawlEvent): string {
  const m = e.metadata ?? {};
  switch (e.verdict) {
    case 'running': return `Started at depth ${m.depth ?? 0}`;
    case 'kept': return m.score != null ? `Scored ${m.score.toFixed(2)}, kept` : 'Kept';
    case 'dropped': return `${m.judge ?? 'Judge'} scored ${(m.score ?? 0).toFixed(2)}, below ${(m.threshold ?? 0).toFixed(2)}`;
    case 'pruned': return `Skipped: ${m.reason || 'not worth fetching'}`;
    case 'failed': return `Failed: ${m.error || 'unknown error'}`;
    case 'saturated': return `Stopped: ${m.reason || 'no new content'}`;
    default: return '';
  }
}

