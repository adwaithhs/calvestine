// Builds one of src/check/ for node and runs it: poses.js (the wraith) unless another is named.
import * as esbuild from 'esbuild';
import {rmSync} from 'node:fs';

process.chdir(new URL('..', import.meta.url).pathname);
const name = process.argv[2] || 'poses', out = `node_modules/.cache/check-${name}.mjs`;
await esbuild.build({entryPoints: [`src/check/${name}.js`], bundle: true, platform: 'node', target: 'node18', format: 'esm', outfile: out,
  loader: {'.glb': 'binary', '.svg': 'text'}, logLevel: 'error'});
await import(new URL('../' + out, import.meta.url));
rmSync(out);
