// Lightning bolts alone, several shapes at once, with a slider for each thing about how they grow.
// "settings" gives the numbers to hand back.
import * as THREE from 'three';
import {createBolt, BOLT} from '../bolt.js';
import {createStage, covered} from './stage.js';

const stage = createStage({distance: 20});
const bar = document.getElementById('bar');
for (const row of bar.querySelectorAll('div')) row.hidden = true;           // the stage's view and time buttons
const set = {...BOLT}, yellow = new THREE.MeshBasicMaterial({color: 0xffd21f, side: THREE.DoubleSide});
const white = new THREE.MeshBasicMaterial({color: 0xfffdf0, side: THREE.DoubleSide});
const glow = new THREE.MeshBasicMaterial({color: 0xffffff}), ball = new THREE.IcosahedronGeometry(.25, 0);
const cells = Array.from({length: 6}, () => {
  const group = new THREE.Group(), bolt = createBolt(yellow), core = new THREE.Mesh(ball, glow);
  core.position.set(2, 0, 0);
  group.add(bolt.mesh, core);
  stage.scene.add(group);
  return {group, bolt};
});

let seed = 5, shown = 6, flicker = false, clock = 0;
const from = new THREE.Vector3(-2, 0, 0), to = new THREE.Vector3(1.8, 0, 0);
const draw = () => cells.forEach(({bolt}, i) => bolt.shape(from, to, seed + i * 101, set));
// two columns of three, or one alone, far enough off to fit above the panel
function arrange() {
  cells.forEach(({group}, i) => {
    group.visible = i < shown;
    group.position.set(shown === 1 ? 0 : (i % 2 ? 2.4 : -2.4), shown === 1 ? 0 : (1 - Math.floor(i / 2)) * 2.8, 0);
  });
  const [wide, high] = shown === 1 ? [4.8, 3.5] : [9.6, 8.4];
  const {x, y} = covered(bar), open = Math.max(.3, 1 - (y + 90) / innerHeight), reach = 2 * Math.tan(stage.camera.fov * Math.PI / 360);   // clear of the title too
  stage.camera.position.set(0, 0, Math.max(high / (reach * open), wide / (reach * (innerWidth - x) / innerHeight)));
}

const out = Object.assign(document.createElement('textarea'), {rows: 3, readOnly: true, hidden: true});
const label = (button, text) => button.textContent = text;
stage.row('Bolts', [['new shapes', () => { seed += 1000; draw(); }],
  ['show one', b => { shown = shown === 1 ? 6 : 1; label(b, shown === 1 ? 'show six' : 'show one'); arrange(); }],
  ['flicker: off', b => label(b, `flicker: ${(flicker = !flicker) ? 'on' : 'off'}`)],
  ['settings', () => { out.value = JSON.stringify(set); out.hidden = false; out.select(); navigator.clipboard?.writeText(out.value).catch(() => {}); }],
  ['reset', () => { Object.assign(set, BOLT); inputs.forEach(f => f()); draw(); }]]).append(out);

const SLIDERS = [['forks', 'branches', 0, 12, 1], ['depth', 'branch levels', 1, 3, 1], ['seek', 'seek empty space', 1, 30, 1],
  ['forkAngle', 'branch angle', 10, 130, 1], ['forkLength', 'branch length', .2, 1.2, .05], ['forkThickness', 'branch thickness', .2, 1, .05],
  ['kinks', 'trunk pieces', 2, 12, 1], ['zigzag', 'zigzag', 0, 1.5, .05], ['regular', 'regular zigzag', 0, 1, .05],
  ['thickness', 'thickness', .01, .12, .002], ['taper', 'taper', .2, 3, .05], ['peak', 'thickest at', .15, .85, .01]];
const inputs = SLIDERS.map(([key, name, min, max, step]) => {
  const input = Object.assign(document.createElement('input'), {type: 'range', min, max, step, value: set[key]});
  const value = Object.assign(document.createElement('span'), {textContent: set[key]});
  input.oninput = () => { set[key] = +input.value; value.textContent = input.value; out.hidden = true; draw(); };
  stage.row(name, []).append(input, value);
  return () => { input.value = set[key]; value.textContent = set[key]; };
});
draw();
arrange();
addEventListener('resize', arrange);
document.getElementById('hide').addEventListener('click', () => requestAnimationFrame(arrange));

stage.start(dt => {
  if (flicker && (clock += dt) > 1 / 12) { clock = 0; seed += 1000; draw(); }
});
