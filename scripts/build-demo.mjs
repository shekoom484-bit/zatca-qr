import { cp, mkdir, rm } from 'node:fs/promises';
import { build } from 'esbuild';

const out = 'demo-dist';
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

await build({
  entryPoints: ['demo/app.ts'],
  bundle: true,
  format: 'esm',
  target: ['es2020'],
  minify: true,
  outfile: `${out}/app.js`,
  logLevel: 'warning',
});

await cp('demo/index.html', `${out}/index.html`);
await cp('demo/style.css', `${out}/style.css`);
await cp('public/favicon.svg', `${out}/favicon.svg`).catch(() => {});
console.log('demo built into', out);
