// How the dragon flies: what it does with "turn", "climb" and "speed". No drawing: a page or the game places the
// model from the state returned here. view/pilot.js is where it is tried.
import * as THREE from 'three';

export const FLIGHT = {
  speed: 30,           // fastest forward, world units a second
  turn: .8,            // fastest turn, radians a second
  climb: 12,           // fastest up or down
  heave: 1.4,          // how quickly it answers: a creature this size gathers itself slowly
  bank: .55,           // lean into a full turn at full speed, radians
  ceiling: 120,
};
const near = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));

export function createDragonFlight(set = FLIGHT) {
  const S = {P: new THREE.Vector3(), yaw: 0, pitch: 0, bank: 0, speed: 0, rise: 0, turning: 0};
  function reset(height = 14) { S.P.set(0, height, 0); S.yaw = S.pitch = S.bank = S.rise = S.turning = 0; S.speed = 10; }
  // turn: -1 left .. 1 right. climb: -1 down .. 1 up. throttle: 0 hover .. 1 fastest.
  function update(dt, {turn = 0, climb = 0, throttle = 0}) {
    S.speed = near(S.speed, throttle * set.speed, set.heave * .6, dt);
    S.turning = near(S.turning, turn * set.turn, set.heave, dt);
    S.rise = near(S.rise, climb * set.climb, set.heave, dt);
    S.yaw -= S.turning * dt;
    S.P.x += Math.sin(S.yaw) * S.speed * dt;
    S.P.z += Math.cos(S.yaw) * S.speed * dt;
    S.P.y = THREE.MathUtils.clamp(S.P.y + S.rise * dt, 0, set.ceiling);
    if ((S.P.y === 0 && S.rise < 0) || (S.P.y === set.ceiling && S.rise > 0)) S.rise = 0;
    // the body follows: nose up or down with the climb, and a lean into the turn that grows with speed
    S.pitch = near(S.pitch, THREE.MathUtils.clamp(Math.atan2(S.rise, Math.max(S.speed, 18)), -.5, .5), 3, dt);
    S.bank = near(S.bank, S.turning / set.turn * set.bank * (.3 + .7 * Math.min(1, S.speed / set.speed)), 3, dt);
  }
  reset();
  return {S, update, reset};
}
