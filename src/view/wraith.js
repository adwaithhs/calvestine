// The wraith alone. Its motion and effects are built and tried here, then the game uses the same code.
import * as THREE from 'three';
import wraithGLB from '../../assets/models/wraith.glb';
import {createWraith} from '../hero.js';
import {createShards} from '../motion.js';
import {createMovement} from '../movement.js';
import {createPose} from '../pose.js';
import {climbs} from './climbs.js';
import {load} from '../load.js';
import {createStage} from './stage.js';

const stage = createStage({distance: 5.5, height: .3});
const wraith = createWraith(await load(wraithGLB));
const hero = new THREE.Group(), lean = new THREE.Group();
stage.scene.add(hero); hero.add(lean); lean.add(wraith.group);
const animate = createPose(hero, lean, wraith);
const shards = createShards(stage.scene), velocity = new THREE.Vector3(), home = new THREE.Vector3(0, .3, 0), at = new THREE.Vector3();

let want = [0, 0, 0], attack = 0, away = 0, climb = null;
// standing still in the middle, being told how fast it is going
function stand(v) {
  return () => {
    want = v;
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
stage.row('Move', [['stand', stand([0, 0, 0])], ['run', stand([0, 0, 11])], ['rise', stand([0, 9, 0])], ['fall', stand([0, -14, 0])]]);
stage.row('Climb', climbs.map(([name, make]) => [name, begin(make)]));
stage.row('Act', [['strike', () => attack = .3], ['blink', () => { shards.burst(hero.position, false); away = .35; }]]);

stage.start(dt => {
  attack = Math.max(0, attack - dt);
  if (away && (away = Math.max(0, away - dt)) === 0) shards.burst(hero.position, true);
  wraith.group.visible = !away;
  if (climb) {
    if (dt > 0) { climb.step(dt); animate(dt, {S: climb.M.S, surface: climb.M.surface, attack}); }
    stage.follow(at.copy(hero.position));
  } else {
    // the wraith stays put; only the velocity it feels changes
    velocity.lerp(new THREE.Vector3(...want), 1 - Math.exp(-6 * dt));
    wraith.update(dt, {velocity, attack, throwing: false});
  }
  shards.update(dt);
});
