import { describe, expect, it } from 'vitest';
import { describeOutcome } from './outcome';

describe('describeOutcome', () => {
  it('turns limit codes into the limit that was hit and points at the spec', () => {
    const o = describeOutcome('max_cost_usd', "limit 'max_cost_usd' reached: 5.0 >= 5.0")!;
    expect(o.title).toBe('Stopped at the spend limit');
    expect(o.action).toBe('edit');
  });
  it('treats a clean finish and a cancel as unremarkable', () => {
    expect(describeOutcome('completed')!.notable).toBe(false);
    expect(describeOutcome('cancelled')!.notable).toBe(false);
  });
  it('uses the error when there is no code, and keeps unknown codes readable', () => {
    expect(describeOutcome(null, 'deep discovery requires the agents extra')!.short).toBe('deep discovery requires the agents extra');
    expect(describeOutcome(null, null)).toBeNull();
    expect(describeOutcome('provider_outage')!.short).toBe('Provider outage');
  });
});
