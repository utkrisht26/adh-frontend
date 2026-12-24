import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Datasets } from './Datasets';
import { mockFetch, renderAt } from '../../test/utils';

afterEach(() => vi.unstubAllGlobals());

describe('Datasets', () => {
  it('opens on the finished dataset and counts what is on the way', async () => {
    mockFetch();
    renderAt('/datasets', '/datasets', <Datasets />);
    expect(await screen.findByRole('heading', { level: 1, name: 'One dataset is on the platform' })).toBeInTheDocument();
    expect(screen.getByText('1,612 records, and 2 more on the way.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'rust-borrowck-explanations' })).toBeInTheDocument();
    expect(await screen.findByText('One check failed')).toBeInTheDocument();
  });
  it('builds one that is only gathered', async () => {
    const calls = mockFetch();
    renderAt('/datasets', '/datasets', <Datasets />);
    await userEvent.click(await screen.findByRole('button', { name: /k8s-yaml-fixes/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Build the dataset' }));
    expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/run_a40e7d/build'))).toBe(true);
  });
  it('says what will show up here when there is nothing yet', async () => {
    mockFetch((_m, url) => (url === '/api/runs' ? [200, []] : null));
    renderAt('/datasets', '/datasets', <Datasets />);
    expect(await screen.findByRole('heading', { level: 1, name: 'The platform is empty' })).toBeInTheDocument();
  });
});
