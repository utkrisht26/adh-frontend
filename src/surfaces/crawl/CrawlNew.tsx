import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { api, type CrawlJobRequest } from '../../lib/api';
import { formatScore } from '../../lib/format';
import { Page } from '../../app/Page';
import { trolleyOut } from '../../scene/scenes';
import { Button, ChipInput, Field, Problem, Segmented, SwitchRow } from '../../components/ui';

interface Preset { name: string; url: string; keywords: string[]; judge: Judge; llm_model?: string; content_threshold: number }
type Judge = 'none' | 'bm25' | 'llm';
const PRESET_KEY = 'adh_crawl_presets';
const DEFAULT_PRESETS: Preset[] = [
  { name: 'Django views', url: 'https://docs.djangoproject.com/en/5.0/topics/http/views/', keywords: ['views', 'request', 'response', 'dispatch'], judge: 'bm25', content_threshold: 0.3 },
  { name: 'FastAPI tutorial', url: 'https://fastapi.tiangolo.com/tutorial/', keywords: ['fastapi', 'async', 'pydantic', 'router'], judge: 'bm25', content_threshold: 0.35 },
];
const JUDGES: Record<Judge, [string, string]> = {
  none: ['Keep all', 'Every page it opens is kept.'],
  bm25: ['Keywords', 'Scores each page on your topic words. Free.'],
  llm: ['Model', 'A model reads each page and scores it. This uses tokens, and the Crawler page shows how many.'],
};

function loadPresets(): Preset[] {
  try { const raw = localStorage.getItem(PRESET_KEY); if (raw) { const v = JSON.parse(raw); if (Array.isArray(v)) return v; } } catch { /* fall back */ }
  return DEFAULT_PRESETS;
}

