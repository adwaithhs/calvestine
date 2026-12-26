// The game's level: blocks of a city, and the dragon circling over it.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export default {
  spawn: [0, 17, 0], yaw: 0,
  build({box, scene}) {
    box(320, 2, 320, 0x3b2f3d, scene, 0, -1, 0);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, shades = [0x8c7b87, 0xaa9284, 0x756c80, 0xb4a08e];
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
      const start = i === 0 && j === 0;
      if (!start && rnd() < .18) continue;
      const w = 9 + rnd() * 7, d = 9 + rnd() * 7, h = start ? 16 : 6 + rnd() * 24;
      box(w, h, d, shades[(rnd() * 4) | 0], scene, i * 24, h / 2, j * 24);
    }
  },
  // where the dragon is at time t; returns how much it is climbing, which sets how hard it flaps
  beast(beast, t) {
    const u = t * .08, at = u => V(Math.sin(u) * 52, 36 + Math.sin(u * 2.3) * 4, Math.cos(u) * 52);
    beast.position.copy(at(u)); beast.lookAt(at(u + .02));
    beast.rotateZ(-.14);
    return Math.cos(u * 2.3);
  },
};
