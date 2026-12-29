// A flying course for the dragon: upright blocks as buildings, and rings to fly through in order. The dragon is the
// size of its wingspan, about 22 units, so every gap is wider than that. view/pilot.js flies it.
import * as THREE from 'three';

// the dragon against a wall: how far from its middle, sideways and up or down. The wingtips reach further and may brush.
const WIDE = 8, TALL = 3.5, RING = 9;

// [x, z, width, height, depth]. It starts at x = 0 heading along +x, 30 up.
const BUILDINGS = [
  // slalom: three towers on the line, passed on alternate sides
  [70, 0, 14, 60, 14], [130, 0, 14, 66, 14], [190, 0, 14, 56, 14],
  // a wall to climb over
  [250, 0, 12, 48, 90],
  // two blocks with a gap between them, to drop into
  [380, -28, 18, 44, 26], [380, 28, 18, 52, 26],
  // a tower to go round at the end, and back over the roofs
  [460, 0, 20, 70, 20],
  // the rest of the town, to judge distance by
  [40, -70, 22, 30, 22], [40, 70, 18, 44, 18], [110, -75, 16, 52, 16], [150, 72, 26, 24, 20], [215, -70, 18, 38, 30],
  [230, 80, 14, 62, 14], [320, -60, 24, 26, 24], [320, 62, 20, 40, 20], [430, -72, 18, 34, 18], [440, 75, 26, 22, 26],
  [520, -40, 16, 46, 16], [515, 45, 22, 30, 22], [-40, -45, 18, 26, 18], [-35, 50, 16, 36, 16],
];
// [x, height, z]
const GATES = [[70, 30, 26], [130, 30, -26], [190, 30, 26], [250, 62, 0], [320, 18, 0], [380, 18, 0],
  [460, 30, 34], [500, 40, 0], [430, 66, -46]];

export function createDragonCourse(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const buildings = BUILDINGS.map(([x, z, w, h, d], i) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({color: [0x6f7d8c, 0x56626f, 0x8592a0][i % 3], flatShading: true, transparent: true}));
    mesh.position.set(x, h / 2, z);
    group.add(mesh);
    return {mesh, box: new THREE.Box3().setFromObject(mesh)};
  });
  const gates = GATES.map(([x, y, z], i) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(RING, .5, 4, 8), new THREE.MeshBasicMaterial({color: 0x589dd6, transparent: true}));
    mesh.position.set(x, y, z);
    // square on to the way you come to it
    const [px, py, pz] = i ? GATES[i - 1] : [0, 30, 0];
    mesh.lookAt(px, y, pz);
    group.add(mesh);
    return mesh;
  });

  let next = 0, hits = 0, time = 0, touching = false, clear = 9;      // clear: seconds since it last touched
  const near = new THREE.Vector3(), away = new THREE.Vector3(), ray = new THREE.Ray();
  function paint() {
    gates.forEach((g, i) => {
      g.visible = i >= next;
      g.material.opacity = i === next ? 1 : .25;
      g.material.color.set(i === next ? 0xe6ebf1 : 0x589dd6);
    });
  }
  function reset() { next = hits = time = 0; touching = false; clear = 9; paint(); }
  reset();

  // after each step of the flight: walls stop it, and rings are counted. pos and vel are the dragon's own.
  function update(pos, vel, dt) {
    if (next < gates.length) time += dt;
    let against = false;
    for (const {box} of buildings) {
      box.clampPoint(pos, near);
      away.subVectors(pos, near);
      // measured in a squashed space, so that it can pass closer over a roof than past a wall
      away.y *= WIDE / TALL;
      let d = away.length();
      if (d >= WIDE) continue;
      against = true;
      if (d < 1e-3) {                                        // the middle is inside: out through the nearest side
        const out = [[pos.x - box.min.x, -1, 0, 0], [box.max.x - pos.x, 1, 0, 0], [box.max.y - pos.y, 0, 1, 0],
          [pos.z - box.min.z, 0, 0, -1], [box.max.z - pos.z, 0, 0, 1]].sort((a, b) => a[0] - b[0])[0];
        away.set(out[1], out[2], out[3]);
        pos.addScaledVector(away, out[0] + (out[2] ? TALL : WIDE));
      } else {
        away.divideScalar(d);
        pos.x += away.x * (WIDE - d);
        pos.y += away.y * (WIDE - d) * TALL / WIDE;
        pos.z += away.z * (WIDE - d);
      }
      const into = vel.dot(away);
      if (into < 0) vel.addScaledVector(away, -into * (touching ? 1 : 1.3));   // the first touch throws it back a little
    }
    if (against && clear > 1) hits++;                        // scraping along one wall is one hit
    clear = against ? 0 : clear + dt;
    touching = against;
    if (next < gates.length && pos.distanceTo(gates[next].position) < RING) { next++; paint(); }
  }

  // buildings between the camera and the dragon are seen through
  function see(camera, pos) {
    const far = camera.position.distanceTo(pos);
    ray.origin.copy(camera.position);
    ray.direction.subVectors(pos, camera.position).normalize();
    for (const {mesh, box} of buildings) {
      const hit = box.containsPoint(camera.position) || ray.intersectBox(box, near) && near.distanceTo(camera.position) < far;
      mesh.material.opacity = hit ? .16 : 1;
      mesh.material.depthWrite = !hit;
    }
  }

  // where the next ring is, as seen looking along yaw
  function status(pos, yaw) {
    if (next >= gates.length) return `course done in ${time.toFixed(0)} s, ${hits} hits`;
    const d = away.subVectors(gates[next].position, pos), ahead = d.x * Math.sin(yaw) + d.z * Math.cos(yaw),
      left = d.x * Math.cos(yaw) - d.z * Math.sin(yaw);
    const part = (v, plus, minus) => `${Math.abs(v).toFixed(0)} ${v < 0 ? minus : plus}`;
    return `ring ${next + 1}/${gates.length}  ${time.toFixed(0)} s  ${hits} hits\n${part(ahead, 'ahead', 'behind')}, ` +
      `${part(left, 'left', 'right')}, ${part(d.y, 'up', 'down')}`;
  }

  return {group, buildings, gates, update, see, status, reset, get next() { return next; }, get hits() { return hits; }};
}
