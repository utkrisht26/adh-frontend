import { describe, expect, it } from 'vitest';
import { browserNotice, decisions, dedupeEvents, describeEvent, installCommand, pageName, readableError, type CrawlEvent } from './crawl';

const RAW = `BrowserType.launch: Executable doesn't exist at C:\\Users\\me\\AppData\\Local\\ms-playwright\\chromium-1223\\chrome-win64\\chrome.exe
╔════════════════════════════════════════╗
║ Looks like Playwright was just installed or updated. ║
║     playwright install                 ║
╚════════════════════════════════════════╝`;

describe('readableError', () => {
  it('turns the Playwright banner into an install instruction', () => {
    const msg = readableError(RAW);
    expect(msg).toMatch(/^Browser not installed\. Run: python -m playwright install chromium/);
    expect(msg).not.toMatch(/[╔║]/);
  });
  it('keeps a server-shortened message as is', () => {
    const msg = 'Browser not installed. Run: C:\\proj\\.venv\\Scripts\\python.exe -m playwright install chromium';
    expect(readableError(msg)).toBe(msg);
    expect(installCommand(msg)).toBe('C:\\proj\\.venv\\Scripts\\python.exe -m playwright install chromium');
    expect(installCommand('HTTP 503')).toBeNull();
  });
  it('drops banner lines and caps length', () => {
    expect(readableError('net::ERR_FAILED\n║ x ║')).toBe('net::ERR_FAILED');
    expect(readableError('x'.repeat(500)).length).toBeLessThanOrEqual(240);
    expect(readableError('')).toBe('Unknown error');
  });
});

describe('events', () => {
  const ev = (verdict: string, t = 100, metadata: CrawlEvent['metadata'] = { depth: 0 }): CrawlEvent => ({ timestamp: t, url: 'https://a.test/', verdict, metadata });
  it('shows a failure without repeating the word Failed', () => {
    expect(describeEvent(ev('failed', 1, { error: RAW }))).toMatch(/^Browser not installed/);
  });
  it('puts scores on the same 0 to 100 scale as the pages', () => {
    expect(describeEvent(ev('kept', 1, { score: 0.91 }))).toBe('Scored 91');
    expect(describeEvent(ev('dropped', 1, { score: 0.12, threshold: 0.35 }))).toBe('Scored 12, needs 35');
  });
  it('drops "opening" once the page has its decision, and keeps pages still open', () => {
    const open = { ...ev('running'), url: 'https://a.test/b' };
    expect(decisions([ev('running'), ev('kept', 101), open]).map(e => [e.url, e.verdict])).toEqual([['https://a.test/', 'kept'], ['https://a.test/b', 'running']]);
  });
  it('names a page by its path, and the home page by its site', () => {
    expect(pageName('https://www.docs.test/3/library/?x=1')).toBe('3/library/?x=1');
    expect(pageName('https://www.docs.test/')).toBe('docs.test');
  });
  it('removes the duplicate seed running event', () => {
    const out = dedupeEvents([ev('running', 100.1), ev('running', 100.4), ev('failed', 125)]);
    expect(out.map(e => e.verdict)).toEqual(['running', 'failed']);
  });
});

describe('browserNotice', () => {
  it('is silent when the browser is ready or unreported', () => {
    expect(browserNotice({ state: 'ready', message: '' })).toBeNull();
    expect(browserNotice(null)).toBeNull();
  });
  it('gives the exact command when the browser is missing', () => {
    const n = browserNotice({ state: 'missing', message: '', install_command: '/venv/bin/python -m playwright install chromium' });
    expect(n?.tone).toBe('bad');
    expect(n?.command).toBe('/venv/bin/python -m playwright install chromium');
  });
});
