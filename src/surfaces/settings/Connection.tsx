import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api, getApiKey, setApiKey } from '../../lib/api';
import { Button, Callout, ErrorState, PageHeader } from '../../components/ui';

export function Connection() {
  const [key, setKey] = useState(getApiKey);
  const [saved, setSaved] = useState(false);
  const connect = useMutation({ mutationFn: async () => { await api.testConnection(key); setApiKey(key); }, onSuccess: () => setSaved(true) });
  const reset = () => { setSaved(false); connect.reset(); };
  return <div className="narrow stack">
    <PageHeader title="Connection" meta={<span>This console talks to the <span className="data">adh serve</span> API on the same address it was loaded from.</span>} />
    <form className="section" onSubmit={e => { e.preventDefault(); reset(); connect.mutate(); }}>
      <div className="section__body stack">
        <div className="field"><label className="field__label" htmlFor="server">Server</label><input id="server" value={window.location.origin} readOnly className="input data" /></div>
        <div className="field">
          <label className="field__label" htmlFor="api-key">API key</label>
          <input id="api-key" className="input" type="password" autoComplete="off" spellCheck={false} value={key} onChange={e => { setKey(e.target.value); reset(); }} aria-describedby="api-key-hint" />
          <p className="field__hint" id="api-key-hint">The key set in <span className="data">ADH_API_KEY</span> on the server. It’s kept in this tab only and cleared when you close it. Leave it empty if the server runs without a key.</p>
        </div>
        {connect.isError && <ErrorState title="Couldn’t connect with that key" error={connect.error} />}
        {saved && <Callout tone="ok" title="Connected">The key works and is saved for this tab.</Callout>}
        <div className="toolbar">
          <Button variant="primary" type="submit" disabled={connect.isPending}>{connect.isPending ? 'Checking…' : 'Check and save'}</Button>
          <Button disabled={connect.isPending || !key} onClick={() => { setApiKey(''); setKey(''); reset(); }}>Forget key</Button>
        </div>
      </div>
    </form>
  </div>;
}
