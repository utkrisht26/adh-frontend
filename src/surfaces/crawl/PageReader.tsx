import { lazy, Suspense, useEffect, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import type { PageOut } from '../../lib/api';
import { pageName } from '../../lib/crawl';
import { capitalize, downloadFile, formatDate, formatScore, plural } from '../../lib/format';
import { Facts, IconButton, Loading, Segmented, useCopy } from '../../components/ui';

const Markdown = lazy(() => import('react-markdown'));

/** A short fingerprint of the page's text, to tell whether two copies are the same. */
function useFingerprint(text: string) {
  const [print, setPrint] = useState('');
  useEffect(() => {
    let gone = false;
    setPrint('');
    if (!text || !window.crypto?.subtle) { setPrint('Not available'); return; }
    window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
      .then(buf => { if (!gone) setPrint([...new Uint8Array(buf)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('').replace(/(.{4})(?=.)/g, '$1 ')); })
      .catch(() => { if (!gone) setPrint('Not available'); });
    return () => { gone = true; };
  }, [text]);
  return print;
}

/** One kept page, as clean text. */
export function PageReader({ page }: { page: PageOut }) {
  const [mode, setMode] = useState<'page' | 'markdown'>('page');
  const [copied, copy] = useCopy();
  const print = useFingerprint(page.markdown);
  const name = pageName(page.url);
  return <article className="reader" aria-label={name}>
    <div className="bar"><h2>{name}</h2>
      <Segmented<'page' | 'markdown'> label="Show as" value={mode} onChange={setMode} items={[{ value: 'page', label: 'Page' }, { value: 'markdown', label: 'Markdown' }]} />
      <IconButton label={copied ? 'Copied' : 'Copy the text'} onClick={() => copy(page.markdown)}>{copied ? <Check size={18} /> : <Copy size={18} />}</IconButton>
      <IconButton label="Download the page" onClick={() => downloadFile(`${name.split('/').filter(Boolean).pop() || 'page'}.md`, page.markdown, 'text/markdown')}><Download size={18} /></IconButton></div>
    {mode === 'markdown' ? <pre className="reader__page code" tabIndex={0}>{page.markdown}</pre>
      : <div className="reader__page" tabIndex={0}><Suspense fallback={<Loading rows={3} />}><Markdown>{page.markdown}</Markdown></Suspense></div>}
    <Facts rows={[
      ['Page', <a key="a" className="ext break" href={page.url} target="_blank" rel="noreferrer noopener">{page.url}</a>],
      ['Score', page.relevance_score == null ? 'Not scored' : `${formatScore(page.relevance_score)} of 100`],
      ['License', page.license_hint ? capitalize(page.license_hint) : 'Unknown'],
      ['Length', plural(page.token_estimate ?? 0, 'token')],
      ['Fetched', page.fetched_at ? formatDate(new Date(page.fetched_at * 1000).toISOString()) : 'Unknown'],
      ['Fingerprint', <span key="f" className="num" title="The first 16 digits of the text’s SHA-256">{print}</span>],
    ]} />
  </article>;
}
