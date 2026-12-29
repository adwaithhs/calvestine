// One lightning bolt: three-sided pieces along a kinked path, thin at both ends and thick in the middle, with
// branches. The dragon's breath warning uses it, and the bolt page (view/bolt.js) is where its settings are tried.
import * as THREE from 'three';

// lengths are fractions of the bolt's own length
export const BOLT = {
  kinks: 6,            // pieces in the bolt
  zigzag: .19,         // how far the joints stray
  regular: 0,          // 0: they stray at random; 1: strictly one side then the other
  thickness: .048,     // radius at the thickest point
  taper: 1,            // higher: longer, finer points; lower: blunter
  peak: .5,            // where the thickest point is, from the outer end (0) to the core (1)
  forks: 2,            // branches on a forked bolt
  forkAt: .33,         // where the first leaves, from the outer end
  forkAngle: 50,       // degrees from straight back out; over 90 heads towards the core
  forkLength: .4,
  forkThickness: .7,   // next to the bolt where it leaves
  forkKinks: 3,
};
const MOST = 12 + 4 * 5;                                                 // pieces, at the top of every slider

// a fixed jumble of numbers in -1..1, so that a shape depends only on its seed
export const jumble = n => ((Math.sin(n * 127.1) * 43758.5453) % 1);

export function createBolt(material) {
  const geometry = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array(MOST * 18 * 3), 3);
  geometry.setAttribute('position', at);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;                                            // its shape changes all the time
  const dir = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let used = 0;
  function path(points, radius) {
    const rings = points.map((p, k) => {
      dir.subVectors(points[Math.min(k + 1, points.length - 1)], points[Math.max(k - 1, 0)]).normalize();
      u.crossVectors(dir, up).normalize(); v.crossVectors(dir, u);
      const r = radius(k / (points.length - 1));
      return [0, 1, 2].map(c => p.clone().addScaledVector(u, r * Math.cos(c * 2.094)).addScaledVector(v, r * Math.sin(c * 2.094)));
    });
    for (let k = 0; k + 1 < rings.length; k++) for (let c = 0; c < 3; c++) {
      const a = rings[k], b = rings[k + 1], d = (c + 1) % 3;
      for (const p of [a[c], a[d], b[c], b[c], a[d], b[d]]) at.setXYZ(used++, p.x, p.y, p.z);
    }
  }
  const noise = n => new THREE.Vector3(jumble(n), jumble(n + 1), jumble(n + 2));

  // from: the outer end. to: the end at the core. seed: which shape.
  function shape(from, to, seed, set = BOLT, forks = set.forks) {
    const length = from.distanceTo(to), axis = to.clone().sub(from).normalize();
    const side = new THREE.Vector3().crossVectors(axis, up).normalize();
    if (side.lengthSq() < .5) side.set(1, 0, 0);
    side.applyAxisAngle(axis, jumble(seed) * Math.PI);
    const trunk = Array.from({length: set.kinks + 1}, (_, k) => {
      const p = from.clone().lerp(to, k / set.kinks);
      if (k === 0 || k === set.kinks) return p;
      const stray = noise(seed + k * 5).multiplyScalar(1 - set.regular).addScaledVector(side, (k % 2 ? 1 : -1) * set.regular);
      return p.addScaledVector(stray, set.zigzag * length);
    });
    const bias = Math.log(.5) / Math.log(set.peak);
    const swell = s => set.thickness * length * Math.max(0, Math.sin(Math.PI * s ** bias)) ** set.taper;
    used = 0;
    path(trunk, swell);
    for (let b = 0; b < forks; b++) {
      const k = THREE.MathUtils.clamp(Math.round((set.forkAt + (1 - set.forkAt) * b / forks) * set.kinks), 1, set.kinks - 1);
      const long = length * set.forkLength * .76 ** b;
      const turn = new THREE.Vector3().crossVectors(axis, noise(seed + 40 + b * 9)).normalize();
      const way = axis.clone().negate().applyAxisAngle(turn, set.forkAngle * Math.PI / 180);
      const twig = Array.from({length: set.forkKinks + 1}, (_, i) => {
        const p = trunk[k].clone().addScaledVector(way, long * i / set.forkKinks);
        return i > 0 && i < set.forkKinks ? p.addScaledVector(noise(seed + 70 + b * 11 + i * 3), set.zigzag * length * .5) : p;
      });
      path(twig, s => swell(k / set.kinks) * set.forkThickness * (1 - s) ** set.taper);
    }
    geometry.setDrawRange(0, used);
    at.needsUpdate = true;
  }
  return {mesh, shape};
}
