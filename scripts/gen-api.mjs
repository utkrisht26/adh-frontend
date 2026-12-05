// Regenerate openapi.json and src/lib/api-types.ts from the backend.
// Backend checkout: $ADH_BACKEND_DIR, else ../DatasetHarness next to this repo. Needs `uv`.
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const backend = resolve(process.env.ADH_BACKEND_DIR ?? resolve(root, '..', 'DatasetHarness'));
if (!existsSync(resolve(backend, 'pyproject.toml'))) {
  console.error(`No backend found at ${backend}. Clone DatasetHarness next to this repo or set ADH_BACKEND_DIR.`);
  process.exit(1);
}
const code = 'import json; from adh.service.app import create_app; print(json.dumps(create_app().openapi()))';
const json = execFileSync('uv', ['run', '--extra', 'serve', 'python', '-c', code], { cwd: backend, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], shell: process.platform === 'win32' });
writeFileSync(resolve(root, 'openapi.json'), json.trim());
execFileSync('npx', ['openapi-typescript', 'openapi.json', '--output', 'src/lib/api-types.ts'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
console.log(`Types regenerated from ${backend}`);
