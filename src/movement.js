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
    // The view: yaw and pitch are only ever changed by the player, and are measured in this frame, which tips with
    // the surface you are on and does nothing else. The camera and the movement keys both read it.
    frame: new THREE.Quaternion()};
  let settled = null, turned = 'inner';
  let push = null, dropped = null;      // a surge building up; the edge you have just walked off

  function reset(at, yaw = 0) {
    S.P.copy(at); setHeading(yaw); S.pitch = .15; S.vel.set(0, 0, 0); S.face.set(Math.sin(yaw), 0, Math.cos(yaw));
    S.last.copy(S.face); S.turning = 0;
    leave(); S.cling = null; S.hang = 0; S.gliding = false; S.surge = 0; S.spent = false;
    push = dropped = null;
  }
  function leave() { S.ground = null; settled = null; S.up.copy(UP); }

  /* ---- the view's frame ---- */
  const ahead = () => V(Math.sin(S.yaw), 0, Math.cos(S.yaw));       // within the frame
  // tip the frame, by the shortest way, to stand on what you stand on; in the air, back to level
  function orient() {
    const now = V(0, 1, 0).applyQuaternion(S.frame), to = isBox(S.ground) ? S.up : UP;
    const q = now.dot(to) < -.999
      ? new THREE.Quaternion().setFromAxisAngle(ahead().applyQuaternion(S.frame), Math.PI)   // right over: roll, keeping forward
      : turn(now, to);
    S.frame.premultiply(q).normalize();
  }
  // which way the view faces, as a compass heading; looking up or down a wall, that is towards or away from it
  function heading() {
    const f = ahead().applyQuaternion(S.frame);
    if (Math.abs(f.y) > .7) f.copy(V(0, 1, 0).applyQuaternion(S.frame)).multiplyScalar(-Math.sign(f.y));
    return Math.atan2(f.x, f.z);
  }
  function setHeading(a) { S.frame.identity(); S.yaw = a; }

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
    S.vel.applyQuaternion(q); S.face.applyQuaternion(q); S.last.applyQuaternion(q); S.up.copy(n);
  }

  /* ---- steering ---- */
  // the direction being asked for, with length up to 1: forward and right are the screen's, on any surface
  function steer(input) {
    const mag = Math.min(1, Math.hypot(input.x, input.y));
    if (mag < .01) return V();
    orient();
    const f = ahead(), r = f.clone().cross(UP);
    return f.multiplyScalar(input.y).addScaledVector(r, input.x).applyQuaternion(S.frame).setLength(mag);
  }

  /* ---- getting onto and off surfaces ---- */
  // the face you are properly on has changed (not just rounding an edge): report it
  function settle(mesh, n) {
    const local = n.clone().applyQuaternion(worldQ(mesh).invert());
    if (Math.max(Math.abs(local.x), Math.abs(local.y), Math.abs(local.z)) < .999) return;
    const kind = kindOf(n), was = settled;
    settled = {kind, n: n.clone()};
    if (was && was.n.dot(n) > .9) return;
    if (kind === 'ceiling') on('ceiling');
    if (!was) return;
    const walked = was.kind === 'floor' || was.kind === 'slope', onFeet = kind === 'floor' || kind === 'slope';
    if (walked && kind === 'wall') on(turned === 'inner' ? 'climb' : 'roofToWall');
    if (was.kind === 'wall' && onFeet && turned === 'outer') on('wallToRoof');
    if (was.kind === 'wall' && kind === 'wall') on('adjacentWall');
  }

  // arrive on a box from the air: keep heading the way you were flying, bent onto the surface
  function attach(mesh, n) {
    const flight = flat(S.vel), speed = Math.min(GLIDE.speed, flight.length()), h = heading();
    const going = flight.lengthSq() > .5 ? flight.normalize() : V(Math.sin(h), 0, Math.cos(h));
    if (n.y > -.9) going.applyQuaternion(turn(UP, n));
    S.ground = mesh; S.up.copy(n); S.face.copy(going).projectOnPlane(n).normalize(); S.last.copy(S.face);
    S.vel.copy(S.face).multiplyScalar(speed);
    S.cling = null; S.hang = 0; S.gliding = false; S.surge = 0; S.spent = false; push = dropped = null;
    settled = null; turned = 'inner';
    orient();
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
    leave(); S.hang = 0; S.surge = .4; S.gliding = false;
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
    if (f.inner && S.up.y > .5) {
      if (face.y > .5 && face.y < .99) return;                        // a slope is ground like any other
      face.copy(UP);                                                  // only brushing the foot of a wall: stay down
    }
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
        if (!f || f.d > R + .35 || f.n.dot(S.up) < .3) { leave(); return; }
        if (f.n.dot(S.up) < .99999) {
          const inward = f.n.dot(S.vel) < 0;
          if (!inward && f.n.dot(S.up) < .999 && tooNarrow(f.mesh)) { dropped = {mesh: f.mesh, t: .3}; leave(); return; }
          turned = inward ? 'inner' : 'outer'; tip(f.n);
        }
        S.P.addScaledVector(f.n, THREE.MathUtils.clamp(R - f.d, -.15, .15));
        S.ground = f.mesh;
      }
    }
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
          attach(c.mesh, c.n); return;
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
    if (S.cling) { S.vel.set(0, 0, 0); S.spent = false; }
    else if (isBox(S.ground)) walk(dt, input);
    else fly(dt, input);
    orient();
    S.P.x = THREE.MathUtils.clamp(S.P.x, -150, 150); S.P.z = THREE.MathUtils.clamp(S.P.z, -150, 150);
  }

  // after a blink: in the air, or on whatever was targeted
  function land(a) {
    const h = heading();
    S.vel.set(0, 0, 0); leave(); setHeading(h); S.cling = null; S.hang = 0; S.gliding = false; S.surge = 0; S.spent = false;
    S.face.set(Math.sin(h), 0, Math.cos(h));
    if (a.type === 'RIDE') { S.ground = a.mesh; S.groundLocal.copy(a.local); }
    else if (a.type === 'CLING' && !isBox(a.mesh)) S.cling = {mesh: a.mesh, local: a.local.clone()};
    else if (a.type === 'AIR') S.hang = 1;
    else {
      const face = contact(a.mesh, S.P);
      S.P.copy(face.at).addScaledVector(face.n, R);       // on the face aimed at, then out to the curve if near a corner
      const c = clear(S.P) || {n: face.n, mesh: a.mesh};
      if (Math.abs(c.n.y) < .5) setHeading(Math.atan2(-c.n.x, -c.n.z));   // arriving on a wall, you face it: forward is up
      attach(c.mesh, c.n);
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

  return {S, reset, carry, move, jump, collide, clear, land, surface, heading, setHeading};
}
