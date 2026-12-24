import { useLayoutEffect, useRef, useState } from 'react';

/** The size of an element, kept current. Zero until it has room to draw in, and in tests, where nothing is. */
export function useSize<T extends Element>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ W: 0, H: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => { const r = el.getBoundingClientRect(); if (r.width < 40) return; const W = Math.round(r.width); const H = Math.round(r.height); setSize(s => (s.W === W && s.H === H ? s : { W, H })); };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, size] as const;
}
