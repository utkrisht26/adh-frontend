import { describe, expect, it } from 'vitest';
import { attrition, listStages, runStages } from './pipeline';
import { datasetSummary, runs } from '../../mock/fixtures';

const states = (status: string, opts = {}) => runStages(status, opts).map(s => s.state);

describe('runStages', () => {
  it('marks the approval stage as waiting on a person', () => {
    expect(states('awaiting_approval')).toEqual(['done', 'waiting', 'todo', 'todo', 'todo']);
  });
  it('offers the build step once a run has gathered its corpus', () => {
    expect(states('succeeded')).toEqual(['done', 'done', 'done', 'waiting', 'todo']);
    expect(states('succeeded', { hasDataset: true })).toEqual(['done', 'done', 'done', 'done', 'done']);
    expect(states('succeeded', { hasDataset: null })).toEqual(['done', 'done', 'done', 'todo', 'todo']);
  });
  it('places a stopped run where it most likely stopped', () => {
    expect(states('failed')).toEqual(['stopped', 'todo', 'todo', 'todo', 'todo']);
    expect(states('cancelled', { hasPlan: true })).toEqual(['done', 'done', 'stopped', 'todo', 'todo']);
    expect(states('failed', { hasDataset: true })[3]).toBe('stopped');
  });
  it('stops a run that gathered nothing at Gather instead of offering a build', () => {
    expect(states('succeeded', { hasDataset: false, nothing: true })).toEqual(['done', 'done', 'stopped', 'todo', 'todo']);
  });
  it('reads how far a run got from a row of the runs list', () => {
    const row = (id: string) => listStages(runs.find(r => r.run_id === id)!).map(s => s.state);
    expect(row('run_c2a913')).toEqual(['done', 'done', 'done', 'done', 'done']);
    expect(row('run_a40e7d')).toEqual(['done', 'done', 'done', 'waiting', 'todo']);
    expect(row('run_09ff12')).toEqual(['done', 'done', 'stopped', 'todo', 'todo']);
  });
});

describe('attrition', () => {
  it('groups drops in pipeline order and reconciles with the totals', () => {
    const a = attrition(datasetSummary);
    expect(a.generated).toBe(2400);
    expect(a.shipped).toBe(1612);
    expect(a.groups.map(g => [g.key, g.total])).toEqual([['generation', 306], ['verifier', 188], ['jury', 141], ['cleaning', 141], ['dead', 12]]);
    expect(a.unaccounted).toBe(0);
  });
  it('reports counts that do not add up instead of hiding them', () => {
    const a = attrition({ counts: { generated: 100, total_records: 50, dropped_jury: 10 } });
    expect(a.unaccounted).toBe(40);
  });
  it('leaves unknown totals unknown', () => {
    const a = attrition({});
    expect(a.generated).toBeNull();
    expect(a.unaccounted).toBeNull();
  });
});
