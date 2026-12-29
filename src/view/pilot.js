// Flying the dragon, to try out how it moves and attacks (dragon-flight.js). A test tool, not part of the game.
// Third person: the camera follows it with a lag, from a side the player picks, and only the player turns it.
// WASD flies it; you drag to look round.
import * as THREE from 'three';
import dragonGLB from '../../assets/models/dragon.glb';
import {createDragon} from '../dragon.js';
import {createDragonFlight} from '../dragon-flight.js';
import {load} from '../load.js';
import {addAtmosphere} from '../stage.js';
import {createDebug} from '../debug.js';
import {createDragonCourse} from '../levels/dragon-course.js';

const renderer = new THREE.WebGLRenderer({antialias: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const canvas = renderer.domElement;
canvas.style.cssText = 'position:fixed;inset:0;cursor:grab';
document.body.prepend(canvas);

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 1, 900);
const sky = addAtmosphere(scene);                         // the game's sky and lights

// ---- ground and pillars, so that movement and height can be seen. They repeat round the dragon: there is no edge.
const TILE = 640;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({color: 0x222a34}));
const grid = new THREE.GridHelper(1600, 80, 0x3b4a5a, 0x3b4a5a);
grid.position.y = .05;
const shade = new THREE.Mesh(new THREE.CircleGeometry(6, 24).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: .35, depthWrite: false}));
scene.add(ground, grid, shade);
const stone = new THREE.MeshLambertMaterial({color: 0x56626f, flatShading: true});
const rand = (i, n) => Math.abs((Math.sin(i * 91.7 + n) * 43758.5453) % 1);
const pillars = Array.from({length: 150}, (_, i) => {
  const high = 4 + rand(i, 1) * 16, m = new THREE.Mesh(new THREE.BoxGeometry(3 + rand(i, 2) * 6, high, 3 + rand(i, 3) * 6), stone);
  m.position.y = high / 2;
  scene.add(m);
  return {m, x: rand(i, 4) * TILE, z: rand(i, 5) * TILE};
});
const around = (v, c) => c + THREE.MathUtils.euclideanModulo(v - c + TILE / 2, TILE) - TILE / 2;

const dragon = createDragon(await load(dragonGLB));
const flight = createDragonFlight({dragon, scene});
// the course starts where the dragon does; the pillars are the open field's
const course = createDragonCourse(scene);
let racing = false;
course.group.visible = false;
const START = {pos: flight.at.pos.clone(), vel: flight.at.vel.clone()};
function setCourse(on) {
  racing = on;
  course.group.visible = on;
  flight.solids(on ? course.buildings.map(b => b.box) : []);
  restart();
}
function restart() {
  course.reset();
  flight.place(START.pos, START.vel);
  look = Math.PI / 2; tilt = 0; followed = false; steering = false;
}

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
    if (/^(Key|Digit)/.test(key)) b.title = `key: ${key.replace(/Key|Digit/, '')}`;
    b.onclick = () => { flight.sound(); run(); b.blur(); };     // blur: so that space does not press it again
    KEYS[key] = run;
    if (on) lit.push([b, on]);
    div.append(b);
  }
  bar.append(div);
  return div;
}
const KEYS = {}, moves = flight.moves;
const held = new Set();                                    // keys, or their buttons, that are down
const touch = matchMedia('(pointer: coarse)').matches;
let keep = touch;                                          // fly on without a finger held down
const SPEEDS = [['slow', 8], ['normal', 0], ['fast', 17]];    // 0 leaves the speed to the dragon
let speed = 1;
// a button that works while it is held, like its key
function hold(div, name, code) {
  const b = document.createElement('button');
  b.textContent = name;
  b.onpointerdown = e => { flight.sound(); b.setPointerCapture(e.pointerId); held.add(code); };
  b.onpointerup = b.onpointercancel = () => held.delete(code);
  lit.push([b, () => held.has(code)]);
  div.append(b);
}
const fly = row('Fly (hold)', []);
for (const [name, code] of [['W forward', 'KeyW'], ['S back', 'KeyS'], ['A left', 'KeyA'], ['D right', 'KeyD'],
  ['Space up', 'Space'], ['C down', 'KeyC']]) hold(fly, name, code);
