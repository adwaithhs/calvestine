// Upper body movement logic: which way up and which way round the wraith is, how far it leans and how low it
// carries itself. This is the main part; the cloak trail (cloak-trail.js) runs right after it and follows.
// Where the body goes over the world is movement.js. The game and the wraith's view page both use these.
import * as THREE from 'three';
import {R} from './movement.js';

const TURN = 6;                         // fastest it turns round, in radians a second
const BACK = 1.8;                       // stay low until the surface this far behind you has levelled out too
const SINK = 9, RISE = 5;               // how quickly it gets down, and pushes up again
const UP = new THREE.Vector3(0, 1, 0);

// how far it tips forward in the air at this speed
export const airLean = speed => .3 + .7 * THREE.MathUtils.clamp((speed - 2) / 12, 0, 1);
// how low a surface tipped like this asks you to be: standing on the level, right down on anything steep
const low = up => THREE.MathUtils.smoothstep(1 - up.y, .02, .3);

export function createBody(hero, lean, wraith) {
  const heading = new THREE.Vector3(0, 0, 1), up = UP.clone(), target = new THREE.Vector3(), side = new THREE.Vector3();
  const pose = new THREE.Quaternion(), carry = new THREE.Quaternion(), matrix = new THREE.Matrix4();
  const moved = new THREE.Vector3(), wasAt = new THREE.Vector3(), foot = new THREE.Vector3(), behind = new THREE.Vector3();
  let time = 0, crouch = 0, fresh = true;

  // S: the movement state. riding: standing on the dragon. surface(point): the surface under a point.
  function update(dt, {S, surface, riding = false, attack = 0, throwing = false, still = false}) {
    if (still) reset();               // a still pose: taken up at once, owing nothing to what came before
    // moved in one leap (a blink, or a new scene): take up the new place at once, cloak and all
    if (!fresh && S.P.distanceTo(wasAt) > Math.max(1.5, 45 * dt)) reset();
    const starting = fresh; fresh = false;
    if (starting) wasAt.copy(S.P);
    const on = !!S.ground && !riding, speed = Math.hypot(S.vel.x, S.vel.z);
    time += dt;
    hero.position.copy(S.P);

    // turn the heading with the surface, then round towards where you are going, no faster than TURN
    const newUp = on ? S.up : UP;
    heading.applyQuaternion(carry.setFromUnitVectors(up, newUp));
    up.copy(newUp);
    if (on) target.copy(S.face); else if (speed > 1.5) target.set(S.vel.x, 0, S.vel.z); else target.set(Math.sin(S.yaw), 0, Math.cos(S.yaw)).applyQuaternion(S.frame);
    target.projectOnPlane(up).normalize();
    heading.projectOnPlane(up);
    if (starting) heading.copy(target);
    if (heading.lengthSq() < 1e-4) heading.copy(target); else heading.normalize();
    const round = Math.atan2(side.crossVectors(heading, target).dot(up), heading.dot(target));
    heading.applyAxisAngle(up, THREE.MathUtils.clamp(round, -TURN * dt, TURN * dt));
    pose.setFromRotationMatrix(matrix.makeBasis(side.crossVectors(up, heading), up, heading));
    hero.quaternion.slerp(pose, starting ? 1 : 1 - Math.exp(-10 * dt));

    // How low it is. A steep surface brings it down. Coming up over an edge it stays down until it is properly
    // on top, and only then pushes up: it holds while what is just behind is still steep.
    let want = 0;
    if (on) {
      const past = surface(behind.copy(S.P).addScaledVector(S.face, -BACK));
      // (holding only: a wall at your back does not bring you down. A still pose is taken as having come that way)
      want = Math.max(low(S.up), Math.min(past ? low(past.n) : 0, still ? 1 : crouch));
    }
    crouch = starting ? want : crouch + (want - crouch) * (1 - Math.exp(-(want > crouch ? SINK : RISE) * dt));

    // in the air the lean follows your speed, so that leaping, surging and gliding run into one another
    const tilt = S.ground ? Math.min(S.vel.length() * .016, .2) * (1 - crouch) : airLean(speed);
    lean.rotation.x += (tilt - lean.rotation.x) * (starting ? 1 : 1 - Math.exp(-8 * dt));
    lean.position.y = S.ground ? (still ? .04 : Math.sin(time * 2.6) * .04 + .04) : 0;

    // how the body is moving, measured, so that walls and the dragon's back count too
    moved.copy(S.P).sub(wasAt).divideScalar(Math.max(dt, .001)); wasAt.copy(S.P);
    wraith.update(dt, {velocity: riding || S.cling ? S.vel : moved, attack, throwing, gliding: !on && S.gliding,
      surface: {on, crouch, foot: foot.copy(S.P).addScaledVector(S.up, -R), up: S.up, heading, under: surface, still}});
  }
  function reset() { fresh = true; crouch = 0; wraith.reset(); }
  update.reset = reset;
  return update;
}
