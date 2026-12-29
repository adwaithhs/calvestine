// Charge warnings, drawn as separate geometry so the dragon keeps its own colours.
import * as THREE from 'three';
import {createBolt, BOLT, jumble} from './bolt.js';

const glowing = (color, opacity = 1) => new THREE.MeshBasicMaterial({color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false});
const BOLTS = 6;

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
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({color: 0xffffff}));
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 0), new THREE.MeshBasicMaterial({color: 0xffc400, transparent: true, opacity: .5, depthWrite: false}));
  // not additive: against a pale sky an added glow washes out
  const yellow = new THREE.MeshBasicMaterial({color: 0xffd21f, side: THREE.DoubleSide}), white = new THREE.MeshBasicMaterial({color: 0xfffdf0, side: THREE.DoubleSide});
  const bolts = Array.from({length: BOLTS}, (_, i) => createBolt(i % 3 ? yellow : white));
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
        const forks = i % 2 ? 0 : i % 4 ? Math.min(1, BOLT.forks) : BOLT.forks;      // about half are forked
        bolt.shape(from, way.multiplyScalar(r * .8), seed + 5, BOLT, forks);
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
