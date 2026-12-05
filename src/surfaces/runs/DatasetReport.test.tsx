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
    expect(screen.getByText('Cost per record').nextSibling).toHaveTextContent('$0.0030');
    expect(screen.queryByText('Records shipped')).not.toBeInTheDocument();
  });
  it('says what never reached the sieve and lists the files written', () => {
    render(<MemoryRouter><DatasetReport runId="r" status="succeeded" summary={datasetSummary} /></MemoryRouter>);
    expect(screen.getByText('Never generated')).toBeInTheDocument();
    expect(screen.getByText(/skipped as unusable/)).toHaveTextContent('37 source passages were skipped');
    expect(screen.getByText(/failed when the model/)).toHaveTextContent('14 failed');
    expect(screen.getByText('/srv/adh/runs/run_c2a913/dataset')).toBeInTheDocument();
    expect(screen.getByText('train-00000.parquet').parentElement).toHaveTextContent('Records, train');
    expect(screen.getByText('datasheet.md').parentElement).toHaveTextContent('Datasheet');
  });
  it('reports media and a plain stop reason', () => {
    const summary = { ...datasetSummary, exit_reason: 'max_cost_usd', quality: { ...datasetSummary.quality, n_media_assets: 240, total_media_seconds: 3720 }, files: [{ path: 'videos/', bytes: 9_000_000, files: 240 }] };
    render(<MemoryRouter><DatasetReport runId="r" status="succeeded" summary={summary} /></MemoryRouter>);
    expect(screen.getByText(/^Written as/)).toHaveTextContent('with 240 media files totalling 1h 2m');
    expect(screen.getByText('Stopped at the spend limit.')).toBeInTheDocument();
    expect(screen.getByText('videos/').parentElement).toHaveTextContent('240 media files');
  });
});