export function CrawlNew() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [presets, setPresets] = useState<Preset[]>(loadPresets);
  const [presetName, setPresetName] = useState<string | null>(null);
  const [url, setUrl] = useState(params.get('url') ?? '');
  const [maxPages, setMaxPages] = useState(8);
  const [maxFetches, setMaxFetches] = useState<number | ''>('');
  const [maxDepth, setMaxDepth] = useState(2);
  const [judge, setJudge] = useState<Judge>('bm25');
  const [llmModel, setLlmModel] = useState('');
  const [threshold, setThreshold] = useState(0.35);
  const [saturation, setSaturation] = useState(true);
  const [robots, setRobots] = useState(true);
  const [collapseVersions, setCollapseVersions] = useState(false);
  const [pinLocales, setPinLocales] = useState(false);
  const [keywords, setKeywords] = useState<string[]>([]);
  const [include, setInclude] = useState<string[]>([]);
  const [exclude, setExclude] = useState<string[]>([]);
  const [locales, setLocales] = useState<string[]>([]);

  const submit = useMutation({ mutationFn: (body: CrawlJobRequest) => api.submitJob(body), onSuccess: d => navigate(`/crawl/${d.job_id}`) });
  const persist = (next: Preset[]) => { setPresets(next); try { localStorage.setItem(PRESET_KEY, JSON.stringify(next)); } catch { /* session only */ } };
  const apply = (p: Preset) => { setUrl(p.url); setKeywords(p.keywords); setJudge(p.judge); setLlmModel(p.llm_model ?? ''); setThreshold(p.content_threshold); };

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!url) return;
    const body: CrawlJobRequest = { url, max_pages: maxPages, max_depth: maxDepth, keywords, include_domains: include, exclude_domains: exclude, allowed_locales: locales,
      respect_robots_txt: robots, judge, content_threshold: threshold, saturation, collapse_versions: collapseVersions, pin_locales: pinLocales };
    if (maxFetches !== '') body.max_fetches = Number(maxFetches);
    if (judge === 'llm' && llmModel.trim()) body.llm_model = llmModel.trim();
    submit.mutate(body);
  }
  const savePreset = () => { persist([...presets, { name: presetName!.trim(), url, keywords, judge, llm_model: judge === 'llm' ? llmModel || undefined : undefined, content_threshold: threshold }]); setPresetName(null); };

  return <Page art={trolleyOut} height={290} title="Where should it go?" lead="One site, and only pages on topic." crumbs={[{ label: 'Crawler', to: '/crawl' }, { label: 'New crawl' }]}>
    <form className="wrap crawl-form" onSubmit={onSubmit}>
      <div className="stack">
        <section>
          <div className="head"><h2>The site</h2><div className="chips">
            {presets.length > 0 && <span className="hint">Start from</span>}
            {presets.map((p, i) => <span key={`${p.name}-${i}`} className="chip chip--pair"><button type="button" onClick={() => apply(p)}>{p.name}</button><button type="button" aria-label={`Delete preset ${p.name}`} onClick={() => persist(presets.filter((_, n) => n !== i))}><X size={14} /></button></span>)}
            {presetName === null
              ? <button type="button" className="chip" disabled={!url} onClick={() => { try { setPresetName(new URL(url).hostname); } catch { setPresetName('My preset'); } }}>Save as preset</button>
              : <span className="chips field presets__name"><input aria-label="Preset name" value={presetName} autoFocus onChange={e => setPresetName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (presetName.trim()) savePreset(); } if (e.key === 'Escape') setPresetName(null); }} />
                  <Button disabled={!presetName.trim()} onClick={savePreset}>Save</Button><Button onClick={() => setPresetName(null)}>Cancel</Button></span>}
          </div></div>
          <div className="fields">
            <Field full label="First page" htmlFor="seed"><input id="seed" type="url" required placeholder="https://" value={url} onChange={e => setUrl(e.target.value)} /></Field>
            <Field full label="Topic words" htmlFor="kw" hint="It heads for pages about these."><ChipInput id="kw" label="topic words" value={keywords} onChange={setKeywords} /></Field>
          </div>
          <div className="trio">
            <Field label="Keep, pages" htmlFor="maxp"><input id="maxp" type="number" min={1} max={500} required value={maxPages} onChange={e => setMaxPages(Number(e.target.value))} /></Field>
            <Field label="Open at most" htmlFor="maxf"><input id="maxf" type="number" min={1} placeholder="Auto" value={maxFetches} onChange={e => setMaxFetches(e.target.value === '' ? '' : Number(e.target.value))} /></Field>
            <Field label="Links deep" htmlFor="maxd"><input id="maxd" type="number" min={0} max={10} required value={maxDepth} onChange={e => setMaxDepth(Number(e.target.value))} /></Field>
          </div>
        </section>
        <section>
          <h2>Where it may go</h2>
          <div className="fields">
            <Field label="Only these sites" htmlFor="inc"><ChipInput id="inc" label="only these sites" value={include} onChange={setInclude} placeholder="docs.example.com" /></Field>
            <Field label="Never these sites" htmlFor="exc"><ChipInput id="exc" label="never these sites" value={exclude} onChange={setExclude} placeholder="ads.example.com" /></Field>
            <Field label="Languages" htmlFor="loc" hint="Codes such as en or fr."><ChipInput id="loc" label="languages" value={locales} onChange={setLocales} placeholder="en" /></Field>
          </div>
        </section>
      </div>
      <section>
        <h2>How it decides</h2>
        <Segmented<Judge> label="Decide by" value={judge} onChange={setJudge} items={(Object.keys(JUDGES) as Judge[]).map(j => ({ value: j, label: JUDGES[j][0] }))} />
        <p className="hint">{JUDGES[judge][1]}</p>
        {judge === 'llm' && <Field label="Model" htmlFor="model" hint="Leave it empty for the server’s own."><input id="model" placeholder="Server default" value={llmModel} onChange={e => setLlmModel(e.target.value)} /></Field>}
        {judge !== 'none' && <div className="field"><label htmlFor="thr">Keep pages that score <span className="num">{formatScore(threshold)}</span> or more</label><input id="thr" type="range" min={0} max={1} step={0.05} value={threshold} aria-valuetext={`${formatScore(threshold)} of 100`} onChange={e => setThreshold(Number(e.target.value))} /></div>}
        <SwitchRow checked={saturation} onChange={setSaturation} title="Stop when nothing is new" hint="Ends once new pages repeat the old ones" />
        <SwitchRow checked={robots} onChange={setRobots} title="Respect robots.txt" hint="Skips what the site asks crawlers to avoid" />
        <SwitchRow checked={collapseVersions} onChange={setCollapseVersions} title="Merge doc versions" hint="Treats v1 and v2 copies as one page" />
        <SwitchRow checked={pinLocales} onChange={setPinLocales} title="Only the languages you list" hint="Skips translated copies in any other language" />
        {submit.isError && <Problem title="The trolley didn’t leave" error={submit.error} />}
        <div className="btns"><Button type="submit" kind="go" disabled={submit.isPending || !url}>{submit.isPending ? 'Starting…' : 'Send the trolley'}</Button></div>
      </section>
    </form>
  </Page>;
}
