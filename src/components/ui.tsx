import React, { useState } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { Check, CircleAlert, Search, X } from 'lucide-react';

/** go: the one main action. sky: a quiet button on the night sky. red: stops something. */
type Kind = 'go' | 'quiet' | 'sky' | 'red';
interface Look { kind?: Kind; big?: boolean }
const btn = ({ kind = 'quiet', big }: Look, extra = '') => ['btn', kind !== 'quiet' && `btn--${kind}`, big && 'btn--big', extra].filter(Boolean).join(' ');

export function Button({ kind, big, className, type = 'button', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & Look) {
  return <button type={type} className={btn({ kind, big }, className)} {...props} />;
}
export function LinkButton({ kind, big, className, ...props }: LinkProps & Look) {
  return <Link className={btn({ kind, big }, className)} {...props} />;
}
export function IconButton({ label, className = '', type = 'button', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type={type} className={`icon-btn ${className}`.trim()} aria-label={label} title={label} {...props} />;
}

type Tone = 'warn' | 'bad' | 'good';
export function Note({ tone = 'warn', title, children, action, onDismiss }: { tone?: Tone; title: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode; onDismiss?: () => void }) {
  return <div className={`note${tone === 'warn' ? '' : ` note--${tone}`}`} role={tone === 'bad' ? 'alert' : 'status'}>
    {tone === 'good' ? <Check size={20} aria-hidden="true" /> : <CircleAlert size={20} aria-hidden="true" />}
    <div className="note__body"><b>{title}</b>{children}</div>
    {action}
    {onDismiss && <button type="button" className="note__close" onClick={onDismiss} aria-label="Dismiss"><X size={16} /></button>}
  </div>;
}

/** Something didn't work, in place, with the server's own words and a way to try again. */
export function Problem({ title, error, retry }: { title: string; error: unknown; retry?: () => void }) {
  return <Note tone="bad" title={title} action={retry && <Button onClick={retry}>Try again</Button>}><p className="break">{error instanceof Error ? error.message : 'Try again.'}</p></Note>;
}

/** On a small window the page's main action stays at the bottom, with the one line that decides it. */
export function SendBar({ total, note, bad, children }: { total: React.ReactNode; note?: React.ReactNode; bad?: boolean; children: React.ReactNode }) {
  return <div className="send-bar"><p role={bad ? 'alert' : undefined}><b className={bad ? 'is-bad' : undefined}>{total}</b>{note && <span className="break">{note}</span>}</p>{children}</div>;
}

/** A command to run on the server, with a copy button. */
export function Command({ children }: { children: string }) {
  const [copied, copy] = useCopy();
  return <div className="cmd"><code>{children}</code><button type="button" onClick={() => copy(children)}>{copied ? 'Copied' : 'Copy'}</button></div>;
}

// eslint-disable-next-line react/only-export-components
export function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = (text: string) => void navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); });
  return [copied, copy] as const;
}

export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return <div className="empty"><h2>{title}</h2>{children && <p>{children}</p>}{action}</div>;
}

/** Gray bars where text will be. */
export function Loading({ label = 'Loading', rows = 4 }: { label?: string; rows?: number }) {
  return <div className="loading" role="status" aria-label={label}>{Array.from({ length: rows }, (_, i) => <span className="sk" key={i} style={{ width: `${70 - i * 9}%` }} />)}</div>;
}

export function Facts({ rows }: { rows: (readonly [React.ReactNode, React.ReactNode] | false | null | undefined)[] }) {
  return <dl className="facts">{rows.filter(r => !!r).map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

export function Segmented<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { value: T; label: React.ReactNode }[]; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{items.map(item => <button key={item.value} type="button" aria-pressed={value === item.value} onClick={() => onChange(item.value)}>{item.label}</button>)}</div>;
}

export function Find({ value, onChange, label, className = '' }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  return <label className={`find ${className}`.trim()}><Search size={18} aria-hidden="true" /><input type="search" aria-label={label} placeholder={label} value={value} onChange={e => onChange(e.target.value)} /></label>;
}

/** The bare switch. Give it a `label`, or wrap it with SwitchRow when its words are on the page. */
export function Switch({ checked, onChange, label, id, describedBy, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; id?: string; describedBy?: string; disabled?: boolean }) {
  return <button type="button" role="switch" id={id} aria-checked={checked} aria-label={label} aria-describedby={describedBy} disabled={disabled} className="switch" onClick={() => onChange(!checked)}><span /></button>;
}
export function SwitchRow({ checked, onChange, title, hint, id, describedBy }: { checked: boolean; onChange: (v: boolean) => void; title: string; hint?: string; id?: string; describedBy?: string }) {
  return <div className="field yes"><span onClick={() => onChange(!checked)}>{title}{hint && <small>{hint}</small>}</span><Switch checked={checked} onChange={onChange} label={title} id={id} describedBy={describedBy} /></div>;
}

export function ChipInput({ id, value, onChange, placeholder = 'Add one', label, describedBy, invalid }: { id?: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string; label: string; describedBy?: string; invalid?: boolean }) {
  const [pending, setPending] = useState('');
  const add = () => {
    const items = pending.split(/[,\n]/).map(s => s.trim()).filter(Boolean);
    if (items.length) onChange([...new Set([...value, ...items])]);
    setPending('');
  };
  return <div className={`chip-input${invalid ? ' chip-input--bad' : ''}`}>
    {value.map((item, i) => <span key={`${item}-${i}`}>{item}<button type="button" aria-label={`Remove ${item} from ${label}`} onClick={() => onChange(value.filter((_, n) => n !== i))}><X size={14} /></button></span>)}
    <input id={id} value={pending} placeholder={placeholder} aria-describedby={describedBy} aria-invalid={invalid} enterKeyHint="done" onChange={e => setPending(e.target.value)} onBlur={add}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
        else if (e.key === 'Backspace' && !pending && value.length) onChange(value.slice(0, -1));
      }} />
  </div>;
}

export function Field({ label, htmlFor, hint, children, full }: { label: React.ReactNode; htmlFor?: string; hint?: React.ReactNode; children: React.ReactNode; full?: boolean }) {
  return <div className={full ? 'field field--full' : 'field'}><label htmlFor={htmlFor}>{label}</label>{children}{hint && <small>{hint}</small>}</div>;
}
