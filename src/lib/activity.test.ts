import { describe, expect, it } from 'vitest';
import { groupActivity, lineMeta } from './activity';
import { events } from '../../mock/fixtures';

describe('groupActivity', () => {
  it('pairs spans and folds repeated operations into readable lines', () => {
    const lines = groupActivity(events);
    expect(lines.map(l => l.label)).toEqual([
      'Run created', 'Asked the model', 'Searched the web', 'Asked the model', 'Opened pages', 'Finished a round of research', 'Asked the model',
      'Wrote the source plan', 'Discovery finished', 'Search worker finished', 'Stopped at the signal for you',
    ]);
    const search = lines[2];
    expect(search.count).toBe(6);
    expect(search.events).toHaveLength(6);
    const fetches = lines[4];
    expect(fetches.count).toBe(4);
    expect(lineMeta(fetches)).toMatch(/^4 times, 1 failed, /);
  });
  it('keeps an operation that has started but not finished, marked as running', () => {
    const open = events.filter(e => !(e.operation_id === 'tool30' && e.event.endsWith('.completed')));
    const line = groupActivity(open).find(l => l.label.startsWith('Wrote the source plan'))!;
    expect(line.running).toBe(true);
    expect(line.label).toBe('Wrote the source plan started');
  });
});
