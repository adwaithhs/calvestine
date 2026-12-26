// The obstacle course: one station for each kind of movement, all simple blocks. The dragon hovers in one place.
const STONE = 0x8c7b87, SAND = 0xaa9284, DARK = 0x756c80, PALE = 0xb4a08e;

export default {
  title: 'Obstacle course',
  spawn: [0, .75, -62], yaw: 0,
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
    // 6. slopes: gentle, steep but walkable, and too steep to stand on
    [[.35, 20, SAND], [.65, 29, STONE], [1.1, 38, DARK]].forEach(([angle, x, colour]) => {
      const ramp = box(7, 1, 18, colour, scene, x, Math.sin(angle) * 9, -36);
      ramp.rotation.x = -angle;
      ramp.userData.noClimb = true;
    });
  },
  beast(beast) {
    beast.position.set(-24, 20, 46);
    beast.lookAt(-6, 20, 0);
    return 1;
  },
  // the quest, in order: name, what to see happen, and where to go for it ('beast' is the dragon; none: anywhere)
  tasks: [
    ['Move', 'move', [0, 0, -54]],
    ['Jump up the steps', 'jump', [0, 1.6, -48]],
    ['Dash across the gap', 'dash', [0, 4.8, -14]],
    ['Climb the tower', 'climb', [0, 3, 3]],
    ['Climb onto the roof', 'wallToRoof', [0, 18, 3]],
    ['Climb down off the roof', 'roofToWall', [0, 18, 3.5]],
    ['Climb onto the next wall', 'adjacentWall', [-25, 3, 7]],
    ['Glide off the tower', 'glide', [0, 18, 8]],
    ['Glide into the tall wall', 'glideToWall', [30, 12, 40]],
    ['Walk up a slope', 'slope', [20, 3, -40]],
    ['Blink to the landing pad', 'blink:LAND', [36, 2, 8]],
    ['Blink onto a wall', 'blink:WALL', [30, 12, 40]],
    ['Blink onto the dragon', 'blink:RIDE', 'beast'],
    ['Blink to cling to it', 'blink:CLING', 'beast'],
    ['Blink into mid-air', 'blink:AIR'],
  ],
};
