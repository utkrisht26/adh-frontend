import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { RunsHome } from './RunsHome';
import { mockFetch, renderAt } from '../../test/utils';

afterEach(() => vi.unstubAllGlobals());

describe('RunsHome', () => {
  it('puts runs waiting for review first and lists every run', async () => {
    mockFetch();
    renderAt('/runs', '/runs', <RunsHome />);
    const waiting = await screen.findByRole('region', { name: /waiting for your review/i });
    expect(within(waiting).getByText('python-docstring-qa')).toBeInTheDocument();
    expect(within(waiting).getByRole('link', { name: 'Review sources' })).toHaveAttribute('href', '/runs/run_8f3a2c');
    expect(screen.getAllByRole('row')).toHaveLength(9);
  });
  it('shows the first-run guide when there are no runs', async () => {
    mockFetch((_m, url) => (url === '/api/runs' ? [200, []] : null));
    renderAt('/runs', '/runs', <RunsHome />);
    expect(await screen.findByRole('link', { name: 'Write a job spec' })).toHaveAttribute('href', '/runs/new');
  });
});
