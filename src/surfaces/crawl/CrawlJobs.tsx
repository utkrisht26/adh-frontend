import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { RotateCw } from 'lucide-react';
import { api, type JobSummaryOut } from '../../lib/api';
import { readableError, splitUrl } from '../../lib/crawl';
import { capitalize, formatCompact, formatDuration, formatRelative, plural } from '../../lib/format';
import { FailedPage, LoadingPage, Page } from '../../app/Page';
import { trolleyOut } from '../../scene/scenes';
import { Flap } from '../../components/line';
import { IconButton, LinkButton, Problem, Segmented } from '../../components/ui';

type Status = JobSummaryOut['status'];
type Filter = 'all' | Status;
const WORDS: Record<Status, { word: string; tone?: 'bad' | 'wait'; plural: string }> = {
  queued: { word: 'Waiting', tone: 'wait', plural: 'Waiting' }, running: { word: 'Running', tone: 'wait', plural: 'Running' },
  succeeded: { word: 'Finished', plural: 'Finished' }, failed: { word: 'Failed', tone: 'bad', plural: 'Failed' }, cancelled: { word: 'Stopped', tone: 'bad', plural: 'Stopped' },
};

export function CrawlJobs() {
  const [filter, setFilter] = useState<Filter>('all');
  const q = useQuery({ queryKey: ['jobs'], queryFn: () => api.listJobs(), refetchInterval: 5000 });
  const usage = useQuery({ queryKey: ['usage'], queryFn: api.getUsage, refetchInterval: 10000 });
  if (q.isPending) return <LoadingPage />;
  if (!q.data) return <FailedPage title="Couldn’t load your crawls" gone="Couldn’t load your crawls" error={q.error} retry={() => void q.refetch()} back={{ label: '' }} repeats />;

  const jobs = [...q.data].sort((a, b) => b.created_at - a.created_at);
  const start = <LinkButton kind="go" to="/crawl/new">New crawl</LinkButton>;
  if (!jobs.length) return <Page art={trolleyOut} height={330} title="Send the trolley down one site" lead="It opens pages and keeps the ones on topic." actions={start}>
    <div className="wrap cols2">
      <section><h2>What it’s for</h2><p className="lead">A crawl works on its own, outside any run. Use it to see how a site behaves before you plan a train around it.</p></section>
      <section><h2>What you get</h2><p className="lead">Every page it kept as clean text, each with a score, and the reason for every page it left out.</p></section>
    </div>
  </Page>;

  const out = jobs.filter(j => j.status === 'running');
  const [title, lead] = out.length === 1 ? ['The trolley is out on one site', `${splitUrl(out[0].url).site}, ${plural(out[0].n_pages, 'page')} kept so far`]
    : out.length ? [`Trolleys are out on ${out.length} sites`, `${plural(out.reduce((n, j) => n + j.n_pages, 0), 'page')} kept so far`]
    : ['The trolley is back', 'Send it down one site to see how the site behaves.'];
  // The everyday states are always offered; waiting and stopped ones only while there are any.
  const states = (['queued', 'running', 'succeeded', 'failed', 'cancelled'] as const).filter(s => ['running', 'succeeded', 'failed'].includes(s) || jobs.some(j => j.status === s));
  const shown = filter === 'all' || !states.includes(filter) ? jobs : jobs.filter(j => j.status === filter);
  const llm = usage.data?.llm;

  return <Page art={trolleyOut} height={330} title={title} lead={lead} actions={start}>
    <div className="wrap stack">
      {q.isError && <Problem title="Couldn’t refresh your crawls" error={q.error} retry={() => void q.refetch()} />}
      <section className="depart" aria-labelledby="crawls">
        <div className="bar"><h2 id="crawls">Single-site crawls</h2>
          <Segmented<Filter> label="Show" value={states.includes(filter as Status) ? filter : 'all'} onChange={setFilter} items={[{ value: 'all', label: 'All' }, ...states.map(s => ({ value: s as Filter, label: WORDS[s].plural }))]} />
          <span className="gap" /><IconButton label="Refresh crawls" onClick={() => void q.refetch()} disabled={q.isFetching}><RotateCw size={18} className={q.isFetching ? 'spin' : ''} /></IconButton></div>
        {!shown.length ? <p className="depart__none">No crawl is in this state.</p> : <div className="scroll-x"><table className="table board crawls">
          <thead><tr><th scope="col">Site</th><th scope="col">First page</th><th scope="col">State</th><th scope="col" className="r">Kept</th><th scope="col" className="r">Opened</th><th scope="col">Time</th><th scope="col">Started</th><th scope="col"><span className="sr-only">Open</span></th></tr></thead>
          <tbody>{shown.map(j => <Row key={j.job_id} job={j} />)}</tbody>
        </table></div>}
      </section>
      {llm && <p className="hint">{llm.calls
        ? `Since the server started, the judge model was asked ${plural(llm.calls, 'time')} and used ${formatCompact(llm.total_tokens)} tokens (${formatCompact(llm.total_input_tokens)} read, ${formatCompact(llm.total_output_tokens)} written). Runs count their own spending.`
        : 'No model has judged a page since the server started, so crawls have used no tokens.'}</p>}
    </div>
  </Page>;
}

function Row({ job: j }: { job: JobSummaryOut }) {
  const navigate = useNavigate();
  const { site, path } = splitUrl(j.url);
  const { word, tone } = WORDS[j.status];
  const to = `/crawl/${j.job_id}`;
  const why = j.status === 'failed' ? (j.error ? readableError(j.error) : '') : j.warning ? 'Finished with a problem' : j.saturated ? 'Nothing new came up' : '';
  return <tr onClick={e => { if (!(e.target as HTMLElement).closest('a,button')) navigate(to); }}>
    <td><Link to={to} title={`${j.url}\nCrawl ${j.job_id}`}>{site}</Link><small className="only-stacked break">{path || 'The home page'}</small></td>
    <td className="break">{path || 'The home page'}</td>
    <td><Flap word={word} tone={tone} />{why && <small title={j.warning ?? j.error ?? undefined}>{why}</small>}</td>
    <td className="r"><b>{j.n_pages.toLocaleString()}</b></td>
    <td className="r">{j.pages_fetched.toLocaleString()}</td>
    <td>{formatDuration(j.duration)}</td>
    <td>{capitalize(formatRelative(j.created_at))}</td>
    <td className="end"><LinkButton to={to} tabIndex={-1} aria-hidden="true">Open</LinkButton></td>
  </tr>;
}
