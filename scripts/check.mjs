// Builds src/check/poses.js for node and runs it.
import * as esbuild from 'esbuild';
import {rmSync} from 'node:fs';

process.chdir(new URL('..', import.meta.url).pathname);
const out = 'node_modules/.cache/check-poses.mjs';
await esbuild.build({entryPoints: ['src/check/poses.js'], bundle: true, platform: 'node', target: 'node18', format: 'esm', outfile: out,
  loader: {'.glb': 'binary', '.svg': 'text'}, logLevel: 'error'});
await import(new URL('../' + out, import.meta.url));
rmSync(out);
