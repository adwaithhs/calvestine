// Builds the pages into dist/. Each is self-contained and carries only what it shows.
import {createHash} from 'node:crypto';
import * as esbuild from 'esbuild';
import {mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';

process.chdir(new URL('..', import.meta.url).pathname);

const read = f => readFileSync(f, 'utf8');

// Puts an entry point's code into its page, so that each page works on its own, even from a file.
async function page(template, entry) {
  const {outputFiles} = await esbuild.build({
    entryPoints: [entry], bundle: true, minify: true, format: 'esm', write: false,
    loader: {'.glb': 'binary'}, legalComments: 'none',
  });
  const js = outputFiles[0].text.replaceAll('</script', '<\\/script');
  return read(template).replace('/*CODE*/', () => js);
}
const view = async (title, entry) => (await page('src/pages/view.html', entry)).replaceAll('%TITLE%', title);

const pages = {
  'index.html': read('src/pages/index.html'),                 // only links: loads no scene
  'game.html': await page('src/pages/game.html', 'src/main.js'),
  'dragon.html': await view('Dragon', 'src/view/dragon.js'),
  'wraith.html': await view('Wraith', 'src/view/wraith.js'),
  'dragon-demo.html': read('assets/viewers/dragon.html'),
  'wraith-demo.html': read('assets/viewers/wraith.html'),
};
// A page compares its version with version.txt on the server to spot a newer build.
const version = createHash('sha256').update(Object.values(pages).join('')).digest('hex').slice(0, 7);
const update = read('src/pages/update.html');
rmSync('dist', {recursive: true, force: true});
mkdirSync('dist');
for (const [name, html] of Object.entries(pages)) {
  writeFileSync(`dist/${name}`, html.replace('%UPDATE%', () => update).replace('%VERSION%', version));
  console.log(`dist/${name} (${(html.length / 1024).toFixed(0)} KB)`);
}
writeFileSync('dist/version.txt', version);
