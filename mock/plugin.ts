import type { Plugin } from 'vite';
import { route } from './fixtures';

/** Serves demo data for /api/* so the console runs without a backend: `npm run dev:mock`. */
export function mockApi(): Plugin {
  return {
    name: 'adh-mock-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        const hit = route(req.method ?? 'GET', req.url);
        if (!hit) return next();
        res.statusCode = hit[0];
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(hit[1]));
      });
    },
  };
}
