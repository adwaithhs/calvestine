// Flying the dragon, to try out how it moves (dragon-flight.js) and attacks. A test tool, not part of the game.
import * as THREE from 'three';
import dragonGLB from '../../assets/models/dragon.glb';
import {createDragon} from '../dragon.js';
import {createDragonFlight, FLIGHT} from '../dragon-flight.js';
import {load} from '../load.js';
import {createStage} from './stage.js';

const stage = createStage({distance: 40});
const bar = document.getElementById('bar');
bar.querySelector('div').hidden = true;                    // the stage's fixed viewpoints: these are about a still model
const dragon = createDragon(await load(dragonGLB));
const rig = new THREE.Group(), MIDDLE = 3;                  // it turns and tips about its middle, not its feet
dragon.group.position.y = -MIDDLE; rig.add(dragon.group); stage.scene.add(rig);
const flight = createDragonFlight(), S = flight.S;

// ground and pillars, only so that movement can be seen
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({color: 0x7a5c66}));
ground.position.y = -.5;
const grid = new THREE.GridHelper(1600, 80, 0x5a4252, 0x5a4252);
grid.position.y = -.4;
stage.scene.add(ground, grid);
const stone = new THREE.MeshLambertMaterial({color: 0x9a8290, flatShading: true});
for (let i = 0; i < 90; i++) {
  const r = n => Math.abs((Math.sin(i * 91.7 + n) * 43758.5453) % 1);
  const high = 4 + r(1) * 22, pillar = new THREE.Mesh(new THREE.BoxGeometry(3 + r(2) * 4, high, 3 + r(3) * 4), stone);
  const far = 45 + r(4) * 280, round = r(5) * Math.PI * 2;
  pillar.position.set(Math.cos(round) * far, high / 2 - .5, Math.sin(round) * far);
  stage.scene.add(pillar);
}

// ---- controls: a stick for turn and climb (or the arrow keys, WASD), a slider for speed
const stick = document.createElement('div'), knob = document.createElement('div');
stick.style.cssText = 'position:fixed;left:16px;width:120px;height:120px;border-radius:50%;background:#0005;border:1px solid #fff6;touch-action:none';
knob.style.cssText = 'position:absolute;left:35px;top:35px;width:50px;height:50px;border-radius:50%;background:#fff8;pointer-events:none';
stick.append(knob); document.body.append(stick);
new ResizeObserver(() => stick.style.bottom = bar.offsetHeight + 14 + 'px').observe(bar);
const push = {x: 0, y: 0}, clamp = v => THREE.MathUtils.clamp(v, -1, 1);
function lean(e) {
  if (e) {
    const box = stick.getBoundingClientRect();
    let x = (e.clientX - box.x - 60) / 45, y = (box.y + 60 - e.clientY) / 45;
    const over = Math.max(1, Math.hypot(x, y));
    push.x = x / over; push.y = y / over;
  } else push.x = push.y = 0;
  knob.style.transform = `translate(${push.x * 35}px,${-push.y * 35}px)`;
}
stick.onpointerdown = e => { stick.setPointerCapture(e.pointerId); lean(e); };
stick.onpointermove = e => stick.hasPointerCapture(e.pointerId) && lean(e);
stick.onpointerup = stick.onpointercancel = () => lean(null);
const keys = new Set();
addEventListener('keydown', e => { keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const held = (a, b) => keys.has(a) || keys.has(b) ? 1 : 0;

const speed = Object.assign(document.createElement('input'), {type: 'range', min: 0, max: 1, step: .01, value: .35});
const read = document.createElement('span');
stage.row('Speed', []).append(speed, read);

const LENGTH = 3;                                          // seconds a warning takes to build up
let warning = null, view = 'chase';
const begin = kind => warning = {kind, t: 0};
stage.row('Attack', [['lightning breath', () => begin('breath')], ['charged burst', () => begin('burst')]]);
// where the camera sits, as seen by the dragon. free: drag to look round
const VIEWS = {chase: [0, .3, -1], side: [1, .15, 0], front: [0, .15, 1], top: [0, 1, -.01], free: null};
stage.row('Camera', Object.keys(VIEWS).map(name => [name, () => view = name]));
stage.row('Dragon', [['start again', () => { flight.reset(); warning = null; speed.value = .35; }]]);

// further off on a narrow (upright phone) screen, to keep the wings in
const far = () => 56 * Math.max(1, .9 / stage.camera.aspect);
const target = new THREE.Vector3(), offset = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function place(dt) {
  rig.position.copy(S.P).y += MIDDLE;
  rig.rotation.set(-S.pitch, S.yaw, S.bank, 'YXZ');
  target.copy(rig.position);
  if (!VIEWS[view]) return stage.follow(target);
  offset.set(...VIEWS[view]).normalize().multiplyScalar(far()).applyAxisAngle(UP, S.yaw);
  // swings round smoothly behind a turning dragon, and after a change of view
  stage.follow(target);
  stage.camera.position.lerp(offset.add(target), 1 - Math.exp(-5 * dt));
}
stage.follow(target.copy(S.P).setY(S.P.y + MIDDLE));
stage.camera.position.set(...VIEWS.chase).normalize().multiplyScalar(far()).add(target);

function step(dt, real = dt) {
  const turn = clamp(push.x + held('ArrowRight', 'KeyD') - held('ArrowLeft', 'KeyA'));
  const climb = clamp(push.y + held('ArrowUp', 'KeyW') - held('ArrowDown', 'KeyS'));
  flight.update(dt, {turn, climb, throttle: +speed.value});
  if (warning && (warning.t += dt / LENGTH) >= 1) warning = null;
  dragon.warn(warning);
  dragon.animate(dt, S.rise / FLIGHT.climb);                // it beats its wings unless sinking
  place(real || .016);                                      // the camera still answers while paused
  read.textContent = `${S.speed.toFixed(0)} fast, ${S.P.y.toFixed(0)} high, ${S.rise < -.15 * FLIGHT.climb ? 'gliding' : 'flapping'}`;
}
stage.start(step);
if (location.hash.includes('test')) window.pilot = {S, step, keys};
