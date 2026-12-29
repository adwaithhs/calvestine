// Charge warnings, drawn as separate geometry so the dragon keeps its own colours.
import * as THREE from 'three';

const glowing = (color, opacity = 1) => new THREE.MeshBasicMaterial({color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false});
const BOLTS = 6, KINKS = 6, TWIG = 3;                                    // pieces in a bolt and in one of its branches
const PIECES = KINKS + 2 * TWIG;
// a fixed jumble of numbers in -1..1, so that a bolt's shape depends only on how far the charge has got
const jumble = n => ((Math.sin(n * 127.1) * 43758.5453) % 1);

// One bolt: three-sided pieces along a kinked path, thin at both ends and thick in the middle, some forked.
function createBolt(material) {
  const geometry = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array(PIECES * 18 * 3), 3);
  geometry.setAttribute('position', at);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;                                             // its shape changes all the time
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
  // from, to: the two ends. seed: which shape. thick: radius at the middle. forks: how many branches.
  function shape(from, to, seed, wander, thick, forks) {
    const kink = (n, size) => new THREE.Vector3(jumble(n), jumble(n + 1), jumble(n + 2)).multiplyScalar(size);
    const trunk = Array.from({length: KINKS + 1}, (_, k) => {
      const p = from.clone().lerp(to, k / KINKS);
      return k > 0 && k < KINKS ? p.add(kink(seed + k * 5, wander)) : p;
    });
    const swell = s => thick * Math.sin(Math.PI * s);
    used = 0;
    path(trunk, swell);
    for (let b = 0; b < forks; b++) {
      const k = 2 + 2 * b, root = trunk[k], length = from.distanceTo(to) * (.42 - .1 * b);
      // a branch leaves the trunk at an angle, heading back out, away from where the bolt is going
      const way = from.clone().sub(to).normalize().add(kink(seed + 40 + b * 9, 1.5)).normalize();
      const twig = Array.from({length: TWIG + 1}, (_, i) => {
        const p = root.clone().addScaledVector(way, length * i / TWIG);
        return i > 0 && i < TWIG ? p.add(kink(seed + 70 + b * 11 + i * 3, wander * .5)) : p;
      });
      path(twig, s => swell(k / KINKS) * .7 * (1 - s));
    }
    geometry.setDrawRange(0, used);
    at.needsUpdate = true;
  }
  return {mesh, shape};
}

