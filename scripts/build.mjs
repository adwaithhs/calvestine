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
    loader: {'.glb': 'binary', '.svg': 'text'}, legalComments: 'none',
  });
  const js = outputFiles[0].text.replaceAll('</script', '<\\/script');
  return read(template).replace('/*CODE*/', () => js);
}
const view = async (title, entry) => (await page('src/pages/view.html', entry)).replaceAll('%TITLE%', title);

const pages = {
  'index.html': read('src/pages/index.html'),                 // only links: loads no scene
  'game.html': await page('src/pages/game.html', 'src/main.js'),
  'course.html': await page('src/pages/game.html', 'src/course.js'),
  'dragon.html': await view('Dragon', 'src/view/dragon.js'),
  'wraith.html': await view('Wraith', 'src/view/wraith.js'),
  'bolt.html': await view('Lightning bolt', 'src/view/bolt.js'),
  'pilot.html': await view('Fly the dragon', 'src/view/pilot.js'),
  'dragon-demo.html': read('assets/viewers/dragon.html'),
  'wraith-demo.html': read('assets/viewers/wraith.html'),
};
// Templates name an icon as %icon:name%; it is replaced by the Material icon itself.
const icons = html => html.replace(/%icon:(\w+)%/g, (_, name) =>
  read(`node_modules/@material-design-icons/svg/filled/${name}.svg`).replace('<svg ', '<svg class="icon" aria-hidden="true" '));
for (const name in pages) pages[name] = icons(pages[name]);
// A page compares its version with version.txt on the server to spot a newer build.
const version = createHash('sha256').update(Object.values(pages).join('')).digest('hex').slice(0, 7);
const update = read('src/pages/update.html');
// A page's 3D code would hold back DOMContentLoaded and load, so the browser keeps showing the page as loading.
// Park the code as inert text and start it once the page has loaded, with a label up in the meantime.
const BOOT = `<div id="boot" style="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:99;background:#000c;color:#fff;font:14px system-ui,sans-serif;padding:9px 16px;border-radius:20px;pointer-events:none">Loading…</div>`;
const START = `<script>
addEventListener('load',()=>setTimeout(()=>{
  const s=document.createElement('script'),boot=document.getElementById('boot');s.type='module';
  s.onerror=()=>boot.textContent='Could not load. Check the connection and reload.';
  s.textContent=document.getElementById('code').textContent+';document.getElementById("boot").remove()';
  document.body.appendChild(s);
},60));
</script>`;
function later(html) {
  const open = '<script type="module">', from = html.lastIndexOf(open);
  if (from < 0) return html;                                  // a page without 3D
  const to = html.indexOf('</script>', from);
  const out = html.slice(0, from) + '<script type="text/plain" id="code">' + html.slice(from + open.length, to) + '</script>\n' + START + html.slice(to + 9);
  return out.replace(/<body[^>]*>/, body => body + BOOT);
}

rmSync('dist', {recursive: true, force: true});
mkdirSync('dist');
for (const [name, html] of Object.entries(pages)) {
  writeFileSync(`dist/${name}`, later(html.replace('%UPDATE%', () => update).replace('%VERSION%', version)));
  console.log(`dist/${name} (${(html.length / 1024).toFixed(0)} KB)`);
}
writeFileSync('dist/version.txt', version);
