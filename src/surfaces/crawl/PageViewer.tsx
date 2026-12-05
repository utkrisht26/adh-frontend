import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import type { PageOut } from '../../lib/api';
import { Button, Segmented } from '../../components/ui';
import { downloadFile } from '../../lib/format';

const Markdown = React.lazy(() => import('react-markdown'));

export function PageViewer({ page, onClose }: { page: PageOut; onClose: () => void }) {
  const [mode, setMode] = useState<'rendered' | 'raw'>('rendered');
  const [copied, setCopied] = useState(false);
  const [sha, setSha] = useState('');
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!page.markdown || !window.crypto?.subtle) { setSha('—'); return; }
    void window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(page.markdown))
      .then(buf => setSha([...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16)))
      .catch(() => setSha('—'));
  }, [page.markdown]);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [onClose]);

  return <div className="drawer" role="presentation" onClick={onClose}>
    <div className="drawer__panel" role="dialog" aria-modal="true" aria-label="Page content" tabIndex={-1} ref={panel} onClick={e => e.stopPropagation()}>
      <div className="drawer__head">
        <Segmented<'rendered' | 'raw'> label="View" value={mode} onChange={setMode} items={[{ value: 'rendered', label: 'Rendered' }, { value: 'raw', label: 'Markdown' }]} />
        <span className="toolbar__spacer" />
        <Button size="s" variant="ghost" onClick={() => { void navigator.clipboard?.writeText(page.markdown); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? <Check size={13} /> : <Copy size={13} />}{copied ? 'Copied' : 'Copy'}</Button>
        <Button size="s" variant="ghost" onClick={() => downloadFile(`${page.url.split('/').filter(Boolean).pop() || 'page'}.md`, page.markdown, 'text/markdown')}><Download size={13} />Download</Button>
        <Button size="s" variant="ghost" icon onClick={onClose} aria-label="Close"><X size={16} /></Button>
      </div>
      <dl className="kv drawer__meta">
        <dt>Source</dt><dd className="data"><a href={page.url} target="_blank" rel="noreferrer noopener">{page.url}</a></dd>
        <dt>License hint</dt><dd>{page.license_hint || 'unknown'}</dd>
        <dt>Fetched</dt><dd>{page.fetched_at ? new Date(page.fetched_at * 1000).toLocaleString() : 'unknown'}</dd>
        <dt>Tokens</dt><dd className="num">{(page.token_estimate ?? 0).toLocaleString()}</dd>
        <dt>SHA-256</dt><dd className="data">{sha}</dd>
      </dl>
      <div className="drawer__body">
        {mode === 'rendered' ? <div className="prose"><React.Suspense fallback={<div className="skeleton" />}><Markdown>{page.markdown}</Markdown></React.Suspense></div> : <pre className="code-block code-block--wrap">{page.markdown}</pre>}
      </div>
    </div>
  </div>;
}
