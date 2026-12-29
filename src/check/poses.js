// Measures the wraith's shape in every still pose: how far the cloak stretches, how sharply it creases, and whether
// any of it goes into a block. Run with `npm run check`. It builds the same poses as the wraith page's Still mode.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import wraithGLB from '../../assets/models/wraith.glb';
import {createWraith} from '../hero.js';
import {createMovement} from '../movement.js';
import {createBody} from '../body.js';
import {createStills} from '../view/stills.js';

// what counts as wrong
const LIMITS = {area: 1.3, stretch: 2.5, crease: 60, inside: .1};
const NAMES = {area: 'cloak area, times its resting area', stretch: 'longest edge, times its resting length',
  crease: 'sharpest new fold, degrees', inside: 'depth inside a block, world units'};

const loader = new GLTFLoader();
loader.register(parser => { parser.textureLoader = {load: (url, done) => done(new THREE.Texture()), setRequestHeader() {}}; parser.loadTexture = async () => new THREE.Texture(); return {name: 'no-textures'}; });
const wraith = createWraith(await loader.parseAsync(wraithGLB.buffer.slice(wraithGLB.byteOffset, wraithGLB.byteOffset + wraithGLB.byteLength), ''));
const hero = new THREE.Group(), lean = new THREE.Group();
hero.add(lean); lean.add(wraith.group);
const body = createBody(hero, lean, wraith);

// the cloak: the pieces that reach down to the hem
const cloak = [];
hero.traverse(o => {
  if (!o.isMesh || o.position.lengthSq() > 0) return;
  o.geometry.computeBoundingBox();
  if (o.geometry.boundingBox.min.y < -1.5) cloak.push(o);
});
function triangles(mesh) {
  const at = mesh.geometry.attributes.position, index = mesh.geometry.index, count = index ? index.count : at.count;
  const list = [];
  for (let i = 0; i < count; i += 3) {
    const corners = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(at, index ? index.getX(i + k) : i + k));
    const tri = new THREE.Triangle(...corners);
    list.push({corners, area: tri.getArea(), normal: tri.getNormal(new THREE.Vector3()),
      edges: [0, 1, 2].map(k => corners[k].distanceTo(corners[(k + 1) % 3]))});
  }
  return list;
}
// neighbours: triangles sharing two corners, by position at rest
const rest = cloak.map(triangles);
const joins = rest.map(list => {
  const seen = new Map(), pairs = [];
  list.forEach((t, i) => [0, 1, 2].forEach(k => {
    const key = [t.corners[k], t.corners[(k + 1) % 3]].map(v => v.toArray().map(x => x.toFixed(3)).join()).sort().join('|');
    if (seen.has(key)) pairs.push([seen.get(key), i]); else seen.set(key, i);
  }));
  return pairs;
});
const fold = (list, [a, b]) => THREE.MathUtils.radToDeg(list[a].normal.angleTo(list[b].normal));

function measure(colliders) {
  hero.updateMatrixWorld(true);
  const result = {area: 0, stretch: 0, crease: 0, inside: 0};
  let area = 0, restArea = 0;
  const p = new THREE.Vector3();
  cloak.forEach((mesh, m) => {
    const now = triangles(mesh);
    now.forEach((t, i) => {
      area += t.area; restArea += rest[m][i].area;
      // slivers stretch by large factors without being seen, so a little is added to every length
      t.edges.forEach((e, k) => result.stretch = Math.max(result.stretch, e / (rest[m][i].edges[k] + .1)));
      for (const corner of t.corners) {
        p.copy(corner).applyMatrix4(mesh.matrixWorld);
        for (const box of colliders) {
          const h = box.userData.half, l = box.worldToLocal(p.clone());
          result.inside = Math.max(result.inside, Math.min(h.x - Math.abs(l.x), h.y - Math.abs(l.y), h.z - Math.abs(l.z)));
        }
      }
    });
    for (const pair of joins[m]) if (now[pair[0]].area > .01 && now[pair[1]].area > .01)
      result.crease = Math.max(result.crease, fold(now, pair) - fold(rest[m], pair));
  });
  result.area = area / restArea;
  return result;
}

const stills = createStills(createMovement);
const worst = {}, over = {};
let poses = 0;
for (const name of stills.names) {
  const scene = stills.open(name);
  scene.scenery.updateMatrixWorld(true);
  for (let u = 0; u <= 1.0001; u += .05) for (const turn of [0, 1, 2, -1, -2]) {
    scene.show(Math.min(u, 1), turn * Math.PI / 4, false);
    body(0, {S: scene.M.S, surface: scene.M.surface, still: true});
    const found = measure(scene.scenery.children);
    const where = `${name}, slider ${u.toFixed(2)}, turned ${turn * 45}°`;
    poses++;
    for (const key in LIMITS) {
      if (!worst[key] || found[key] > worst[key].value) worst[key] = {value: found[key], where};
      if (found[key] > LIMITS[key]) (over[key] ??= {})[name] = (over[key][name] || 0) + 1;
    }
  }
}
console.log(`${poses} still poses\n`);

// moving in the open: standing, running, gliding, each followed over a few seconds
const moving = {stand: [[0, 0, 0], 0], run: [[0, 0, 11], .176], glide: [[0, -4, 14], 1]};
for (const [name, [v, tip]] of Object.entries(moving)) {
  wraith.reset(); hero.position.set(0, 0, 0); hero.quaternion.identity(); lean.position.set(0, 0, 0); lean.rotation.set(tip, 0, 0);
  const most = {area: 0, stretch: 0, crease: 0};
  for (let i = 0; i < 240; i++) {
    wraith.update(1 / 60, {velocity: new THREE.Vector3(...v), attack: 0, throwing: false, gliding: name === 'glide'});
    if (i % 4 === 0) { const found = measure([]); for (const key in most) most[key] = Math.max(most[key], found[key]); }
  }
  console.log(`${name.padEnd(6)} area ${most.area.toFixed(2)}  edge ${most.stretch.toFixed(2)}  crease ${most.crease.toFixed(0)}`);
}
console.log();
for (const key in LIMITS) {
  const bad = over[key];
  console.log(`${bad ? 'FAIL' : 'ok  '}  ${NAMES[key]}: worst ${worst[key].value.toFixed(2)} (limit ${LIMITS[key]})  at ${worst[key].where}`);
  if (bad) console.log('      over the limit: ' + Object.entries(bad).map(([n, c]) => `${n} ${c}`).join(', '));
}
process.exitCode = Object.keys(over).length ? 1 : 0;
