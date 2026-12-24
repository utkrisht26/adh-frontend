import { capitalize, formatScore, plural } from './format';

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

/** The command a "Browser not installed" message gives, with the server's own Python when it named one. */
export const installCommand = (error: string) => /^Browser not installed\. Run: (.+? install chromium)/.exec(error)?.[1] ?? null;

export function describeEvent(e: CrawlEvent): string {
  const m = e.metadata ?? {};
  switch (e.verdict) {
    case 'running': return m.depth ? `${plural(m.depth, 'link')} in` : 'The first page';
    case 'kept': return m.score != null ? `Scored ${formatScore(m.score)}` : '';
    case 'dropped': return m.score != null ? `Scored ${formatScore(m.score)}${m.threshold != null ? `, needs ${formatScore(m.threshold)}` : ''}` : m.reason || 'Not on topic';
    case 'pruned': return capitalize(m.reason || 'not worth opening');
    case 'failed': return readableError(m.error);
    case 'saturated': return capitalize(m.reason || 'nothing new came up');
    case 'warning': return m.reason || '';
    default: return '';
  }
}

const VERDICTS: Record<string, string> = { running: 'Opening', kept: 'Kept', dropped: 'Left out', pruned: 'Skipped', failed: 'Failed', saturated: 'Stopped', warning: 'Note' };
export const verdictLabel = (verdict: string) => VERDICTS[verdict] ?? capitalize(verdict.replaceAll('_', ' '));

/** "docs.python.org" and "3/library" from a page's address. */
export function splitUrl(raw: string): { site: string; path: string } {
  try {
    const u = new URL(raw);
    return { site: u.host.replace(/^www\./, ''), path: (decodeURI(u.pathname) + u.search).replace(/^\/|\/$/g, '') };
  } catch { return { site: raw, path: '' }; }
}

/** A page's own name on its site: its path, or the site for the home page. */
export const pageName = (url: string) => { const { site, path } = splitUrl(url); return path || site; };

/** A page that was opened and then decided on only needs its decision. */
export function decisions(events: CrawlEvent[]): CrawlEvent[] {
  const decided = new Set(events.filter(e => e.verdict !== 'running').map(e => e.url));
  return events.filter(e => e.verdict !== 'running' || !decided.has(e.url));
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
  if (b.state === 'installing') return { tone: 'info', title: 'The crawler is getting its browser', text: 'This is a one-time download. Until it finishes, pages that need JavaScript come back thin.' };
  if (b.state === 'missing' || b.state === 'install_failed') {
    return {
      tone: 'bad',
      title: b.state === 'missing' ? 'The crawler has no browser' : 'The crawler couldn’t install its browser',
      text: 'Pages that need JavaScript come back thin. Run this on the server:',
      command: b.install_command || BROWSER_INSTALL_HINT,
    };
  }
  return null;
}
