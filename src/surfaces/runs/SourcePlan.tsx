import type { ReactNode } from 'react';
import type { RunOut } from '../../lib/api';
import { formatScore, plural } from '../../lib/format';
import { groupSources, originOf, sourceFlags, sourceName } from '../../lib/runs';
import { crateSize, cratesFor } from '../../scene/crates';
import { Crates } from '../../components/line';
import { Empty } from '../../components/ui';

const scoreTone = (v: number | null | undefined) => ((v ?? 0) > 0.8 ? ' score--high' : (v ?? 0) > 0.6 ? ' score--mid' : '');
export function Score({ value, label }: { value: number | null | undefined; label?: string }) {
  return <span className={`score${scoreTone(value)}`} title={label}>{formatScore(value)}{label && <span className="sr-only"> of 100, {label}</span>}</span>;
}

/** The sources a run's search found, once the approval has passed. `brief` is the short table on an overview. */
export function SourcePlan({ run, sent, brief }: { run: RunOut; sent?: string[]; brief?: boolean }) {
  const groups = groupSources(run.plan).map(g => ({ ...g, sources: sent ? g.sources.filter(s => sent.includes(s.source_id)) : g.sources })).filter(g => g.sources.length);
  const all = groups.flatMap(g => g.sources.map(s => ({ s, topic: g.aspect.topic })));
  if (!all.length) return <Empty title={run.plan ? 'No outside sources' : 'No sources yet'}>{run.plan ? 'This run relies on records the model writes itself.' : run.status === 'discovering' ? 'They show up here when the search finishes.' : 'This run stopped before it had a list.'}</Empty>;
  const crate = crateSize(Math.max(...all.map(x => x.s.estimated_yield)), 25);
  const head: ReactNode[] = [<th scope="col" key="s">Source</th>, <th scope="col" key="o">Comes from</th>, <th scope="col" key="t">Topic</th>];
  if (!brief) head.push(<th scope="col" key="l">License</th>, <th scope="col" key="r">On topic</th>, <th scope="col" key="q">Quality</th>);
  return <section>
    <div className="head"><h2>{sent ? `${plural(all.length, 'source')} on this train` : `${plural(all.length, 'source')} found`}</h2><p className="hint">One crate is {plural(crate, 'record')}.</p></div>
    <div className="scroll-x"><table className={`table srcs${brief ? '' : ' srcs--full'}`}>
      <thead><tr>{head}<th scope="col" className="r">Records it could give</th><th><span className="sr-only">In crates</span></th></tr></thead>
      <tbody>{all.map(({ s, topic }) => <tr key={s.source_id}>
        <td><b className="break" title={s.locator}>{sourceName(s)}</b>{!brief && <small className="only-phone">{s.license || 'License unknown'}, {formatScore(s.score)} on topic</small>}{sourceFlags(s).map(f => <em key={f}>{f}</em>)}</td>
        <td>{originOf(s)}</td>
        <td>{topic}</td>
        {!brief && <><td>{s.license || 'Unknown'}</td><td><Score value={s.score} label="on topic" /></td><td><Score value={s.quality} label="quality" /></td></>}
        <td className="r"><b>{s.estimated_yield.toLocaleString()}</b></td>
        <td className="crates-cell"><Crates n={cratesFor(s.estimated_yield, crate)} /></td>
      </tr>)}</tbody>
    </table></div>
  </section>;
}

/** What the dataset should cover, and why. */
export function Topics({ run }: { run: RunOut }) {
  const written = new Set((run.plan?.synthesis_aspects ?? []).map(a => a.aspect_id));
  const topics = [...new Map([...(run.plan?.aspects ?? []), ...(run.plan?.synthesis_aspects ?? [])].map(a => [a.aspect_id, a])).values()];
  if (!topics.length) return null;
  return <section><h2>What it should cover</h2><ul className="topics">{topics.map(a => <li key={a.aspect_id}><b>{a.topic}</b><small>{a.rationale}{written.has(a.aspect_id) && ' The model writes these records itself.'}</small></li>)}</ul></section>;
}
