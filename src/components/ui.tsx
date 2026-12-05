import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import { statusLabel, statusTone } from '../lib/pipeline';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'm' | 's' | 'l';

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

export function PageHeader({ title, back, meta, actions, visual, children }: { title: React.ReactNode; back?: { to: string; label: string }; meta?: React.ReactNode; actions?: React.ReactNode; visual?: React.ReactNode; children?: React.ReactNode }) {
  return <header className="page-head">
    <div className="page-head__titles">
      {back && <Link className="page-head__back" to={back.to}>{back.label}</Link>}
      <h1 className="page-head__title">{title}</h1>
      {meta && <div className="page-head__meta">{meta}</div>}
    </div>
    {(visual || actions) && <div className="page-head__side">{visual}{actions && <div className="page-head__actions">{actions}</div>}</div>}
    {children}
  </header>;
}

export function Section({ title, aside, children, className = '', flush, id, label }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean; id?: string; label?: string }) {
  return <section className={`card ${className}`.trim()} id={id} aria-label={label}>
    {(title || aside) && <div className="card__head">{title && <h2 className="card__title">{title}</h2>}{aside && <div className="card__aside">{aside}</div>}</div>}
    <div className={flush ? 'card__body card__body--flush' : 'card__body'}>{children}</div>
  </section>;
}

export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: 'human' | 'bad' | 'ok' }) {
  return <div className={`stat${tone ? ` stat--${tone}` : ''}`}><dt className="stat__label">{label}</dt><dd className="stat__value num">{value}</dd>{hint && <dd className="stat__hint">{hint}</dd>}</div>;
}