const gear = document.createElement('button');
gear.title = 'key: Shift';
const shift = () => gear.textContent = `speed: ${SPEEDS[speed = (speed + 1) % SPEEDS.length][0]} (Shift)`;
gear.textContent = 'speed: normal (Shift)';
gear.onclick = () => { flight.sound(); shift(); gear.blur(); };
KEYS.ShiftLeft = KEYS.ShiftRight = shift;
fly.append(gear);
if (touch) row('', [['keep flying', 'Keep', () => keep = !keep, () => keep]]);
const below = new THREE.DirectionalLight(0xc9d6e6, 2);      // for the bottom view: the underside is in shadow otherwise
below.position.set(10, -60, 15);
below.visible = false;
scene.add(below);
row('Course', [['buildings', 'Buildings', () => setCourse(!racing), () => racing], ['restart', 'Restart', restart]]);
// where the camera stands, as turns from the direction you look: it stays there until another is picked
const VIEWS = {behind: [0, 0], front: [Math.PI, 0], left: [-Math.PI / 2, 0], right: [Math.PI / 2, 0],
  top: [0, -1.5], bottom: [0, 1.5]};
let side = 'behind';
const views = row('View', []);
for (const name of Object.keys(VIEWS)) {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = () => { side = name; b.blur(); };
  lit.push([b, () => side === name]);
  views.append(b);
}
row('Attack', [['claw (1)', 'Digit1', () => flight.attack('claw', ahead())], ['bite (2)', 'Digit2', () => flight.attack('bite', ahead())],
  ['breath (3)', 'Digit3', () => flight.attack('breath', ahead())], ['burst (4)', 'Digit4', () => flight.burst()]]);
row('Mood', [['snort (X)', 'KeyX', moves.snort]]);
row('Other', [['slow time (O)', 'KeyO', () => slow = slow === 1 ? .3 : 1, () => slow < 1],
  ['pause (P)', 'KeyP', () => playing = !playing, () => !playing], ['mute (M)', 'KeyM', () => flight.mute()]]).append(state);
const help = document.createElement('div');
bar.append(help);
const HELD = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyC', 'Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || !KEYS[e.code] && !HELD.includes(e.code)) return;
  e.preventDefault(); flight.sound();
  if (HELD.includes(e.code)) held.add(e.code);
  else if (!e.repeat) KEYS[e.code]();
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());
const hide = document.createElement('button');
hide.id = 'hide'; hide.textContent = 'hide buttons';
hide.onclick = () => hide.textContent = bar.classList.toggle('closed') ? 'show buttons' : 'hide buttons';
bar.prepend(hide);

// ---- the view: its own direction, behind the dragon. Forward is where it looks.
let look = Math.PI / 2, tilt = 0, zoom = 1, steering = false;
const toward = (yaw, pitch, out = new THREE.Vector3()) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
const turnView = (yaw, pitch) => { look += yaw; tilt = THREE.MathUtils.clamp(tilt + pitch, -1, 1); };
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

// where an attack goes: in front of the view, not wherever the dragon happens to be headed
const ahead = () => toward(look, tilt).multiplyScalar(22).add(flight.at.pos);

