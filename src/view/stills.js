// Still poses, for judging the rules that depend only on what is around you. Each scene is walked once by the game's
// own movement code and the places passed are kept; after that nothing moves. You pick a place and a direction.
import * as THREE from 'three';
import {build} from './climbs.js';

const floor = [24, 1, 24, 0, -.5, 0];
const slope = tilt => [floor, [8, 1, 16, 0, 8 * Math.sin(tilt) - .6, 3, -tilt]];
const none = {x: 0, y: 0, jump: false};

// keys: [right, forward, seconds], pressed once. from: seconds of the walk to leave out, to get into position
const scenes = [
  ['block', [floor, [8, 6, 6, 0, 3, 3]], [0, .75, -5], [[0, 1, 5]]],
  ['under a ledge', [floor, [8, 8, 2, 0, 4, 3], [8, 1, 10, 0, 8.5, -1]], [0, .75, -4], [[0, 1, 3]]],
  ['inside corner', [floor, [12, 10, 2, 0, 5, 3], [2, 10, 10, -5, 5, -3]], [1, .75, -2], [[0, 1, .9], [-1, 0, 1.2]], .9],
  ['outside corner', [floor, [6, 10, 6, 0, 5, 4]], [0, .75, -3], [[0, 1, .9], [1, 0, 1.4]], .9],
  ['thin slab', [floor, [8, 1, 8, 0, 5, 2]], [0, 6.25, 2], [[0, 1, 1.2]]],
  ['slope 9°', slope(.16), [0, .75, -9], [[0, 1, 1.4]]],
  ['slope 26°', slope(.45), [0, .75, -9], [[0, 1, 1.4]]],
  ['slope 52°', slope(.9), [0, .75, -8], [[0, 1, 1.6]]],
];

export function createStills(createMovement) {
  function open([, blocks, start, keys, from = 0]) {
    const {scenery, colliders} = build(blocks), M = createMovement(colliders), S = M.S;
    M.reset(new THREE.Vector3(...start), 0);
    const run = (input, seconds, each) => {
      for (let i = 0; i < seconds * 60; i++) { M.carry(1 / 60); M.move(1 / 60, input); if (each && each() === false) return; }
    };
    run(none, .3);
    const path = [];
    const keep = () => path.push({P: S.P.clone(), up: S.up.clone(), face: S.face.clone(), ground: S.ground});
    let elapsed = 0, drops = false;
    for (const [x, y, seconds] of keys) {
      run({x, y, jump: false}, seconds, () => {
        if (!S.ground) { drops = true; return false; }
        if ((elapsed += 1 / 60) >= from && (!path.length || S.P.distanceTo(path.at(-1).P) > .1)) keep();
      });
    }

    function put({P, up, face, ground}, turn = 0) {
      M.reset(P, 0);
      S.ground = ground; S.up.copy(up); S.face.copy(face).applyAxisAngle(up, turn); S.last.copy(S.face);
    }
    // u: 0..1 along the walk. turn: which way you face, from the way you were walking. rest: where you end up
    // if you let go here. Returns what to say about the spot.
    function show(u, turn, rest) {
      const at = path[Math.round(u * (path.length - 1))];
      put(at, turn); run(none, 1);
      const moved = S.P.distanceTo(at.P);
      if (!rest) put(at, turn);
      const steep = Math.round(THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(S.up.y, -1, 1))));
      return `surface tipped ${steep}°` +
        (moved > .15 ? (rest ? ` · eased ${moved.toFixed(1)} from the chosen spot` : ' · you cannot rest here') : ' · you can rest here') +
        (drops && u > .99 ? ' · falls off past this' : '');
    }
    return {scenery, M, show};
  }
  return {names: scenes.map(s => s[0]), open: name => open(scenes.find(s => s[0] === name))};
}
