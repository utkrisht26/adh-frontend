import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CrawlJob } from './CrawlJob';
import { CrawlJobs } from './CrawlJobs';
import { CrawlNew } from './CrawlNew';
import { mockFetch, renderAt } from '../../test/utils';
import { crawlJobs } from '../../../mock/fixtures';

afterEach(() => vi.unstubAllGlobals());

describe('the crawler', () => {
  it('lists crawls by site and filters them', async () => {
    mockFetch();
    renderAt('/crawl', '/crawl', <CrawlJobs />);
    expect(await screen.findByRole('heading', { level: 1, name: 'The trolley is out on one site' })).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(4);
    await userEvent.click(screen.getByRole('button', { name: 'Failed' }));
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'docs.python.org' })).toHaveAttribute('href', '/crawl/crawl_77aa');
    expect(await screen.findByText(/judge model was asked 214 times/)).toBeInTheDocument();
  });
  it('sends every setting', async () => {
    const calls = mockFetch();
    renderAt('/crawl/new?url=https%3A%2F%2Fa.test%2Fdocs', '/crawl/new', <CrawlNew />);
    expect(screen.getByLabelText('First page')).toHaveValue('https://a.test/docs');
    await userEvent.type(screen.getByLabelText('Topic words'), 'rust,');
    await userEvent.type(screen.getByLabelText('Languages'), 'en,');
    await userEvent.click(screen.getByRole('switch', { name: 'Merge doc versions' }));
    await userEvent.click(screen.getByRole('button', { name: 'Send the trolley' }));
    expect(await screen.findByText('elsewhere')).toBeInTheDocument();
    expect(calls.find(c => c.method === 'POST')?.body).toEqual({
      url: 'https://a.test/docs', max_pages: 8, max_depth: 2, keywords: ['rust'], include_domains: [], exclude_domains: [], allowed_locales: ['en'],
      respect_robots_txt: true, judge: 'bm25', content_threshold: 0.35, saturation: true, collapse_versions: true, pin_locales: false,
    });
  });
  it('shows each decision, the kept pages and the one being read', async () => {
    mockFetch();
    renderAt('/crawl/crawl_1a2b', '/crawl/:jobId', <CrawlJob />);
    expect(await screen.findByRole('heading', { level: 1, name: '5 pages kept so far' })).toBeInTheDocument();
    const log = screen.getByRole('region', { name: 'Decisions' });
    expect(await within(log).findByText('Left out. Scored 12, needs 35')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Left out' }));
    expect(within(log).getAllByRole('listitem')).toHaveLength(3);
    await userEvent.click(screen.getByRole('button', { name: /shortcuts/ }));
    expect(screen.getByRole('article', { name: /shortcuts/ })).toHaveTextContent('62 of 100');
  });
  it('gives the fix when the server has no browser', async () => {
    mockFetch((_m, url) => (/crawl_77aa\?/.test(url) ? [200, { ...crawlJobs[2], pages: [], error: "BrowserType.launch: Executable doesn't exist" }] : null));
    renderAt('/crawl/crawl_77aa', '/crawl/:jobId', <CrawlJob />);
    expect(await screen.findByRole('heading', { level: 1, name: 'The trolley is stuck' })).toBeInTheDocument();
    expect(screen.getByText('python -m playwright install chromium')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Crawl again' })).toHaveAttribute('href', `/crawl/new?url=${encodeURIComponent(crawlJobs[2].url)}`);
  });
});
