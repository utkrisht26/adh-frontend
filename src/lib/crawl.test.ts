import { describe, expect, it } from 'vitest';
import { browserNotice, dedupeEvents, describeEvent, readableError, type CrawlEvent } from './crawl';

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
