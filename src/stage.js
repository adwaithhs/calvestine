// The night sky and lights, shared by the game and the view pages so that colours match everywhere.
// The theme's slate: pale enough at the horizon to show a dark figure against, near black overhead. No warm tones, and
// nothing saturated, so the dragon and the wraith stand out.
import * as THREE from 'three';

const HORIZON = 0x5c6d7e, MID = 0x2b3947, ZENITH = 0x0b0f13;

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
  const sun = new THREE.DirectionalLight(0xe4ecf7, 2.4); sun.position.set(60, 55, 25);
  const fill = new THREE.DirectionalLight(0x7f9cc4, 1); fill.position.set(-30, 20, -40);
  scene.add(sky, new THREE.HemisphereLight(0xc9d6e6, 0x2c333c, 2.5), sun, fill);
  return sky;
}
