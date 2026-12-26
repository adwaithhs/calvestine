// Charge warnings, drawn as separate geometry so the dragon keeps its own colours.
import * as THREE from 'three';

const glowing = (color, opacity = 1) => new THREE.MeshBasicMaterial({color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false});
const shard = new THREE.TetrahedronGeometry(1).scale(.35, .35, 1.6);      // long, points along z

// body: the node the dragon model hangs from. head: its head bone. Both must be in their rest pose.
export function createWarnings(body, head) {
  body.updateWorldMatrix(true, true);
  const toBody = body.matrixWorld.clone().invert();
  const skull = new THREE.Box3().setFromObject(head, true).applyMatrix4(toBody);
  const size = skull.getSize(new THREE.Vector3()), reach = size.z;

  // ---- fire breath: embers spiral into the mouth and pack into a growing core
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
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), glowing(0xffe08a));
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 0), glowing(0xff4a10, .55));
  const embers = Array.from({length: 14}, () => new THREE.Mesh(shard, glowing(0xff7a20)));
  breath.add(core, shell, ...embers);

  // ---- charge: solid shards fly in and lock into a spearhead ahead of the dragon, pointing where it will go
  const charge = new THREE.Group();
  const steel = new THREE.MeshLambertMaterial({color: 0x7a1626, emissive: 0x000000, flatShading: true});
  const blade = new THREE.OctahedronGeometry(1).scale(.13, .13, 1);
  const SIDES = 7;
  const blades = Array.from({length: SIDES}, () => new THREE.Mesh(blade, steel));
  charge.add(...blades);
  // Level with the chest and on the dragon's centre line. It hangs from the parent, so rearing back does not tilt it.
  const chest = new THREE.Box3();
  for (const m of body.getObjectByName('chest').children) if (m.isMesh) chest.expandByObject(m);
  chest.applyMatrix4(toBody);
  charge.position.set(0, chest.getCenter(new THREE.Vector3()).y, skull.max.z + reach * .6);
  body.parent.add(charge);
  const from = new THREE.Vector3(), to = new THREE.Vector3(), apex = new THREE.Vector3(0, 0, reach * .9);

  const out = new THREE.Vector3();
  return function update(warning) {
    breath.visible = warning?.kind === 'breath';
    charge.visible = warning?.kind === 'charge';
    if (!warning) return;
    const t = warning.t;
    if (breath.visible) {
      const r = reach * (.1 + .32 * t) * (1 + .12 * Math.sin(t * t * 90));
      core.scale.setScalar(r); shell.scale.setScalar(r);
      head.updateWorldMatrix(false, true);
      mouth.copy(lower).applyMatrix4(jaw.matrix).add(upper).multiplyScalar(.5);
      breath.position.copy(mouth).addScaledVector(ahead, r * .9);     // grows forward, out of the jaws
      core.rotation.set(t * 9, t * 13, 0); shell.rotation.set(-t * 7, -t * 5, t * 6);
      embers.forEach((e, i) => {
        const p = (t * (2 + 3 * t) + i * .618) % 1, angle = i * 2.4 + p * 3;       // 0 far out, 1 swallowed
        out.set(Math.cos(angle), Math.sin(angle), .9 * Math.sin(i * 5)).normalize();
        e.position.copy(out).multiplyScalar(r + reach * 2.4 * (1 - p));
        e.lookAt(e.getWorldPosition(out).multiplyScalar(2).sub(breath.getWorldPosition(new THREE.Vector3()))); // long axis toward the mouth
        e.scale.setScalar(reach * .22 * Math.sin(p * Math.PI));
      });
    } else {
      const flare = t > .75 ? .5 + .5 * Math.sin(t * 160) : 0;                      // flickers just before it goes
      steel.emissive.setHex(0xff5030).multiplyScalar(.15 * t + .7 * flare);
      blades.forEach((b, i) => {
        const angle = i / SIDES * Math.PI * 2 + Math.PI / 2;
        const arrive = THREE.MathUtils.smoothstep(t, i * .06, .45 + i * .06);
        to.set(Math.cos(angle), Math.sin(angle), 0).multiplyScalar(reach * .75);        // open end of the spearhead
        from.copy(to).multiplyScalar(4).setZ(-reach * 3);
        b.position.lerpVectors(from, to, arrive).lerp(apex, .45);
        b.lookAt(charge.localToWorld(out.copy(apex)));
        b.scale.setScalar(reach * .8 * Math.min(1, t * 6));
      });
    }
  };
}
