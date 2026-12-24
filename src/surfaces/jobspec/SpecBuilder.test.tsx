import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditRestart, NewRun } from '../runs/NewRun';
import { flattenSchema, sectionsOf } from './fields';
import { schemaValidator, type SchemaNode } from './schema';
import { mockFetch, renderAt, windowWidth } from '../../test/utils';
import contract from '../../../mock/spec-schema.json';

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());
const root = contract.json_schema as unknown as SchemaNode;
const plan = () => renderAt('/runs/new', '/runs/new', <NewRun />);

describe('the plan form', () => {
  it('has a place for every setting in the server’s schema, once', async () => {
    const placed = sectionsOf(root).flatMap(s => s.fields.map(f => f.path.join('.')));
    expect(placed).toHaveLength(new Set(placed).size);
    expect([...placed].sort()).toEqual(flattenSchema(root).map(f => f.path.join('.')).sort());
    // A setting the server adds later still gets a field.
    const later = { ...root, properties: { ...root.properties, brand_new: { type: 'string' } } };
    expect(sectionsOf(later).flatMap(s => s.fields.map(f => f.path.join('.')))).toContain('brand_new');
  });
  it('checks the plan with the server, then starts it', async () => {
    const calls = mockFetch();
    plan();
    await userEvent.type(await screen.findByLabelText('Job name'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Check the plan' }));
    expect(await screen.findByText('The plan checks out')).toBeInTheDocument();
    expect(calls.find(c => c.url.endsWith('/specs/validate'))?.body).toMatchObject({ spec: { name: 'x', target_size: { records: 100 } } });
    await userEvent.click(screen.getByRole('button', { name: 'Start looking for sources' }));
    expect(await screen.findByText('elsewhere')).toBeInTheDocument();
    expect(calls.some(c => c.method === 'POST' && c.url === '/api/runs')).toBe(true);
  });
  it('can be checked and started from the bar at the bottom of a small window', async () => {
    windowWidth(820);
    const calls = mockFetch();
    plan();
    await userEvent.type(await screen.findByLabelText('Job name'), 'x');
    expect(screen.getByText('Not checked yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Check the plan' }));
    expect(await screen.findByText('Checks out')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Start looking for sources' }));
    expect(await screen.findByText('elsewhere')).toBeInTheDocument();
    expect(calls.some(c => c.method === 'POST' && c.url === '/api/runs')).toBe(true);
  });
  it('names what needs fixing and takes you there', async () => {
    mockFetch((_m, url) => (url.endsWith('/specs/validate') ? [200, { valid: false, errors: [{ path: ['name'], message: 'Enter a non-empty value.' }], warnings: [], spec: null, draft: {}, yaml_text: null }] : null));
    plan();
    await userEvent.click(await screen.findByRole('button', { name: 'Check the plan' }));
    expect(await screen.findByText('Fix 1 thing first')).toBeInTheDocument();
    expect(screen.getByText('This one is needed')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Job name' }));
    await waitFor(() => expect(screen.getByLabelText('Job name')).toHaveFocus());
  });
  it('shows time in hours and keeps it in seconds', async () => {
    const calls = mockFetch();
    plan();
    const hours = await screen.findByLabelText('Running time, in hours');
    expect(hours).toHaveValue(8);
    fireEvent.change(hours, { target: { value: '1.5' } });
    expect(hours).toHaveValue(1.5);
    await userEvent.click(screen.getByRole('button', { name: 'Check the plan' }));
    await screen.findByText('The plan checks out');
    expect((calls.find(c => c.url.endsWith('/specs/validate'))!.body as { spec: { limits: object } }).spec.limits).toMatchObject({ max_runtime_seconds: 5400 });
  });
  it('sets the checks and the places to look when another kind is picked', async () => {
    mockFetch();
    plan();
    await userEvent.click(await screen.findByRole('button', { name: /^Images/ }));
    expect(screen.getByLabelText('How records are checked')).toHaveValue('1');
    expect(within(screen.getByRole('group', { name: 'Where to look' })).getByRole('button', { name: 'Media' })).toHaveAttribute('aria-pressed', 'true');
    // Judges are off for automatic tests, so their settings are out of the way.
    expect(screen.queryByText('Judge models')).not.toBeInTheDocument();
    expect(screen.getByText('Kinds of media')).toBeInTheDocument();
  });
  it('saves a draft in the browser and brings it back', async () => {
    mockFetch();
    const first = plan();
    await userEvent.type(await screen.findByLabelText('Job name'), 'night-train');
    await userEvent.click(screen.getByRole('button', { name: 'Save a draft' }));
    first.unmount();
    plan();
    await userEvent.click(await screen.findByRole('button', { name: 'Restore my draft' }));
    expect(screen.getByLabelText('Job name')).toHaveValue('night-train');
  });
  it('reads a plan from YAML', async () => {
    const calls = mockFetch();
    plan();
    await userEvent.click(await screen.findByRole('button', { name: 'YAML' }));
    const text = await screen.findByLabelText('YAML');
    await waitFor(() => expect((text as HTMLTextAreaElement).value).toContain('name:'));
    fireEvent.change(text, { target: { value: 'name: from-a-file' } });
    await userEvent.click(screen.getByRole('button', { name: 'Use this YAML' }));
    expect(await screen.findByText('The form now holds your YAML')).toBeInTheDocument();
    expect(calls.find(c => c.url.endsWith('/specs/import'))?.body).toEqual({ yaml_text: 'name: from-a-file' });
  });
  it('says which limit ran out when a stopped run is edited, and starts a new run', async () => {
    const calls = mockFetch();
    renderAt('/runs/run_09ff12/edit', '/runs/:runId/edit', <EditRestart />);
    expect(await screen.findByText('It ran out of model tokens last time')).toBeInTheDocument();
    expect(screen.getByText(/The limit was 2,000,000/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Check the plan' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Start the new run' }));
    await screen.findByText('elsewhere');
    expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/run_09ff12/restart'))).toBe(true);
  });
  it('explains problems in plain words', () => {
    const issues = schemaValidator(contract.json_schema)({ ...contract.defaults, target_size: { records: 0, tokens: null }, verifiability_tier: 9 });
    expect(issues.find(i => i.path?.join('.') === 'target_size.records')?.message).toBe('This has to be 1 or more');
    expect(issues.find(i => i.path?.join('.') === 'verifiability_tier')?.message).toBe('Pick one of 1, 2, 3');
  });
});
