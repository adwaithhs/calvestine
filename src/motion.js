// The wraith's secondary motion. The resting shape is never changed: each frame the cloak is bent from it,
// by an amount that depends only on where a vertex rests, so neighbouring pieces cannot come apart.
import * as THREE from 'three';

const TOP = .45, HEM = -2.13;          // model units: nothing above the shoulders-line moves
export const BEND = .35;              // below this the cloak lies down when hugging a surface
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
  let phaseNow = 0, speed = 0;
  const bent = V();

  // vel is in the body's own space, in world units per second
  // hug: {amount, spine} lays the lower cloak along a surface (see createCrawl)
  function sway(vel, dt, hug) {
    const d = drag(goal.set(vel.x, 0, vel.z).multiplyScalar(-.085).clampLength(0, 1.25), dt);
    // falling lifts and spreads the hem; rising draws it in
    const f = lift(up.set(0, THREE.MathUtils.clamp(-vel.y * .035, -.25, .85), 0), dt).y;
    speed += (Math.min(1, Math.hypot(vel.x, vel.z) / 11) - speed) * (1 - Math.exp(-6 * dt));
    // the ripple's position is added up frame by frame: time × rate would leap whenever the rate changed
    phaseNow += dt * (3 + 7 * speed);
    for (const {o, p, rest} of pieces) {
      const a = p.array;
      for (let i = 0; i < a.length; i += 3) {
        const x = rest[i], y = rest[i + 1], z = rest[i + 2];
        const w = y >= TOP ? 0 : Math.min(1, (TOP - y) / (TOP - HEM)) ** 1.5;
        const ripple = w * (.035 + .17 * speed), phase = phaseNow - w * 4;
        const wave = Math.sin(phase + Math.abs(x) * 1.9), side = Math.sin(phase * .8 + x * 1.3);
        const spread = 1 + w * Math.max(-.2, f) * .5;
        a[i] = x * spread + d.x * w + side * ripple * .5;
        a[i + 1] = y + w * Math.max(0, f) * .9 + w * d.length() * .22;
        a[i + 2] = z * spread + d.z * w + wave * ripple;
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
  sway.reset = () => { drag.reset(); lift.reset(); speed = 0; phaseNow = 0; };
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

// Hugging a surface. The upper body stays upright and sinks towards it; the rest of the cloak turns down and trails
// along it. A short chain of points follows behind, held to whatever is underneath, so that the cloak goes round
// corners after the body does, and swings round when you turn back.
const LINKS = 9, LINK = .25;          // world units
const CURVE = .45, STRETCH = 1.6;     // radius of the turn and how much the trailing part draws out, in model units
export const HOVER = .3;              // the clear space kept between the surface and the cloak, in world units

export function createCrawl(cloak, floor) {
  const chain = Array.from({length: LINKS}, () => ({p: V(), n: V()}));
  const local = chain.map(() => ({p: V(), n: V()}));
  const step = V(), c = V(), n = V(), t = V(), front = V(), side = V(), inverse = new THREE.Quaternion(), scale = V();
  const arc = CURVE * Math.PI / 2;
  let amount = 0, fresh = true, unit = 1, phase = 0;
  const ref = V(), axis = V();

  // how far to lower the body so that the turn ends on the surface
  const dip = BEND - CURVE - floor;

  // where a vertex resting at (x, y, z) goes, in the cloak's own space
  function spine(x, y, z, out) {
    const s = BEND - y, wide = 1 + Math.min(1, s / 2.2) * .7, ground = .07 - Math.min(0, z) * .16;
    let lie;
    if (s < arc) {
      const a = s / CURVE;
      lie = Math.sin(a);
      c.set(0, BEND - CURVE * Math.sin(a), -CURVE * (1 - Math.cos(a)));
      front.set(0, -Math.sin(a), Math.cos(a));
      side.set(1, 0, 0);
    } else {
      // along the chain, this far behind the point under the body
      let d = (CURVE + (s - arc) * STRETCH) * unit, i = 1;
      while (i < LINKS - 1 && d > LINK) { d -= LINK; i++; }
      const from = local[i - 1], to = local[i], u = d / LINK;
      c.lerpVectors(from.p, to.p, u);
      n.lerpVectors(from.n, to.n, u).normalize();
      t.subVectors(to.p, from.p).normalize();
      front.copy(n).negate();
      side.crossVectors(front, t).normalize();
      lie = 1;
    }
    // towards the hem it lifts off and ripples, a little as it does when falling
    const tail = Math.min(1, Math.max(0, (s - arc) / 2));
    c.addScaledVector(front, -tail * tail * (.2 + .13 * Math.sin(phase - s * 3.2 + Math.abs(x) * 1.6)));
    // flatten front to back, and keep it just above the surface
    out.copy(c).addScaledVector(side, x * (1 + (wide - 1) * lie)).addScaledVector(front, z * (1 - lie) - ground * lie);
  }

  // foot: the point under the body. under(point, like) finds the surface there. heading: the way you face.
  function update(dt, {on, foot, up, heading, under, still}) {
    amount += ((on || 0) - amount) * (1 - Math.exp(-7 * dt));
    phase += dt * 6;
    if (!on) {
      // letting go: the trail comes along with the body while it fades, so it is not left behind on the surface
      if (foot) { step.subVectors(foot, chain[0].p); for (const link of chain) link.p.add(step); }
      if (amount < .02) fresh = true;
      return;
    }
    // a still pose has no history: the trail is laid out from scratch, and gone over until it settles
    if (still) { amount = on; fresh = true; phase = 0; }
    for (let pass = still ? 5 : 1; pass > 0; pass--) { lay(foot, up, heading, under); fresh = false; }
  }

  function lay(foot, up, heading, under) {
    chain[0].p.copy(foot); chain[0].n.copy(up);
    for (let i = 1; i < LINKS; i++) {
      const link = chain[i], before = chain[i - 1];
      if (fresh) { link.p.copy(before.p).addScaledVector(heading, -LINK); link.n.copy(before.n); }
      step.subVectors(link.p, before.p);
      if (step.lengthSq() < 1e-6) step.copy(heading).negate();
      // cloth does not fold back on itself: each link bends only so far from the one before, so that after a
      // turn the trail swings round gradually
      step.normalize();
      if (i === 1) ref.copy(heading).negate(); else ref.subVectors(before.p, chain[i - 2].p).normalize();
      const bend = ref.angleTo(step), most = i === 1 ? .25 : .27;
      if (bend > most) {
        axis.crossVectors(ref, step);
        if (axis.lengthSq() < 1e-6) axis.copy(before.n);
        step.copy(ref).applyAxisAngle(axis.normalize(), most);
      }
      link.p.copy(before.p).addScaledVector(step, LINK);
      const s = under(link.p);
      if (s) { link.p.copy(s.at); link.n.copy(s.n); } else link.n.copy(before.n);
    }
  }

  // the chain as the cloak sees it; call once the body is placed for this frame
  function place() {
    cloak.updateWorldMatrix(true, false);
    cloak.getWorldQuaternion(inverse).invert();
    unit = cloak.getWorldScale(scale).x;
    chain.forEach((link, i) => {
      cloak.worldToLocal(local[i].p.copy(link.p).addScaledVector(link.n, HOVER));
      local[i].n.copy(link.n).applyQuaternion(inverse);
    });
  }
  const reset = () => { amount = 0; fresh = true; };
  return {update, reset, place, spine, dip, get amount() { return amount; }};
}
