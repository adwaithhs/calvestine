// Flying the dragon, to try out how it moves and attacks (dragon-flight.js). A test tool, not part of the game.
// Third person: the camera stays behind it. You drag to look round, and it flies where you look.
import * as THREE from 'three';
import dragonGLB from '../../assets/models/dragon.glb';
import {createDragon} from '../dragon.js';
import {createDragonFlight} from '../dragon-flight.js';
import {load} from '../load.js';
import {addAtmosphere} from '../stage.js';

const renderer = new THREE.WebGLRenderer({antialias: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const canvas = renderer.domElement;
canvas.style.cssText = 'position:fixed;inset:0;cursor:grab';
document.body.prepend(canvas);

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 1, 900);
addAtmosphere(scene);                                     // the game's sky and lights

// ---- ground and pillars, so that movement and height can be seen. They repeat round the dragon: there is no edge.
const TILE = 640;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({color: 0x4a3b48}));
const grid = new THREE.GridHelper(1600, 80, 0x2f2634, 0x2f2634);
grid.position.y = .05;
const shade = new THREE.Mesh(new THREE.CircleGeometry(6, 24).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: .35, depthWrite: false}));
scene.add(ground, grid, shade);
const stone = new THREE.MeshLambertMaterial({color: 0x6d5b6b, flatShading: true});
const rand = (i, n) => Math.abs((Math.sin(i * 91.7 + n) * 43758.5453) % 1);
const pillars = Array.from({length: 150}, (_, i) => {
  const high = 4 + rand(i, 1) * 16, m = new THREE.Mesh(new THREE.BoxGeometry(3 + rand(i, 2) * 6, high, 3 + rand(i, 3) * 6), stone);
  m.position.y = high / 2;
  scene.add(m);
  return {m, x: rand(i, 4) * TILE, z: rand(i, 5) * TILE};
});
const around = (v, c) => c + THREE.MathUtils.euclideanModulo(v - c + TILE / 2, TILE) - TILE / 2;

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
// the view turns with it, so that what was behind is now ahead
function turnRound() {
  const was = flight.at.course;
  moves.turn();
  if (flight.at.course !== was) turnView(flight.at.course - look, 0);
}
const speed = (name, key, v) => [name, key, () => moves.speed(v), () => !mode().auto && mode().speed === v];
row('Flight', [['auto (A)', 'KeyA', () => flight.setAuto(!mode().auto), () => mode().auto],
  ['keep flying (F)', 'KeyF', () => { on = !on; moved = true; }, () => on]]);
