import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DatasetReport } from './DatasetReport';
import { attrition } from '../../lib/pipeline';
import { arrivedLead, lossesOf, reportCrate } from '../../lib/report';
import { crateSize, cratesFor } from '../../scene/crates';
import { datasetSummary } from '../../../mock/fixtures';

describe('DatasetReport', () => {
  it('explains where records went and flags failing quality checks', () => {
    render(<MemoryRouter><DatasetReport runId="r" status="succeeded" summary={datasetSummary} /></MemoryRouter>);
    expect(screen.getByText('One check failed')).toBeInTheDocument();
    expect(screen.getByText(/still look like they hold personal details/)).toHaveTextContent('2 records');
    expect(screen.getByText('Per record, to build').nextSibling).toHaveTextContent('$0.0030');
    expect(lossesOf(attrition(datasetSummary)).map(l => [l.label, l.n])).toEqual([['Not new, or weak writing', 306], ['Failed the automatic checks', 188], ['Turned down by the judges', 141], ['Duplicates, personal details, test overlap', 141], ['Could not be processed', 12]]);
    // A loss with one cause says nothing twice; one with several says how many each took.
    expect(lossesOf(attrition(datasetSummary)).map(l => l.detail)[0]).toBe('210 not new, 96 weak');
  });
  it('says what never reached the first check and lists the files written', () => {
    render(<MemoryRouter><DatasetReport runId="r" status="succeeded" summary={datasetSummary} /></MemoryRouter>);
    expect(screen.getByText(/^Before the first check/)).toHaveTextContent('37 passages were unusable and 14 failed while being written.');
    expect(screen.getByText('/srv/adh/runs/run_c2a913/dataset')).toBeInTheDocument();
    expect(screen.getByText('train-00000.parquet').closest('tr')).toHaveTextContent('Records, train');
    expect(screen.getByText('datasheet.md').closest('tr')).toHaveTextContent('Datasheet');
  });
  it('reports media and a plain stop reason', () => {
    const summary = { ...datasetSummary, exit_reason: 'max_cost_usd', quality: { ...datasetSummary.quality, n_media_assets: 240, total_media_seconds: 3720 }, files: [{ path: 'videos/', bytes: 9_000_000, files: 240 }] };
    render(<MemoryRouter><DatasetReport runId="r" status="succeeded" summary={summary} /></MemoryRouter>);
    expect(screen.getByText(/^Written as/)).toHaveTextContent('with 240 media files that play for 1 h 2 min');
    expect(screen.getByText('Stopped at the spend limit')).toBeInTheDocument();
    expect(screen.getByText('videos/').closest('tr')).toHaveTextContent('240 media files');
  });
  it('names counts that do not add up instead of hiding them', () => {
    const a = attrition({ counts: { generated: 100, total_records: 50, dropped_jury: 10 } });
    expect(lossesOf(a).map(l => [l.label, l.n])).toEqual([['Turned down by the judges', 10], ['Not itemised', 40]]);
  });
  it('says plainly when nothing arrived', () => {
    expect(arrivedLead(attrition({ counts: { generated: 180, total_records: 0, dropped_jury: 122, dropped_verifier: 58 } }))).toMatch(/^All 180 records it wrote were taken off.*“Turned down by the judges”/);
    expect(arrivedLead(attrition({}))).toBe('The build didn’t say how many it wrote.');
  });
});

describe('crates', () => {
  it('picks one round scale so the largest pile still fits', () => {
    expect(crateSize(1612, 81)).toBe(20);
    expect(crateSize(1800, 20)).toBe(100);
    expect(crateSize(5_000_000, 100)).toBe(50_000);
    expect(crateSize(0)).toBe(1);
    expect(reportCrate(attrition(datasetSummary))).toBe(20);
  });
  it('never draws nothing for something, or something for nothing', () => {
    expect(cratesFor(3, 100)).toBe(1);
    expect(cratesFor(0, 100)).toBe(0);
  });
});
