// Common frame for a view page: one model, an orbit camera with fixed viewpoints, and rows of buttons.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {addAtmosphere} from '../stage.js';

export function createStage({distance, height = 0}) {
  const renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, .1, 900);
  addAtmosphere(scene);
  scene.fog = null;
  const controls = new OrbitControls(camera, renderer.domElement);
  const resize = () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); };
  addEventListener('resize', resize); resize();

  const look = (x, y, z) => {
    // step further back on a narrow (upright phone) screen
    const far = distance * Math.max(1, 1.1 / camera.aspect);
    controls.target.set(0, height, 0);
    camera.position.set(x, y, z).normalize().multiplyScalar(far).add(controls.target);
    controls.update();
  };

  const bar = document.getElementById('bar');
  function row(label, items) {
    const div = document.createElement('div');
    div.append(label);
    for (const [name, run] of items) {
      const b = document.createElement('button');
      b.textContent = name;
      b.onclick = () => run(b);
      div.append(b);
    }
    bar.append(div);
  }
  let speed = 1;
  row('View', [['front', () => look(0, .15, 1)], ['side', () => look(1, .15, 0)], ['back', () => look(0, .15, -1)],
    ['top', () => look(0, 1, -.01)], ['top back', () => look(0, .8, -.7)]]);
  row('Time', [['normal', () => speed = 1], ['slow', () => speed = .25], ['pause', () => speed = 0]]);
  look(.8, .3, 1);

  function start(frame) {
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      frame(Math.min(clock.getDelta(), .05) * speed);
      controls.update();
      renderer.render(scene, camera);
    });
  }
  return {scene, camera, row, start};
}
