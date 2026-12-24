import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api, ApiError, getApiKey, setApiKey } from '../../lib/api';
import { useConsole } from '../../app/console';
import { Page } from '../../app/Page';
import { wires } from '../../scene/scenes';
import { Button, Field, Note, Problem, Segmented } from '../../components/ui';

/** The address and key this page uses to reach the server, and how the console looks. */
export function Connection() {
  const { theme, setTheme } = useConsole();
  const [key, setKey] = useState(getApiKey);
  const [forgotten, setForgotten] = useState(false);
  const check = useMutation({ mutationFn: (value: string) => api.testConnection(value), onSuccess: (_, value) => { setApiKey(value); setForgotten(false); } });
  const refused = check.error instanceof ApiError && [401, 403].includes(check.error.status);
  const [title, lead] = check.isSuccess ? ['The line is open', getApiKey() ? 'Your key works, and this tab will remember it.' : 'The server answered, and it needs no key.']
    : check.isError ? ['The line is down', refused ? 'The server turned that key away.' : 'The server didn’t answer.']
    : ['Connect your server', 'This page talks to it over this line.'];
  const forget = () => { setApiKey(''); setKey(''); check.reset(); setForgotten(true); };

  return <Page art={wires(check.isSuccess ? 'open' : check.isError ? 'cut' : 'idle')} height={330} title={title} lead={lead} crumbs={[{ label: 'Runs', to: '/runs' }, { label: 'Connection' }]}>
    <div className="wrap cols2 conn">
      <form onSubmit={e => { e.preventDefault(); check.mutate(key); }}><section>
        <h2>Server</h2>
        {check.isSuccess && <Note tone="good" title="Connected" />}
        {forgotten && <Note tone="good" title="The key is gone from this tab" />}
        {check.isError && (refused ? <Note tone="bad" title={key.trim() ? 'That key didn’t work' : 'This server needs a key'}><p>Check it against ADH_API_KEY on the server, then try again.</p></Note> : <Problem title="No answer from the server" error={check.error} />)}
        <Field label="Address" htmlFor="address" hint="It is where this page came from, so it can’t be changed here."><input id="address" readOnly value={window.location.host} /></Field>
        <Field label="API key" htmlFor="api-key" hint="It is the ADH_API_KEY set on the server. It stays in this tab and is gone when you close it. Leave it empty if your server has no key.">
          <input id="api-key" type="password" autoComplete="off" placeholder="Not set" value={key} aria-invalid={refused || undefined} onChange={e => { setKey(e.target.value); setForgotten(false); if (!check.isIdle) check.reset(); }} /></Field>
        <div className="btns"><Button type="submit" kind="go" disabled={check.isPending}>{check.isPending ? 'Checking…' : 'Check and save'}</Button>{getApiKey() && <Button onClick={forget}>Forget the key</Button>}</div>
      </section></form>
      <section>
        <h2>Appearance</h2>
        <Segmented<'light' | 'dark'> label="Theme" value={theme} onChange={setTheme} items={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        <p className="hint">Light has snow in moonlight. Dark has it in shadow, for late nights.</p>
      </section>
    </div>
  </Page>;
}
