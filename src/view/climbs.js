// The corners and edges to watch on the wraith's page. Each is a few blocks, a place to start, and keys that are
// held in turn, over and over.
import * as THREE from 'three';

const material = new THREE.MeshLambertMaterial({color: 0x6f7d8c, flatShading: true, transparent: true, opacity: .5, depthWrite: false});
const lines = new THREE.LineBasicMaterial({color: 0x0b0f13});

// blocks: [width, height, depth, x, y, z, tilt]. keys: [right, forward, seconds]
export function build(blocks) {
    const scenery = new THREE.Group(), colliders = blocks.map(([w, h, d, x, y, z, tilt = 0]) => {
      const geo = new THREE.BoxGeometry(w, h, d), mesh = new THREE.Mesh(geo, material);
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), lines));
      mesh.position.set(x, y, z); mesh.rotation.x = tilt; mesh.updateMatrixWorld();
      mesh.userData = {half: new THREE.Vector3(w / 2, h / 2, d / 2), center: new THREE.Vector3()};
      scenery.add(mesh);
      return mesh;
    });
    return {scenery, colliders};
}

function scene(blocks, start, keys, first = []) {
  return createMovement => {
    const {scenery, colliders} = build(blocks);
    const M = createMovement(colliders);
    let queue, left = 0, key;
    const reset = () => { M.reset(new THREE.Vector3(...start), 0); queue = [...first]; left = 0; };
    reset();
    function step(dt) {
      if ((left -= dt) <= 0) {
        if (!queue.length) queue = [...keys];
        key = queue.shift(); left = key[2];
      }
      const input = {x: key[0], y: key[1], jump: false};
      M.carry(dt); M.move(dt, input);
      if (M.S.P.y < -3) reset();
    }
    return {M, step, scenery};
  };
}

const floor = [24, 1, 24, 0, -.5, 0];
const rest = t => [0, 0, t];

export const climbs = [
  ['floor to wall', scene([floor, [8, 9, 4, 0, 4.5, 4]], [0, .75, -5], [[0, 1, 1.1], rest(.6), [0, -1, 1.1], rest(.6)])],
  ['over the top', scene([floor, [8, 5, 6, 0, 2.5, 4]], [0, .75, -3], [[0, 1, 1.7], rest(.6), [0, -1, 1.7], rest(.6)])],
  ['under a ledge', scene([floor, [8, 8, 2, 0, 4, 3], [8, 1, 10, 0, 8.5, -1]], [0, .75, -3], [[0, 1, 1.9], rest(.6), [0, -1, 1.9], rest(.6)])],
  ['inside corner', scene([floor, [12, 10, 2, 0, 5, 3], [2, 10, 10, -5, 5, -3]], [1, .75, -2],
    [[1, 0, 1], rest(.6), [-1, 0, 1], rest(.6)], [[0, 1, .9]])],
  ['outside corner', scene([floor, [6, 10, 6, 0, 5, 4]], [0, .75, -3],
    [[1, 0, 1.1], rest(.6), [-1, 0, 1.1], rest(.6)], [[0, 1, .9]])],
  ['slope', scene([floor, [8, 1, 14, 0, 2.5, 4, -.6]], [0, .75, -6], [[0, 1, 1], rest(.6), [0, -1, 1], rest(.6)])],
  ['turning on a wall', scene([floor, [14, 12, 2, 0, 6, 3]], [0, .75, -2],
    [[0, 1, .5], [1, 0, .5], [0, -1, .5], [-1, 0, .5]], [[0, 1, 1]])],
];
