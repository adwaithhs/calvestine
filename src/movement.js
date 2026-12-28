// How the player moves: walking over any face of a block (floor, wall, ceiling), surging, gliding. No drawing or
// input devices here, so the game, the obstacle course and the tests all behave the same.
//
// The world is a list of colliders: boxes (userData.half) and the dragon's convex solids (userData.convex).
// Boxes can be walked on from any side. The dragon can still only be stood on from above, or clung to.
import * as THREE from 'three';
import {pushOut} from './dragon.js';

export const R = .75, G = 28;                     // player radius, gravity
const RUN = 11, CLIMB = 7.5, CORNER = 5.5;       // climbing and rounding corners are slower, so they can be followed
const EDGE = 1.2;                                 // how round an outer edge is to walk over
const NUDGE = 5;                                  // how fast you are eased off a corner you are not crossing
const JUMP = 12, SURGE = 22, FALL_MAX = 28;
const GLIDE = {sink: 4, speed: 14, turn: 3};
const LIE = 1.8;                                  // a face shorter than this, along the way you go, is no place to lie on
export const FILLET = 2.2;                        // inner corners are walked as if a quarter circle of this radius joined them

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const worldQ = m => m.getWorldQuaternion(new THREE.Quaternion());
const isBox = m => !!m && !m.userData.convex;
const turn = (from, to) => new THREE.Quaternion().setFromUnitVectors(from, to);
const flat = v => V(v.x, 0, v.z);
const kindOf = n => n.y > .97 ? 'floor' : n.y > .5 ? 'slope' : n.y > -.5 ? 'wall' : 'ceiling';
const angle = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// on(event) reports what happened, for effects and for the course checklist
export function createMovement(colliders, {on = () => {}} = {}) {
  const S = {P: V(), vel: V(), up: V(0, 1, 0), face: V(0, 0, 1), yaw: 0, pitch: .15, ground: null, groundLocal: V(),
    cling: null, hang: 0, gliding: false, surge: 0, spent: false, turning: 0,
    last: V(0, 0, 1),        // the way you last moved
    ahead: V(0, 0, 1)};       // which way the forward key leads: carried with you over corners
  let latch = null, basisUp = V(0, 1, 0), align = null, settled = null, turned = 'inner';
  let push = null, dropped = null;      // a surge building up; the edge you have just walked off

  function reset(at, yaw = 0) {
    S.P.copy(at); S.yaw = yaw; S.pitch = .15; S.vel.set(0, 0, 0); S.face.set(Math.sin(yaw), 0, Math.cos(yaw));
    S.ahead.copy(S.face); S.last.copy(S.face); S.turning = 0;
    leave(); S.cling = null; S.hang = 0; S.gliding = false; S.surge = 0; S.spent = false;
    latch = align = push = dropped = null;
  }
  function leave() { S.ground = null; settled = null; S.up.copy(UP); basisUp.copy(UP); }

  // closest point of a box, and the way out of it from there
  function contact(m, point) {
    const h = m.userData.half;
    if (point.distanceTo(m.localToWorld(m.userData.center.clone())) > h.length() + R + .5) return;
    // a box with rounded edges: a smaller box, grown by the rounding
    const round = Math.min(EDGE, h.x, h.y, h.z), core = h.clone().subScalar(round);
    const l = m.worldToLocal(point.clone()), c = l.clone().clamp(core.clone().negate(), core);
    const n = l.clone().sub(c);
    let d = n.length();
    if (d > 1e-5) n.divideScalar(d);
    else {
      let best = 1e9, axis = 'y';
      for (const a of ['x', 'y', 'z']) { const g = core[a] - Math.abs(l[a]); if (g < best) { best = g; axis = a; } }
      n.set(0, 0, 0)[axis] = Math.sign(l[axis]) || 1; c[axis] = n[axis] * core[axis]; d = -best;
    }
    c.addScaledVector(n, round); d -= round;
    return {d, n: n.applyQuaternion(worldQ(m)), at: m.localToWorld(c)};
  }

  // All the boxes as one surface: how far a point is from it, and which way is out. Where two faces meet at an
  // angle inwards, the surface runs round a quarter circle instead, so a sharp corner is walked like a curved ramp.
  // Everything that touches blocks uses this: walking, falling, arriving from a blink, and the cloak.
  const pos = [0, 0, 0], neg = [0, 0, 0];
  function field(point) {
    let nearest = null, only = 0;
    pos.fill(0); neg.fill(0);
    for (const m of colliders) {
      if (!isBox(m)) continue;
      const c = contact(m, point);
      if (!c) continue;
      if (!nearest || c.d < nearest.d) nearest = {d: c.d, n: c.n, mesh: m};
      const u = FILLET - c.d;
      if (u <= 0) continue;
      only++;
      // the strongest pull along each axis, so that boxes side by side count once and do not make a bump
      for (let k = 0; k < 3; k++) {
        const v = u * c.n.getComponent(k);
        if (v > pos[k]) pos[k] = v; else if (-v > neg[k]) neg[k] = -v;
      }
    }
    if (!nearest) return;
    if (only < 2) return {d: nearest.d, n: nearest.n.clone(), mesh: nearest.mesh, inner: false};
    const len = Math.hypot(...pos.map((p, k) => Math.max(p, neg[k])));
    const n = V(pos[0] - neg[0], pos[1] - neg[1], pos[2] - neg[2]);
    return {d: FILLET - len, n: n.lengthSq() > 1e-8 ? n.normalize() : nearest.n.clone(), mesh: nearest.mesh, inner: true};
  }
  // move a point out until it is a player's radius clear of the surface; returns what it was up against
  function clear(point) {
    let hit;
    for (let pass = 0; pass < 4; pass++) {
      const f = field(point);
      if (!f || f.d >= R - 1e-4) break;
      point.addScaledVector(f.n, R - f.d);
      hit ||= f;
    }
    return hit;
  }

  // tip everything that belongs to the body over, from one surface onto the next
  function tip(n) {
    const q = turn(S.up, n);
    if (S.up.dot(n) < .9999) S.turning = .15;
    S.vel.applyQuaternion(q); S.face.applyQuaternion(q); S.ahead.applyQuaternion(q); S.last.applyQuaternion(q); S.up.copy(n);
  }

  /* ---- steering ---- */
  // forward and right on the current surface, as seen by the player: on a wall, forward is up
  function basis() {
    const right = () => V(Math.sin(S.yaw), 0, Math.cos(S.yaw)).cross(UP);
    if (!S.ground) { const f = V(Math.sin(S.yaw), 0, Math.cos(S.yaw)); return {f, r: right()}; }
    // on the flat, forward is where you are looking (but not while the view is still coming round for you)
    if (S.up.y > .5 && !latch && !align) S.ahead.set(Math.sin(S.yaw), 0, Math.cos(S.yaw)).projectOnPlane(S.up).normalize();
    // on a wall, left and right are the screen's, and forward carries on up or down, whichever you were doing
    if (Math.abs(S.up.y) <= .5) {
      const f = V(0, S.ahead.y < -.2 ? -1 : 1, 0).projectOnPlane(S.up).normalize();
      return {f, r: UP.clone().cross(S.up).normalize()};
    }
    const f = S.ahead.clone().projectOnPlane(S.up).normalize();
    const r = S.up.y > .5 && !latch && !align ? right().projectOnPlane(S.up).normalize() : f.clone().cross(S.up).normalize();
    return {f, r};
  }
  // the direction being asked for, with length up to 1. Just after turning onto a new surface, keep going the way
  // you were going until the keys or the view change.
  function steer(input) {
    const mag = Math.min(1, Math.hypot(input.x, input.y));
    if (latch && (mag < .1 || Math.hypot(input.x - latch.x, input.y - latch.y) > .35)) latch = null;
    if (latch) return S.face.clone().multiplyScalar(mag);
    basisUp.copy(S.up);
    const {f, r} = basis();
    const d = f.multiplyScalar(input.y).addScaledVector(r, input.x);
    return mag < .01 ? d.set(0, 0, 0) : d.setLength(mag);
  }
  const hold = input => { latch = {x: input.x, y: input.y}; };
  // the player moved the view. On the flat that steers you; on a wall forward is not set by the view, so a held
  // key carries on the way you were going
  function look() { align = null; if (!(S.ground && Math.abs(S.up.y) < .5)) latch = null; }

  /* ---- getting onto and off surfaces ---- */
  // the face you are properly on has changed (not just rounding an edge): report it and help the camera
  function settle(mesh, n) {
    const local = n.clone().applyQuaternion(worldQ(mesh).invert());
    if (Math.max(Math.abs(local.x), Math.abs(local.y), Math.abs(local.z)) < .999) return;
    const kind = kindOf(n), was = settled;
    if (was && was.n.dot(n) > .9) { settled = {kind, n: n.clone()}; return; }
    settled = {kind, n: n.clone()};
    if (kind === 'ceiling') on('ceiling');
    if (was) {
      const walked = was.kind === 'floor' || was.kind === 'slope', onFeet = kind === 'floor' || kind === 'slope';
      if (walked && kind === 'wall') on(turned === 'inner' ? 'climb' : 'roofToWall');
      if (was.kind === 'wall' && onFeet && turned === 'outer') on('wallToRoof');
      if (was.kind === 'wall' && kind === 'wall') on('adjacentWall');
    }
    const facing = Math.atan2(S.face.x, S.face.z), away = Math.abs(angle(S.yaw, facing)) > 1.6;
    if (kind === 'wall') align = {yaw: Math.atan2(-n.x, -n.z), pitch: S.face.y < -.5 ? .6 : -.1, over: S.face.y < -.5, t: 2.2};
    else if (kind === 'ceiling') align = {yaw: flat(S.face).lengthSq() > .1 ? facing : S.yaw, pitch: -.45, t: 2.2};
    else if (was?.kind === 'wall' || was?.kind === 'ceiling') align = {yaw: away ? facing : S.yaw, pitch: .15, t: 2.2};
  }

  // arrive on a box from the air: keep heading the way you were flying, bent onto the surface
  function attach(mesh, n, input = {x: 0, y: 0}) {
    const flight = flat(S.vel), speed = Math.min(GLIDE.speed, flight.length());
    const ahead = flight.lengthSq() > .5 ? flight.normalize() : V(Math.sin(S.yaw), 0, Math.cos(S.yaw));
    if (n.y > -.9) ahead.applyQuaternion(turn(UP, n));
    S.ground = mesh; S.up.copy(n); S.face.copy(ahead).projectOnPlane(n).normalize(); S.ahead.copy(S.face); S.last.copy(S.face);
    S.vel.copy(S.face).multiplyScalar(speed);
    S.cling = null; S.hang = 0; S.gliding = false; S.surge = 0; S.spent = false; push = dropped = null;
    settled = null; turned = 'inner';
    if (n.y < .9) hold(input);
    basisUp.copy(n);
    settle(mesh, n);
  }

  // one button: leap, with a burst the way you steer. Once from a surface, once more in the air.
  function jump(input = {x: 0, y: 0}) {
    const dir = flat(steer(input));
    push = null;
    if (S.cling) { S.cling = null; S.vel.set(0, JUMP, 0).addScaledVector(dir, SURGE); }
    else if (S.ground || S.hang > 0) {
      const n = S.ground ? S.up.clone() : UP.clone();
      if (n.y > .5) { S.vel.setY(JUMP); push = dir.lengthSq() > .01 ? {dir, t: .14} : null; }
      else if (n.y > -.5) {                        // off a wall: away from it and up
        S.vel.copy(n).multiplyScalar(10).addScaledVector(dir, SURGE * .4); S.vel.y += JUMP;
      } else S.vel.copy(n).multiplyScalar(6).addScaledVector(dir, SURGE);
      on('jump');
    } else {
      if (S.spent) return;
      S.spent = true;
      if (dir.lengthSq() > .01) { push = {dir, t: .14}; S.vel.y = Math.max(S.vel.y, 7); }
      else S.vel.y = JUMP;
      on('surge');
    }
    leave(); latch = align = null; S.hang = 0; S.surge = .4; S.gliding = false;
    if (flat(S.vel).lengthSq() > 1) S.face.copy(flat(S.vel).normalize());
  }

  /* ---- moving ---- */
  // call carry() first, then move(). input: x (right) and y (forward) from -1 to 1, and whether jump is held
  function carry(dt) {
    if (S.cling) S.P.copy(S.cling.mesh.localToWorld(S.cling.local.clone()));
    else if (S.ground && !isBox(S.ground)) S.P.add(S.ground.localToWorld(S.groundLocal.clone()).sub(S.P));
  }

  // about to go over an edge: is the face beyond it too short to lie on? A top you can stand on never is.
  function tooNarrow(m) {
    const inverse = worldQ(m).invert(), up = S.up.clone().applyQuaternion(inverse), going = S.vel.clone().applyQuaternion(inverse);
    const axes = ['x', 'y', 'z'], old = axes.reduce((a, b) => Math.abs(up[b]) > Math.abs(up[a]) ? b : a);
    if (Math.abs(up[old]) < .999) return false;                    // already on the way round
    const out = axes.filter(a => a !== old).reduce((a, b) => Math.abs(going[b]) > Math.abs(going[a]) ? b : a);
    const face = V(); face[out] = Math.sign(going[out]);
    if (face.applyQuaternion(worldQ(m)).y > .95) return false;
    return m.userData.half[old] * 2 < LIE;                         // beyond the edge you would travel along the old normal
  }

  // A corner is for crossing, not for staying on: unless you are heading across it, you are eased off it, on
  // the way you were going, or back if you had barely started. (Half over a corner the cloak has nothing sensible to lie on.)
  function leaveCorner(dt) {
    const f = field(S.P);
    if (!f) return;
    const q = worldQ(f.mesh), l = S.up.clone().applyQuaternion(q.clone().invert());
    const axis = Math.abs(l.x) > Math.abs(l.y) ? (Math.abs(l.x) > Math.abs(l.z) ? 'x' : 'z') : (Math.abs(l.y) > Math.abs(l.z) ? 'y' : 'z');
    const face = V(); face[axis] = Math.sign(l[axis]); face.applyQuaternion(q);
    if (f.inner && S.up.y > .5) face.copy(UP);                        // only brushing the foot of a wall: stay down
    const off = S.up.angleTo(face);
    if (off < .06) return;
    const across = face.clone().projectOnPlane(S.up).normalize().multiplyScalar(f.inner ? -1 : 1);
    const speed = S.vel.length();
    if (speed > 1) { S.last.copy(S.vel).divideScalar(speed); if (Math.abs(S.last.dot(across)) > .5) return; }
    else if (off > (f.inner ? .6 : .25) && S.last.dot(across) < -.5) across.negate();   // well into it: finish
    S.P.addScaledVector(across, Math.min(NUDGE * dt, off * R));
    S.turning = .15;
  }

  // walking on a box, whichever way up
  function walk(dt, input) {
    S.turning = Math.max(0, S.turning - dt);
    const top = S.turning > 0 ? CORNER : S.up.y > .7 ? RUN : CLIMB;
    const want = steer(input).multiplyScalar(top);
    S.vel.lerp(want, 1 - Math.exp(-(S.vel.length() > top + .5 ? 7 : 14) * dt));
    if (S.vel.lengthSq() > 1) S.face.copy(S.vel).normalize();
    leaveCorner(dt);
    const steps = Math.max(1, Math.ceil(S.vel.length() * dt / .12));
    for (let i = 0; i < steps; i++) {
      S.P.addScaledVector(S.vel, dt / steps);
      // stay on the surface, going round whatever corners it has
      for (let pass = 0; pass < 3; pass++) {
        const f = field(S.P);
        if (!f || f.d > R + .35 || f.n.dot(S.up) < .3) { leave(); latch = null; return; }
        if (f.n.dot(S.up) < .99999) {
          const inward = f.n.dot(S.vel) < 0;
          if (!inward && f.n.dot(S.up) < .999 && tooNarrow(f.mesh)) { dropped = {mesh: f.mesh, t: .3}; leave(); latch = null; return; }
          turned = inward ? 'inner' : 'outer'; tip(f.n);
        }
        S.P.addScaledVector(f.n, THREE.MathUtils.clamp(R - f.d, -.15, .15));
        S.ground = f.mesh;
      }
    }
    const ontoWall = Math.abs(S.up.y) < .5 && Math.abs(basisUp.y) >= .5;
    if (!latch && Math.hypot(input.x, input.y) > .1 && (ontoWall || S.up.angleTo(basisUp) > .5)) hold(input);
    settle(S.ground, S.up);
    if (settled?.kind === 'slope' && S.vel.lengthSq() > 4) on('slope');
    S.spent = false;
  }

  // in the air, or riding the dragon
  function fly(dt, input) {
    const riding = !!S.ground, dir = flat(steer(input));
    S.gliding = !riding && S.hang <= 0 && input.jump && (S.gliding || S.vel.y < 0);
    if (S.gliding) {
      // you keep going the way you steer, or face, and sink slowly
      const want = dir.lengthSq() > .01 ? dir : flat(S.face).normalize(), going = flat(S.vel), speed = going.length();
      // turn towards where you steer, and settle to the gliding speed gently
      going.lerp(want.clone().multiplyScalar(Math.max(speed, .1)), 1 - Math.exp(-GLIDE.turn * dt));
      going.setLength(speed + (GLIDE.speed - speed) * (1 - Math.exp(-1.5 * dt)));
      S.vel.x = going.x; S.vel.z = going.z;
      S.vel.y += (Math.max(S.vel.y - G * dt, -GLIDE.sink) - S.vel.y) * (1 - Math.exp(-6 * dt));
      on('glide');
    } else {
      // a surge keeps its speed for a moment, and only slowly gives it up
      const rate = riding ? 14 : S.surge > 0 ? .5 : flat(S.vel).length() > RUN + 1 ? 2 : 7, a = 1 - Math.exp(-rate * dt);
      S.vel.x += (dir.x * RUN - S.vel.x) * a; S.vel.z += (dir.z * RUN - S.vel.z) * a;
      if (S.hang > 0) { S.hang -= dt; S.vel.y = 0; } else S.vel.y = Math.max(S.vel.y - G * dt, -FALL_MAX);
    }
    if (push) {
      const a = 1 - Math.exp(-22 * dt);
      S.vel.x += (push.dir.x * SURGE - S.vel.x) * a; S.vel.z += (push.dir.z * SURGE - S.vel.z) * a;
      if ((push.t -= dt) <= 0) push = null;
    }
    if (flat(S.vel).lengthSq() > 2) S.face.copy(flat(S.vel).normalize());

    if (dropped && (dropped.t -= dt) <= 0) dropped = null;
    const sticky = S.gliding || S.surge > 0 || input.jump;
    const steps = Math.max(1, Math.ceil(S.vel.length() * dt / .35));
    let ride = null;
    for (let i = 0; i < steps; i++) {
      S.P.addScaledVector(S.vel, dt / steps);
      const c = clear(S.P);
      if (c) {
        const into = S.vel.dot(c.n);
        if (dropped?.mesh === c.mesh) { if (into < 0) S.vel.addScaledVector(c.n, -into); }          // slide off it
        // the ground always catches you; other faces do if you are surging or gliding into them
        // and, once you have stopped rising, so does one you are steering into, just as walking into it would
        else if (into <= .5 && (c.n.y > .5 || sticky && into < -1 || S.vel.y <= .5 && dir.dot(c.n) < -.3)) {
          if (S.gliding && c.n.y < .5) on('glideToWall');
          attach(c.mesh, c.n, input); return;
        } else if (into < 0) S.vel.addScaledVector(c.n, -into);
      }
      for (const m of colliders) {
        if (isBox(m)) continue;
        const n = hitDragon(m); if (!n) continue;
        if (n.y > .6) ride = m;
        else if (S.gliding) { S.cling = {mesh: m, local: m.worldToLocal(S.P.clone())}; S.vel.set(0, 0, 0); S.spent = false; return; }
      }
    }
    S.ground = ride;
    if (ride) { S.groundLocal.copy(ride.worldToLocal(S.P.clone())); S.spent = false; S.gliding = false; }
  }

  function hitDragon(m) {
    const h = m.userData.half;
    if (S.P.distanceTo(m.localToWorld(m.userData.center.clone())) > h.length() + R) return;
    const l = m.worldToLocal(S.P.clone()), n = pushOut(m, l, R);
    if (!n) return;
    n.applyQuaternion(worldQ(m));
    const out = m.localToWorld(l);
    if (n.y > .6) { S.P.y += out.distanceTo(S.P) / n.y; S.vel.y = Math.max(S.vel.y, 0); }
    else { S.P.copy(out); const into = S.vel.dot(n); if (into < 0) S.vel.addScaledVector(n, -into); }
    return n;
  }

  // push out of everything, for a place you were put rather than moved to
  function collide() {
    for (const m of colliders) if (!isBox(m)) hitDragon(m);
    clear(S.P);
  }

  function move(dt, input) {
    S.surge = Math.max(0, S.surge - dt);
    if (align) {
      const a = 1 - Math.exp(-3.2 * dt), round = Math.abs(angle(S.yaw, align.yaw));
      // turning right round, look down from above meanwhile, so the camera does not swing through the block
      const most = m => v => Math.max(-m * dt, Math.min(m * dt, v));    // never faster than this, in radians a second
      S.yaw += most(2.6)(angle(S.yaw, align.yaw) * a); S.pitch += most(1.8)(((align.over && round > 1 ? 1.25 : align.pitch) - S.pitch) * a);
      if ((align.t -= dt) <= 0) align = null;
    }
    if (S.cling) { S.vel.set(0, 0, 0); S.spent = false; }
    else if (isBox(S.ground)) walk(dt, input);
    else fly(dt, input);
    S.P.x = THREE.MathUtils.clamp(S.P.x, -150, 150); S.P.z = THREE.MathUtils.clamp(S.P.z, -150, 150);
  }

  // after a blink: in the air, or on whatever was targeted
  function land(a) {
    S.vel.set(0, 0, 0); leave(); latch = null; S.cling = null; S.hang = 0; S.gliding = false; S.surge = 0; S.spent = false;
    S.face.set(Math.sin(S.yaw), 0, Math.cos(S.yaw));
    if (a.type === 'RIDE') { S.ground = a.mesh; S.groundLocal.copy(a.local); }
    else if (a.type === 'CLING' && !isBox(a.mesh)) S.cling = {mesh: a.mesh, local: a.local.clone()};
    else if (a.type === 'AIR') S.hang = 1;
    else {
      const face = contact(a.mesh, S.P);
      S.P.copy(face.at).addScaledVector(face.n, R);       // on the face aimed at, then out to the curve if near a corner
      const c = clear(S.P) || {n: face.n, mesh: a.mesh};
      attach(c.mesh, c.n);
      if (c.n.y < .5) align = {yaw: flat(c.n).lengthSq() > .1 ? Math.atan2(-c.n.x, -c.n.z) : S.yaw, pitch: c.n.y < -.5 ? -.45 : -.1, t: .5};
    }
  }

  // the surface under a point, curved corners and all: the cloak follows this
  function surface(point) {
    const at = point.clone();
    let f;
    for (let pass = 0; pass < 4; pass++) {
      f = field(at);
      if (!f || Math.abs(f.d) > 2) return null;
      at.addScaledVector(f.n, -f.d);
    }
    return {at, n: f.n};
  }

  return {S, reset, carry, move, jump, look, collide, clear, land, surface};
}
