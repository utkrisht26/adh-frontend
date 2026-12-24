import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RunPage } from './RunPage';
import { mockFetch, renderAt } from '../../test/utils';
import { datasetSummary, runs } from '../../../mock/fixtures';

afterEach(() => vi.unstubAllGlobals());
const show = (id: string) => renderAt(`/runs/${id}`, '/runs/:runId', <RunPage />);
const headline = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });
const run = (id: string, change: object) => (_m: string, url: string): [number, unknown] | null => (url.endsWith(`/runs/${id}`) ? [200, { ...runs.find(r => r.run_id === id), plan: null, notes: [], ...change }] : null);

describe('RunPage', () => {
  it('shows a finished run as its report, with what was taken off on the way', async () => {
    mockFetch();
    show('run_c2a913');
    expect(await headline('1,612 records arrived')).toBeInTheDocument();
    const losses = screen.getByRole('region', { name: 'Where the records went' });
    expect(within(losses).getAllByRole('listitem').map(li => li.querySelector('b')?.textContent)).toEqual(['306', '188', '141', '141', '12']);
    expect(losses).toHaveTextContent('One crate is 20 records');
    expect(screen.queryByRole('tab', { name: 'Dataset' })).not.toBeInTheDocument();
  });
  it('says which limit stopped a run, and what it keeps', async () => {
    mockFetch();
    show('run_09ff12');
    expect(await headline('Stopped in the snow')).toBeInTheDocument();
    expect(await screen.findByText(/used all 2,000,000 model tokens you allowed, so it stopped while gathering/)).toHaveTextContent('The 2,210 pages it already has are kept.');
    expect(screen.getByRole('link', { name: 'Raise the limit and run again' })).toHaveAttribute('href', '/runs/run_09ff12/edit');
    expect(screen.getByRole('meter', { name: 'Spent' })).toHaveAttribute('aria-valuetext', 'Not reported');
  });
  it('builds a gathered run', async () => {
    const calls = mockFetch();
    show('run_a40e7d');
    expect(await headline('Ready for the shed')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Build the dataset' }));
    expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/run_a40e7d/build'))).toBe(true);
  });
  it('does not offer to build a run that gathered nothing', async () => {
    mockFetch(run('run_a40e7d', { exit_reason: 'no_sources' }));
    show('run_a40e7d');
    expect(await headline('It came back with nothing')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Build the dataset' })).not.toBeInTheDocument();
    expect(screen.getByText('Nothing came in')).toBeInTheDocument();
  });
  it('shows the server’s own words when a run failed', async () => {
    mockFetch(run('run_09ff12', { exit_reason: 'acquisition_error', error: '2 of 2 sources timed out after 30 s' }));
    show('run_09ff12');
    expect(await headline('Something blocked the line')).toBeInTheDocument();
    expect(screen.getByText('2 of 2 sources timed out after 30 s')).toBeInTheDocument();
  });
  it('keeps the report of an earlier build when the run was stopped later', async () => {
    mockFetch((m, url) => (url.endsWith('/run_3317aa/dataset') ? [200, datasetSummary] : run('run_3317aa', { status: 'cancelled' })(m, url)));
    show('run_3317aa');
    expect(await headline('Parked on the siding')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Dataset' }));
    expect(await screen.findByRole('heading', { name: 'What it covers' })).toBeInTheDocument();
  });
  it('doesn’t claim to know which sources were sent after a reload', async () => {
    mockFetch();
    show('run_71bd09');
    expect(await headline('412 pages gathered so far')).toBeInTheDocument();
    expect(screen.getByText(/It is fetching the sources on this train/)).toBeInTheDocument();
  });
  it('says so when the run is gone', async () => {
    mockFetch();
    show('run_nope');
    expect(await headline('The line ends here')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to your runs' })).toHaveAttribute('href', '/runs');
  });
});
