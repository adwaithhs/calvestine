// How the player moves: walking, jumping, dashing, gliding, walls, ledges and slopes. No drawing or input devices
// here, so the game, the obstacle course and the tests all behave the same.
//
// The world is a list of colliders: boxes (userData.half) and the dragon's convex solids (userData.convex).
import * as THREE from 'three';
import {pushOut} from './dragon.js';

export const R = .75, G = 28;                     // player radius, gravity
const RUN = 11, JUMP = 12, FALL_MAX = 28;
const DASH = {speed: 32, time: .18, rest: .45};
const GLIDE = {sink: 4, speed: 14, turn: 3};
const LEDGE = 1.6;                                // how close to a roof's edge you must be to climb down

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const worldQ = m => m.getWorldQuaternion(new THREE.Quaternion());
const isWall = m => !m.userData.convex && !m.userData.noClimb;

// on(event) reports what happened, for effects and for the course checklist
export function createMovement(colliders, {smooth = () => {}, on = () => {}} = {}) {
  const S = {P: V(), vel: V(), yaw: 0, pitch: .15, ground: null, groundLocal: V(), wall: null, cling: null,
    hang: 0, kick: 0, gliding: false, dash: null};
  let noJump = 0, sinceJump = 9, dashRest = 0, airDashed = false, ledge = null;

  function reset(at, yaw = 0) {
    S.P.copy(at); S.vel.set(0, 0, 0); S.yaw = yaw; S.pitch = .15;
    S.ground = S.wall = S.cling = S.dash = ledge = null; S.hang = S.kick = 0; S.gliding = false;
    noJump = 0; sinceJump = 9; dashRest = 0; airDashed = false;
  }

  function getOnWall(mesh, n, local) {
    S.wall = {mesh, n: n.clone(), local}; S.ground = S.cling = S.dash = null; S.hang = S.kick = 0; S.gliding = false;
    airDashed = false; S.vel.set(0, 0, 0);
    const w = n.clone().applyQuaternion(worldQ(mesh)); S.yaw = Math.atan2(-w.x, -w.z); S.pitch = -.1; smooth();
  }

  // a wall in front of you, close enough to grab
  function findWall() {
    const face = V(Math.sin(S.yaw), 0, Math.cos(S.yaw));
    for (const m of colliders) {
      if (!isWall(m)) continue;
      const h = m.userData.half, l = m.worldToLocal(S.P.clone());
      if (Math.abs(l.y) > h.y) continue;
      for (const [a, b] of [['x', 'z'], ['z', 'x']]) {
        const gap = Math.abs(l[a]) - h[a];
        if (gap < -.05 || gap > R + 2.2 || Math.abs(l[b]) > h[b]) continue;
        const n = V(); n[a] = Math.sign(l[a]);
        if (face.dot(n.clone().applyQuaternion(worldQ(m))) > -.4) continue;
        l[a] = n[a] * (h[a] + R);
        return {mesh: m, n, local: l};
      }
    }
  }

  // standing near the edge of a roof: the wall below that edge
  function findLedge() {
    const m = S.ground;
    if (!m || !isWall(m) || m.userData.half.y < 1.5) return;
    const h = m.userData.half, l = m.worldToLocal(S.P.clone());
    if (l.y < h.y) return;
    let best = null;
    for (const a of ['x', 'z']) {
      const gap = h[a] - Math.abs(l[a]);
      if (gap < LEDGE && (!best || gap < best.gap)) best = {a, gap, side: Math.sign(l[a]) || 1};
    }
    if (!best) return;
    const n = V(); n[best.a] = best.side;
    const local = l.clone(); local[best.a] = best.side * (h[best.a] + R); local.y = h.y - 1.2;
    return {mesh: m, n, local};
  }

  function climbDown(at = findLedge()) {
    if (!at || S.wall) return false;
    getOnWall(at.mesh, at.n, at.local.clone()); noJump = .2; on('roofToWall');
    return true;
  }

  function jump() {
    const twice = sinceJump < .4; sinceJump = 0;
    if (noJump > 0) return;
    if (twice && !S.wall) {
      const w = findWall();
      if (w) { getOnWall(w.mesh, w.n, w.local); noJump = .4; on('climb'); return; }
      if (ledge && climbDown(ledge)) return;                 // two taps at a roof's edge climb down
    }
    ledge = findLedge();
    if (S.wall) {
      S.vel.copy(S.wall.n).applyQuaternion(worldQ(S.wall.mesh)).multiplyScalar(10); S.vel.y = JUMP; S.kick = .4; S.wall = null;
      S.yaw = Math.atan2(S.vel.x, S.vel.z); smooth(); on('jump');
    } else if (S.cling) S.cling = null;
    else if (S.ground || S.hang > 0) { S.vel.y = JUMP; S.ground = null; S.hang = 0; on('jump'); }
  }

  const heading = input => {
    const f = V(Math.sin(S.yaw), 0, Math.cos(S.yaw)), d = f.clone().multiplyScalar(input.y).addScaledVector(V(-f.z, 0, f.x), input.x);
    return d.lengthSq() > 1 ? d.normalize() : d;
  };

  // a short burst in the direction you steer, or face; once per time in the air
  function dash(input = {x: 0, y: 0}) {
    if (S.dash || S.wall || S.cling || dashRest > 0 || !S.ground && airDashed) return;
    const dir = heading(input);
    if (dir.lengthSq() < .01) dir.set(Math.sin(S.yaw), 0, Math.cos(S.yaw));
    airDashed = !S.ground; S.dash = {dir: dir.normalize(), t: DASH.time};
    S.hang = 0; S.gliding = false; on('dash');
  }

  // push out of everything; returns what you stand on and any wall you ran into
  function collide() {
    let ground = null, hit = null;
    for (let it = 0; it < 2; it++) for (const m of colliders) {
      const h = m.userData.half;
      if (S.P.distanceTo(m.localToWorld(m.userData.center.clone())) > h.length() + R) continue;
      const l = m.worldToLocal(S.P.clone());
      let n;
      if (m.userData.convex) {
        n = pushOut(m, l, R); if (!n) continue;
      } else {
        const c = l.clone().clamp(h.clone().negate(), h);
        n = l.clone().sub(c); const dist = n.length();
        if (dist >= R) continue;
        if (dist > 1e-5) { n.divideScalar(dist); l.copy(c).addScaledVector(n, R); }
        else {
          let best = 1e9, axis = 'y';
          for (const a of ['x', 'y', 'z']) { const d = h[a] - Math.abs(l[a]); if (d < best) { best = d; axis = a; } }
          n = V(); n[axis] = Math.sign(l[axis]) || 1; l[axis] = n[axis] * (h[axis] + R);
        }
        if (Math.abs(n.y) < .3 && isWall(m)) hit = {mesh: m, n: Math.abs(n.x) > Math.abs(n.z) ? V(Math.sign(n.x), 0, 0) : V(0, 0, Math.sign(n.z))};
      }
      n.applyQuaternion(worldQ(m));
      const out = m.localToWorld(l);
      if (n.y > .6) {       // footing: lift straight up, so that standing on a slope does not creep down it
        S.P.y += out.distanceTo(S.P) / n.y; S.vel.y = Math.max(S.vel.y, 0); ground = m;
      } else {
        S.P.copy(out); const into = S.vel.dot(n); if (into < 0) S.vel.addScaledVector(n, -into);
      }
    }
    return {ground, hit};
  }

  // the wall whose face you would be against at a point, with that face pointing the given way
  function faceAt(point, normal, except) {
    for (const m of colliders) {
      if (m === except || !isWall(m)) continue;
      const h = m.userData.half, l = m.worldToLocal(point.clone()), n = normal.clone().applyQuaternion(worldQ(m).invert()).round();
      const a = n.x ? 'x' : 'z', b = n.x ? 'z' : 'x';
      const gap = l[a] * n[a] - h[a];
      if (gap > R + .15 || gap < -.3 || Math.abs(l[b]) > h[b] || Math.abs(l.y) > h.y) continue;
      l[a] = n[a] * (h[a] + R);
      return {mesh: m, n, local: l};
    }
  }

  function wallRun(dt, input) {
    const {mesh, n, local: l} = S.wall, h = mesh.userData.half;
    // controls are relative to the wall: W up, S down, A left, D right
    const right = V(n.z, 0, -n.x), move = right.clone().multiplyScalar(input.x).add(V(0, input.y, 0));
    if (move.lengthSq() > 1) move.normalize();
    move.multiplyScalar(RUN);
    l.addScaledVector(move, dt);
    S.vel.copy(move).applyQuaternion(worldQ(mesh));
    const side = n.x ? 'z' : 'x', along = Math.sign(right[side] * input.x);

    if (along) {
      const q = worldQ(mesh), going = right.clone().multiplyScalar(Math.sign(input.x)).applyQuaternion(q), out = n.clone().applyQuaternion(q);
      const here = mesh.localToWorld(l.clone());
      // a wall standing across the way: turn onto it
      const across = faceAt(here, going.clone().negate(), mesh);
      if (across) { getOnWall(across.mesh, across.n, across.local); on('adjacentWall'); return; }
      if (l[side] * along > h[side]) {
        // another wall carries on flush with this one; otherwise go round the corner
        const next = faceAt(here, out, mesh);
        if (next) { getOnWall(next.mesh, next.n, next.local); return; }
        const turned = V(); turned[side] = along;
        const corner = l.clone(); corner[side] = along * (h[side] + R);
        const depth = n.x ? 'x' : 'z'; corner[depth] = n[depth] * (h[depth] - .3);
        getOnWall(mesh, turned, corner); on('adjacentWall'); return;
      }
    }
    l[side] = THREE.MathUtils.clamp(l[side], -h[side], h[side]);        // never slip off the edge
    if (l.y > h.y - .2) {
      l.addScaledVector(n, -(R + .5)); l.y = h.y + R; S.ground = mesh; S.groundLocal.copy(l); S.wall = null; S.vel.set(0, 0, 0);
      smooth(); on('wallToRoof');
    } else if (l.y < -h.y + R) { l.y = -h.y + R; if (input.y < 0) S.wall = null; }
    S.P.copy(mesh.localToWorld(l.clone()));
  }

  // call carry() first, then move(). input: x (right) and y (forward) from -1 to 1, and whether jump is held
  function carry(dt, real = dt) {
    noJump = Math.max(0, noJump - real); sinceJump += real; dashRest = Math.max(0, dashRest - dt);
    const carried = S.wall || S.cling;
    if (carried) S.P.copy(carried.mesh.localToWorld(carried.local.clone()));
    else if (S.ground) S.P.add(S.ground.localToWorld(S.groundLocal.clone()).sub(S.P));
  }

  function move(dt, input) {
    S.kick = Math.max(0, S.kick - dt);
    if (S.wall) { wallRun(dt, input); return; }
    if (S.cling) { S.vel.set(0, 0, 0); airDashed = false; return; }

    const was = S.ground, steer = heading(input);
    S.gliding = !S.ground && !S.dash && S.hang <= 0 && input.jump && (S.gliding || S.vel.y < 0);
    if (S.dash) {
      S.vel.copy(S.dash.dir).multiplyScalar(DASH.speed);
      if ((S.dash.t -= dt) <= 0) { S.dash = null; dashRest = DASH.rest; S.vel.multiplyScalar(RUN / DASH.speed); }
    } else if (S.gliding) {
      // you keep going the way you steer, or face, and sink slowly
      const want = steer.lengthSq() > .01 ? steer : V(Math.sin(S.yaw), 0, Math.cos(S.yaw)), a = 1 - Math.exp(-GLIDE.turn * dt);
      S.vel.x += (want.x * GLIDE.speed - S.vel.x) * a; S.vel.z += (want.z * GLIDE.speed - S.vel.z) * a;
      S.vel.y = Math.max(S.vel.y - G * dt, -GLIDE.sink);
      on('glide');
    } else {
      const want = steer.multiplyScalar(RUN), a = 1 - Math.exp(-(S.ground ? 14 : S.kick > 0 ? .5 : 7) * dt);
      S.vel.x += (want.x - S.vel.x) * a; S.vel.z += (want.z - S.vel.z) * a;
      if (S.hang > 0) { S.hang -= dt; S.vel.y = 0; } else S.vel.y = Math.max(S.vel.y - G * dt, -FALL_MAX);
    }

    const n = Math.max(1, Math.ceil(S.vel.length() * dt / .35));
    let ground = null;
    for (let i = 0; i < n; i++) {
      S.P.addScaledVector(S.vel, dt / n);
      const c = collide();
      ground = c.ground || ground;
      // gliding into a wall grabs it
      if (S.gliding && c.hit) {
        const l = c.hit.mesh.worldToLocal(S.P.clone()), h = c.hit.mesh.userData.half;
        if (Math.abs(l.y) < h.y) {
          l[c.hit.n.x ? 'x' : 'z'] = (c.hit.n.x || c.hit.n.z) * ((c.hit.n.x ? h.x : h.z) + R);
          getOnWall(c.hit.mesh, c.hit.n, l); noJump = .2; on('glideToWall'); return;
        }
      }
    }
    // walking down a slope: stay on it instead of skipping off
    if (!ground && was && !S.dash && S.vel.y <= 0) {
      const before = S.P.clone();
      S.P.y -= .35;
      ground = collide().ground;
      if (!ground) S.P.copy(before);
    }
    S.ground = ground;
    if (ground) { S.groundLocal.copy(ground.worldToLocal(S.P.clone())); airDashed = false; S.gliding = false; }
    S.P.x = THREE.MathUtils.clamp(S.P.x, -150, 150); S.P.z = THREE.MathUtils.clamp(S.P.z, -150, 150);
  }

  // after a blink: in the air, or on whatever was targeted
  function land(a) {
    S.vel.set(0, 0, 0); S.ground = S.wall = S.cling = S.dash = null; S.hang = S.kick = 0; S.gliding = false; airDashed = false;
    if (a.type === 'LAND' || a.type === 'RIDE') { S.ground = a.mesh; S.groundLocal.copy(a.local); }
    else if (a.type === 'WALL') getOnWall(a.mesh, a.normal, a.local.clone());
    else if (a.type === 'CLING') S.cling = {mesh: a.mesh, local: a.local.clone()};
    else S.hang = 1;
  }

  return {S, reset, carry, move, jump, dash, climbDown, findWall, findLedge, getOnWall, collide, land};
}
