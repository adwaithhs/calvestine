import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
// Load the model's textures through <img>. The default fetches them as blob: URLs, which some sandboxed previews block.
loader.register(parser => {
  parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
  return {name: 'textures-by-img'};
});
export const load = bytes => loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
