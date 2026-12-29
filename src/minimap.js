// A small round map, turned so that the top is the way the camera looks. Blocks are drawn from their footprints.
import * as THREE from 'three';

const RANGE = 45;      // world units from the middle to the rim

export function createMinimap(canvas, colliders) {
  const g = canvas.getContext('2d'), size = canvas.width, half = size / 2, k = half / RANGE;
  const blocks = colliders.filter(m => !m.userData.convex && m.userData.half.x < 100).map(m => {
    const h = m.userData.half;
    return {
      corners: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => m.localToWorld(new THREE.Vector3(x * h.x, h.y, z * h.z))),
      top: m.getWorldPosition(new THREE.Vector3()).y + h.y,
    };
  }).sort((a, b) => a.top - b.top);
  const ahead = new THREE.Vector3();

  return function draw(camera, player, heading, target, beast) {
    camera.getWorldDirection(ahead);
    const a = Math.atan2(ahead.x, ahead.z), sin = Math.sin(a), cos = Math.cos(a);
    const at = p => {
      const dx = p.x - player.x, dz = p.z - player.z;
      return [half + (dz * sin - dx * cos) * k, half - (dx * sin + dz * cos) * k];
    };
    // anything beyond the rim is held on it, so that you always know which way to go
    const held = p => {
      const [x, y] = at(p), d = Math.hypot(x - half, y - half), max = half - 7;
      return d > max ? [half + (x - half) * max / d, half + (y - half) * max / d] : [x, y];
    };
    g.clearRect(0, 0, size, size);
    g.save();
    g.beginPath(); g.arc(half, half, half - 1, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#0b0f13cc'; g.fillRect(0, 0, size, size);
    g.strokeStyle = '#0008';
    for (const b of blocks) {
      g.beginPath(); b.corners.forEach((c, i) => g[i ? 'lineTo' : 'moveTo'](...at(c))); g.closePath();
      const shade = Math.min(1, b.top / 20);      // higher is lighter
      g.fillStyle = `rgb(${90 + 100 * shade},${80 + 90 * shade},${105 + 85 * shade})`;
      g.fill(); g.stroke();
    }
    g.restore();
    g.strokeStyle = '#863737'; g.lineWidth = 2; g.beginPath(); g.arc(half, half, half - 1, 0, Math.PI * 2); g.stroke(); g.lineWidth = 1;

    const dot = (p, colour, r) => { g.fillStyle = colour; g.beginPath(); g.arc(...held(p), r, 0, Math.PI * 2); g.fill(); };
    dot(beast, '#ff6b78', 5);
    if (target) { dot(target, '#000', 8); dot(target, '#ffd34d', 6); }
    // you: an arrow pointing the way you face
    g.save(); g.translate(half, half); g.rotate(a - heading);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7); g.closePath(); g.fill();
    g.restore();
  };
}
