// Charge warnings, drawn as separate geometry so the dragon keeps its own colours.
import * as THREE from 'three';
import {createBolt, BOLT, jumble} from './bolt.js';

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

  // ---- charged burst: arcs crawl over the whole hide, where whoever is riding it stands, thicker and faster until it
  // lets go: bolts out every way and a jagged ring spreading flat.
  const burst = createBurst(body, {yellow, white});

  return function update(warning) {
    breath.visible = warning?.kind === 'breath';
    burst.group.visible = warning?.kind === 'burst';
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
        const forks = i % 2 ? 0 : BOLT.forks;                     // every other one is forked
        bolt.shape(from, way.multiplyScalar(r * .8), seed + 5, BOLT, forks);
      });
    } else burst.update(t);
  };
}

// Where the arcs run: from bone to bone along the spine, out along the wings and down the legs.
const SPINE = ['head', 'neck3', 'neck2', 'neck1', 'chest', 'waist', 'hips', 'tail1', 'tail2', 'tail3', 'tail4'];
const limbs = S => [['chest', `wing_${S}`, `wingfore_${S}`, `wingtip_${S}`, `wingtip_${S}+`],
  ['chest', `arm_${S}`, `forearm_${S}`, `paw_${S}`], ['hips', `thigh_${S}`, `shin_${S}`, `foot_${S}`]];
const RELEASE = .85, RAYS = 18, RING = 14, JUMPS = 7;

function createBurst(body, {yellow, white}) {
  body.updateWorldMatrix(true, true);
  const toBody = body.matrixWorld.clone().invert();
  // a point on the skin of a bone's own solids, kept in the bone's frame so that it rides along. A trailing + on the
  // name asks for the far end of it (the wingtips).
  const anchor = new Map();
  function find(key) {
    if (anchor.has(key)) return anchor.get(key);
    const end = key.endsWith('+'), bone = body.getObjectByName(end ? key.slice(0, -1) : key), points = [];
    for (const m of bone.children) if (m.isMesh) {
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(toBody));
    }
    const wing = key.startsWith('wing');
    const score = p => end ? Math.abs(p.x) : wing ? p.y : p.y - Math.abs(p.x) * .6;     // on top, near the middle
    const best = points.reduce((a, p) => score(p) > score(a) ? p : a);
    best.y += .35;                                                                      // just clear of the hide
    const found = {bone, local: bone.worldToLocal(body.localToWorld(best.clone())), at: new THREE.Vector3()};
    anchor.set(key, found);
    return found;
  }
  const links = [];                                          // head to tail first, then out along each limb
  const chain = (names, start) => names.slice(1).forEach((name, i) => links.push({a: find(names[i]), b: find(name), order: start + i / 16}));
  chain(SPINE, 0);
  for (const S of ['L', 'R']) limbs(S).forEach((names, i) => chain(names, .2 + i * .15));
  const points = [...anchor.values()];

  const group = new THREE.Group();
  body.add(group);
  const make = i => { const bolt = createBolt(i % 3 ? yellow : white); group.add(bolt.mesh); return bolt; };
  const arcs = links.map((l, i) => make(i)), jumps = Array.from({length: JUMPS}, (_, i) => make(i)),
    rays = Array.from({length: RAYS}, (_, i) => make(i)), ring = Array.from({length: RING}, (_, i) => make(i));
  const centre = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
  // a bolt of a given radius, whatever its length
  function draw(bolt, a, b, seed, radius, forks = 0) {
    bolt.shape(a, b, seed, {...BOLT, kinks: 5, zigzag: .9, thickness: radius / Math.max(a.distanceTo(b), .5)}, forks);
    bolt.mesh.visible = true;
  }

  function update(t) {
    body.updateWorldMatrix(true, true);
    const inverse = body.matrixWorld.clone().invert();
    for (const p of points) p.at.copy(p.local).applyMatrix4(p.bone.matrixWorld).applyMatrix4(inverse);
    for (const bolt of group.children) bolt.visible = false;
    const u = THREE.MathUtils.clamp((t - RELEASE) / (1 - RELEASE), 0, 1);
    const flash = Math.floor(t * t * 90);                    // new paths, ever faster
    if (!u) {
      const charge = t / RELEASE;
      links.forEach((l, i) => {
        if (charge < l.order * .7) return;                                  // it spreads from the head
        if (jumble(flash * 13 + i * 7) > .75 - charge) return;              // and crawls: not all at once
        const pulse = Math.max(0, 1 - Math.abs((charge * 4) % 1 - l.order) * 6);
        draw(arcs[i], l.a.at, l.b.at, flash * 31 + i * 17, .1 + .3 * charge + .25 * pulse, charge > .6 ? 1 : 0);
      });
      for (let i = 0; i < JUMPS && i < (charge - .5) * 2 * JUMPS; i++) {
        const pick = k => points[Math.floor(Math.abs(jumble(flash * 7 + i * 11 + k)) * points.length)];
        const a = pick(1), b = pick(2);
        if (a !== b) draw(jumps[i], a.at, b.at, flash * 5 + i, .12 + .2 * charge, 2);
      }
    } else {
      centre.copy(find('chest').at).lerp(find('hips').at, .5);
      const thin = .6 * (1 - u * .8), out = 6 + 40 * Math.sqrt(u);
      rays.forEach((bolt, i) => {
        const y = 1 - 2 * (i + .5) / RAYS, a = i * 2.4, flat = Math.sqrt(1 - y * y);
        to.set(Math.cos(a) * flat, y, Math.sin(a) * flat).multiplyScalar(out * (1 + .2 * jumble(i + flash))).add(centre);
        from.copy(to).sub(centre).multiplyScalar(.45 * u).add(centre);      // the tail of each leaves the body
        draw(bolt, to, from, flash + i * 19, thin, 2);
      });
      const at = (k, v) => v.set(Math.cos(k / RING * Math.PI * 2), .03 * jumble(k + flash), Math.sin(k / RING * Math.PI * 2))
        .multiplyScalar(out * 1.15 * (1 + .08 * jumble(k * 3 + flash))).add(centre);
      ring.forEach((bolt, i) => draw(bolt, at(i, from), at((i + 1) % RING, to), flash + i * 23, thin * 1.4));
    }
  }
  return {group, update};
}
