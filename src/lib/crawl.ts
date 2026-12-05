export interface CrawlEvent {
  timestamp: number;
  url: string;
  verdict: string;
  metadata: { depth?: number; reason?: string; score?: number; threshold?: number; error?: string; judge?: string };
}

export const BROWSER_INSTALL_HINT = 'python -m playwright install chromium';
const BANNER = /[╔╗╚╝║═]/;

/** One short line for a crawler error. Older servers send Playwright's raw ASCII banner. */
export function readableError(raw?: string | null): string {
  const text = (raw ?? '').trim();
  if (!text) return 'Unknown error';
  if (/executable doesn't exist|looks like playwright was just installed|playwright install\b(?! chromium)/i.test(text)) {
    return `Browser not installed. Run: ${BROWSER_INSTALL_HINT} (in the server's virtual environment)`;
  }
  const line = text.split('\n').map(l => l.trim()).filter(l => l && !BANNER.test(l)).join(' ') || text;
  return line.length > 240 ? `${line.slice(0, 239).trimEnd()}…` : line;
}

export function describeEvent(e: CrawlEvent): string {
  const m = e.metadata ?? {};
  switch (e.verdict) {
    case 'running': return `Started at depth ${m.depth ?? 0}`;
    case 'kept': return m.score != null ? `Scored ${m.score.toFixed(2)}, kept` : 'Kept';
    case 'dropped': return `${m.judge ?? 'Judge'} scored ${(m.score ?? 0).toFixed(2)}, below ${(m.threshold ?? 0).toFixed(2)}`;
    case 'pruned': return `Skipped: ${m.reason || 'not worth fetching'}`;
    case 'failed': return readableError(m.error);
    case 'saturated': return `Stopped: ${m.reason || 'no new content'}`;
    case 'warning': return m.reason || '';
    default: return '';
  }
}

/** Drop repeats of the same "running" event (older servers logged the seed twice). */
export function dedupeEvents(events: CrawlEvent[]): CrawlEvent[] {
  const seen = new Set<string>();
  return events.filter(e => {
    if (e.verdict !== 'running') return true;
    const key = `${e.url}|${e.metadata?.depth ?? 0}|${Math.floor(e.timestamp)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export type BrowserState = 'unknown' | 'checking' | 'ready' | 'missing' | 'installing' | 'install_failed';
export interface BrowserHealth { state: BrowserState; message: string; install_command?: string }

/** What the console should say about the crawler's browser, or null when there's nothing to say. */
export function browserNotice(b?: BrowserHealth | null): { tone: 'bad' | 'info'; title: string; text: string; command?: string } | null {
  if (!b) return null;
  if (b.state === 'installing') return { tone: 'info', title: 'Installing the crawler’s browser', text: 'One-time download. Crawls use plain HTTP until it finishes.' };
  if (b.state === 'missing' || b.state === 'install_failed') {
    return {
      tone: 'bad',
      title: b.state === 'missing' ? 'The crawler’s browser isn’t installed' : 'Couldn’t install the crawler’s browser',
      text: 'Crawls fall back to plain HTTP, so pages that need JavaScript come back thin. Run this on the server, then crawl again:',
      command: b.install_command || BROWSER_INSTALL_HINT,
    };
  }
  return null;
}
