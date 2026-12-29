// The wraith alone. Its motion and effects are built and tried here, then the game uses the same code.
import * as THREE from 'three';
import wraithGLB from '../../assets/models/wraith.glb';
import {createWraith} from '../hero.js';
import {createShards} from '../motion.js';
import {createMovement} from '../movement.js';
import {createBody, airLean} from '../body.js';
import {climbs} from './climbs.js';
import {createStills} from './stills.js';
import {load} from '../load.js';
import {createStage} from './stage.js';

const stage = createStage({distance: 5.5, height: .3});
const wraith = createWraith(await load(wraithGLB));
const hero = new THREE.Group(), lean = new THREE.Group();
stage.scene.add(hero); hero.add(lean); lean.add(wraith.group);
const animate = createBody(hero, lean, wraith);
const shards = createShards(stage.scene), velocity = new THREE.Vector3(), home = new THREE.Vector3(0, .3, 0), at = new THREE.Vector3();

let want = [0, 0, 0], attack = 0, away = 0, climb = null, gliding = false;
// standing still in the middle, being told how fast it is going
function stand(v, glide = false) {
  return () => {
    want = v; gliding = glide;
    if (!climb) return;
    stage.scene.remove(climb.scenery); climb = null; animate.reset();
    hero.position.set(0, 0, 0); hero.quaternion.identity(); lean.rotation.set(0, 0, 0); lean.position.set(0, 0, 0);
    stage.follow(home); stage.setZoom(1);
  };
}
// going back and forth over a corner or an edge, moved by the game's own movement code
function begin(make) {
  return () => {
    if (climb) stage.scene.remove(climb.scenery); else { stage.follow(at.copy(home).setY(1)); stage.setZoom(2.4); }
    climb = make(createMovement);
    animate.reset();
    stage.scene.add(climb.scenery);
  };
}
// two separate modes: things in motion, and still poses
let still = null, pose = null, where = .3, turned = 0, rest = false;
const motionRows = [], stillRows = [];
function mode(toStill) {
  for (const row of motionRows) row.hidden = toStill;
  for (const row of stillRows) row.hidden = !toStill;
  attack = away = 0;
  if (toStill) { stand([0, 0, 0])(); choose(still?.name || stills.names[0]); }
  else if (still) {
    stage.scene.remove(still.scenery); pose = null;
    hero.position.set(0, 0, 0); hero.quaternion.identity(); lean.rotation.set(0, 0, 0); lean.position.set(0, 0, 0);
    animate.reset(); stage.follow(home); stage.setZoom(1);
  }
}
stage.row('Mode', [['motion', () => mode(false)], ['still', () => mode(true)]]);

motionRows.push(stage.row('Move', [['stand', stand([0, 0, 0])], ['run', stand([0, 0, 11])], ['rise', stand([0, 9, 0])], ['fall', stand([0, -14, 0])], ['glide', stand([0, -4, 14], true)]]),
  stage.row('Climb', climbs.map(([name, make]) => [name, begin(make)])),
  stage.row('Act', [['strike', () => attack = .3], ['blink', () => { shards.burst(hero.position, false); away = .35; }]]));

const stills = createStills(createMovement);
function choose(name) {
  if (still) stage.scene.remove(still.scenery); else stage.setZoom(2.4);
  still = {name, ...stills.open(name)};
  stage.scene.add(still.scenery);
  place();
  stage.follow(at.copy(hero.position));
}
function place() {
  note.textContent = still.show(where, turned, rest);
  pose = {S: still.M.S, surface: still.M.surface, still: true};
  animate(0, pose);
  stage.follow(at.copy(hero.position));
}
stillRows.push(stage.row('Shape', stills.names.map(name => [name, () => choose(name)])));
const slider = Object.assign(document.createElement('input'), {type: 'range', min: 0, max: 1, step: .005, value: where});
slider.oninput = () => { where = +slider.value; place(); };
const note = document.createElement('span');
const whereRow = stage.row('Where', []);
whereRow.append(slider, note);
stillRows.push(whereRow,
  stage.row('Face', [['turn left', () => { turned += Math.PI / 4; place(); }], ['turn right', () => { turned -= Math.PI / 4; place(); }],
    ['ahead', () => { turned = 0; place(); }]]),
  stage.row('If you let go', [['off', b => { rest = !rest; b.textContent = rest ? 'on' : 'off'; place(); }]]));
for (const row of stillRows) row.hidden = true;

stage.start(dt => {
  attack = Math.max(0, attack - dt);
  if (away && (away = Math.max(0, away - dt)) === 0) shards.burst(hero.position, true);
  wraith.group.visible = !away;
  if (pose) return;                        // nothing moves
  if (climb) {
    if (dt > 0) { climb.step(dt); animate(dt, {S: climb.M.S, surface: climb.M.surface, attack}); }
    stage.follow(at.copy(hero.position));
  } else {
    // the wraith stays put; only the velocity it feels changes
    velocity.lerp(new THREE.Vector3(...want), 1 - Math.exp(-6 * dt));
    // tip forward as the game would at this speed
    const tip = gliding ? airLean(14) : want[1] ? airLean(0) : Math.min(velocity.length() * .016, .2);
    lean.rotation.x += (tip - lean.rotation.x) * (1 - Math.exp(-8 * dt));
    wraith.update(dt, {velocity, attack, throwing: false, gliding});
  }
  shards.update(dt);
});
