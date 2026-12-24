import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { route } from '../../mock/fixtures';

export interface Call { method: string; url: string; body: unknown; headers: Headers }

/** Replace fetch with the demo API from mock/fixtures. Returns the recorded calls. */
export function mockFetch(overrides: (method: string, url: string) => [number, unknown] | null = () => null) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    calls.push({ method, url: input, body: init.body ? JSON.parse(String(init.body)) : undefined, headers: new Headers(init.headers) });
    const hit = overrides(method, input) ?? route(method, input) ?? [404, { detail: 'Not found' }];
    return new Response(JSON.stringify(hit[1]), { status: hit[0], headers: { 'Content-Type': 'application/json' } });
  }));
  return calls;
}

export function renderAt(path: string, routePattern: string, element: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchInterval: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><Routes><Route path={routePattern} element={element} /><Route path="*" element={<p>elsewhere</p>} /></Routes></MemoryRouter></QueryClientProvider>);
}

/** Makes the window as wide as this for `max-width` queries. Undone by `vi.unstubAllGlobals()`. */
export function windowWidth(px: number) {
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: px <= Number(media.match(/max-width: (\d+)px/)?.[1] ?? 0), addEventListener() {}, removeEventListener() {} }));
}
