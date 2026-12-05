import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { api, type CrawlJobRequest } from '../../lib/api';
import { Button, ChipInput, ErrorState, Field, PageHeader, Section, Segmented, Switch } from '../../components/ui';

interface Preset { name: string; url: string; keywords: string[]; judge: Judge; llm_model?: string; content_threshold: number }
type Judge = 'none' | 'bm25' | 'llm';
const PRESET_KEY = 'adh_crawl_presets';
const DEFAULT_PRESETS: Preset[] = [
  { name: 'Django views', url: 'https://docs.djangoproject.com/en/5.0/topics/http/views/', keywords: ['views', 'request', 'response', 'dispatch'], judge: 'bm25', content_threshold: 0.3 },
  { name: 'FastAPI tutorial', url: 'https://fastapi.tiangolo.com/tutorial/', keywords: ['fastapi', 'async', 'pydantic', 'router'], judge: 'bm25', content_threshold: 0.35 },
];

function loadPresets(): Preset[] {
  try { const raw = localStorage.getItem(PRESET_KEY); if (raw) { const v = JSON.parse(raw); if (Array.isArray(v)) return v; } } catch { /* fall back */ }
  return DEFAULT_PRESETS;
}

export function CrawlNew() {
  const navigate = useNavigate();
  const [presets, setPresets] = useState<Preset[]>(loadPresets);
  const [presetName, setPresetName] = useState<string | null>(null);
  const [url, setUrl] = useState('');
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

  return <form className="narrow stack" onSubmit={onSubmit}>
    <PageHeader title="New crawl" back={{ to: '/crawl', label: 'Crawler' }} />
    {presets.length > 0 && <div className="presets">
      <span className="faint">Presets</span>
      {presets.map((p, i) => <span key={`${p.name}-${i}`} className="preset"><button type="button" onClick={() => apply(p)}>{p.name}</button><button type="button" aria-label={`Delete preset ${p.name}`} onClick={() => persist(presets.filter((_, n) => n !== i))}><X size={12} /></button></span>)}
    </div>}
    <Section title="Where to start">
      <div className="stack">
        <Field label="Seed URL" htmlFor="seed"><input id="seed" type="url" required placeholder="https://example.com/docs/" value={url} onChange={e => setUrl(e.target.value)} /></Field>
        <Field label="Topic keywords" htmlFor="kw" hint="Steer the crawler toward pages about these terms."><ChipInput id="kw" label="keywords" value={keywords} onChange={setKeywords} /></Field>
        <div className="grid-3">
          <Field label="Pages to keep" htmlFor="maxp"><input id="maxp" type="number" min={1} max={500} required value={maxPages} onChange={e => setMaxPages(Number(e.target.value))} /></Field>
          <Field label="Fetch limit" htmlFor="maxf" hint="Empty lets the server pick."><input id="maxf" type="number" min={1} placeholder="Auto" value={maxFetches} onChange={e => setMaxFetches(e.target.value === '' ? '' : Number(e.target.value))} /></Field>
          <Field label="Link depth" htmlFor="maxd"><input id="maxd" type="number" min={0} max={10} required value={maxDepth} onChange={e => setMaxDepth(Number(e.target.value))} /></Field>
        </div>
      </div>
    </Section>
    <Section title="What to keep">
      <div className="stack">
        <div className="field"><span className="field__label">Relevance judge</span>
          <Segmented<Judge> label="Relevance judge" value={judge} onChange={setJudge} items={[{ value: 'none', label: 'Keep everything' }, { value: 'bm25', label: 'Keyword score (BM25)' }, { value: 'llm', label: 'LLM judge' }]} />
        </div>
        {judge === 'llm' && <Field label="Model" htmlFor="model" hint="Leave empty to use the server’s default chat model. LLM judging spends tokens; the Crawler page shows the running total."><input id="model" placeholder="Server default" value={llmModel} onChange={e => setLlmModel(e.target.value)} /></Field>}
        {judge !== 'none' && <div className="field">
          <label className="field__label" htmlFor="thr">Keep pages scoring at least <span className="num">{threshold.toFixed(2)}</span></label>
          <input id="thr" type="range" min={0} max={1} step={0.05} value={threshold} onChange={e => setThreshold(Number(e.target.value))} className="range" />
        </div>}
      </div>
    </Section>
    <Section title="Boundaries">
      <div className="stack">
        <div className="grid-2">
          <Field label="Only these domains" htmlFor="inc"><ChipInput id="inc" label="included domains" value={include} onChange={setInclude} placeholder="docs.example.com" /></Field>
          <Field label="Never these domains" htmlFor="exc"><ChipInput id="exc" label="excluded domains" value={exclude} onChange={setExclude} placeholder="ads.example.com" /></Field>
        </div>
        <Field label="Locales" htmlFor="loc" hint="Language codes such as en or fr."><ChipInput id="loc" label="locales" value={locales} onChange={setLocales} placeholder="en" /></Field>
        <div className="grid-2 switches">
          <Switch checked={saturation} onChange={setSaturation} title="Stop when saturated" description="End the crawl once new pages stop adding new content." />
          <Switch checked={robots} onChange={setRobots} title="Respect robots.txt" description="Skip paths the site asks crawlers to avoid." />
          <Switch checked={collapseVersions} onChange={setCollapseVersions} title="Collapse doc versions" description="Treat /v1/ and /v2/ copies of a page as one." />
          <Switch checked={pinLocales} onChange={setPinLocales} title="Pin locales" description="Skip localized paths outside the locales above." />
        </div>
      </div>
    </Section>
    {submit.isError && <ErrorState title="The crawl didn’t start" error={submit.error} />}
    <div className="toolbar">
      <Button type="submit" variant="primary" disabled={submit.isPending || !url}>{submit.isPending ? 'Starting…' : 'Start crawl'}</Button>
      {presetName === null
        ? <Button disabled={!url} onClick={() => { try { setPresetName(new URL(url).hostname); } catch { setPresetName('My preset'); } }}>Save as preset</Button>
        : <span className="toolbar"><input className="input preset-name" aria-label="Preset name" value={presetName} onChange={e => setPresetName(e.target.value)} autoFocus />
            <Button disabled={!presetName.trim()} onClick={() => { persist([...presets, { name: presetName.trim(), url, keywords, judge, llm_model: judge === 'llm' ? llmModel || undefined : undefined, content_threshold: threshold }]); setPresetName(null); }}>Save</Button>
            <Button variant="ghost" onClick={() => setPresetName(null)}>Cancel</Button></span>}
    </div>
  </form>;
}
