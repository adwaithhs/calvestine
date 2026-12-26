// The dusk sky and lights, shared by the game and the view pages so that colours match everywhere.
// Warm haze at the horizon, indigo overhead. Nothing green or saturated, so the dragon and the wraith stand out.
import * as THREE from 'three';

const HORIZON = 0xc9958a, MID = 0x77618a, ZENITH = 0x2c3158;

export function addAtmosphere(scene) {
  scene.background = new THREE.Color(HORIZON);
  scene.fog = new THREE.Fog(HORIZON, 90, 300);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16),
    new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false}));
  const p = sky.geometry.attributes.position, a = new THREE.Color(HORIZON), b = new THREE.Color(MID), z = new THREE.Color(ZENITH), col = [];
  for (let i = 0; i < p.count; i++) {
    const h = Math.max(0, p.getY(i) / 400), c = h < .25 ? a.clone().lerp(b, h / .25) : b.clone().lerp(z, Math.min(1, (h - .25) / .5));
    col.push(c.r, c.g, c.b);
  }
  sky.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  sky.renderOrder = -1; sky.frustumCulled = false;
  const sun = new THREE.DirectionalLight(0xffcb98, 2.6); sun.position.set(60, 55, 25);
  const fill = new THREE.DirectionalLight(0x9a92e8, .9); fill.position.set(-30, 20, -40);
  scene.add(sky, new THREE.HemisphereLight(0xd8d2f4, 0x523c46, 2.5), sun, fill);
  return sky;
}