/** A number that glides to its new value. Screen readers get the final value only. */
export function CountUp({ value, format = n => Math.round(n).toLocaleString(), fromZero }: { value: number | null | undefined; format?: (n: number) => string; fromZero?: boolean }) {
  const [shown, setShown] = useState(() => (fromZero ? 0 : value ?? 0));
  const current = useRef(shown);
  useEffect(() => {
    if (value == null) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const start = current.current;
    if (reduce || start === value || typeof requestAnimationFrame === 'undefined') { current.current = value; setShown(value); return; }
    let frame = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 1100);
      const v = start + (value - start) * (1 - Math.pow(1 - p, 4));
      current.current = v; setShown(v);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  if (value == null) return <>—</>;
  return <><span aria-hidden="true">{format(shown)}</span><span className="sr-only">{format(value)}</span></>;
}

export function Meter({ value, label, max = 1 }: { value: number | null | undefined; label?: string; max?: number }) {
  const ratio = value == null ? 0 : Math.max(0, Math.min(1, value / max));
  return <span className={`meter${ratio < 0.4 ? ' meter--low' : ''}`} title={label}>
    {label && <span className="meter__label" aria-hidden="true">{label}</span>}
    <span className="meter__track" aria-hidden="true"><span className="meter__fill" style={{ width: `${ratio * 100}%` }} /></span>
    <span className="meter__value num">{value == null ? '—' : value.toFixed(2).replace(/^0/, '')}</span>
    {label && <span className="sr-only">{label}</span>}
  </span>;
}

/** A budget ceiling drawn as a small vial: teal while there is room, ochre near the top, rose when over. */
/** A value against its ceiling, drawn as a filling vial. Without a ceiling it shows the value alone. */
export function VialGauge({ label, value, limit, format = v => v.toLocaleString(), unknown, note }: { label: string; value: number; limit?: number | null; format?: (v: number) => string; unknown?: boolean; note?: React.ReactNode }) {
  const capped = limit != null;
  const ratio = capped && limit > 0 ? value / limit : 0;
  const level = unknown ? 'unknown' : !capped ? 'free' : ratio >= 1 ? 'over' : ratio >= 0.8 ? 'near' : 'ok';
  return <div className={`vgauge vgauge--${level}`}>
    <span className="vgauge__tube" {...(capped ? { role: 'meter', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': limit, 'aria-valuenow': unknown ? undefined : value } : { 'aria-hidden': true })}>
      <span className="vgauge__fill" style={{ height: `${unknown || !capped ? 0 : Math.min(100, ratio * 100)}%` }} />
    </span>
    <span className="vgauge__text">
      <span className="vgauge__label">{label}</span>
      <span className="vgauge__value num"><strong>{unknown ? 'unknown' : format(value)}</strong> <span className="faint">{capped ? `of ${format(limit)}` : 'no limit set'}</span></span>
      {note && <span className="vgauge__note">{note}</span>}
    </span>
  </div>;
}

export function Callout({ tone = 'bad', title, children, action, onDismiss }: { tone?: 'bad' | 'human' | 'ok' | 'info'; title: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode; onDismiss?: () => void }) {
  return <div className={`callout callout--${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>
    {tone === 'bad' ? <AlertTriangle size={16} aria-hidden="true" className="callout__icon" /> : <span className="callout__dot" aria-hidden="true" />}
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
    {Array.from({ length: rows }, (_, i) => <div className="skeleton" key={i} style={{ width: `${92 - i * 11}%`, animationDelay: `${i * 0.08}s` }} />)}
  </div>;
}

export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return <div className="empty"><h2 className="empty__title">{title}</h2>{children && <p className="empty__text">{children}</p>}{action && <div className="empty__action">{action}</div>}</div>;
}

/** Positions a soft pill behind the active item and glides it when the selection changes. */
function useThumb(active: string) {
  const box = useRef<HTMLDivElement>(null);
  const ready = useRef(false);
  const [style, setStyle] = useState<React.CSSProperties>({ opacity: 0 });
  useLayoutEffect(() => {
    const measure = () => {
      const el = box.current?.querySelector<HTMLElement>('[data-active="true"]');
      if (!el) { setStyle({ opacity: 0 }); return; }
      setStyle({ width: el.offsetWidth, height: el.offsetHeight, transform: `translate(${el.offsetLeft}px, ${el.offsetTop}px)`, opacity: 1, transition: ready.current ? undefined : 'none' });
      ready.current = true;
    };
    measure();
    if (typeof ResizeObserver === 'undefined' || !box.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [active]);
  return { box, thumb: <span className="thumb" aria-hidden="true" style={style} /> };
}

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { value: T; label: React.ReactNode }[]; label: string }) {
  const { box, thumb } = useThumb(value);
  return <div className="tabs" role="tablist" aria-label={label} ref={box}>
    {thumb}
    {items.map(item => <button key={item.value} type="button" role="tab" aria-selected={value === item.value} data-active={value === item.value} className="tabs__tab" onClick={() => onChange(item.value)}>{item.label}</button>)}
  </div>;
}

export function Segmented<T extends string>({ value, onChange, items, label, size = 'm' }: { value: T; onChange: (v: T) => void; items: { value: T; label: React.ReactNode }[]; label: string; size?: 's' | 'm' }) {
  const { box, thumb } = useThumb(value);
  return <div className={`segmented segmented--${size}`} role="group" aria-label={label} ref={box}>
    {thumb}
    {items.map(item => <button key={item.value} type="button" aria-pressed={value === item.value} data-active={value === item.value} onClick={() => onChange(item.value)}>{item.label}</button>)}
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
    <input id={id} className="chips__input" value={pending} placeholder={value.length ? 'Add another' : placeholder} onChange={e => setPending(e.target.value)} onBlur={add}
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

export function Switch({ checked, onChange, title, description, tone }: { checked: boolean; onChange: (v: boolean) => void; title: string; description?: string; tone?: 'human' }) {
  return <label className={`switch${tone ? ` switch--${tone}` : ''}`}>
    <input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} />
    <span className="switch__track" aria-hidden="true" />
    <span className="switch__text"><span className="switch__title">{title}</span>{description && <span className="switch__desc">{description}</span>}</span>
  </label>;
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}
