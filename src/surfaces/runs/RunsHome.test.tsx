import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { RunsHome } from './RunsHome';
import { mockFetch, renderAt } from '../../test/utils';

afterEach(() => vi.unstubAllGlobals());

describe('RunsHome', () => {
  it('puts runs waiting for review first and lists each run once', async () => {
    mockFetch();
    renderAt('/runs', '/runs', <RunsHome />);
    const waiting = await screen.findByRole('region', { name: /waiting for your review/i });
    expect(within(waiting).getByText('python-docstring-qa')).toBeInTheDocument();
    expect(within(waiting).getByRole('link', { name: 'Review sources' })).toHaveAttribute('href', '/runs/run_8f3a2c');
    // The table holds finished runs only: live and waiting runs already have their own sections.
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(5);
    expect(within(table).queryByText('python-docstring-qa')).not.toBeInTheDocument();
  });
  it('shows what each finished run produced, spent and why it stopped', async () => {
    mockFetch();
    renderAt('/runs', '/runs', <RunsHome />);
    const built = (await screen.findByRole('link', { name: 'rust-borrowck-explanations' })).closest('tr')!;
    expect(within(built).getByText('1,612')).toBeInTheDocument();
    expect(within(built).getByText('$5.55')).toBeInTheDocument();
    const unbuilt = screen.getByRole('link', { name: 'k8s-yaml-fixes' }).closest('tr')!;
    expect(within(unbuilt).getByText('Not built')).toBeInTheDocument();
    expect(within(unbuilt).getByRole('link', { name: 'Build' })).toHaveAttribute('href', '/runs/run_a40e7d?view=dataset');
    const capped = screen.getByRole('link', { name: 'legal-clause-summaries' }).closest('tr')!;
    expect(within(capped).getByText('Hit the token limit')).toBeInTheDocument();
    expect(within(capped).getByText('2M tokens')).toBeInTheDocument();
  });
  it('shows the first-run guide when there are no runs', async () => {
    mockFetch((_m, url) => (url === '/api/runs' ? [200, []] : null));
    renderAt('/runs', '/runs', <RunsHome />);
    expect(await screen.findByRole('link', { name: 'Write a job spec' })).toHaveAttribute('href', '/runs/new');
  });
});
