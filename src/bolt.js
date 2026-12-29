// One lightning bolt, grown like a tree: a kinked trunk, then branches, each sized by the place it leaves from and
// pointed into the emptiest space. The dragon's breath warning uses it; the bolt page (view/bolt.js) tries settings.
import * as THREE from 'three';

export const BOLT = {
  kinks: 6,            // pieces in the trunk; branches are cut into pieces of the same length
  zigzag: .6,          // how far the joints stray, as a fraction of a piece
  regular: 0,          // 0: they stray at random; 1: strictly one side then the other
  thickness: .048,     // trunk radius at the thickest point, as a fraction of the trunk's length
  taper: 1,            // higher: longer, finer points; lower: blunter
  peak: .5,            // where the trunk is thickest, from the outer end (0) to the core (1)
  forks: 3,            // branches in all
  depth: 2,            // 1: off the trunk only; 2: branches have branches; 3: and theirs do too
  forkAngle: 45,       // degrees away from the way its parent is heading (outwards, for the trunk)
  forkLength: .7,      // as a fraction of what is left of the parent beyond the fork
  forkThickness: .75,  // as a fraction of the parent's thickness at the fork
  seek: 12,            // ways tried for each branch, keeping the emptiest; 1 is pure chance
};
const MOST = 260;                                                        // pieces, more than the sliders can ask for

// a fixed jumble of numbers in -1..1, so that a shape depends only on its seed
export const jumble = n => ((Math.sin(n * 127.1) * 43758.5453) % 1);

// The bolt as a list of limbs, trunk first, in a space where it runs from (0,0,0), the outer end, to (1,0,0), the core.
function grow(seed, set, forks) {
  let n = seed * 7.31;
  const rand = () => jumble(n += 1.17);
  const noise = () => new THREE.Vector3(rand(), rand(), rand());
  const piece = 1 / set.kinks;
  // a kinked path of equal pieces along a straight line
  function path(from, to) {
    const axis = to.clone().sub(from), count = Math.max(1, Math.round(axis.length() / piece));
    const side = noise().cross(axis).normalize();
    return Array.from({length: count + 1}, (_, k) => {
      const p = from.clone().addScaledVector(axis, k / count);
      if (k === 0 || k === count) return p;
      const stray = noise().projectOnPlane(axis.clone().normalize()).multiplyScalar(1 - set.regular)
        .addScaledVector(side, (k % 2 ? 1 : -1) * set.regular);
      return p.addScaledVector(stray, set.zigzag * piece);
    });
  }
  const bias = Math.log(.5) / Math.log(set.peak);
  const trunk = {points: path(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0)), depth: 0, length: 1,
    radius: s => set.thickness * Math.max(0, Math.sin(Math.PI * s ** bias)) ** set.taper};
  const limbs = [trunk], filled = [];
  const fill = points => points.forEach((p, k) => { filled.push(p); if (k) filled.push(p.clone().add(points[k - 1]).multiplyScalar(.5)); });
  fill(trunk.points);
  const clearance = p => filled.reduce((least, q) => Math.min(least, p.distanceToSquared(q)), Infinity);

  for (let b = 0; b < forks; b++) {
    const parents = limbs.filter(l => l.depth < set.depth && l.points.length > 2);
    if (!parents.length) break;
    let best = null;
    for (let tries = 0; tries < set.seek; tries++) {
      const parent = parents[Math.floor(Math.abs(rand()) * parents.length)];
      const k = 1 + Math.floor(Math.abs(rand()) * (parent.points.length - 2)), at = k / (parent.points.length - 1);
      const root = parent.points[k];
      // the trunk is followed outwards, away from the core; a branch towards its tip
      const heading = parent === trunk ? new THREE.Vector3(-1, 0, 0) : parent.points[k + 1].clone().sub(root).normalize();
      const left = (parent === trunk ? at : 1 - at) * parent.length;
      const length = left * set.forkLength * (1 + .25 * rand());
      const turn = noise().cross(heading).normalize();
      const way = heading.applyAxisAngle(turn, set.forkAngle * (1 + .3 * rand()) * Math.PI / 180);
      const tip = root.clone().addScaledVector(way, length);
      // how much room there is where its outer half would be
      const room = Math.min(clearance(tip), clearance(root.clone().addScaledVector(way, length * .6)));
      if (!best || room > best.room) best = {room, parent, at, root, tip, length};
    }
    const {parent, at, root, tip, length} = best;
    const start = parent.radius(at) * set.forkThickness;
    const limb = {points: path(root, tip), depth: parent.depth + 1, length, radius: s => start * Math.max(0, 1 - s) ** set.taper};
    limbs.push(limb);
    fill(limb.points);
  }
  return limbs;
}

export function createBolt(material) {
  const geometry = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array(MOST * 18 * 3), 3);
  geometry.setAttribute('position', at);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;                                            // its shape changes all the time
  const dir = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const X = new THREE.Vector3(1, 0, 0), axis = new THREE.Vector3(), roll = new THREE.Quaternion();
  let made = '';
  // three-sided pieces along one limb
  function skin({points, radius}, used) {
    const rings = points.map((p, k) => {
      dir.subVectors(points[Math.min(k + 1, points.length - 1)], points[Math.max(k - 1, 0)]).normalize();
      u.crossVectors(dir, up).normalize(); v.crossVectors(dir, u);
      const r = radius(k / (points.length - 1));
      return [0, 1, 2].map(c => p.clone().addScaledVector(u, r * Math.cos(c * 2.094)).addScaledVector(v, r * Math.sin(c * 2.094)));
    });
    for (let k = 0; k + 1 < rings.length && used + 18 <= at.count; k++) for (let c = 0; c < 3; c++) {
      const a = rings[k], b = rings[k + 1], d = (c + 1) % 3;
      for (const p of [a[c], a[d], b[c], b[c], a[d], b[d]]) at.setXYZ(used++, p.x, p.y, p.z);
    }
    return used;
  }

  // from: the outer end. to: the end at the core. seed: which shape.
  function shape(from, to, seed, set = BOLT, forks = set.forks) {
    // the shape is only grown again when it changes; moving and stretching it costs nothing
    const key = `${seed} ${forks} ${Object.values(set)}`;
    if (key !== made) {
      made = key;
      geometry.setDrawRange(0, grow(seed, set, forks).reduce((used, limb) => skin(limb, used), 0));
      at.needsUpdate = true;
    }
    axis.subVectors(to, from);
    mesh.position.copy(from);
    mesh.scale.setScalar(axis.length());
    mesh.quaternion.setFromUnitVectors(X, axis.normalize()).multiply(roll.setFromAxisAngle(X, jumble(seed) * Math.PI));
  }
  return {mesh, shape};
}
