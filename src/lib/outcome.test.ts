import { describe, expect, it } from 'vitest';
import { describeOutcome, limitHit } from './outcome';

describe('describeOutcome', () => {
  it('turns limit codes into the limit that was hit and points at the spec', () => {
    const o = describeOutcome('max_cost_usd', "limit 'max_cost_usd' reached: 5.0 >= 5.0")!;
    expect(o.title).toBe('Stopped at the spend limit');
    expect(o.action).toBe('edit');
  });
  it('says which limit was hit, with the figure from the run\'s own spec', () => {
    expect(limitHit('max_llm_tokens', { max_llm_tokens: 2_000_000 })).toMatchObject({ field: 'max_llm_tokens', shown: '2,000,000', did: 'used all 2,000,000 model tokens you allowed' });
    expect(limitHit('max_runtime_seconds', { max_runtime_seconds: 28_800 })?.did).toBe('ran for all 8 h you allowed');
    // No figure is made up when the spec doesn't have one.
    expect(limitHit('max_cost_usd', null)).toMatchObject({ shown: null, did: 'reached the spend limit you set' });
    expect(limitHit('acquisition_error', {})).toBeNull();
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
