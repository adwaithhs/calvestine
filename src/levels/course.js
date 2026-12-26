// The obstacle course: one station for each kind of movement, all simple blocks. The dragon hovers in one place.
import * as THREE from 'three';
import {FILLET} from '../movement.js';
import {route} from './course-route.js';

// the quarter circle, for looking at only: movement rounds every inner corner this way by itself
function curve(width, x, face) {
  const shape = new THREE.Shape().moveTo(0, 0).lineTo(-FILLET, 0).absarc(-FILLET, FILLET, FILLET, -Math.PI / 2, 0).lineTo(0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {depth: width, bevelEnabled: false, curveSegments: 16});
  geo.rotateY(-Math.PI / 2).translate(width / 2, 0, 0);
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({color: 0xaa9284, flatShading: true}));
  mesh.position.set(x, 0, face);
  return mesh;
}

const STONE = 0x8c7b87, SAND = 0xaa9284, DARK = 0x756c80, PALE = 0xb4a08e;

export default {
  title: 'Obstacle course',
  route,
  spawn: [0, .75, -84], yaw: 0,
  build({box, scene}) {
    box(320, 2, 320, 0x3b2f3d, scene, 0, -1, 0);
    const block = (w, h, d, x, z, colour) => box(w, h, d, colour, scene, x, h / 2, z);
    // 1. steps to jump up
    [1.6, 3.2, 4.8].forEach((h, i) => block(8, h, 6, 0, -48 + i * 8, i % 2 ? SAND : STONE));
    // 2. a gap too wide for a jump alone: dash (or glide) across to the far platform
    block(8, 4.8, 6, 0, -14, STONE);
    // 3. the tower: climb it, go round its corners, climb back down, glide off it
    block(10, 18, 10, 0, 8, PALE);
    // 4. two walls meeting in a corner, to climb from one onto the other
    block(16, 12, 2, -20, 8, DARK);
    block(2, 12, 16, -29, 1, SAND);
    // 5. a landing pad, and a wall to glide into
    block(9, 2, 9, 36, 8, STONE);
    block(2, 22, 16, 30, 40, DARK);
    // two walls to compare: one meets the ground at a right angle, the other by a quarter circle. They walk the same.
    block(8, 9, 2, 12, -63, STONE);
    block(8, 9, 2, -12, -63, STONE);
    scene.add(curve(8, -12, -64));
    // 6. slopes: gentle, steep and very steep
    [[.35, 20, SAND], [.65, 29, STONE], [1.1, 38, DARK]].forEach(([angle, x, colour]) => {
      box(7, 1, 18, colour, scene, x, Math.sin(angle) * 9, -36).rotation.x = -angle;
    });
    // 7. an overhang: up the wall and out under the slab above
    block(10, 10, 2, -22, -23, STONE);
    box(10, 1, 8, PALE, scene, -22, 10.5, -26);
  },
  beast(beast) {
    beast.position.set(-24, 20, 46);
    beast.lookAt(-6, 20, 0);
    return 1;
  },
  // the quest, in order: name, what to see happen, and where to go for it ('beast' is the dragon; none: anywhere)
  tasks: [
    ['Move', 'move', [0, 0, -66]],
    ['Surge', 'jump', [0, 4.8, -32]],
    ['Surge again in mid-air', 'surge', [0, 4.8, -14]],
    ['Walk up the tower', 'climb', [0, 3, 3]],
    ['Over the top', 'wallToRoof', [0, 18, 4]],
    ['Down a wall head first', 'roofToWall', [0, 14, 13]],
    ['Round onto the next wall', 'adjacentWall', [5, 9, 8]],
    ['Glide', 'glide', [0, 18, 8]],
    ['Walk under the overhang', 'ceiling', [-22, 10, -27]],
    ['Glide into a wall', 'glideToWall', [29, 4, 40]],
    ['Walk up a slope', 'slope', [20, 3, -40]],
    ['Blink to the landing pad', 'blink:LAND', [36, 2, 8]],
    ['Blink onto a wall', 'blink:WALL', [31, 12, 40]],
    ['Blink onto the dragon', 'blink:RIDE', 'beast'],
    ['Blink to cling to it', 'blink:CLING', 'beast'],
    ['Blink into mid-air', 'blink:AIR'],
  ],
};
