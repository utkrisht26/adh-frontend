import { createContext, useContext } from 'react';

export type Theme = 'light' | 'dark';
/** What the shell knows that a page may need. Pages rendered on their own, as in tests, get these defaults. */
export interface Console { theme: Theme; setTheme: (t: Theme) => void; notices: React.ReactNode }
export const ConsoleContext = createContext<Console>({ theme: 'light', setTheme: () => {}, notices: null });
export const useConsole = () => useContext(ConsoleContext);
