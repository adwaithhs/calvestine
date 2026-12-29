// One lightning bolt alone, with a slider for each thing about its shape. "settings" gives the numbers to hand back.
import * as THREE from 'three';
import {createBolt, BOLT} from '../bolt.js';
import {createStage} from './stage.js';

const stage = createStage({distance: 6});
stage.camera.position.set(0, 0, 6 * Math.max(1, 1.1 / stage.camera.aspect));
const set = {...BOLT}, yellow = new THREE.MeshBasicMaterial({color: 0xffd21f, side: THREE.DoubleSide});
const white = new THREE.MeshBasicMaterial({color: 0xfffdf0, side: THREE.DoubleSide});
const bolt = createBolt(yellow);
const core = new THREE.Mesh(new THREE.IcosahedronGeometry(.3, 0), new THREE.MeshBasicMaterial({color: 0xffffff}));
core.position.set(2, 0, 0);
stage.scene.add(bolt.mesh, core);

let seed = 5, flicker = false, clock = 0;
const from = new THREE.Vector3(-2, 0, 0), to = new THREE.Vector3(1.75, 0, 0);
const draw = () => bolt.shape(from, to, seed, set);

const SLIDERS = [['kinks', 'pieces', 2, 12, 1], ['zigzag', 'zigzag', 0, .5, .01], ['regular', 'regular zigzag', 0, 1, .05],
  ['thickness', 'thickness', .01, .15, .002], ['taper', 'taper', .2, 3, .05], ['peak', 'thickest at', .15, .85, .01],
  ['forks', 'branches', 0, 4, 1], ['forkAt', 'first branch at', .1, .8, .01], ['forkAngle', 'branch angle', 10, 160, 1],
  ['forkLength', 'branch length', .1, .8, .01], ['forkThickness', 'branch thickness', .2, 1, .05], ['forkKinks', 'branch pieces', 1, 5, 1]];
const out = Object.assign(document.createElement('textarea'), {rows: 3, readOnly: true, hidden: true});
const inputs = SLIDERS.map(([key, label, min, max, step]) => {
  const input = Object.assign(document.createElement('input'), {type: 'range', min, max, step, value: set[key]});
  const value = Object.assign(document.createElement('span'), {textContent: set[key]});
  input.oninput = () => { set[key] = +input.value; value.textContent = input.value; out.hidden = true; draw(); };
  stage.row(label, []).append(input, value);
  return () => { input.value = set[key]; value.textContent = set[key]; };
});
stage.row('Bolt', [['new shape', () => { seed += 13; draw(); }], ['flicker: off', b => b.textContent = `flicker: ${(flicker = !flicker) ? 'on' : 'off'}`],
  ['yellow / white', () => bolt.mesh.material = bolt.mesh.material === yellow ? white : yellow],
  ['reset', () => { Object.assign(set, BOLT); inputs.forEach(f => f()); draw(); }],
  ['settings', () => { out.value = JSON.stringify(set); out.hidden = false; out.select(); out.scrollIntoView(); navigator.clipboard?.writeText(out.value).catch(() => {}); }]]).append(out);
draw();

stage.start(dt => {
  if (flicker && (clock += dt) > 1 / 12) { clock = 0; seed += 31; draw(); }
});
