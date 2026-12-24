import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { getApiKey } from '../lib/api';
import { mockFetch } from '../test/utils';

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); vi.stubGlobal('scrollTo', () => {}); });
afterEach(() => vi.unstubAllGlobals());
const open = (path: string) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter></QueryClientProvider>);

describe('the frame', () => {
  it('asks for a key when the server wants one, and opens the line once it works', async () => {
    const calls = mockFetch((_m, url) => (url === '/api/runs' && calls[calls.length - 1].headers.get('Authorization') !== 'Bearer right' ? [401, { detail: 'no' }] : null));
    open('/runs');
    expect(await screen.findByRole('heading', { level: 1, name: 'The server wants a key' }, { timeout: 4000 })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Add your key' }));
    await userEvent.type(await screen.findByLabelText('API key'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Check and save' }));
    expect(await screen.findByText('That key didn’t work')).toBeInTheDocument();
    expect(getApiKey()).toBe('');
    await userEvent.clear(screen.getByLabelText('API key'));
    await userEvent.type(screen.getByLabelText('API key'), 'right');
    await userEvent.click(screen.getByRole('button', { name: 'Check and save' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'The line is open' })).toBeInTheDocument();
    expect(getApiKey()).toBe('right');
    await userEvent.click(screen.getByRole('button', { name: 'Forget the key' }));
    expect(getApiKey()).toBe('');
  });
  it('switches the theme and remembers it', async () => {
    mockFetch();
    open('/settings');
    await userEvent.click(await screen.findByRole('button', { name: 'Dark' }));
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('adh_theme')).toBe('dark');
  });
  it('has a page for addresses that lead nowhere', async () => {
    mockFetch();
    open('/nowhere');
    expect(await screen.findByRole('heading', { level: 1, name: 'The line ends here' })).toBeInTheDocument();
  });
});
