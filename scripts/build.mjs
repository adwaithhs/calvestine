// Bundles the game, three.js and the two models into one self-contained dist/blink-assassin.html.
import * as esbuild from 'esbuild';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';

process.chdir(new URL('..', import.meta.url).pathname);

const {outputFiles} = await esbuild.build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', write: false,
  loader: {'.glb': 'binary'}, legalComments: 'none',
});
const js = outputFiles[0].text.replaceAll('</script', '<\\/script');
const html = readFileSync('src/template.html', 'utf8').replace('/*GAME*/', () => js);
mkdirSync('dist', {recursive: true});
writeFileSync('dist/blink-assassin.html', html);
console.log(`Built dist/blink-assassin.html (${(html.length / 1024).toFixed(0)} KB)`);
