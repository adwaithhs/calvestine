// Bundles the game, three.js and the two models into one self-contained dist/calvestine.html.
import {createHash} from 'node:crypto';
import * as esbuild from 'esbuild';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';

process.chdir(new URL('..', import.meta.url).pathname);

const {outputFiles} = await esbuild.build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', write: false,
  loader: {'.glb': 'binary'}, legalComments: 'none',
});
const js = outputFiles[0].text.replaceAll('</script', '<\\/script');
const page = readFileSync('src/template.html', 'utf8').replace('/*GAME*/', () => js);
// The page compares its version with version.txt on the server to spot a newer build.
const version = createHash('sha256').update(page).digest('hex').slice(0, 7);
const html = page.replace('%VERSION%', version);
mkdirSync('dist', {recursive: true});
writeFileSync('dist/calvestine.html', html);
writeFileSync('dist/version.txt', version);
console.log(`Built dist/calvestine.html (${(html.length / 1024).toFixed(0)} KB)`);
