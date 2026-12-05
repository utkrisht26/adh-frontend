import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { mockApi } from './mock/plugin';

// `npm run dev` proxies /api to a local `adh serve` on :8000.
// `npm run dev:mock` serves demo data instead, for working on the UI without a backend.
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'mock' ? [mockApi()] : [])],
  server: mode === 'mock' ? {} : {
    proxy: { '/api': { target: process.env.ADH_API_URL ?? 'http://127.0.0.1:8000', changeOrigin: true } },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
}));
