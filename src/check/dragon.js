// Flies the dragon without a screen and measures what can be measured of whether it looks right. Run with
// `npm run check:dragon`. It cannot judge looks; it catches wings that do not push where the body is going, joints that
// flicker, attacks that miss and effects that are left behind.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import dragonGLB from '../../assets/models/dragon.glb';
import {createDragon} from '../dragon.js';
import {createDragonFlight} from '../dragon-flight.js';

// what counts as wrong
const LIMITS = {
  down: .55,          // share of the wingtip's travel on the downstroke that is downward, not fore and aft
  lift: .6,           // lift the wings visibly make, against level flight
  twitch: 2,          // times a second a wing joint jumps one way and straight back
  miss: 1.6,          // claw and jaws: how near the target they must come
  above: 4,           // claw and bite: how far above the target it gets before coming down on it
  steep: 55,          // claw and bite: degrees it may have to look down (more, and the target is under its chest)
  back: 1,            // claw and bite: how far it may back away while attacking
  snap: 3,            // breath: degrees the head may swing sideways against the body in one frame (1/60 s)
  head: .85,          // steering left and right in turn: how much the head turns, against the body (it should be steadier)
};
let seed = 1;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;     // the same every run

const loader = new GLTFLoader();
loader.register(parser => { parser.textureLoader = {load: (url, done) => done(new THREE.Texture()), setRequestHeader() {}}; parser.loadTexture = async () => new THREE.Texture(); return {name: 'no-textures'}; });
const gltf = await loader.parseAsync(dragonGLB.buffer.slice(dragonGLB.byteOffset, dragonGLB.byteOffset + dragonGLB.byteLength), '');
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const dragon = createDragon(gltf), scene = new THREE.Scene(), flight = createDragonFlight({dragon, scene});
const bone = n => dragon.group.getObjectByName(n);
const joints = ['wing', 'wingfore', 'wingtip'].flatMap(n => [bone(n + '_L'), bone(n + '_R')]);

// every face of the wings, to work out what air they push
const faces = dragon.parts.filter(m => m.userData.wing).flatMap(m => m.userData.convex.tris.map(t => ({m, t, was: null})));
function push(dt) {
  let up = 0;
  for (const f of faces) {
    const c = f.m.localToWorld(f.t.getMidpoint(V3()));
    if (f.was) {
      const v = c.clone().sub(f.was).divideScalar(dt);
      const [a, b, d] = [f.t.a, f.t.b, f.t.c].map(p => f.m.localToWorld(p.clone()));
      const n = b.sub(a).cross(d.sub(a)), area = n.length() / 2;
      const into = v.dot(n.normalize());
      if (into > 0) up -= area * into * into * n.y;                      // only the side that meets the air
    }
    f.was = c;
  }
  return up;
}

let watched = null, yaw0 = 0;          // the target of the attack being measured, and the way it faced at the start
// Runs for some seconds, keeping the target where `aim` says, and measures.
function run(seconds, aim) {
  const tip = bone('wingtip_L'), was = joints.map(j => j.quaternion.clone()), turned = joints.map(() => V3());
  let prev = null, down = 0, along = 0, lift = 0, twitch = 0, miss = null, peak = -Infinity, steep = 0, back = 0, last = null;
  faces.forEach(f => f.was = null);
  const dt = 1 / 60;
  for (let i = 0; i < seconds * 60; i++) {
    if (aim) flight.point(aim(flight.at), true);
    for (let k = 0; k < 3; k++) flight.step(dt / 3);
    flight.draw(dt);
    scene.updateMatrixWorld(true);
    if (flight.miss !== null) miss = flight.miss;
    peak = Math.max(peak, flight.at.pos.y);
    if (watched && miss === null) {                                      // on the way to a claw or bite
      const at = flight.at.pos, ahead = (watched.x - at.x) * Math.sin(yaw0) + (watched.z - at.z) * Math.cos(yaw0);
      if (ahead < 14) steep = Math.max(steep, Math.atan2(at.y - watched.y, Math.max(ahead, .01)) * 180 / Math.PI);
      if (last) back += Math.max(0, (last.x - at.x) * Math.sin(yaw0) + (last.z - at.z) * Math.cos(yaw0));
      last = at.clone();
    }
    const w = tip.localToWorld(V3()).sub(flight.at.pos), yaw = flight.info.yaw;
    if (prev) {
      const d = w.clone().sub(prev);
      if (d.y < 0) { down -= d.y; along += Math.abs(d.x * Math.sin(yaw) + d.z * Math.cos(yaw)); }
    }
    prev = w;
    lift += push(dt);
    joints.forEach((j, n) => {
      const q = j.quaternion.clone().multiply(was[n].clone().invert()), s = q.w < 0 ? -1 : 1;
      const now = V3(q.x, q.y, q.z).multiplyScalar(2 * s * 180 / Math.PI);                // degrees this frame, as a vector
      if (i > 1 && now.length() > 4 && turned[n].length() > 4 && now.angleTo(turned[n]) > 2.6) twitch++;
      turned[n] = now;
      was[n].copy(j.quaternion);
    });
  }
  return {down: down / (down + along), lift: lift / (seconds * 60), twitch: twitch / seconds, miss, peak, steep, back};
}

