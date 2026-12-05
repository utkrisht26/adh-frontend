import React, { useState } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import { statusLabel, statusTone } from '../lib/pipeline';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'm' | 's';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; size?: Size; icon?: boolean }
export function Button({ variant = 'secondary', size = 'm', icon, className = '', type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={`btn btn--${variant} btn--${size}${icon ? ' btn--icon' : ''} ${className}`.trim()} {...props} />;
}

export function LinkButton({ variant = 'secondary', size = 'm', className = '', ...props }: LinkProps & { variant?: Variant; size?: Size }) {
  return <Link className={`btn btn--${variant} btn--${size} ${className}`.trim()} {...props} />;
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const tone = statusTone(status);
  return <span className={`badge badge--${tone}`}><span className="badge__dot" aria-hidden="true" />{label ?? statusLabel(status)}</span>;
}

export function PageHeader({ title, back, meta, actions, children }: { title: React.ReactNode; back?: { to: string; label: string }; meta?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode }) {
  return <header className="page-head">
    {back && <Link className="page-head__back" to={back.to}>{back.label}</Link>}
    <div className="page-head__row">
      <div className="page-head__titles"><h1 className="page-head__title">{title}</h1>{meta && <div className="page-head__meta">{meta}</div>}</div>
      {actions && <div className="page-head__actions">{actions}</div>}
    </div>
    {children}
  </header>;
}

export function Section({ title, aside, children, className = '', flush, id }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean; id?: string }) {
  return <section className={`section ${className}`.trim()} id={id}>
    {(title || aside) && <div className="section__head">{title && <h2 className="section__title">{title}</h2>}{aside && <div className="section__aside">{aside}</div>}</div>}
    <div className={flush ? 'section__body section__body--flush' : 'section__body'}>{children}</div>
  </section>;
}

export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: 'human' | 'bad' | 'ok' }) {
  return <div className={`stat${tone ? ` stat--${tone}` : ''}`}><dt className="stat__label">{label}</dt><dd className="stat__value num">{value}</dd>{hint && <dd className="stat__hint">{hint}</dd>}</div>;
}

export function Meter({ value, label, max = 1 }: { value: number | null | undefined; label?: string; max?: number }) {
  const ratio = value == null ? 0 : Math.max(0, Math.min(1, value / max));
  const level = ratio >= 0.7 ? 'high' : ratio >= 0.4 ? 'mid' : 'low';
  return <span className={`meter meter--${level}`} title={label}>
    <span className="meter__track" aria-hidden="true"><span className="meter__fill" style={{ width: `${ratio * 100}%` }} /></span>
    <span className="meter__value num">{value == null ? '—' : value.toFixed(2)}</span>
    {label && <span className="sr-only">{label}</span>}
  </span>;
}

export function Gauge({ label, value, limit, format = v => v.toLocaleString() }: { label: string; value: number; limit: number; format?: (v: number) => string }) {
  const ratio = limit > 0 ? value / limit : 0;
  const level = ratio >= 1 ? 'over' : ratio >= 0.8 ? 'near' : 'ok';
  return <div className={`gauge gauge--${level}`}>
    <div className="gauge__head"><span>{label}</span><span className="num"><strong>{format(value)}</strong> <span className="faint">of {format(limit)}</span></span></div>
    <div className="gauge__track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={value}><span className="gauge__fill" style={{ width: `${Math.min(100, ratio * 100)}%` }} /></div>
  </div>;
}

export function Callout({ tone = 'bad', title, children, action, onDismiss }: { tone?: 'bad' | 'human' | 'ok' | 'info'; title: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode; onDismiss?: () => void }) {
  return <div className={`callout callout--${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>
    {tone === 'bad' && <AlertTriangle size={16} aria-hidden="true" className="callout__icon" />}
    <div className="callout__body"><p className="callout__title">{title}</p>{children && <div className="callout__text">{children}</div>}</div>
    {action}
    {onDismiss && <Button variant="ghost" size="s" icon onClick={onDismiss} aria-label="Dismiss"><X size={14} /></Button>}
  </div>;
}

export function ErrorState({ title, error, retry }: { title: string; error: unknown; retry?: () => void }) {
  return <Callout title={title} action={retry && <Button size="s" onClick={retry}><RefreshCw size={13} />Retry</Button>}>
    {error instanceof Error ? error.message : 'Try again.'}
  </Callout>;
}

export function LoadingState({ label = 'Loading…', rows = 4 }: { label?: string; rows?: number }) {
  return <div className="loading" role="status" aria-label={label}>
    {Array.from({ length: rows }, (_, i) => <div className="skeleton" key={i} style={{ width: `${92 - i * 11}%` }} />)}
  </div>;
}

export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return <div className="empty"><h2 className="empty__title">{title}</h2>{children && <p className="empty__text">{children}</p>}{action && <div className="empty__action">{action}</div>}</div>;
}

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { value: T; label: React.ReactNode }[]; label: string }) {
  return <div className="tabs" role="tablist" aria-label={label}>
    {items.map(item => <button key={item.value} type="button" role="tab" aria-selected={value === item.value} className="tabs__tab" onClick={() => onChange(item.value)}>{item.label}</button>)}
  </div>;
}

export function Segmented<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { value: T; label: React.ReactNode }[]; label: string }) {
  return <div className="segmented" role="group" aria-label={label}>
    {items.map(item => <button key={item.value} type="button" aria-pressed={value === item.value} onClick={() => onChange(item.value)}>{item.label}</button>)}
  </div>;
}

export function ChipInput({ id, value, onChange, placeholder = 'Type and press Enter', label }: { id?: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string; label: string }) {
  const [pending, setPending] = useState('');
  const add = () => {
    const items = pending.split(/[,\n]/).map(s => s.trim()).filter(Boolean);
    if (items.length) onChange([...new Set([...value, ...items])]);
    setPending('');
  };
  return <div className="chips">
    {value.map((item, i) => <span className="chip" key={`${item}-${i}`}>{item}<button type="button" aria-label={`Remove ${item} from ${label}`} onClick={() => onChange(value.filter((_, n) => n !== i))}><X size={12} /></button></span>)}
    <input id={id} className="chips__input" value={pending} placeholder={value.length ? '' : placeholder} onChange={e => setPending(e.target.value)} onBlur={add}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
        else if (e.key === 'Backspace' && !pending && value.length) onChange(value.slice(0, -1));
      }} />
  </div>;
}

export function Field({ label, htmlFor, hint, children, error }: { label: React.ReactNode; htmlFor?: string; hint?: React.ReactNode; children: React.ReactNode; error?: React.ReactNode }) {
  return <div className="field">
    <label className="field__label" htmlFor={htmlFor}>{label}</label>
    {children}
    {hint && <p className="field__hint">{hint}</p>}
    {error && <p className="field__error">{error}</p>}
  </div>;
}

export function Switch({ checked, onChange, title, description }: { checked: boolean; onChange: (v: boolean) => void; title: string; description?: string }) {
  return <label className="switch">
    <input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} />
    <span className="switch__track" aria-hidden="true" />
    <span className="switch__text"><span className="switch__title">{title}</span>{description && <span className="switch__desc">{description}</span>}</span>
  </label>;
}
