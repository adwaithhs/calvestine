// A small panel of performance figures. Tapping it switches likely causes of slowness off, to compare on a real device.
const MODES = ['all on', 'slow-mo tint off', 'half resolution'];

// modes: what a tap cycles through (the game's by default). more: further lines from the page, shown first.
export function createDebug(renderer, resize, modes = MODES) {
  const panel = document.getElementById('dbg'), full = renderer.getPixelRatio();
  let mode = 0, last = 0, since = 0, frames = 0, worst = 0, cpu = 0, draw = 0;
  panel.addEventListener('pointerdown', e => {
    e.stopPropagation();
    mode = (mode + 1) % modes.length;
    const tint = document.getElementById('slow');
    if (tint) tint.style.visibility = modes[mode] === 'slow-mo tint off' ? 'hidden' : '';
    renderer.setPixelRatio(modes[mode] === 'half resolution' ? full / 2 : full);
    resize();
    since = 1e9;      // refresh at once
  });

  function frame(now, on, cpuMs, drawMs, speed, more = '') {
    panel.style.display = on ? 'block' : 'none';
    const gap = last ? now - last : 16;
    last = now; since += gap; frames++; cpu += cpuMs; draw += drawMs; worst = Math.max(worst, gap);
    if (!on || since < 500) return;
    const {calls, triangles} = renderer.info.render, c = renderer.domElement;
    const fps = since < 1e8 ? Math.round(frames * 1000 / since) : '--';
    panel.textContent = more + `${fps} fps  ${speed}\nworst ${worst.toFixed(0)} ms\nscript ${(cpu / frames).toFixed(1)} ms\ndraw ${(draw / frames).toFixed(1)} ms\n` +
      `${calls} calls ${(triangles / 1000).toFixed(1)}k tris\n${c.width}x${c.height}\ntap: ${modes[mode]}`;
    since = frames = cpu = draw = worst = 0;
  }
  return {frame};
}