const aim = new THREE.Vector3(), dir = new THREE.Vector3(), focus = new THREE.Vector3();
function place() {
  const at = flight.at;
  if (at.busy || at.diving) return;                        // a turn round, an attack or a dive keeps its target
  const forward = held.has('KeyW'), backward = held.has('KeyS') && !forward, turning = held.has('KeyA') || held.has('KeyD');
  const lift = (held.has('Space') ? 1 : 0) - (held.has('KeyC') ? 1 : 0);
  const going = forward || keep;
  if (going || backward || lift || turning) {
    const far = backward ? -30 : going ? 35 : turning ? 8 : 0;
    toward(look, going ? tilt : 0, aim).multiplyScalar(far).add(at.pos);
    aim.y = Math.max(aim.y + lift * 18, 8);
    flight.point(aim, true);
    steering = true;
  } else if (steering) {                                   // let go: it pulls up where it is and hovers
    steering = false;
    flight.point(aim.copy(at.vel).multiplyScalar(.4).add(at.pos), true);
  }
}
// The camera chases the dragon instead of being fixed to it, so its pushes and stops show on screen. It never turns or
// shakes by itself.
const LAG = 2.5;                                            // how fast it closes the gap, per second
let followed = false;
function view(dt) {
  const at = flight.at, far = 46 * zoom * Math.max(1, .9 / camera.aspect);
  aim.copy(at.pos).y += 5;
  if (followed) focus.lerp(aim, 1 - Math.exp(-LAG * dt)); else { focus.copy(aim); followed = true; }
  const [turn, pitch] = VIEWS[side], yaw = look + turn;
  const slope = THREE.MathUtils.clamp(side === 'top' || side === 'bottom' ? pitch : tilt - .24, -1.5, 1.5);
  camera.position.copy(toward(yaw, slope, dir)).multiplyScalar(-far).add(focus);
  if (side !== 'bottom') camera.position.y = Math.max(camera.position.y, 3);
  // from behind it looks a little past the dragon, from any other side straight at it
  if (side === 'behind') camera.lookAt(toward(yaw, tilt, dir).multiplyScalar(14).add(focus));
  else camera.lookAt(aim.copy(at.pos));
  // under the ground (the bottom view, flying low): leave it all out, or it hides the dragon
  const under = camera.position.y < 0;
  grid.visible = !under;
  for (const p of pillars) p.m.visible = !under && !racing;
  if (racing) course.see(camera, at.pos);
  course.group.visible = racing && !under;
  sky.position.copy(camera.position);                      // or it is left behind after a long flight
  below.visible = side === 'bottom';
  sky.visible = side !== 'bottom';                         // overhead is near black: the plain slate shows it better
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
// ---- run
function step(dt) {
  const axis = (plus, minus) => (held.has(plus) ? 1 : 0) - (held.has(minus) ? 1 : 0);
  const swing = THREE.MathUtils.clamp(axis('ArrowLeft', 'ArrowRight') + axis('KeyA', 'KeyD'), -1, 1), tip = axis('ArrowUp', 'ArrowDown');
  if (swing || tip) turnView(swing * 1.3 * dt, tip * 1.1 * dt);
  flight.reverse(held.has('KeyS') && !held.has('KeyW'));
  flight.pace(SPEEDS[speed][1]);
  place();
  for (let i = 0; i < 3; i++) {
    flight.step(dt / 3);
    if (racing) course.update(flight.at.pos, flight.at.vel, dt / 3);
  }
  flight.draw(dt);
}
// what the dragon is doing, in numbers
document.body.append(Object.assign(document.createElement('div'), {id: 'dbg'}));
const debug = createDebug(renderer, resize, ['all on', 'half resolution']);
const deg = a => Math.round(THREE.MathUtils.radToDeg(a));
function readout() {
  const at = flight.at, i = flight.info;
  return `${racing ? course.status(at.pos, look) + '\n' : ''}${flight.state}\nspeed ${at.speed.toFixed(1)} (aims for ${i.planned})\nheight ${at.pos.y.toFixed(1)}\n` +
    `climb ${at.vel.y.toFixed(1)}\nheading ${(deg(i.yaw) % 360 + 360) % 360}\npitch ${deg(i.pitch)}  bank ${deg(i.bank)}\n` +
    `effort ${i.effort.toFixed(2)}  flap ${i.beat.toFixed(2)}  tuck ${i.fold.toFixed(2)}\ntarget ${at.target.distanceTo(at.pos).toFixed(0)} away\n` +
    `camera lag ${focus.distanceTo(aim.copy(at.pos).setY(at.pos.y + 5)).toFixed(1)}\n`;
}
function show() {
  state.textContent = flight.state;
  for (const [b, on] of lit) b.classList.toggle('on', !!on());
  const text = 'Drag or arrow keys to look. Click or tap to attack.';
  if (help.textContent !== text) help.textContent = text;
}
const clock = new THREE.Clock();
setCourse(true);                  // the buildings course is what you start in; the button goes to the open field
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .05) * slow;
  const t0 = performance.now();
  if (playing && dt && !window.manual) step(dt);
  view(playing && !window.manual ? dt : 0);
  show();
  const t1 = performance.now();
  renderer.render(scene, camera);
  debug.frame(t0, true, t1 - t0, performance.now() - t1, slow < 1 ? 'slow' : '', readout());
});
if (location.hash.includes('test')) window.pilot = {flight, course, setCourse, turnView, held, step: sec => { for (let i = 0; i < sec * 60; i++) { step(1 / 60); view(1 / 60); } }, camera};
