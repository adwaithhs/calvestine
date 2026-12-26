// The player: the wraith model, its floating daggers, and the dagger it throws.
import * as THREE from 'three';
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

  const materials = new Set();
  group.traverse(o => o.isMesh && materials.add(o.material));
  let faded = false, time = 0, regrow = 1;

  function update(real, {speed, attack, throwing}) {
    time += real;
    if (throwing) regrow = 0; else regrow = Math.min(1, regrow + real * 4);     // daggers are endless
    daggers.forEach(({pivot, d, home, scale}, i) => {
      const side = i ? -1 : 1;
      pivot.rotation.y = attack > 0 ? -Math.sign(home.x) * Math.sin(attack / .3 * Math.PI) * 1.6 : 0;
      d.position.y = home.y + Math.sin(time * 2.3 + side) * .09;
      d.scale.setScalar(scale * (i === 0 ? Math.max(.001, throwing ? 0 : regrow) : 1));
    });
    cloak.scale.z = 1 + Math.min(speed * .025, .8);
    if (faded !== throwing) {
      faded = throwing;
      for (const m of materials) { m.transparent = faded; m.opacity = faded ? .18 : 1; m.needsUpdate = true; }
    }
  }
  return {group, thrown, update};
}