function effectsLeft() {
  let count = 0;
  scene.traverseVisible(o => { if (o.isMesh && o.geometry.attributes.position.count === 4680 && o.geometry.drawRange.count > 0) count++; });
  return count;
}

const problems = [];
const check = (name, what, value, ok) => { if (!ok) problems.push(`${name}: ${what} ${value}`); return ok ? '' : ' !'; };
const start = () => flight.place(V3(0, 30, 0), V3(10, 0, 0));
const ahead = (dx, dy, dz) => at => V3(at.pos.x + dx, Math.max(at.pos.y + dy, 8), at.pos.z + dz);

console.log('flying        downstroke   lift   twitches/s');
let level = 0;
for (const [name, before, aim] of [['level', ahead(35, 0, 0), ahead(35, 0, 0)], ['climbing', ahead(35, 0, 0), ahead(25, 25, 0)],
  ['hovering', null, null], ['backing up', ahead(35, 0, 0), at => V3(at.pos.x - 8, at.pos.y, at.pos.z)]]) {
  start();
  run(4, before);
  if (!before) run(3, null);
  const r = run(4, aim);
  level ||= r.lift;
  const lift = r.lift / level;
  console.log(name.padEnd(14) + (r.down.toFixed(2) + check(name, 'downstroke share', r.down.toFixed(2), r.down >= LIMITS.down)).padEnd(13) +
    (lift.toFixed(2) + check(name, 'lift', lift.toFixed(2), lift >= LIMITS.lift)).padEnd(7) +
    r.twitch.toFixed(1) + check(name, 'twitches a second', r.twitch.toFixed(1), r.twitch <= LIMITS.twitch));
}

// claw and bite from all sorts of starts: they must still arrive
{
  let missed = 0, worst = 0;
  for (let t = 0; t < 40; t++) {
    start();
    run(1 + t * .11, at => V3(at.pos.x + 8, at.pos.y, at.pos.z + (t % 3 - 1) * 5));
    const a = (t % 5 - 2) * .5, yaw = flight.info.yaw + a, far = 10 + t % 24, at = flight.at.pos;
    flight.attack(t % 2 ? 'bite' : 'claw', V3(at.x + Math.sin(yaw) * far, Math.max(8, at.y + (t % 4 - 2) * 5), at.z + Math.cos(yaw) * far));
    const m = run(12, null).miss ?? 99;
    worst = Math.max(worst, m);
    if (m >= LIMITS.miss) missed++;
  }
  console.log(`\nclaw and bite from 40 starts: ${missed} missed, worst ${worst.toFixed(2)}` + check('many starts', 'missed', missed, !missed));
}

