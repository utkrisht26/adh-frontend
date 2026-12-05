import { useQuery } from '@tanstack/react-query';
import { RotateCw } from 'lucide-react';
import { api } from '../../lib/api';
import { formatNumber } from '../../lib/format';
import { statusLabel } from '../../lib/pipeline';
import { Button, ErrorState, LoadingState, PageHeader, Section, Stat, StatusBadge } from '../../components/ui';

export function Usage() {
  const q = useQuery({ queryKey: ['usage'], queryFn: api.getUsage, refetchInterval: 10000 });
  const llm = q.data?.llm;
  const jobs = Object.entries(q.data?.jobs ?? {});
  const total = jobs.reduce((s, [, n]) => s + n, 0);
  const inShare = llm && llm.total_tokens ? llm.total_input_tokens / llm.total_tokens : 0;
  return <div className="stack">
    <PageHeader title="Usage" meta={<span>LLM spend by the standalone crawler since the server started. Each run shows its own tokens and cost on its page.</span>}
      actions={<Button icon onClick={() => void q.refetch()} aria-label="Refresh usage" disabled={q.isFetching}><RotateCw size={15} className={q.isFetching ? 'spin' : ''} /></Button>} />
    {q.isError && <ErrorState title="Couldn’t load usage" error={q.error} retry={() => void q.refetch()} />}
    {q.isPending ? <LoadingState /> : llm && <>
      <dl className="stats stats--card">
        <Stat label="Tokens" value={formatNumber(llm.total_tokens)} />
        <Stat label="Input tokens" value={formatNumber(llm.total_input_tokens)} />
        <Stat label="Output tokens" value={formatNumber(llm.total_output_tokens)} />
        <Stat label="LLM judge calls" value={formatNumber(llm.calls)} />
      </dl>
      <div className="run-grid run-grid--even">
        <Section title="Input and output">
          {llm.total_tokens ? <div className="splits">
            <div className="splits__bar"><span style={{ width: `${inShare * 100}%`, background: 'var(--split-1)' }} /><span style={{ width: `${(1 - inShare) * 100}%`, background: 'var(--split-3)' }} /></div>
            <dl className="splits__legend"><div><dt><span className="swatch" style={{ background: 'var(--split-1)' }} />Input</dt><dd className="num">{(inShare * 100).toFixed(0)}%</dd></div><div><dt><span className="swatch" style={{ background: 'var(--split-3)' }} />Output</dt><dd className="num">{((1 - inShare) * 100).toFixed(0)}%</dd></div></dl>
          </div> : <p className="faint">No LLM calls yet. Crawls with the LLM judge show up here.</p>}
        </Section>
        <Section title="Crawls by status" aside={`${total} total`} flush>
          {jobs.length ? <table className="table"><tbody>{jobs.map(([s, n]) => <tr key={s}><td><StatusBadge status={s} label={statusLabel(s)} /></td><td className="r num">{n}</td></tr>)}</tbody></table> : <p className="card__body faint">No crawls yet.</p>}
        </Section>
      </div>
    </>}
  </div>;
}
