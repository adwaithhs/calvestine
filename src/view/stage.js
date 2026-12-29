// Common frame for a view page: one model, an orbit camera with fixed viewpoints, and rows of buttons.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {addAtmosphere} from '../stage.js';

// how much of the window the button panel takes: off the right side on a wide screen, off the bottom on a narrow one
export function covered(bar) {
  const beside = bar.offsetWidth < innerWidth * .6;
  return beside ? {x: bar.classList.contains('closed') ? 0 : bar.offsetWidth, y: 0} : {x: 0, y: bar.offsetHeight};
}

export function createStage({distance, height = 0}) {
  const renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, .1, 900);
  addAtmosphere(scene);
  scene.fog = null;
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;                              // two fingers only zoom, so the model cannot be lost
  const bar = document.getElementById('bar');
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    const {x, y} = covered(bar);
    camera.setViewOffset(innerWidth, innerHeight, x / 2, y / 2, innerWidth, innerHeight);   // centre the model in what the buttons leave
  };
  addEventListener('resize', resize);
  new ResizeObserver(resize).observe(bar); resize();

  let zoom = 1;                                           // further off while there is scenery to see
  const look = (x, y, z) => {
    // step further back on a narrow (upright phone) screen
    const far = distance * zoom * Math.max(1, 1.1 / camera.aspect);
    controls.target.set(0, height, 0);
    controls.minDistance = distance * .6; controls.maxDistance = far * 2;
    camera.position.set(x, y, z).normalize().multiplyScalar(far).add(controls.target);
    controls.update();
  };

  function row(label, items) {
    const div = document.createElement('div');
    div.append(Object.assign(document.createElement('span'), {className: 'label', textContent: label}));
    for (const [name, run] of items) {
      const b = document.createElement('button');
      b.textContent = name;
      b.onclick = () => run(b);
      div.append(b);
    }
    bar.append(div);
    return div;
  }
  let speed = 1;
  row('View', [['front', () => look(0, .15, 1)], ['side', () => look(1, .15, 0)], ['back', () => look(0, .15, -1)],
    ['top', () => look(0, 1, -.01)], ['top back', () => look(0, .8, -.7)]]);
  row('Time', [['normal', () => speed = 1], ['slow', () => speed = .25], ['pause', () => speed = 0]]);
  look(.8, .3, 1);
  const hide = document.createElement('button');
  hide.id = 'hide'; hide.textContent = 'hide buttons';
  hide.onclick = () => hide.textContent = bar.classList.toggle('closed') ? 'show buttons' : 'hide buttons';
  bar.prepend(hide);

  function start(frame) {
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      frame(Math.min(clock.getDelta(), .05) * speed);
      controls.update();
      renderer.render(scene, camera);
    });
  }
  // keep looking at something that moves
  const step = new THREE.Vector3();
  function follow(point) { step.subVectors(point, controls.target); camera.position.add(step); controls.target.add(step); }
  function setZoom(next) {
    camera.position.sub(controls.target).multiplyScalar(next / zoom).add(controls.target);
    controls.minDistance *= next / zoom; controls.maxDistance *= next / zoom; zoom = next;
  }
  return {scene, camera, row, start, follow, setZoom};
}
