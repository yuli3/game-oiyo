// Builds the web view (dist/client) and the server bundle (dist/server/index.cjs).
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/client', { recursive: true });
cpSync('src/client/index.html', 'dist/client/index.html');
cpSync('src/client/style.css', 'dist/client/style.css');

await build({
  entryPoints: ['src/client/main.js'],
  bundle: true,
  format: 'esm',
  target: 'es2020',
  minify: true,
  conditions: ['browser'],
  outfile: 'dist/client/main.js',
});

await build({
  entryPoints: ['src/server/index.js'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  outfile: 'dist/server/index.cjs',
});
console.log('built dist/client and dist/server');