// the breath from all sorts of starts: the head must not flick sideways on the way, in the wind-up or as it fires
{
  const head = bone('head'), side = () => {          // the head's heading against the body's, read off its side-to-side axis
    const x = V3(1, 0, 0).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion())), d = Math.atan2(-x.z, x.x) - flight.info.yaw;
    return Math.atan2(Math.sin(d), Math.cos(d)) * 180 / Math.PI;
  };
  let worst = 0;
  for (let t = 0; t < 20; t++) {
    start();
    run(1 + t * .35, at => V3(at.pos.x + 8, at.pos.y, at.pos.z + (t % 3 - 1) * 5));
    const a = (t % 7 - 3) * .6, yaw = flight.info.yaw + a, far = 4 + t % 26, at = flight.at.pos;
    flight.attack('breath', V3(at.x + Math.sin(yaw) * far, Math.max(8, at.y + (t % 5 - 2) * 7), at.z + Math.cos(yaw) * far));
    let prev = null;
    for (let i = 0; i < 900; i++) {
      for (let k = 0; k < 3; k++) flight.step(1 / 180);
      flight.draw(1 / 60);
      scene.updateMatrixWorld(true);
      if (flight.state.startsWith('Lightning')) {
        const now = side();
        if (prev !== null) worst = Math.max(worst, Math.abs(Math.atan2(Math.sin((now - prev) * Math.PI / 180), Math.cos((now - prev) * Math.PI / 180))) * 180 / Math.PI);
        prev = now;
      }
    }
    run(3, null);
  }
  console.log(`\nbreath from 20 starts: head swings at most ${worst.toFixed(1)} degrees in a frame` +
    check('breath', 'head swinging sideways in a frame', worst.toFixed(1), worst <= LIMITS.snap));
}

// left and right in turn, as when A and D are tapped one after the other
{
  start();
  let view = Math.PI / 2, prev = null, head = 0, body = 0;
  for (let i = 0; i < 720; i++) {
    if (i > 120) view += (Math.floor(i / 36) % 2 ? -1 : 1) * 1.3 / 60;
    flight.point(V3(flight.at.pos.x + Math.sin(view) * 8, flight.at.pos.y, flight.at.pos.z + Math.cos(view) * 8), true);
    for (let k = 0; k < 3; k++) flight.step(1 / 180);
    flight.draw(1 / 60);
    scene.updateMatrixWorld(true);
    const d = V3(0, 0, 1).applyQuaternion(bone('head').getWorldQuaternion(new THREE.Quaternion())),
      now = [Math.atan2(d.x, d.z), flight.info.yaw], turn = k => Math.abs(Math.atan2(Math.sin(now[k] - prev[k]), Math.cos(now[k] - prev[k])));
    if (prev && i > 120) { head += turn(0); body += turn(1); }
    prev = now;
  }
  const ratio = head / body;
  console.log(`\nsteering left and right in turn: head turns ${ratio.toFixed(2)} times as much as the body` +
    check('zigzag', 'head turning against body', ratio.toFixed(2), ratio <= LIMITS.head));
}

console.log('\nattacks       miss    twitches/s   effects left   moved after   got above   steepest look   backed');
for (const kind of ['claw', 'bite', 'breath', 'burst']) {
  start();
  run(4, ahead(35, 0, 0));
  run(2, null);
  const prey = ahead(20, 0, 0)(flight.at);
  if (kind === 'burst') flight.burst(); else flight.attack(kind, prey);
  if (kind === 'claw' || kind === 'bite') { watched = prey; yaw0 = Math.atan2(prey.x - flight.at.pos.x, prey.z - flight.at.pos.z); }
  const r = run(8, null), end = flight.at.pos.clone();
  watched = null;
  run(4, null);
  const left = effectsLeft(), moved = end.distanceTo(flight.at.pos), melee = kind === 'claw' || kind === 'bite';
  console.log(kind.padEnd(14) + (melee ? (r.miss?.toFixed(2) ?? 'never') + check(kind, 'miss', r.miss?.toFixed(2), r.miss !== null && r.miss < LIMITS.miss) : '-').padEnd(8) +
    (r.twitch.toFixed(1) + check(kind, 'twitches a second', r.twitch.toFixed(1), r.twitch <= LIMITS.twitch)).padEnd(13) +
    (left + check(kind, 'effects left showing', left, !left)).toString().padEnd(15) + moved.toFixed(1).padEnd(14) +
    (melee ? (r.peak - prey.y).toFixed(1) + check(kind, 'height above the target', (r.peak - prey.y).toFixed(1), r.peak - prey.y >= LIMITS.above) : '-').padEnd(12) +
    (melee ? (r.steep.toFixed(0) + check(kind, 'degrees looking down', r.steep.toFixed(0), r.steep <= LIMITS.steep)).padEnd(16) +
      r.back.toFixed(1) + check(kind, 'backed away', r.back.toFixed(1), r.back <= LIMITS.back) : ''));
}

console.log(problems.length ? `\nFAIL\n  ${problems.join('\n  ')}` : '\nOK');
process.exitCode = problems.length ? 1 : 0;
