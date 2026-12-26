// The beast: the dragon model, its wing animation, and collision against its actual faces.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FLAP_SPEED = .6;          // a creature this size beats its wings slowly

export function createDragon(gltf) {
  const group = new THREE.Group();
  group.add(gltf.scene);

  const parts = [];
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const eye = o.material.name === 'dragonEye';
    o.material = new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true, emissive: eye ? 0x991008 : 0});
    o.frustumCulled = false;
    parts.push(o);
  });

  // Every part is a closed convex solid, so its face planes give an exact inside test.
  for (const m of parts) {
    const p = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry).attributes.position, tris = [], planes = [];
    for (let i = 0; i < p.count; i += 3) {
      const t = new THREE.Triangle(V().fromBufferAttribute(p, i), V().fromBufferAttribute(p, i + 1), V().fromBufferAttribute(p, i + 2));
      if (t.getArea() < 1e-6) continue;
      tris.push(t);
      const plane = t.getPlane(new THREE.Plane());
      if (!planes.some(o => o.normal.dot(plane.normal) > .999 && Math.abs(o.constant - plane.constant) < .01)) planes.push(plane);
    }
    const box = new THREE.Box3().setFromBufferAttribute(p);
    Object.assign(m.userData, {convex: {tris, planes}, wing: m.parent.name.startsWith('wing'), center: box.getCenter(V()), half: box.getSize(V()).multiplyScalar(.5)});
  }

  const groups = new Map();                       // bone and material -> its solids
  for (const m of parts) {
    const key = m.parent.uuid + m.material.emissive.getHex();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  const hide = [];                                 // what is drawn, by bone
  for (const set of groups.values()) {
    const merged = new THREE.Mesh(mergeGeometries(set.map(m => {
      m.updateMatrix();
      return m.geometry.clone().applyMatrix4(m.matrix);
    })), set[0].material.clone());
    merged.frustumCulled = false;
    set[0].parent.add(merged);
    hide.push({mesh: merged, bone: set[0].parent.name, base: merged.material.emissive.clone()});
    for (const m of set) { m.visible = false; Object.assign(m.material, {polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1}); }
  }

  const mixer = new THREE.AnimationMixer(gltf.scene);
  const clip = n => mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, n));
  const flap = clip('flap'), glide = clip('glide');
  flap.play(); glide.play(); glide.setEffectiveWeight(0);
  flap.setEffectiveTimeScale(FLAP_SPEED);

  let flapping = 1;
  // climbing: beat the wings. sinking: hold them out.
  function animate(dt, climb) {
    const want = climb > -.15 ? 1 : .12;
    flapping += (want - flapping) * (1 - Math.exp(-1.5 * dt));
    flap.setEffectiveWeight(flapping);
    glide.setEffectiveWeight(1 - flapping);
    for (const [bone, q] of posed) bone.quaternion.multiply(q.invert());   // take last frame's pose change off
    posed.length = 0;
    mixer.update(dt);
    pose();
  }

  // ---- warnings: a charge is being built up. kind is 'breath' or 'charge', t runs from 0 to 1.
  let warning = null, clock = 0;
  const posed = [], euler = new THREE.Euler(), glow = new THREE.Color();
  const BREATH = {waist: .0, chest: .0, neck1: .2, neck2: .34, neck3: .48, head: .62, jaw: .62};
  function bend(name, x, z = 0) {
    const bone = gltf.scene.getObjectByName(name), q = new THREE.Quaternion().setFromEuler(euler.set(x, 0, z));
    bone.quaternion.multiply(q); posed.push([bone, q]);
  }
  function pose() {
    const k = warning ? THREE.MathUtils.smoothstep(warning.t, 0, .6) : 0;
    gltf.scene.rotation.x = 0; gltf.scene.position.set(0, 0, 0);
    if (!warning) return;
    if (warning.kind === 'breath') {          // head drawn up and back, jaws opening
      bend('neck1', -.45 * k); bend('neck2', -.3 * k); bend('neck3', .3 * k); bend('head', .35 * k); bend('jaw', .65 * k);
    } else {                                  // the whole body coils: rears back, neck folded, wings high
      gltf.scene.rotation.x = -.4 * k; gltf.scene.position.set(0, 1.5 * k, -4 * k);
      bend('neck1', -.5 * k); bend('neck2', -.2 * k); bend('neck3', .6 * k); bend('head', .35 * k);
      bend('wing_L', 0, .45 * k); bend('wing_R', 0, -.45 * k);
      for (let i = 1; i < 5; i++) bend('tail' + i, .18 * k);
    }
  }
  function warn(next) {
    warning = next;
    for (const {mesh, bone, base} of hide) {
      mesh.material.emissive.copy(base);
      if (!warning) continue;
      const t = warning.t, beat = .5 + .5 * Math.sin(t * t * 55);             // pulses faster as it nears
      if (warning.kind === 'breath') {                                           // heat climbs from chest to mouth
        if (!(bone in BREATH)) continue;
        const heat = THREE.MathUtils.clamp((t - BREATH[bone] * .9) * 2.6, 0, 1);
        mesh.material.emissive.lerp(glow.set(t > .85 ? 0xffc040 : 0xd85a08), heat * (.7 + .3 * beat));
      } else {                                                  // short flashes over the whole hide, own colours between
        mesh.material.emissive.lerp(glow.set(0xc8d8ff), Math.min(1, t * 1.6) * beat ** 5 * .6);
      }
    }
  }

  const spot = V(), nearPoint = V(), local = V();
  // The point of the dragon's hide closest to a world position.
  function nearest(at, within = Infinity) {
    const hit = {distance: within, point: V(), part: null};
    for (const m of parts) {
      const {convex, center, half} = m.userData;
      if (m.localToWorld(spot.copy(center)).distanceTo(at) - half.length() > hit.distance) continue;
      m.worldToLocal(local.copy(at));
      for (const t of convex.tris) {
        const d = t.closestPointToPoint(local, nearPoint).distanceTo(local);
        if (d < hit.distance) { hit.distance = d; hit.part = m; hit.point.copy(nearPoint); }
      }
    }
    hit.part?.localToWorld(hit.point);
    return hit;
  }

  const lit = new Map();
  function flash(part) { lit.set(part, {t: .15, was: lit.get(part)?.was ?? part.material.emissive.getHex()}); part.material.emissive.set(0xbb8866); part.visible = true; }
  function fade(dt) {
    for (const [part, f] of lit) if ((f.t -= dt) <= 0) { part.material.emissive.setHex(f.was); part.visible = false; lit.delete(part); }
  }

  return {group, parts, animate, warn, nearest, flash, fade};
}

const tmp = V(), best = V();
// Pushes a sphere (centre given in the part's space) out of one convex part. Returns the push direction, or null.
export function pushOut(part, centre, radius) {
  const {tris, planes} = part.userData.convex;
  let deepest = -Infinity, face;
  for (const p of planes) {
    const d = p.distanceToPoint(centre);
    if (d >= radius) return null;                 // wholly beyond one face: no contact
    if (d > deepest) { deepest = d; face = p; }
  }
  if (deepest <= 0) {                             // the centre is inside: leave by the nearest face
    centre.addScaledVector(face.normal, radius - deepest);
    return face.normal.clone();
  }
  let near = Infinity;
  for (const t of tris) {
    t.closestPointToPoint(centre, tmp);
    const d = tmp.distanceToSquared(centre);
    if (d < near) { near = d; best.copy(tmp); }
  }
  const dist = Math.sqrt(near);
  if (dist >= radius || dist < 1e-6) return null;
  const n = centre.clone().sub(best).divideScalar(dist);
  centre.copy(best).addScaledVector(n, radius);
  return n;
}
