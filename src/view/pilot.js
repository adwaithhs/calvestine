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
const flight = createDragonFlight({dragon, scene, cam: camera});

// ---- buttons and keys
const bar = document.getElementById('bar');
const state = document.createElement('b');
state.className = 'state';
bar.classList.add('flow');
let playing = true, slow = 1;
const lit = [];                                            // buttons that show whether their thing is on
function row(label, items) {
  const div = document.createElement('div');
  div.append(Object.assign(document.createElement('span'), {className: 'label', textContent: label}));
  for (const [name, key, run, on] of items) {
    const b = document.createElement('button');
    b.textContent = name;
    b.title = `key: ${key.replace(/Key|Digit/, '')}`;
    b.onclick = () => { flight.sound(); run(); b.blur(); };     // blur: so that space does not press it again
    KEYS[key] = run;
    if (on) lit.push([b, on]);
    div.append(b);
  }
  bar.append(div);
  return div;
}
const KEYS = {}, moves = flight.moves, mode = () => flight.mode;
const speed = (name, key, v) => [name, key, () => moves.speed(v), () => !mode().auto && mode().speed === v];
row('Who decides', [['auto (A)', 'KeyA', () => flight.setAuto(!mode().auto), () => mode().auto]]);
row('Move', [['dive (D)', 'KeyD', moves.dive, () => mode().dive], ['turn round (T)', 'KeyT', moves.turn],
  ['backwards (B)', 'KeyB', moves.back, () => mode().back], ['glide (G)', 'KeyG', moves.glide, () => mode().glide],
  ['hover (H)', 'KeyH', moves.hover, () => mode().hover]]);
row('Speed', [speed('easy (Z)', 'KeyZ', 8), speed('normal (X)', 'KeyX', 12), speed('hurry (C)', 'KeyC', 17)]);
row('Attack', [['claw (1)', 'Digit1', () => flight.attack('claw')], ['bite (2)', 'Digit2', () => flight.attack('bite')],
  ['breath (3)', 'Digit3', () => flight.attack('breath')], ['burst (4)', 'Digit4', () => flight.burst()]]);
row('Mood', [['look at me (L)', 'KeyL', moves.look], ['snort (N)', 'KeyN', moves.snort]]);
row('Time', [['slow (S)', 'KeyS', () => slow = slow === 1 ? .3 : 1, () => slow < 1],
  ['pause', 'Space', () => playing = !playing, () => !playing], ['mute (M)', 'KeyM', () => flight.mute()]]).append(state);
const help = document.createElement('div');
bar.append(help);
addEventListener('keydown', e => {
  if (!KEYS[e.code] || e.repeat || e.ctrlKey || e.metaKey) return;
  e.preventDefault(); flight.sound(); KEYS[e.code]();
});
const hide = document.createElement('button');
hide.id = 'hide'; hide.textContent = 'hide buttons';
hide.onclick = () => hide.textContent = bar.classList.toggle('closed') ? 'show buttons' : 'hide buttons';
bar.prepend(hide);

let zoom = 1;
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  const t = Math.tan(17.5 * Math.PI / 180), distance = Math.max(68, 34 / (t * camera.aspect)) * zoom;
  camera.position.set(0, distance * .08, distance);
  camera.lookAt(0, 0, 0);
  camera.setViewOffset(innerWidth, innerHeight, 0, bar.offsetHeight / 2, innerWidth, innerHeight);    // centred above the buttons
  camera.updateProjectionMatrix();
  flight.bounds(t * distance * camera.aspect, t * distance * (1 - bar.offsetHeight / innerHeight));
}
const rezoom = by => { zoom = THREE.MathUtils.clamp(zoom * by, .6, 2); resize(); };
addEventListener('resize', resize);
new ResizeObserver(resize).observe(bar);
resize();

// ---- pointer. On auto, as in the demo: it follows the mouse or finger, and a click or tap attacks there. Otherwise a
// click or drag only places the target, so that it stays put on the way to a button. Two fingers zoom.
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
  if (fingers.size < 2) { if (mode().auto || e.buttons) point(e); return; }
  const d = spread();
  rezoom(pinch / Math.max(d, 1));
  pinch = d;
});
canvas.addEventListener('pointerup', e => {
  if (mode().auto && press && Math.hypot(e.clientX - press[0], e.clientY - press[1]) < 10 && performance.now() - press[2] < 400) flight.attack();
  press = null;
});
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => fingers.delete(e.pointerId));

// ---- run
function step(dt) {
  for (let i = 0; i < 3; i++) flight.step(dt / 3);
  flight.draw(dt);
}
function show() {
  state.textContent = flight.state;
  for (const [b, on] of lit) b.classList.toggle('on', !!on());
  const text = mode().auto ? 'It flies to the pointer and decides how. Click or tap to attack that spot. Any move button takes over.'
    : 'Click or drag to place the target, then tell it what to do.';
  if (help.textContent !== text) help.textContent = text;
}
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .05) * slow;
  if (playing && dt && !window.manual) step(dt);
  show();
  renderer.render(scene, camera);
});
if (location.hash.includes('test')) window.pilot = {flight, step: sec => { for (let i = 0; i < sec * 60; i++) step(1 / 60); }};
