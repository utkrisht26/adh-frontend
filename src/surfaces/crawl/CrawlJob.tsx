import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api, type PageOut } from '../../lib/api';
import { downloadFile, formatDuration, plural } from '../../lib/format';
import { decisions, dedupeEvents, describeEvent, installCommand, pageName, readableError, splitUrl, verdictLabel, type CrawlEvent } from '../../lib/crawl';
import { PHONE, bringUp } from '../../lib/window';
import { FailedPage, LoadingPage, Page, type Crumb } from '../../app/Page';
import { points, trolleyStuck } from '../../scene/scenes';
import { Button, Command, LinkButton, Note, Problem, Segmented } from '../../components/ui';
import { Score } from '../runs/SourcePlan';
import { PageReader } from './PageReader';

type SortKey = 'score' | 'tokens' | 'depth';
type Show = 'all' | 'kept' | 'left' | 'failed';
/** Which decisions each filter shows. Notes and pages being opened only show under All. */
const SHOW: Record<Show, (e: CrawlEvent) => boolean> = { all: () => true, kept: e => e.verdict === 'kept', left: e => e.verdict === 'dropped' || e.verdict === 'pruned', failed: e => e.verdict === 'failed' };
const CRAWLER: Crumb = { label: 'Crawler', to: '/crawl' };
const depthOf = (p: PageOut) => (p.depth ? `${plural(p.depth, 'link')} in` : 'the first page');

