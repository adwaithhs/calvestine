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

let want = [0, 0, 0], attack = 0, away = 0, hug = 0;
// a floor to hug, at the height the game's player radius puts it
const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({color: 0x5a4c66}));
floor.position.y = -.77; floor.visible = false; stage.scene.add(floor);
const up = new THREE.Vector3(0, 1, 0), heading = new THREE.Vector3(0, 0, 1), foot = new THREE.Vector3(0, -.75, 0);
const under = p => ({at: new THREE.Vector3(p.x, -.75, p.z), n: up});
const stand = v => () => { want = v; hug = 0; floor.visible = false; };
stage.row('Move', [['stand', stand([0, 0, 0])], ['run', stand([0, 0, 11])], ['rise', stand([0, 9, 0])], ['fall', stand([0, -14, 0])],
  ['hug a surface', () => { want = [0, 0, 6]; hug = 1; floor.visible = true; }]]);
stage.row('Act', [['strike', () => attack = .3], ['blink', () => { shards.burst(at, false); away = .35; }]]);

stage.start(dt => {
  // the wraith stays put; only the velocity it feels changes
  velocity.lerp(new THREE.Vector3(...want), 1 - Math.exp(-6 * dt));
  attack = Math.max(0, attack - dt);
  if (away && (away = Math.max(0, away - dt)) === 0) shards.burst(at, true);
  wraith.group.visible = !away;
  wraith.update(dt, {velocity, attack, throwing: false, surface: {on: hug, foot, up, heading, under}});
  shards.update(dt);
});
