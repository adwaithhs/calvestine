// Flying the dragon, to try out how it moves and attacks (dragon-flight.js). A test tool, not part of the game.
// Seen from the side, as in the flight demo: it flies to the pointer, and a click or tap attacks that spot.
import * as THREE from 'three';
import dragonGLB from '../../assets/models/dragon.glb';
import skySVG from '../../assets/sky.svg';
import {createDragon} from '../dragon.js';
import {createDragonFlight} from '../dragon-flight.js';
import {load} from '../load.js';

const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const canvas = renderer.domElement;
canvas.style.cssText = 'position:fixed;inset:0;cursor:crosshair';
document.body.prepend(canvas);
document.body.style.background = 'none';                  // the sky is behind the canvas
document.body.insertAdjacentHTML('afterbegin', skySVG);
const sky = document.getElementById('bg');
sky.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:-1';

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, 1, 500);
const sun = new THREE.DirectionalLight(0xffdcb8, 2.1);
sun.position.set(6, 8, 5);
scene.add(new THREE.HemisphereLight(0xe4e8ff, 0x8a78a8, 2), sun);

const dragon = createDragon(await load(dragonGLB));
const flight = createDragonFlight({dragon, scene, cam: camera, sky: [1, 2, 3].map(i => document.getElementById('ridge' + i))});

let zoom = 1;
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  const t = Math.tan(17.5 * Math.PI / 180), distance = Math.max(68, 34 / (t * camera.aspect)) * zoom;
  camera.position.set(0, distance * .08, distance);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  flight.bounds(t * distance * camera.aspect, t * distance);
}
const rezoom = by => { zoom = THREE.MathUtils.clamp(zoom * by, .6, 2); resize(); };
addEventListener('resize', resize);
resize();

// ---- buttons and keys
const bar = document.getElementById('bar');
const state = document.createElement('b');
state.className = 'state';
let playing = true, slow = 1;
function row(items) {
  const div = document.createElement('div');
  for (const [name, run] of items) {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => { flight.sound(); run(b); b.blur(); };     // blur: so that space does not press it again
    div.append(b);
  }
  bar.append(div);
  return div;
}
const toggleSlow = () => slow = slow === 1 ? .3 : 1, togglePause = () => playing = !playing;
row([['1 claw', () => flight.attack('claw')], ['2 bite', () => flight.attack('bite')],
  ['3 lightning breath', () => flight.attack('breath')], ['4 charged burst', () => flight.burst()]]);
row([['slow', toggleSlow], ['pause', togglePause], ['mute', () => flight.mute()]]).append(state);
bar.append(Object.assign(document.createElement('div'),
  {textContent: 'The dragon flies to the pointer (or your finger). Click or tap to attack that spot. Scroll or pinch to zoom.'}));

const KEYS = {Digit1: () => flight.attack('claw'), Digit2: () => flight.attack('bite'), Digit3: () => flight.attack('breath'),
  Digit4: () => flight.burst(), KeyS: toggleSlow, KeyM: () => flight.mute(), Space: togglePause};
addEventListener('keydown', e => {
  if (!KEYS[e.code] || e.repeat) return;
  e.preventDefault(); flight.sound(); KEYS[e.code]();
});

// ---- pointer: one finger (or the mouse) steers and taps, two fingers zoom
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), spot = new THREE.Vector3();
function point(e) {
  ray.setFromCamera({x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2}, camera);
  if (ray.ray.intersectPlane(plane, spot)) flight.point(spot.x, spot.y);
}
const fingers = new Map();
let pinch = 0, press = null;
const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
canvas.addEventListener('wheel', e => rezoom(1 + e.deltaY * .001), {passive: true});
canvas.addEventListener('pointerdown', e => {
  flight.sound();
  if (e.pointerType === 'touch') fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size > 1) { pinch = spread(); press = null; return; }
  point(e);
  press = [e.clientX, e.clientY, performance.now()];
});
canvas.addEventListener('pointermove', e => {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size < 2) return point(e);
  const d = spread();
  rezoom(pinch / Math.max(d, 1));
  pinch = d;
});
canvas.addEventListener('pointerup', e => {
  if (press && Math.hypot(e.clientX - press[0], e.clientY - press[1]) < 10 && performance.now() - press[2] < 400) flight.attack();
  press = null;
});
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => fingers.delete(e.pointerId));

// ---- run
function step(dt) {
  for (let i = 0; i < 3; i++) flight.step(dt / 3);
  flight.draw(dt);
  state.textContent = flight.state;
}
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .05) * slow;
  if (playing && dt && !window.manual) step(dt);
  renderer.render(scene, camera);
});
if (location.hash.includes('test')) window.pilot = {flight, step: sec => { for (let i = 0; i < sec * 60; i++) step(1 / 60); }};
