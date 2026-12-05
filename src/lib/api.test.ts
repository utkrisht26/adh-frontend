import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, setApiKey } from './api';
import { mockFetch } from '../test/utils';

afterEach(() => { sessionStorage.clear(); vi.unstubAllGlobals(); });

describe('api client', () => {
  it('sends the stored API key as a bearer token', async () => {
    const calls = mockFetch();
    setApiKey('secret-key');
    await api.listRuns();
    expect(calls[0].headers.get('Authorization')).toBe('Bearer secret-key');
  });
  it('turns FastAPI validation errors into readable messages', async () => {
    mockFetch(() => [422, { detail: [{ loc: ['body', 'spec', 'name'], msg: 'Field required' }] }]);
    await expect(api.createRun({} as never)).rejects.toThrow('spec.name: Field required');
  });
  it('announces when the server wants a key', async () => {
    mockFetch(() => [401, { detail: 'nope' }]);
    const heard = vi.fn();
    window.addEventListener('adh:auth-required', heard);
    const err = await api.listRuns().catch(e => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(401);
    expect(heard).toHaveBeenCalled();
  });
  it('hits the endpoints the backend exposes', async () => {
    const calls = mockFetch();
    await api.approveRun('run_8f3a2c', { approved_source_ids: ['s1'], approve_synthesis: true, reason: '' });
    await api.getJobEvents('crawl_1a2b', 3);
    expect(calls.map(c => `${c.method} ${c.url}`)).toEqual(['POST /api/runs/run_8f3a2c/approve', 'GET /api/crawl/jobs/crawl_1a2b/events?since=3']);
  });
});
