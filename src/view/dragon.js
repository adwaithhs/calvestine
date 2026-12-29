// The dragon alone. Effects and animations for it are built and tried here, then the game uses the same code.
import dragonGLB from '../../assets/models/dragon.glb';
import {createDragon} from '../dragon.js';
import {load} from '../load.js';
import {createStage} from './stage.js';

const stage = createStage({distance: 48, height: 2});
const dragon = createDragon(await load(dragonGLB));
stage.scene.add(dragon.group);

const LENGTH = 3;                       // seconds a warning takes to build up
let climb = 1, warning = null, repeat = false;
const begin = kind => warning = kind && {kind, t: 0};
stage.row('Wings', [['flap', () => climb = 1], ['glide', () => climb = -1]]);
stage.row('Warning', [['lightning breath', () => begin('breath')], ['charged burst', () => begin('burst')],
  ['repeat: off', b => b.textContent = `repeat: ${(repeat = !repeat) ? 'on' : 'off'}`]]);
stage.row('Hit', [['flash nearest part', () => dragon.flash(dragon.nearest(stage.camera.position).part)]]);

stage.start(dt => {
  if (warning && (warning.t += dt / LENGTH) >= 1) warning = repeat ? {kind: warning.kind, t: 0} : null;
  dragon.warn(warning);
  dragon.animate(dt, climb);
});
