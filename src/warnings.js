// Charge warnings, drawn as separate geometry so the dragon keeps its own colours.
import * as THREE from 'three';

const glowing = (color, opacity = 1) => new THREE.MeshBasicMaterial({color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false});
const Z = new THREE.Vector3(0, 0, 1);
const stick = new THREE.BoxGeometry(1, 1, 1);                             // one straight piece of a bolt, along z
const BOLTS = 9, KINKS = 4;
// a fixed jumble of numbers in -1..1, so that a bolt's shape depends only on how far the charge has got
const jumble = n => ((Math.sin(n * 127.1) * 43758.5453) % 1);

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
  const bolts = Array.from({length: BOLTS}, (_, i) => Array.from({length: KINKS}, () => new THREE.Mesh(stick, i % 3 ? bright : deep)));
  breath.add(core, shell, ...bolts.flat());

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

  const out = new THREE.Vector3();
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
      bolts.forEach((pieces, i) => {
        const seed = i * 17 + flash * 31;
        const from = new THREE.Vector3(jumble(seed + 1), jumble(seed + 2), jumble(seed + 3) * .6 + .2).normalize()
          .multiplyScalar(r + reach * (.7 + 1.1 * t));
        const on = jumble(seed + 4) < -.6 + 1.6 * t;           // more of them alive as the charge grows
        let last = from;
        pieces.forEach((piece, k) => {
          const next = from.clone().multiplyScalar(1 - (k + 1) / KINKS);
          if (k < KINKS - 1) next.add(out.set(jumble(seed + k * 5 + 5), jumble(seed + k * 5 + 6), jumble(seed + k * 5 + 7)).multiplyScalar(reach * .35));
          const along = next.clone().sub(last), length = along.length(), thick = reach * .045 * (1 - k / (KINKS + 1)) * (i % 3 ? 1 : 1.6);
          piece.visible = on;
          piece.position.copy(last).addScaledVector(along, .5);
          piece.quaternion.setFromUnitVectors(Z, along.normalize());
          piece.scale.set(thick, thick, length);
          last = next;
        });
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
