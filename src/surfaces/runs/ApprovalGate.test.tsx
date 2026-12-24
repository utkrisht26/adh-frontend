import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RunPage } from './RunPage';
import { mockFetch, renderAt, windowWidth } from '../../test/utils';
import { plan, runs, spec } from '../../../mock/fixtures';

afterEach(() => vi.unstubAllGlobals());

describe('approval gate', () => {
  it('approves only the sources left included', async () => {
    const calls = mockFetch();
    renderAt('/runs/run_8f3a2c', '/runs/:runId', <RunPage />);
    await userEvent.click(await screen.findByRole('switch', { name: /Take python\/cpython/ }));
    await userEvent.click(screen.getByRole('switch', { name: /Take Stack Overflow/ }));
    const go = screen.getByRole('button', { name: 'Send the train with 4 sources' });
    await userEvent.type(screen.getByLabelText('Note for later'), 'licenses checked');
    await userEvent.click(go);
    const approve = calls.find(c => c.url.endsWith('/approve'));
    expect(approve?.body).toEqual({ approved_source_ids: ['s1', 's2', 's4', 's5'], approve_synthesis: true, reason: 'licenses checked' });
  });
  it('keeps the total and one send button at the bottom of a small window', async () => {
    windowWidth(390);
    const calls = mockFetch();
    renderAt('/runs/run_8f3a2c', '/runs/:runId', <RunPage />);
    const go = await screen.findByRole('button', { name: 'Send the train with 6 sources' });
    expect(go.closest('.send-bar')).toHaveTextContent('3,360records likely.');
    await userEvent.click(screen.getByRole('switch', { name: /Take python\/cpython/ }));
    expect(go.closest('.send-bar')).toHaveTextContent('1,560records likely.');
    await userEvent.click(screen.getByRole('button', { name: 'Send the train with 5 sources' }));
    expect(calls.find(c => c.url.endsWith('/approve'))?.body).toMatchObject({ approved_source_ids: ['s1', 's2', 's4', 's5', 's6'] });
  });
  it('says in that bar when the train didn’t leave', async () => {
    windowWidth(390);
    mockFetch((_m, url) => (url.endsWith('/approve') ? [409, { detail: 'This run was cancelled' }] : null));
    renderAt('/runs/run_8f3a2c', '/runs/:runId', <RunPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Send the train with 6 sources' }));
    const bar = screen.getByRole('button', { name: 'Send the train with 6 sources' }).closest('.send-bar');
    await vi.waitFor(() => expect(bar).toHaveTextContent('The train didn’t leaveThis run was cancelled'));
  });
  it('supports keyboard review', async () => {
    mockFetch();
    renderAt('/runs/run_8f3a2c', '/runs/:runId', <RunPage />);
    await screen.findByRole('button', { name: 'Send the train with 6 sources' });
    fireEvent.keyDown(window, { key: 'x' });
    expect(screen.getByRole('button', { name: 'Send the train with 5 sources' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'j' });
    fireEvent.keyDown(document.activeElement!, { key: 'x' });
    expect(screen.getByRole('button', { name: 'Send the train with 4 sources' })).toBeInTheDocument();
  });
  it('can approve synthesis alone', async () => {
    mockFetch();
    renderAt('/runs/run_8f3a2c', '/runs/:runId', <RunPage />);
    for (const name of ['Standard library functions', 'Numeric and scientific APIs']) {
      await userEvent.click(await screen.findByRole('button', { name: `Leave all of ${name}` }));
    }
    expect(screen.getByRole('button', { name: 'Send it with model-written records only' })).toBeEnabled();
    await userEvent.click(screen.getByRole('switch', { name: 'Take model-written records' }));
    expect(screen.getByRole('button', { name: 'Choose a source first' })).toBeDisabled();
  });
  it('compares the estimate with the target and shows discovery notes', async () => {
    mockFetch();
    renderAt('/runs/run_8f3a2c', '/runs/:runId', <RunPage />);
    expect(await screen.findByText(/^Enough for your target/)).toHaveTextContent('Enough for your target of 100.');
    const notes = screen.getByRole('heading', { name: 'Notes from the search' }).parentElement;
    expect(notes).toHaveTextContent('Dropped 3 candidates with no license information.');
  });
  it('warns when the chosen sources fall short of the target', async () => {
    mockFetch((_m, url) => (url.endsWith('/spec') ? [200, { ...spec, target_size: { records: 5000, tokens: null } }] : null));
    renderAt('/runs/run_8f3a2c', '/runs/:runId', <RunPage />);
    expect(await screen.findByText(/short of your target/)).toHaveTextContent('1,640 short of your target of 5,000. Model-written records can fill some of the gap.');
  });
  it('flags only sources with a problem', async () => {
    mockFetch();
    renderAt('/runs/run_8f3a2c', '/runs/:runId', <RunPage />);
    const flags = async (name: RegExp) => [...(await screen.findByRole('row', { name })).querySelectorAll('em')].map(e => e.textContent);
    expect(await flags(/^python.cpython/)).toEqual(['Mixed licenses, check first']);
    expect(await flags(/^SciPy/)).toEqual(['Old, from 2019']);
    expect(await flags(/^itertools/)).toEqual([]);
    expect(screen.getByText('1 source on this train needs its license checked.')).toBeInTheDocument();
  });
  it('shows everything known about a source, and links to it', async () => {
    mockFetch();
    renderAt('/runs/run_8f3a2c', '/runs/:runId', <RunPage />);
    await userEvent.click(await screen.findByRole('button', { name: /Details of itertools/ }));
    const source = plan.sources.find(s => s.source_id === 's1')!;
    expect(screen.getByText(new RegExp(source.snippet.slice(0, 30).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    expect(screen.getByText('Fits your records')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: source.locator })).toHaveAttribute('href', source.locator);
  });
  it('keeps the choice while another tab is open', async () => {
    mockFetch();
    renderAt('/runs/run_8f3a2c', '/runs/:runId', <RunPage />);
    await userEvent.click(await screen.findByRole('switch', { name: /Take python\/cpython/ }));
    await userEvent.click(screen.getByRole('tab', { name: 'Job spec' }));
    await userEvent.click(screen.getByRole('tab', { name: 'Review sources' }));
    expect(screen.getByRole('button', { name: 'Send the train with 5 sources' })).toBeInTheDocument();
  });
  it('offers a way out when the search found nothing', async () => {
    const calls = mockFetch((_m, url) => (/\/run_8f3a2c$/.test(url) ? [200, { ...runs[0], plan: { ...plan, sources: [], synthesis_aspects: [] } }] : null));
    renderAt('/runs/run_8f3a2c', '/runs/:runId', <RunPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Every wagon is empty' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel it and edit the plan' }));
    expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/run_8f3a2c/cancel'))).toBe(true);
    expect(await screen.findByText('elsewhere')).toBeInTheDocument();
  });
});
