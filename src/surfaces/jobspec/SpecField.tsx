import { useState } from 'react';
import { ChipInput, Field, SwitchRow } from '../../components/ui';
import type { SpecIssue } from '../../lib/api';
import { CHOICES, HINTS, SUGGESTIONS, TALL, WIDE, labelFor, type FieldDef } from './fields';
import { fieldId, resolveNode, valueAt } from './schema';
import type { SchemaNode, Draft } from './schema';

interface Props {
  def: FieldDef; root: SchemaNode; draft: Draft;
  onChange: (path: string[], value: unknown) => void;
  issues: SpecIssue[]; raw: Record<string, string>;
  onJson: (path: string[], text: string) => void;
  /** What an optional group starts from when it is switched on. */
  groupDefault?: unknown;
}

const at = (e: SpecIssue) => (e.path ?? []).join('.');

/** One setting, drawn from its type in the server's schema. */
export function SpecField({ def, root, draft, onChange, issues, raw, onJson, groupDefault }: Props) {
  const { path, node } = def;
  const resolved = resolveNode(node, root);
  const key = path.join('.');
  const id = fieldId(path);
  const label = labelFor(path);
  const hint = HINTS[key];
  const set = valueAt(draft, path);
  const value = set === undefined ? node.default : set;
  const nullable = !!node.anyOf?.some(n => n.type === 'null');
  const errors = issues.filter(e => at(e) === key || (key === 'target_size' && at(e).startsWith('target_size.')));
  const bad = errors.length > 0;
  const shared = { id, 'aria-describedby': `${id}-hint ${id}-errors`, 'aria-invalid': bad || undefined };
  const words = CHOICES[key];
  const after = <><small id={`${id}-hint`} hidden={!hint}>{hint}</small><div id={`${id}-errors`}>{errors.map((e, i) => <em key={i}>{e.message}</em>)}</div></>;

  if (resolved.type === 'boolean' || (key !== 'target_size' && resolved.type === 'object' && resolved.properties)) {
    const group = resolved.type === 'object';
    return <div className={WIDE.has(key) ? 'field--full' : undefined}>
      <SwitchRow id={id} title={label} hint={hint} checked={group ? value != null : Boolean(value)} describedBy={`${id}-errors`} onChange={on => onChange(path, group ? (on ? structuredClone(groupDefault ?? {}) : null) : on)} />
      <div id={`${id}-errors`} className="field">{errors.map((e, i) => <em key={i}>{e.message}</em>)}</div>
    </div>;
  }

  let control;
  if (key === 'target_size') {
    const target = (value ?? {}) as Draft;
    const unit = target.tokens != null ? 'tokens' : 'records';
    return <>
      <Field label={label} htmlFor={id}><input {...shared} type="number" min={1} step={1} value={String(target[unit] ?? '')} onChange={e => onChange(path, { records: null, tokens: null, [unit]: e.target.value === '' ? '' : Number(e.target.value) })} />{after}</Field>
      <Field label="Counted in" htmlFor={`${id}-unit`}><select id={`${id}-unit`} value={unit} onChange={e => onChange(path, { records: null, tokens: null, [e.target.value]: target[unit] ?? 100 })}><option value="records">Records</option><option value="tokens">Tokens</option></select></Field>
    </>;
  }
  if (resolved.enum) {
    control = <select {...shared} value={value == null ? '' : String(value)} onChange={e => onChange(path, e.target.value === '' && nullable ? null : resolved.type === 'integer' && e.target.value !== '' ? Number(e.target.value) : e.target.value)}>
      {(nullable || value == null || value === '') && <option value="">{nullable ? 'Server default' : 'Choose one'}</option>}
      {resolved.enum.map(v => <option key={v} value={v}>{words?.[v] ?? v}</option>)}
    </select>;
  } else if (resolved.type === 'array' && resolveNode(resolved.items ?? {}, root).type === 'string') {
    const items = Array.isArray(value) ? value.map(String) : [];
    const choices = resolveNode(resolved.items ?? {}, root).enum;
    control = choices
      ? <div id={id} className="chips" role="group" aria-label={label} aria-describedby={`${id}-errors`}>{choices.map(String).map(c => <button key={c} type="button" className="chip" aria-pressed={items.includes(c)} onClick={() => onChange(path, items.includes(c) ? items.filter(v => v !== c) : [...items, c])}>{words?.[c] ?? c}</button>)}</div>
      : <ChipInput id={id} label={label} value={items} invalid={bad} describedBy={`${id}-hint ${id}-errors`} onChange={v => onChange(path, v.length || !nullable ? v : null)} />;
    if (choices) return <div className="field field--full"><span className="field__label">{label}</span>{control}{after}</div>;
  } else if (resolved.type === 'object' || resolved.type === 'array') {
    control = <textarea {...shared} className="mono" rows={3} spellCheck={false} value={raw[key] ?? JSON.stringify(value ?? {}, null, 2)} onChange={e => onJson(path, e.target.value)} />;
  } else if (key === 'limits.max_runtime_seconds') {
    control = <Hours {...shared} seconds={value} onChange={v => onChange(path, v)} />;
  } else if (resolved.type === 'number' || resolved.type === 'integer') {
    control = <input {...shared} type="number" step={resolved.type === 'integer' ? 1 : 'any'} min={resolved.minimum} max={resolved.maximum} value={value == null ? '' : String(value)} onChange={e => onChange(path, e.target.value === '' ? (nullable ? null : '') : Number(e.target.value))} />;
  } else if (TALL.has(key)) {
    control = <textarea {...shared} rows={2} value={String(value ?? '')} onChange={e => onChange(path, e.target.value)} />;
  } else {
    const ideas = SUGGESTIONS[key];
    control = <><input {...shared} type="text" list={ideas && `${id}-ideas`} value={String(value ?? '')} minLength={resolved.minLength} onChange={e => onChange(path, e.target.value === '' && nullable ? null : e.target.value)} />
      {ideas && <datalist id={`${id}-ideas`}>{ideas.map(i => <option key={i} value={i} />)}</datalist>}</>;
  }
  return <Field label={label} htmlFor={id} full={WIDE.has(key)}>{control}{after}</Field>;
}

/** The server counts in seconds, people plan in hours. Keeps what was typed, so "1.5" can be typed digit by digit. */
function Hours({ seconds, onChange, ...rest }: { seconds: unknown; onChange: (v: number | '') => void; id: string; 'aria-invalid'?: boolean; 'aria-describedby': string }) {
  const [text, setText] = useState(typeof seconds === 'number' ? String(+(seconds / 3600).toFixed(2)) : '');
  return <input {...rest} type="number" min={0} step="any" value={text} onChange={e => { setText(e.target.value); onChange(e.target.value === '' ? '' : Math.round(Number(e.target.value) * 3600)); }} />;
}
