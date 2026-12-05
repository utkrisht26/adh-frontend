import { describe, expect, it } from 'vitest';
import { groupActivity, lineMeta } from './activity';
import { events } from '../../mock/fixtures';

describe('groupActivity', () => {
  it('pairs spans and folds repeated operations into readable lines', () => {
    const lines = groupActivity(events);
    expect(lines.map(l => l.label)).toEqual([
      'Run created', 'Model call', 'Web search', 'Model call', 'Fetch page', 'Research round', 'Model call',
      'Submit search plan', 'Discovery finished', 'Discovery worker finished', 'Now needs review',
    ]);
    const search = lines[2];
    expect(search.count).toBe(6);
    expect(search.events).toHaveLength(6);
    const fetches = lines[4];
    expect(fetches.count).toBe(4);
    expect(lineMeta(fetches)).toMatch(/^1 failed, /);
  });
  it('keeps an operation that has started but not finished, marked as running', () => {
    const open = events.filter(e => !(e.operation_id === 'tool30' && e.event.endsWith('.completed')));
    const line = groupActivity(open).find(l => l.label.startsWith('Submit search plan'))!;
    expect(line.running).toBe(true);
    expect(line.label).toBe('Submit search plan started');
  });
});
