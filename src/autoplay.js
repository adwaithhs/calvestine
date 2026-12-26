// Plays a level by itself from a script, with play, pause, single frame and restart, and a readout of where it is.
// A route is a generator: each value it yields is one fixed step of 1/60 s, saying which keys are held.
import {icons, show} from './icons.js';

const FPS = 60;
const still = {x: 0, y: 0, jump: false};

export function createAutoplay(route, api) {
  const el = document.getElementById('auto'), text = el.querySelector('span');
  const missed = [];
  let script, frame = 0, running = false, done = false, label = '', owed = 0;
  const auto = {active: false, input: still, get frame() { return frame; }, get done() { return done; }, get label() { return label; }, missed};

  function restart() {
    api.restart(); frame = 0; owed = 0; done = false; label = ''; missed.length = 0; auto.input = still; auto.active = true;
    script = route({
      ...api,
      say: s => { label = s; },
      missed: () => missed.push(`${label} @${frame}`),     // a step that did not get where it meant to
      hold: (x = 0, y = 0, jump = false) => (auto.input = {x, y, jump}),
    });
    api.run();
  }
  const open = () => { if (!auto.active || done) restart(); else api.run(); };
  auto.toggle = () => { const was = running && auto.active; open(); running = !was; };
  auto.step = () => { open(); running = false; owed = 1; };
  // how many fixed steps to run for this much real time
  auto.due = real => {
    if (running) owed += real * FPS;
    const n = Math.floor(owed + 1e-6); owed -= n;
    return Math.min(n, 4);
  };
  auto.advance = () => {
    if (done) return;
    const next = script.next();
    if (next.done) { done = true; running = false; auto.input = still; label = 'Finished'; }
    else frame++;
  };
  auto.show = () => {
    const time = (frame / FPS).toFixed(2), p = api.P;
    show(el.querySelector('[data-a=toggle]'), running && !done ? icons.pause : icons.play);
    for (const b of el.querySelectorAll('[data-a=restart],[data-a=quit]')) b.style.display = auto.active ? '' : 'none';
    text.textContent = auto.active
      ? `${time} s  frame ${frame}\n${label}\n${api.state()}  ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`
      : 'Autoplay';
  };

  el.style.display = 'flex';
  for (const name of ['step', 'restart']) el.querySelector(`[data-a=${name}]`).innerHTML = icons[name];
  el.querySelector('[data-a=quit]').innerHTML = icons.close;
  el.addEventListener('click', e => {
    const button = e.target.closest('button'), a = button?.dataset.a;
    button?.blur();           // so that Space does not press it again
    if (a === 'toggle') auto.toggle();
    else if (a === 'step') auto.step();
    else if (a === 'restart') { restart(); running = true; }
    else if (a === 'quit') { auto.active = running = false; auto.input = still; api.quit(); }
  });
  return auto;
}