export function CrawlJob() {
  const { jobId = '' } = useParams();
  const [events, setEvents] = useState<CrawlEvent[]>([]);
  const [follow, setFollow] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>('score');
  const [show, setShow] = useState<Show>('all');
  const cursor = useRef(0);
  const feed = useRef<HTMLDivElement>(null);
  const panes = useRef<HTMLDivElement>(null);

  const job = useQuery({
    queryKey: ['job', jobId], queryFn: () => api.getJob(jobId),
    refetchInterval: q => (q.state.data && ['queued', 'running'].includes(q.state.data.status) ? 2000 : false),
  });
  const active = !!job.data && ['queued', 'running'].includes(job.data.status);
  const cancel = useMutation({ mutationFn: () => api.cancelJob(jobId), onSuccess: () => void job.refetch() });

  useEffect(() => { cursor.current = 0; setEvents([]); setPicked(null); }, [jobId]);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const data = await api.getJobEvents(jobId, cursor.current);
        if (stopped) return;
        if (data.events.length) { cursor.current = data.next_since; setEvents(prev => dedupeEvents([...prev, ...(data.events as CrawlEvent[])])); }
      } catch { /* the job query surfaces connection errors */ }
      if (!stopped && active) timer = setTimeout(poll, 1000);
    }
    void poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [jobId, active]);
  // A live crawl follows its newest decision. A finished one opens at the start.
  useEffect(() => { if (active && follow && feed.current) feed.current.scrollTop = feed.current.scrollHeight; }, [events, follow, show, active]);

  const pages = useMemo(() => {
    const value = (p: PageOut) => (sort === 'score' ? p.relevance_score ?? 0 : sort === 'tokens' ? p.token_estimate ?? 0 : p.depth ?? 0);
    return [...(job.data?.pages ?? [])].sort((a, b) => (sort === 'depth' ? value(a) - value(b) : value(b) - value(a)));
  }, [job.data?.pages, sort]);

  if (job.isPending) return <LoadingPage crumbs={[CRAWLER]} />;
  if (!job.data) return <FailedPage title="Couldn’t load this crawl" gone="The line ends here" error={job.error} retry={() => void job.refetch()} crumbs={[CRAWLER]} back={{ label: 'Back to the crawler', to: '/crawl' }} />;

  const j = job.data;
  const { site } = splitUrl(j.url);
  const count = (s: Show) => events.filter(SHOW[s]).length;
  // Older servers only published kept pages at the end; the event log knows sooner.
  const kept = Math.max(j.n_pages ?? 0, count('kept'));
  const opened = j.pages_fetched ?? 0;
  const missed = Math.max(j.pages_failed ?? 0, count('failed'));
  const again = `/crawl/new?url=${encodeURIComponent(j.url)}`;
  const error = j.status === 'failed' ? readableError(j.error ?? events.find(e => e.verdict === 'failed')?.metadata.error) : '';
  const command = installCommand(error);
  const crumbs: Crumb[] = [CRAWLER, { label: site }];
  const meta = <span title={j.url}>{j.job_id}, from {pageName(j.url)}</span>;
  const why = command ? 'The server is missing the browser it opens pages with. Run this there, then crawl again.' : error;

  if (j.status === 'failed' && kept === 0 && events.length === 0 || command && kept === 0) return <Page full art={trolleyStuck} crumbs={crumbs} meta={meta} title="The trolley is stuck"
    lead={<p className="break">It opened {plural(opened, 'page')} and kept none. {why}</p>}
    actions={<LinkButton kind="go" to={again}>Crawl again</LinkButton>} extra={command && <Command>{command}</Command>} />;

  const title = active ? (j.status === 'queued' && !kept ? 'Waiting to leave' : `${plural(kept, 'page')} kept so far`) : j.status === 'failed' ? 'The trolley got stuck' : `${plural(kept, 'page')} kept`;
  const lead = active ? 'Pages on topic take the upper track. The rest go down.'
    : j.status === 'failed' ? `It kept ${plural(kept, 'page')} before it stopped. ${why}`
    : j.status === 'cancelled' ? 'You stopped this crawl. What it kept is here.'
    : j.saturated ? 'New pages stopped adding anything new, so it came back early.'
    : 'It went as far as you let it.';
  const shown = decisions(events).filter(SHOW[show]);
  const current = pages.find(p => p.url === picked) ?? pages[0];
  const downloadAll = () => downloadFile(`${site}-pages.md`, pages.map(p => `<!-- ${p.url} -->\n\n${p.markdown.trim()}\n`).join('\n\n'), 'text/markdown');

  return <Page art={points(active)} height={430} crumbs={crumbs} meta={meta} title={title} lead={<p className="break">{lead}</p>}
    actions={active ? <Button kind="sky" disabled={cancel.isPending} onClick={() => cancel.mutate()}>{cancel.isPending ? 'Stopping…' : 'Stop the crawl'}</Button>
      : <><LinkButton kind="go" to={again}>Crawl again</LinkButton>{pages.length > 1 && <Button kind="sky" onClick={downloadAll}>Download all {pages.length} pages</Button>}</>}
    extra={<dl className="tally">
      <div><dt>Opened</dt><dd>{opened.toLocaleString()}</dd></div><div><dt>Left out</dt><dd>{count('left').toLocaleString()}</dd></div>
      {missed > 0 && <div><dt>Failed</dt><dd>{missed.toLocaleString()}</dd></div>}<div><dt>Time</dt><dd>{formatDuration(j.duration ?? 0)}</dd></div>
    </dl>}>
    {(job.isError || cancel.isError || command || (j.status !== 'failed' && j.warning)) && <div className="wrap stack">
      {command && <Command>{command}</Command>}
      {job.isError && <Problem title="Couldn’t refresh this crawl" error={job.error} retry={() => void job.refetch()} />}
      {cancel.isError && <Problem title="Couldn’t stop the crawl" error={cancel.error} />}
      {j.status !== 'failed' && j.warning && <Note title={active ? 'Something to know' : 'It finished with a problem'}><p className="break">{j.warning}</p></Note>}
    </div>}
    <div className="wrap panes" ref={panes}>
      <section className="pane pane--calls" aria-labelledby="decisions">
        <div className="bar"><h2 id="decisions">Every decision</h2></div>
        <Segmented<Show> label="Show" value={show} onChange={setShow} items={[{ value: 'all', label: 'All' }, { value: 'kept', label: 'Kept' }, { value: 'left', label: 'Left out' }, { value: 'failed', label: 'Failed' }]} />
        <div className="pane__list" ref={feed} tabIndex={0} role="region" aria-label="Decisions" onScroll={() => { const el = feed.current; if (el) setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 40); }}>
          {shown.length ? <ul className="calls">{shown.map((e, i) => { const said = describeEvent(e); return <li key={i} className={`call--${e.verdict}`}><i aria-hidden="true" /><b title={e.url}>{pageName(e.url)}</b><small title={new Date(e.timestamp * 1000).toLocaleTimeString()}>{verdictLabel(e.verdict)}{said && `. ${said}`}</small></li>; })}</ul>
            : <p className="hint">{events.length ? (show === 'failed' ? 'Nothing failed.' : 'No page is in this list.') : active ? 'Waiting for the first decision.' : 'No decisions were recorded.'}</p>}
        </div>
        {active && !follow && <div className="foot"><Button onClick={() => { setFollow(true); if (feed.current) feed.current.scrollTop = feed.current.scrollHeight; }}>Jump to newest</Button></div>}
      </section>
      <section className="pane pane--kept" aria-labelledby="kept">
        <div className="bar"><h2 id="kept">Kept pages</h2></div>
        <Segmented<SortKey> label="Sort by" value={sort} onChange={setSort} items={[{ value: 'score', label: 'Score' }, { value: 'tokens', label: 'Length' }, { value: 'depth', label: 'Depth' }]} />
        {pages.length ? <ul className="kept pane__list">{pages.map((p, i) => <li key={`${p.url}-${i}`}><button type="button" aria-current={p === current} title={p.url} onClick={() => { setPicked(p.url); if (window.matchMedia(PHONE).matches) requestAnimationFrame(() => bringUp(panes.current?.querySelector('.reader'))); }}>
          <Score value={p.relevance_score} label="on topic" /><span><b>{pageName(p.url)}</b><small>{plural(p.token_estimate ?? 0, 'token')}, {depthOf(p)}</small></span>
        </button></li>)}</ul> : <p className="hint">{kept > 0 ? active ? `${plural(kept, 'page')} kept so far. This server lists them when the crawl ends.` : `It kept ${plural(kept, 'page')}, but the server didn’t send their text.` : active ? 'None yet.' : 'It kept no pages. A lower score to pass, or other topic words, may help.'}</p>}
      </section>
      {current ? <PageReader key={current.url} page={current} /> : <div className="reader"><p className="hint">A page you pick opens here.</p></div>}
    </div>
  </Page>;
}
