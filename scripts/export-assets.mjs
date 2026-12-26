// Builds assets/models/{dragon,wraith}.glb from the two model viewers in assets/viewers/.
// The viewers construct their models in code, so they are run in a headless browser and exported with three's GLTFExporter.
import {chromium} from 'playwright';
import {readFileSync, writeFileSync, rmSync} from 'node:fs';
import {fileURLToPath, pathToFileURL} from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const three = path.join(root, 'node_modules/three/');
const DRAGON_SCALE = 2.2, WRAITH_SCALE = .47, WRAITH_FEET = -.72;

const toB64 = `
const toB64=buf=>{const u=new Uint8Array(buf);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
const write=(scene,animations=[])=>new Promise((ok,fail)=>new GLTFExporter().parse(scene,b=>ok(toB64(b)),fail,{binary:true,animations}));
`;

const dragonHook = `
window.manual=true;
window.exportGLB=async()=>{
  const dt=1/(.85*48);                       // 48 samples in one wingbeat
  const names=Object.keys(bones);
  const record=beating=>{
    beat=beating;effort=1;fold=0;brake=0;yaw=0;yawRate=0;pitch=5*r;pitchSlow=pitch;lastPitch=pitch;pathPitch=0;bank=0;atk=null;idle=null;glance=0;tip=null;man=null;
    V.set(0,0,14);A.set(0,0,0);P.set(0,0,0);target.set(0,0);
    const frames=[];
    for(let i=0;i<=48*6;i++){
      phase=(i/48)%1;swim=phase*Math.PI*2-dt*Math.PI*2*.75;   // legs paddle once per wingbeat, so the loop closes
      pose(dt,1,0,new THREE.Vector3(0,0,1));
      if(i>=48*5)frames.push(names.map(n=>bones[n].quaternion.clone()));
    }
    return frames;
  };
  const clip=(label,frames)=>{const times=frames.map((_,i)=>i*dt);
    return new THREE.AnimationClip(label,-1,names.map((n,b)=>new THREE.QuaternionKeyframeTrack(n+'.quaternion',times,frames.flatMap(f=>f[b].toArray()))))};
  const clips=[clip('flap',record(1)),clip('glide',record(0))];
  // bring the bones to their rest rotations, then bake the game's scale into positions so colliders need none
  for(const n of names){bones[n].quaternion.identity();bones[n].name=n;bones[n].userData={}}
  root.position.set(0,0,0);root.rotation.set(0,0,0);root.updateMatrixWorld(true);
  const com=centreOfMass();
  for(const n of names){bones[n].position.multiplyScalar(${DRAGON_SCALE});
    for(const m of bones[n].children)if(m.isMesh){m.geometry.scale(${DRAGON_SCALE},${DRAGON_SCALE},${DRAGON_SCALE});
      m.material.name=m.material.emissive.getHex()?'dragonEye':'dragonSkin'}}
  const out=new THREE.Group();out.name='dragon';
  const inner=new THREE.Group();inner.name='dragonRoot';inner.position.copy(com).multiplyScalar(-${DRAGON_SCALE});out.add(inner);
  for(const c of [...root.children])inner.add(c);
  return write(out,clips);
};
`;

const wraithHook = `
window.exportGLB=async()=>{
  await painted;
  const out=new THREE.Group();out.name='wraith';
  const inner=new THREE.Group();inner.name='wraithRoot';out.add(inner);
  inner.scale.setScalar(${WRAITH_SCALE});inner.position.set(0,${WRAITH_FEET}+2.126137*${WRAITH_SCALE},.3*${WRAITH_SCALE});
  const body=new THREE.Group();body.name='body';inner.add(body);
  geo.deleteAttribute('color');              // the colours are all in the baked texture
  cloth.name='cloth';
  for(const o of [...scene.children]){
    if(o.isLight||o.isLineSegments)continue;
    if(o===daggers){[...daggers.children].forEach(d=>{d.name=d.position.x>0?'daggerA':'daggerB';inner.add(d)});continue}
    if(o===emblem)o.name='emblem';if(o===eyes)o.name='eyes';
    body.add(o);
  }
  out.traverse(m=>{if(!m.isMesh)return;
    if(m.material===inside){                  // glTF has no back-side materials: reverse the triangles instead
      const g=m.geometry.clone(),p=g.attributes.position.array;
      for(let i=0;i<p.length;i+=9)for(let k=0;k<3;k++){const t=p[i+3+k];p[i+3+k]=p[i+6+k];p[i+6+k]=t}
      g.deleteAttribute('uv');g.computeVertexNormals();m.geometry=g;m.material=new THREE.MeshBasicMaterial({color:inside.color,name:'inside'});
    }else if(m.material.polygonOffset)m.material.name='frontBlack';
  });
  return write(out);
};
`;

async function run(browser, source, hook, before, outFile) {
  let html = readFileSync(path.join(root, 'assets/viewers', source), 'utf8');
  if (!html.includes(before)) throw new Error(`${source}: hook point not found`);
  html = html.replace(before, () => hook + toB64 + before)
    .replace("import * as THREE from 'three';", "import * as THREE from 'three';\nimport {GLTFExporter} from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/exporters/GLTFExporter.js';");
  if (!html.includes('importmap')) throw new Error(`${source}: no import map`);
  const tmp = path.join(root, 'assets/viewers', '.export.html');
  writeFileSync(tmp, html);
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://cdn.jsdelivr.net/npm/three@0.160.0/**', q =>
    q.fulfill({path: three + q.request().url().split('@0.160.0/')[1], contentType: 'application/javascript'}));
  await page.goto(pathToFileURL(tmp).href);
  await page.waitForFunction(() => window.exportGLB, null, {timeout: 30000}).catch(() => {throw new Error(errors.join('\n') || 'viewer did not start')});
  const buf = Buffer.from(await page.evaluate(() => window.exportGLB()), 'base64');
  writeFileSync(path.join(root, 'assets/models', outFile), buf);
  console.log(outFile, (buf.length / 1024).toFixed(0), 'KB', errors.length ? errors : '');
  await page.close(); rmSync(tmp);
}

const browser = await chromium.launch({executablePath: process.env.CHROMIUM || undefined,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
await run(browser, 'dragon.html', dragonHook, 'R.setAnimationLoop(', 'dragon.glb');
await run(browser, 'wraith.html', wraithHook, 'R.setAnimationLoop(', 'wraith.glb');
await browser.close();
