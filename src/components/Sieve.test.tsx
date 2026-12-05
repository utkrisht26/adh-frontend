import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Sieve } from './Sieve';
import { Rack } from './Rack';
import { attrition, runStages } from '../lib/pipeline';
import { datasetSummary } from '../../mock/fixtures';

describe('Sieve', () => {
  it('draws one bin per loss and lands the rest as shipped', () => {
    const { container } = render(<Sieve attrition={attrition(datasetSummary)} label="where records went" />);
    expect(screen.getByRole('img', { name: 'where records went' })).toBeInTheDocument();
    const bins = [...container.querySelectorAll('.sieve__bin')].map(b => b.textContent);
    expect(bins.at(-1)).toBe('1,612Shipped');
    expect(bins.some(b => b?.includes('306Novelty'))).toBe(true);
    expect(container.querySelectorAll('.sieve__p')).toHaveLength(16);
  });
});

describe('Rack', () => {
  it('names every stage and its state for screen readers', () => {
    render(<Rack size="xs" stages={runStages('awaiting_approval')} />);
    expect(screen.getByRole('img', { name: /Discover: done, Approve: Your review, Gather: not started/ })).toBeInTheDocument();
  });
});
