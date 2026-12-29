// The player: the wraith model, its floating daggers, and the dagger it throws.
import * as THREE from 'three';
import {createCloth, createLag} from './motion.js';
import {createCloakTrail, HOVER} from './cloak-trail.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// A dagger is built from dozens of little solids, each rune stroke included: draw them as one mesh per material.
function weld(node) {
  node.updateMatrixWorld(true);
  const toNode = node.matrixWorld.clone().invert(), byMaterial = new Map(), meshes = [];
  node.traverse(o => o.isMesh && meshes.push(o));
  for (const m of meshes) {
    const g = m.geometry.clone().applyMatrix4(toNode.clone().multiply(m.matrixWorld));
    const flat = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(flat.attributes)) if (name !== 'position' && name !== 'normal') flat.deleteAttribute(name);
    if (!byMaterial.has(m.material)) byMaterial.set(m.material, []);
    byMaterial.get(m.material).push(flat);
  }
  node.clear();
  for (const [material, list] of byMaterial) node.add(new THREE.Mesh(mergeGeometries(list), material));
}

function relight(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m.name === 'frontBlack') Object.assign(m, {polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2});
    if (m.map) m.map.anisotropy = 8;
  });
}

export function createWraith(gltf) {
  const group = new THREE.Group();
  const inner = gltf.scene.getObjectByName('wraithRoot'), cloak = gltf.scene.getObjectByName('body');
  relight(gltf.scene);
  group.add(gltf.scene);

  // Each dagger hangs from a pivot on the body's axis, so that a strike can sweep it round the front.
  const daggers = ['daggerA', 'daggerB'].map(n => {
    const d = gltf.scene.getObjectByName(n), pivot = new THREE.Group();
    weld(d);
    inner.add(pivot); pivot.add(d);
    return {pivot, d, home: d.position.clone(), scale: d.scale.x};
  });

  // the thrown dagger: a larger copy that points along +Z, so that lookAt() aims the blade
  const thrown = new THREE.Group();
  const blade = daggers[0].d.clone();
  blade.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1));
  blade.scale.setScalar(3.4);
  blade.traverse(o => o.isMesh && (o.material = o.material.clone()));   // stays solid while the body fades
  
  blade.position.sub(new THREE.Box3().setFromObject(blade).getCenter(new THREE.Vector3()));
  thrown.add(blade);
  // a tapering red streak behind it, so the eye can follow the flight
  const streak = new THREE.Mesh(
    new THREE.ConeGeometry(.2, 4.5, 6, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -3),
    new THREE.MeshBasicMaterial({color: 0xff4a3a, transparent: true, opacity: .45, depthWrite: false}));
  thrown.add(streak);

  // a red slash behind each blade while it cuts: a ribbon through where its hilt and tip have just been
  const SPAN = 7, slashes = daggers.map(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SPAN * 6), 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(SPAN * 8), 4));
    geo.setIndex(Array.from({length: SPAN - 1}, (_, k) => [2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2]).flat());
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide}));
    mesh.frustumCulled = false;
    group.add(mesh);
    return {mesh, trail: []};
  });
  function slash(cutting) {
    group.updateMatrixWorld(true);
    daggers.forEach(({d}, i) => {
      const {mesh, trail} = slashes[i];
      if (cutting) trail.unshift([.2, .57].map(y => group.worldToLocal(d.localToWorld(new THREE.Vector3(0, y, 0)))));
      else trail.pop();
      trail.length = Math.min(trail.length, SPAN);
      mesh.visible = trail.length > 1;
      const pos = mesh.geometry.attributes.position, col = mesh.geometry.attributes.color;
      for (let k = 0; k < SPAN; k++) {
        const pair = trail[Math.min(k, trail.length - 1)];
        if (!pair) continue;
        pair.forEach((v, e) => { pos.setXYZ(2 * k + e, v.x, v.y, v.z); col.setXYZW(2 * k + e, 1, .12 + e * .25, .08, (1 - k / (SPAN - 1)) * (e ? .9 : .35)); });
      }
      pos.needsUpdate = col.needsUpdate = true;
    });
  }

  const materials = new Set();
  group.traverse(o => o.isMesh && materials.add(o.material));
  let faded = false, time = 0, regrow = 1;
  const sway = createCloth(cloak), lag = createLag(), height = inner.position.y;
  // the surface is one player radius below the group's middle
  const trail = createCloakTrail(cloak, (-.75 - height) / inner.scale.y), local = new THREE.Vector3(), turn = new THREE.Quaternion();
  const AXIS = new THREE.Vector3(0, 1, 0), tilt = new THREE.Quaternion(), rest = daggers.map(({d}) => d.quaternion.clone());

  // surface: {on, crouch, foot, up, heading, under} from the upper body (body.js)
  function update(real, {velocity, attack, throwing, gliding = false, surface = {on: 0}}) {
    if (surface.still) { sway.reset(); lag.reset(); time = 0; }
    // the upper body first: how high it stands. Then the cloak trail, which only follows it
    inner.position.y = height + HOVER - trail.dip * inner.scale.y * (surface.crouch || 0);
    trail.update(real, surface);
    if (trail.amount > .001) trail.place();
    // velocity as the body sees it
    local.copy(velocity).applyQuaternion(group.getWorldQuaternion(turn).invert());
    sway(local.multiplyScalar(1 - trail.amount * .8), real, trail, gliding);
    const behind = lag(local, real);
    time += real;
    if (throwing) regrow = 0; else regrow = Math.min(1, regrow + real * 4);     // daggers are endless
    daggers.forEach(({pivot, d, home, scale}, i) => {
      const side = i ? -1 : 1;
      // a strike: draw back, then cross in front, one blade just after the other
      const u = attack > 0 ? THREE.MathUtils.clamp((1 - attack / .3) * 1.25 - i * .25, 0, 1) : 0;
      const back = Math.sin(Math.min(1, u / .3) * Math.PI) * (u < .3 ? 1 : 0), cut = u < .3 ? 0 : Math.sin((u - .3) / .7 * Math.PI);
      const s = Math.sign(home.x);
      pivot.rotation.y = s * back * .5 - s * cut * 1.9;
      d.position.set(home.x / (1 + cut * .25), home.y + Math.sin(time * 2.3 + side) * .09 + back * .5 - cut * .75, home.z + cut * .9)
        .addScaledVector(behind, 1 / inner.scale.x * .45);
      d.quaternion.copy(rest[i]).premultiply(tilt.setFromAxisAngle(AXIS, -s * cut * .9));
      d.scale.setScalar(scale * (i === 0 ? Math.max(.001, throwing ? 0 : regrow) : 1));
    });
    slash(attack > 0 && attack < .24);
    if (faded !== throwing) {
      faded = throwing;
      for (const m of materials) { m.transparent = faded; m.opacity = faded ? .18 : 1; m.needsUpdate = true; }
    }
  }
  // forget all motion: for when the body is put somewhere else in one go
  function reset() { trail.reset(); sway.reset(); lag.reset(); for (const s of slashes) s.trail.length = 0; }
  return {group, thrown, update, reset};
}
