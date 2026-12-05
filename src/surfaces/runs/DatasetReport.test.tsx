import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DatasetReport } from './DatasetReport';
import { datasetSummary } from '../../../mock/fixtures';

describe('DatasetReport', () => {
  it('explains where records went and flags failing quality checks', () => {
    render(<MemoryRouter><DatasetReport runId="r" status="succeeded" summary={datasetSummary} /></MemoryRouter>);
    expect(screen.getByRole('img', { name: /1612 shipped; 306 lost to Novelty/ })).toBeInTheDocument();
    expect(screen.getByText('1 failed')).toBeInTheDocument();
    expect(screen.getByText('Cost per record').nextSibling).toHaveTextContent('unknown');
  });
});