// body: the node the dragon model hangs from. head: its head bone. Both must be in their rest pose.
export function createWarnings(body, head) {
  body.updateWorldMatrix(true, true);
  const toBody = body.matrixWorld.clone().invert();
  const skull = new THREE.Box3().setFromObject(head, true).applyMatrix4(toBody);
  const size = skull.getSize(new THREE.Vector3()), reach = size.z;

  // ---- lightning breath: bolts jump into the mouth from all round and feed a growing, crackling core
  const breath = new THREE.Group();
  // The mouth is between the two tips of the snout, wherever the pose has put them.
  const jaw = head.getObjectByName('jaw');
  const tipOf = (bone, side) => {                      // front vertices of a bone's own solids; side picks the lower or upper edge
    const points = [];
    for (const m of bone.children) if (m.isMesh) {
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(toBody));
    }
    const far = Math.max(...points.map(p => p.z)), front = points.filter(p => p.z > far - reach * .12);
    const edge = front.reduce((a, p) => (p.y - a.y) * side > 0 ? p : a);
    return bone.worldToLocal(body.localToWorld(new THREE.Vector3(0, edge.y, far)));
  };
  const upper = tipOf(head, -1), lower = tipOf(jaw, 1), mouth = new THREE.Vector3(), ahead = new THREE.Vector3();
  head.add(breath);
  const facing = body.getWorldQuaternion(new THREE.Quaternion()).premultiply(head.getWorldQuaternion(new THREE.Quaternion()).invert());
  breath.quaternion.copy(facing);                       // the group's z axis points out of the mouth
  ahead.set(0, 0, 1).applyQuaternion(facing);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), glowing(0xdff6ff));
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 0), glowing(0x3f6bff, .55));
  // not additive: against a pale sky an added glow washes out
  const bright = new THREE.MeshBasicMaterial({color: 0xeafcff}), deep = new THREE.MeshBasicMaterial({color: 0x3d7bff});
  const bolts = Array.from({length: BOLTS}, (_, i) => createBolt(i % 3 ? bright : deep));
  bright.side = deep.side = THREE.DoubleSide;
  breath.add(core, shell, ...bolts.map(b => b.mesh));

  // ---- charged burst: a faceted shell assembles around the dragon, then bursts outward and throws off whoever is on it
  const all = new THREE.Box3();
  body.traverse(o => {
    let n = o; while (n && !n.name.startsWith('wing')) n = n.parent;          // wings stick out of the shell
    if (o.isMesh && !n) all.expandByObject(o);
  });
  all.applyMatrix4(toBody);
  const burstShell = new THREE.Group(), half = all.getSize(new THREE.Vector3()).multiplyScalar(.62);
  burstShell.position.copy(all.getCenter(new THREE.Vector3()));
  const ball = new THREE.IcosahedronGeometry(1, 1), p = ball.attributes.position;
  const panels = Array.from({length: p.count / 3}, (_, i) => {
    const corners = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(p, i * 3 + k).multiply(half));
    const centre = corners.reduce((a, c) => a.add(c), new THREE.Vector3()).divideScalar(3);
    const geo = new THREE.BufferGeometry().setFromPoints(corners.map(c => c.sub(centre).multiplyScalar(.93)));
    const panel = new THREE.Mesh(geo, glowing(0xffc978));
    const rim = new THREE.LineLoop(geo, new THREE.LineBasicMaterial({color: 0xffe6b0, transparent: true, depthWrite: false}));
    panel.material.side = THREE.DoubleSide;
    panel.add(rim);
    burstShell.add(panel);
    return {panel, rim, centre, order: (i * .618) % 1};
  });
  body.add(burstShell);

  return function update(warning) {
    breath.visible = warning?.kind === 'breath';
    burstShell.visible = warning?.kind === 'burst';
    if (!warning) return;
    const t = warning.t;
    if (breath.visible) {
      const r = reach * (.1 + .32 * t) * (1 + .12 * Math.sin(t * t * 90));
      core.scale.setScalar(r); shell.scale.setScalar(r);
      head.updateWorldMatrix(false, true);
      mouth.copy(lower).applyMatrix4(jaw.matrix).add(upper).multiplyScalar(.5);
      breath.position.copy(mouth).addScaledVector(ahead, r * .9);     // grows forward, out of the jaws
      core.rotation.set(t * 9, t * 13, 0); shell.rotation.set(-t * 7, -t * 5, t * 6);
      const flash = Math.floor(t * 36);                       // the bolts jump to new paths many times a charge
      // Two staggered sets of three, so they stay evenly spread and none points back into the mouth; the whole
      // set rolls to a new angle at each flash. Their size hardly changes as the core grows.
      const roll = jumble(flash * 7 + 3) * Math.PI, length = reach * (1 + .15 * t);
      bolts.forEach((bolt, i) => {
        const seed = i * 17 + flash * 31;
        const tip = i < 3 ? .96 : 1.88;                        // angle from straight ahead, in radians
        const round = roll + i * Math.PI * 2 / 3 + (i < 3 ? 0 : Math.PI / 3);
        const way = new THREE.Vector3(Math.sin(tip) * Math.cos(round), Math.sin(tip) * Math.sin(round), Math.cos(tip))
          .add(new THREE.Vector3(jumble(seed + 1), jumble(seed + 2), jumble(seed + 3)).multiplyScalar(.15)).normalize();
        const from = way.clone().multiplyScalar(r * .8 + length);
        const forks = i % 2 ? 0 : i % 4 ? 1 : 2;                  // about half are forked
        bolt.shape(from, way.multiplyScalar(r * .8), seed + 5, reach * .2, reach * (i % 3 ? .05 : .065), forks);
      });
    } else {
      const release = THREE.MathUtils.clamp((t - .85) / .15, 0, 1);                   // the last part is the release
      const flicker = t > .65 && !release ? .5 + .5 * Math.sin(t * 170) : 0;
      for (const {panel, rim, centre, order} of panels) {
        const arrive = THREE.MathUtils.smoothstep(t, order * .5, order * .5 + .2);
        panel.position.copy(centre).multiplyScalar(1 + .5 * (1 - arrive) + .9 * release);
        panel.material.opacity = arrive * (.07 + .16 * flicker + .4 * (release > 0)) * (1 - release);
        rim.material.opacity = arrive * (.55 + .45 * flicker) * (1 - release);
      }
    }
  };
}
