// The wraith's secondary motion. The resting shape is never changed: each frame the cloak is bent from it,
// by an amount that depends only on where a vertex rests, so neighbouring pieces cannot come apart.
import * as THREE from 'three';
import {BEND} from './cloak-trail.js';

const TOP = .45, HEM = -2.13;          // model units: nothing above the shoulders-line moves
const V = () => new THREE.Vector3();

// a damped spring following a target vector: overshoots a little, then settles
function spring(k, damping) {
  const x = V(), v = V(), a = V();
  const step = (goal, dt) => {
    for (let n = Math.ceil(dt / .008); n > 0; n--) {
      const h = dt / Math.ceil(dt / .008);
      v.addScaledVector(a.subVectors(goal, x).multiplyScalar(k).addScaledVector(v, -damping), h);
      x.addScaledVector(v, h);
    }
    return x;
  };
  step.reset = () => { x.set(0, 0, 0); v.set(0, 0, 0); };
  return step;
}

export function createCloth(body) {
  const pieces = [];
  body.traverse(o => {
    if (!o.isMesh || o.position.lengthSq() > 0) return;     // separately placed pieces (the eyes) ride along
    const p = o.geometry.attributes.position;
    pieces.push({o, p, rest: p.array.slice()});
    o.frustumCulled = false;
  });
  const drag = spring(40, 11), lift = spring(40, 11), goal = V(), up = V();   // well damped: no bouncing between poses
  let phaseNow = 0, speed = 0, glide = 0, time = 0;
  const bent = V();

  // vel is in the body's own space, in world units per second
  // hug: {amount, spine} lays the lower cloak along a surface (see cloak-trail.js). gliding: spread out like wings.
  function sway(vel, dt, hug, gliding = false) {
    const d = drag(goal.set(vel.x, 0, vel.z).multiplyScalar(-.07).clampLength(0, .85), dt);
    // falling lifts and spreads the hem; rising draws it in
    const f = lift(up.set(0, THREE.MathUtils.clamp(-vel.y * .025, -.2, .5), 0), dt).y;
    speed += (Math.min(1, Math.hypot(vel.x, vel.z) / 11) - speed) * (1 - Math.exp(-6 * dt));
    // the ripple's position is added up frame by frame: time × rate would leap whenever the rate changed
    phaseNow += dt * (3 + 7 * speed); time += dt;
    // opens gradually, and folds away a little quicker
    glide += ((gliding ? 1 : 0) - glide) * (1 - Math.exp(-(gliding ? 3 : 6) * dt));
    const open = glide * glide * (3 - 2 * glide);
    // on its own the lower body flows: it snakes from side to side as you move, and breathes when you stand
    const loose = 1 - (hug?.amount || 0), stream = speed * (1 - open) * loose;
    for (const {o, p, rest} of pieces) {
      const a = p.array;
      for (let i = 0; i < a.length; i += 3) {
        const x = rest[i], y = rest[i + 1], z = rest[i + 2];
        const w = y >= TOP ? 0 : Math.min(1, (TOP - y) / (TOP - HEM)) ** 1.5;
        const ripple = w * (.035 + .17 * speed), phase = phaseNow - w * 4;
        const wave = Math.sin(phase + Math.abs(x) * 1.9), side = Math.sin(phase * .8 + x * 1.3);
        // how far down the cloak this is, evenly
        const q = y >= TOP ? 0 : Math.min(1, (TOP - y) / (TOP - HEM));
        const snake = Math.sin(phaseNow * .6 - q * 4.5) * q * q * .24 * stream;
        const breath = Math.sin(time * 1.7 - q * 3) * q * .05 * (1 - speed) * (1 - open) * loose;
        const flutter = Math.sin(phaseNow * 1.7 + Math.abs(x) * 2.5) * q * Math.min(1, Math.abs(x)) * .09 * open;
        const spread = 1 + w * Math.max(-.2, f) * .35 * (1 - open) + breath;
        // gliding: wider, and flatter front to back, so it opens without swelling
        const wide = 1 + .5 * open * q, flat = 1 - .4 * open * q;
        a[i] = x * spread * wide + d.x * w + side * ripple * .5 + snake;
        a[i + 1] = y + w * Math.max(0, f) * .7 + w * d.length() * .15 + flutter;
        a[i + 2] = z * spread * flat + d.z * w + wave * (ripple + .1 * q * stream);
        if (hug?.amount > .001 && y < BEND) {
          hug.spine(x, y, z, bent);
          a[i] += (bent.x + side * ripple * .25 - a[i]) * hug.amount;
          a[i + 1] += (bent.y - a[i + 1]) * hug.amount;
          a[i + 2] += (bent.z - a[i + 2]) * hug.amount;
        }
      }
      p.needsUpdate = true;
      o.geometry.computeVertexNormals();
    }
  }
  sway.reset = () => { drag.reset(); lift.reset(); speed = 0; phaseNow = 0; glide = 0; time = 0; };
  return sway;
}

// the daggers trail behind the body and catch up
export function createLag() {
  const s = spring(40, 7.5), goal = V();
  const lag = (vel, dt) => s(goal.copy(vel).multiplyScalar(-.075).clampLength(0, 1.1), dt);
  lag.reset = s.reset;
  return lag;
}

// Blinking: the wraith breaks into shards where it leaves, and gathers from shards where it arrives.
export function createShards(scene) {
  const geo = new THREE.TetrahedronGeometry(.16);
  const colours = [0x8e1c24, 0x8e1c24, 0x3a0a12, 0xb89a58, 0x07050a];
  const list = Array.from({length: 70}, (_, i) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({color: colours[i % colours.length]}));
    m.visible = false; scene.add(m);
    return {m, from: V(), to: V(), t: 1, inward: false};
  });
  let next = 0;
  function burst(at, inward) {
    for (let i = 0; i < 35; i++) {
      const s = list[next++ % list.length];
      const h = Math.random() * 1.9 - .65, a = Math.random() * 6.283, r = .15 + (.9 - h) * .35;
      const near = V().set(Math.cos(a) * r, h, Math.sin(a) * r).add(at);
      const far = near.clone().add(V().set(Math.cos(a) * 1.4, Math.random() * 1.4 - .3, Math.sin(a) * 1.4));
      s.from.copy(inward ? far : near); s.to.copy(inward ? near : far);
      s.t = -Math.random() * .12; s.inward = inward;
    }
  }
  function update(dt) {
    for (const s of list) {
      s.t += dt / .42;
      s.m.visible = s.t > 0 && s.t < 1;
      if (!s.m.visible) continue;
      s.m.position.lerpVectors(s.from, s.to, s.inward ? s.t * s.t : 1 - (1 - s.t) ** 2);
      s.m.scale.setScalar(s.inward ? .4 + s.t : 1.4 - s.t);
      s.m.rotation.set(s.t * 7, s.t * 5, 0);
    }
  }
  return {burst, update};
}
