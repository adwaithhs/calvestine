// The wraith alone. Its motion and effects are built and tried here, then the game uses the same code.
import * as THREE from 'three';
import wraithGLB from '../../assets/models/wraith.glb';
import {createWraith} from '../hero.js';
import {createShards} from '../motion.js';
import {load} from '../load.js';
import {createStage} from './stage.js';

const stage = createStage({distance: 5.5, height: .3});
const wraith = createWraith(await load(wraithGLB));
stage.scene.add(wraith.group);
const shards = createShards(stage.scene), at = new THREE.Vector3(), velocity = new THREE.Vector3();

let want = [0, 0, 0], attack = 0, away = 0;
stage.row('Move', [['stand', () => want = [0, 0, 0]], ['run', () => want = [0, 0, 11]], ['rise', () => want = [0, 9, 0]], ['fall', () => want = [0, -14, 0]]]);
stage.row('Act', [['strike', () => attack = .3], ['blink', () => { shards.burst(at, false); away = .35; }]]);

stage.start(dt => {
  // the wraith stays put; only the velocity it feels changes
  velocity.lerp(new THREE.Vector3(...want), 1 - Math.exp(-6 * dt));
  attack = Math.max(0, attack - dt);
  if (away && (away = Math.max(0, away - dt)) === 0) shards.burst(at, true);
  wraith.group.visible = !away;
  wraith.update(dt, {velocity, attack, throwing: false});
  shards.update(dt);
});
