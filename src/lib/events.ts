import { useEffect, useRef, useState } from 'react';
import { api, type TelemetryEvent } from './api';
import { ACTIVE_RUN_STATUSES } from './pipeline';

export const MAX_EVENTS = 600;

/** Polls a run's telemetry: drains the stored backlog, then follows new events while the run is live. */
export function useRunEvents(runId: string, status: string, paused = false) {
  const [events, setEvents] = useState<TelemetryEvent[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const cursor = useRef(0);
  const live = ACTIVE_RUN_STATUSES.includes(status);

  useEffect(() => {
    if (paused) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const batch = await api.getRunEvents(runId, cursor.current, controller.signal);
        if (controller.signal.aborted) return;
        const fresh = batch.filter(e => e.sequence > cursor.current).sort((a, b) => a.sequence - b.sequence);
        if (fresh.length) { cursor.current = fresh[fresh.length - 1].sequence; setEvents(prev => [...prev, ...fresh].slice(-MAX_EVENTS)); }
        setError(null); setLoading(false);
        if (batch.length === 200 || live) timer = setTimeout(poll, batch.length === 200 ? 100 : 2000);
      } catch (cause) {
        if (controller.signal.aborted) return;
        setError(cause); setLoading(false);
        if (live) timer = setTimeout(poll, 5000);
      }
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [runId, live, paused, revision]);

  return { events, error, loading, live, retry: () => setRevision(v => v + 1) };
}

/** Re-renders every `ms` so elapsed times stay current. */
export function useNow(ms = 1000, enabled = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms, enabled]);
  return now;
}
