import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RunPage } from './RunPage';
import { mockFetch, renderAt } from '../../test/utils';

afterEach(() => vi.unstubAllGlobals());

describe('approval gate', () => {
  it('approves only the sources left included', async () => {
    const calls = mockFetch();
    renderAt('/runs/run_8f3a2c', '/runs/:runId', <RunPage />);
    await userEvent.click(await screen.findByRole('checkbox', { name: /Include python\/cpython/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: /Include Stack Overflow/ }));
    const go = screen.getByRole('button', { name: 'Approve 4 sources' });
    await userEvent.type(screen.getByLabelText('Note for the record'), 'licenses checked');
    await userEvent.click(go);
    const approve = calls.find(c => c.url.endsWith('/approve'));
    expect(approve?.body).toEqual({ approved_source_ids: ['s1', 's2', 's4', 's5'], approve_synthesis: true, reason: 'licenses checked' });
  });
  it('supports keyboard review', async () => {
    mockFetch();
    renderAt('/runs/run_8f3a2c', '/runs/:runId', <RunPage />);
    await screen.findByRole('button', { name: 'Approve 6 sources' });
    fireEvent.keyDown(window, { key: 'x' });
    expect(screen.getByRole('button', { name: 'Approve 5 sources' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'j' });
    fireEvent.keyDown(document.activeElement!, { key: 'x' });
    expect(screen.getByRole('button', { name: 'Approve 4 sources' })).toBeInTheDocument();
  });
  it('can approve synthesis alone', async () => {
    mockFetch();
    renderAt('/runs/run_8f3a2c', '/runs/:runId', <RunPage />);
    for (const name of ['Standard library functions', 'Numeric and scientific APIs']) {
      await screen.findByRole('region', { name });
    }
    for (const btn of screen.getAllByRole('button', { name: 'Skip all' })) await userEvent.click(btn);
    expect(screen.getByRole('button', { name: 'Approve synthesis only' })).toBeEnabled();
    await userEvent.click(screen.getByRole('switch'));
    expect(screen.getByRole('button', { name: 'Approve synthesis only' })).toBeDisabled();
  });
});
