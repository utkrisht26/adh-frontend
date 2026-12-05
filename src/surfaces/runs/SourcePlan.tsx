import type { RunOut } from '../../lib/api';
import { middleTruncate } from '../../lib/format';
import { Empty, Meter, Section } from '../../components/ui';
import { groupSources } from '../../lib/runs';

/** Read-only view of the discovered plan once the approval gate has passed. */
export function SourcePlan({ run }: { run: RunOut }) {
  const groups = groupSources(run.plan);
  if (!groups.length) return <Empty title={run.plan ? 'No external sources in this plan' : 'No plan yet'}>{run.plan ? 'This run relies on synthesis only.' : 'Sources appear here when discovery finishes.'}</Empty>;
  return <div className="stack">{groups.map(({ aspect, sources }) => <Section key={aspect.aspect_id} title={aspect.topic} aside={`${sources.length} ${sources.length === 1 ? 'source' : 'sources'}`} flush>
    <div className="table-wrap"><table className="table">
      <thead><tr><th>Source</th><th>Channel</th><th>Relevance</th><th>Quality</th><th>License</th><th className="r">Est. records</th></tr></thead>
      <tbody>{sources.map(s => <tr key={s.source_id}>
        <td><div className="cell-title"><span className="cell-title__main">{s.title || s.locator}</span><span className="cell-title__sub" title={s.locator}>{middleTruncate(s.locator, 70)}</span></div></td>
        <td><span className="tag">{s.channel}</span></td>
        <td><Meter value={s.score} label="Relevance" /></td>
        <td><Meter value={s.quality} label="Quality" /></td>
        <td className={s.license_ok ? 'muted' : 'bad-text'}>{s.license || 'unknown'}</td>
        <td className="r num">{s.estimated_yield.toLocaleString()}</td>
      </tr>)}</tbody>
    </table></div>
  </Section>)}</div>;
}
