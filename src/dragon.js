// The beast: the dragon model, its wing animation, and collision against its actual faces.
import * as THREE from 'three';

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
    mixer.update(dt);
  }

  // Bounds, in a bone's own space, of the solids it carries.
  function bounds(name) {
    const bone = gltf.scene.getObjectByName(name), box = new THREE.Box3();
    for (const m of parts) {
      let o = m; const local = new THREE.Matrix4();
      while (o && o !== bone) { o.updateMatrix(); local.premultiply(o.matrix); o = o.parent; }
      if (o !== bone || (m !== bone && m.parent !== bone)) continue;
      m.geometry.computeBoundingBox();
      box.union(m.geometry.boundingBox.clone().applyMatrix4(local));
    }
    return {bone, box};
  }

  return {group, parts, animate, bounds};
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