row('Move', [['dive (D)', 'KeyD', moves.dive, () => mode().dive], ['turn round (T)', 'KeyT', turnRound],
  ['backwards (B)', 'KeyB', () => { moves.back(); moved = true; }, () => mode().back], ['glide (G)', 'KeyG', moves.glide, () => mode().glide],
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

// ---- the view: its own direction, behind the dragon. Where it looks is where the dragon is sent.
let look = Math.PI / 2, tilt = 0, zoom = 1, on = true, moved = true;
const AHEAD = 35;
const toward = (yaw, pitch, out = new THREE.Vector3()) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
const turnView = (yaw, pitch) => { look += yaw; tilt = THREE.MathUtils.clamp(tilt + pitch, -1, 1); moved = true; };
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.setViewOffset(innerWidth, innerHeight, 0, bar.offsetHeight / 2, innerWidth, innerHeight);    // centred above the buttons
  camera.updateProjectionMatrix();
}
const rezoom = by => zoom = THREE.MathUtils.clamp(zoom * by, .6, 2.5);
addEventListener('resize', resize);
new ResizeObserver(resize).observe(bar);
resize();

const aim = new THREE.Vector3(), dir = new THREE.Vector3(), focus = new THREE.Vector3();
function place(dt, dragging) {
  const at = flight.at, m = flight.mode;
  // during a turn round or an attack the view comes round behind it, unless you are looking about
  if (at.busy && !dragging) look += Math.atan2(Math.sin(at.course - look), Math.cos(at.course - look)) * (1 - Math.exp(-2.5 * dt));
  // the target goes where you look; while flying on, it keeps ahead of it. A dive or an attack keeps the one it has.
  if (moved || on && !at.busy && !at.diving && !m.hover) {
    toward(look, tilt, aim).multiplyScalar(m.back ? -AHEAD : AHEAD).add(at.pos);
    aim.y = Math.max(aim.y, 8);
    flight.point(aim, moved);
    moved = false;
  }
}
let aside = 0;                                             // swung out during an attack, to see past its body
function view(dt = .016) {
  const at = flight.at, far = 46 * zoom * Math.max(1, .9 / camera.aspect);
  aside += ((at.attacking ? .85 : 0) - aside) * (1 - Math.exp(-2.5 * dt));
  focus.copy(at.pos).y += 5;
  camera.position.copy(toward(look + aside, tilt - .24, dir)).multiplyScalar(-far).add(focus);
  camera.position.y = Math.max(camera.position.y, 3);
  camera.lookAt(toward(look + aside, tilt, dir).multiplyScalar(14).add(focus));
  camera.position.x += at.jolt[0]; camera.position.y += at.jolt[1];
  const {x, z} = at.pos;
  ground.position.set(x, 0, z);
  grid.position.set(Math.round(x / 20) * 20, .05, Math.round(z / 20) * 20);
  shade.position.set(x, .1, z);
  for (const p of pillars) { p.m.position.x = around(p.x, x); p.m.position.z = around(p.z, z); }
}

// ---- pointer: drag to look round, a click or tap attacks that spot, two fingers (or the wheel) zoom
const ray = new THREE.Raycaster(), spot = new THREE.Vector3();
const fingers = new Map();
let pinch = 0, press = null;
const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
canvas.addEventListener('wheel', e => rezoom(1 + e.deltaY * .001), {passive: true});
canvas.addEventListener('pointerdown', e => {
  flight.sound();
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size > 1) { pinch = spread(); press = null; return; }
  press = {x: e.clientX, y: e.clientY, time: performance.now(), dragged: false};
});
canvas.addEventListener('pointermove', e => {
  const was = fingers.get(e.pointerId);
  if (!was) return;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size > 1) { const d = spread(); rezoom(pinch / Math.max(d, 1)); pinch = d; return; }
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) press.dragged = true;
  if (press?.dragged) turnView((was[0] - e.clientX) * .006, (was[1] - e.clientY) * .005);
});
canvas.addEventListener('pointerup', e => {
  if (press && !press.dragged && performance.now() - press.time < 400) {
    ray.setFromCamera({x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2}, camera);
    flight.attack(undefined, ray.ray.at(camera.position.distanceTo(flight.at.pos) + 18, spot));
  }
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, e => { fingers.delete(e.pointerId); if (!fingers.size) press = null; });
const held = new Set();
addEventListener('keydown', e => { if (e.code.startsWith('Arrow')) { held.add(e.code); e.preventDefault(); } });
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());

// ---- run
function step(dt) {
  const swing = (held.has('ArrowLeft') ? 1 : 0) - (held.has('ArrowRight') ? 1 : 0);
  const lift = (held.has('ArrowUp') ? 1 : 0) - (held.has('ArrowDown') ? 1 : 0);
  if (swing || lift) turnView(swing * 1.6 * dt, lift * 1.1 * dt);
  place(dt, !!press?.dragged || !!swing || !!lift);
  for (let i = 0; i < 3; i++) flight.step(dt / 3);
  flight.draw(dt);
}
function show() {
  state.textContent = flight.state;
  for (const [b, on] of lit) b.classList.toggle('on', !!on());
  const text = (mode().auto ? 'It decides how to get there; any move button takes over. ' : 'It does only the moves you press. ')
    + 'Drag (or arrow keys) to look: it flies where you look. Click or tap to attack.';
  if (help.textContent !== text) help.textContent = text;
}
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .05) * slow;
  if (playing && dt && !window.manual) step(dt);
  view(dt || .016);
  show();
  renderer.render(scene, camera);
});
if (location.hash.includes('test')) window.pilot = {flight, turnView, step: sec => { for (let i = 0; i < sec * 60; i++) step(1 / 60); view(); }};
