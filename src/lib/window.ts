import { useSyncExternalStore } from 'react';

/** The window sizes the layout changes at, as in the stylesheets. */
export const STACKED = '(max-width: 899px)';
export const PHONE = '(max-width: 599px)';

/** Whether the window is of this size now, kept current. */
export function useWindow(size: string): boolean {
  return useSyncExternalStore(
    changed => { const q = window.matchMedia(size); q.addEventListener('change', changed); return () => q.removeEventListener('change', changed); },
    () => window.matchMedia(size).matches,
  );
}

export const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Scrolls to something that opened further down the page. */
export const bringUp = (el: Element | null | undefined) => el?.scrollIntoView?.({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
