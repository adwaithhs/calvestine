import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createDebug} from './debug.js';
import {createShards} from './motion.js';
import dragonGLB from '../assets/models/dragon.glb';
import wraithGLB from '../assets/models/wraith.glb';
import {createDragon,pushOut} from './dragon.js';
import {createWraith} from './hero.js';

const loader=new GLTFLoader();
const load=bytes=>loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const [dragonModel,wraithModel]=await Promise.all([load(dragonGLB),load(wraithGLB)]);

let W,H,turned=false;
function measure(){
  turned=(matchMedia('(pointer:coarse)').matches||location.hash==='#touch')&&innerHeight>innerWidth;
  W=turned?innerHeight:innerWidth;H=turned?innerWidth:innerHeight;
  const d=document.documentElement;d.classList.toggle('turned',turned);
  d.style.setProperty('--w',W+'px');d.style.setProperty('--h',H+'px');
}
measure();
const toGame=e=>turned?{x:e.clientY,y:innerWidth-e.clientX}:{x:e.clientX,y:e.clientY};
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const TOUCH=matchMedia('(pointer:coarse)').matches||location.hash==='#touch';
const stick={x:0,y:0};
if(TOUCH)document.documentElement.classList.add('touch');
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.setSize(W,H);
document.body.prepend(renderer.domElement);
const scene=new THREE.Scene();
// Dusk: warm haze at the horizon, indigo overhead, stone in muted mauve and sand. Nothing green or saturated,
// so the dragon (and the wraith's crimson) stand out against all of it.
const HORIZON=0xc9958a,MID=0x77618a,ZENITH=0x2c3158;
scene.background=new THREE.Color(HORIZON);
scene.fog=new THREE.Fog(HORIZON,90,300);
const sky=new THREE.Mesh(new THREE.SphereGeometry(400,24,16),new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,fog:false,depthWrite:false}));
{const p=sky.geometry.attributes.position,a=new THREE.Color(HORIZON),b=new THREE.Color(MID),z=new THREE.Color(ZENITH),col=[];
  for(let i=0;i<p.count;i++){const h=Math.max(0,p.getY(i)/400),c=h<.25?a.clone().lerp(b,h/.25):b.clone().lerp(z,Math.min(1,(h-.25)/.5));col.push(c.r,c.g,c.b)}
  sky.geometry.setAttribute('color',new THREE.Float32BufferAttribute(col,3))}
sky.renderOrder=-1;sky.frustumCulled=false;scene.add(sky);
const camera=new THREE.PerspectiveCamera(70,W/H,.1,500);
addEventListener('resize',()=>{measure();camera.aspect=W/H;camera.updateProjectionMatrix();renderer.setSize(W,H)});
scene.add(new THREE.HemisphereLight(0xd8d2f4,0x523c46,2.5));
const sun=new THREE.DirectionalLight(0xffcb98,2.6);sun.position.set(60,55,25);scene.add(sun);
const fill=new THREE.DirectionalLight(0x9a92e8,.9);fill.position.set(-30,20,-40);scene.add(fill);

const colliders=[];
function box(w,h,d,color,parent,x,y,z,solid=true){
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color}));
  m.position.set(x,y,z);parent.add(m);
  m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry),new THREE.LineBasicMaterial({color:0x000000,transparent:true,opacity:.35})));
  if(solid){m.userData.half=V(w/2,h/2,d/2);m.userData.center=V();colliders.push(m)}
  return m;
}

/* city */
box(320,2,320,0x3b2f3d,scene,0,-1,0);
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const shades=[0x8c7b87,0xaa9284,0x756c80,0xb4a08e];
for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
  const start=(i===0&&j===0);
  if(!start&&rnd()<.18)continue;
  const w=9+rnd()*7,d=9+rnd()*7,h=start?16:6+rnd()*24;
  box(w,h,d,shades[(rnd()*4)|0],scene,i*24,h/2,j*24);
}

// One mesh and one set of edges for the whole city: a draw call each, instead of two per block.
{const solid=[],edges=[];
  for(const m of colliders){
    m.updateMatrixWorld(true);
    const g=m.geometry.clone().applyMatrix4(m.matrixWorld),c=m.material.color,n=g.attributes.position.count;
    g.setAttribute('color',new THREE.Float32BufferAttribute(Array.from({length:n},()=>[c.r,c.g,c.b]).flat(),3));
    solid.push(g);edges.push(new THREE.EdgesGeometry(m.geometry).applyMatrix4(m.matrixWorld));
    m.visible=false;m.clear();
  }
  scene.add(new THREE.Mesh(mergeGeometries(solid),new THREE.MeshLambertMaterial({vertexColors:true})),
    new THREE.LineSegments(mergeGeometries(edges),new THREE.LineBasicMaterial({color:0x000000,transparent:true,opacity:.35})));
}

/* beast */
const dragon=createDragon(dragonModel);
const beast=dragon.group;scene.add(beast);
colliders.push(...dragon.parts);

/* assassin */
const hero=new THREE.Group();scene.add(hero);
const body=new THREE.Group();hero.add(body);
const wraith=createWraith(wraithModel);body.add(wraith.group);
const shards=createShards(scene),moved=V(),wasAt=V();

/* blink target visuals */
const dagger=wraith.thrown;scene.add(dagger);
const onTop=c=>new THREE.MeshBasicMaterial({color:c,side:THREE.DoubleSide,depthTest:false,transparent:true,opacity:.95});
const mm=onTop(0x66ffaa);
const marker=new THREE.Group();scene.add(marker);
marker.add(new THREE.Mesh(new THREE.RingGeometry(.7,1,28).rotateX(-Math.PI/2),mm),new THREE.Mesh(new THREE.BoxGeometry(.14,2,.14).translate(0,1,0),mm));
const you=new THREE.Mesh(new THREE.RingGeometry(1.1,1.4,32).rotateX(-Math.PI/2),onTop(0xffffff));scene.add(you);
const arcGeo=new THREE.BufferGeometry().setFromPoints(Array.from({length:25},()=>V()));
const arc=new THREE.Line(arcGeo,new THREE.LineBasicMaterial({color:0x66ffaa,depthTest:false,transparent:true}));arc.frustumCulled=false;scene.add(arc);
const drop=new THREE.Mesh(new THREE.CircleGeometry(.7,24).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.55}));scene.add(drop);
const dropLine=new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(),V()]),new THREE.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.35}));dropLine.frustumCulled=false;scene.add(dropLine);
const trails=[];
function trail(a,b){
  const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints([a.clone(),b.clone()]),new THREE.LineBasicMaterial({color:0x88ddff,transparent:true}));
  l.userData.t=.6;scene.add(l);trails.push(l);
}

const HEALTH=30,REACH=2.2; // strikes needed to slay the dragon; how far from its hide a strike lands
let health;
const R=.75,G=28,RANGE=110,SLOW=.25;
let dlook={yaw:0,pitch:0};
let P,vel,ground,groundLocal,wall,cling,hang,kick,yaw,pitch,atkT,beastT=0,playing=false,won,elapsed,note='',noteT=0;
const sens={look:1.8,aim:1.4,size:1,lefty:false,buzz:true,debug:true};
try{Object.assign(sens,JSON.parse(localStorage.getItem('blinkSens')))}catch(e){}
let lastJump=-9,noJump=0,aimMoved=0,rmb,held,aiming,god,cursor,target,dart,blend,flash;
const keys={};
const COLORS={LAND:0x66ffaa,WALL:0xffd34d,RIDE:0x6bc8ff,CLING:0x6bc8ff,AIR:0xffffff};
const hex=c=>'#'+c.toString(16).padStart(6,'0');
const say=(s,t=1.6)=>{note=s;noteT=t};
const wpos=w=>w.getWorldPosition(V());
const worldQ=m=>m.getWorldQuaternion(new THREE.Quaternion());
const onBeast=m=>!!m&&!!beast.getObjectById(m.id);

function reset(){
  P=V(0,17,0);vel=V();ground=wall=cling=null;groundLocal=V();hang=kick=atkT=elapsed=beastT=flash=0;yaw=0;pitch=.15;
  rmb=aiming=won=false;lastJump=-9;noJump=0;aimMoved=0;held=0;target=dart=blend=null;cursor={x:W/2,y:H/2};god={yaw:0,tilt:1,dist:55};
  health=HEALTH;
  moveBeast(0);say('');
}
function moveBeast(dt){
  beastT+=dt;const u=beastT*.08;
  const at=u=>V(Math.sin(u)*52,36+Math.sin(u*2.3)*4,Math.cos(u)*52);
  beast.position.copy(at(u));beast.lookAt(at(u+.02));
  beast.rotateZ(-.14);
  dragon.animate(dt,Math.cos(u*2.3));
  scene.updateMatrixWorld();
}
const ray=new THREE.Raycaster();
function cast(from,dir,far){ray.set(from,dir);ray.far=far;return ray.intersectObjects(colliders,false)[0]}
const lookDir=()=>V(Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
// eases the camera after any sudden change so you can follow it
function smooth(){blend={t:0,pos:camera.position.clone(),q:camera.quaternion.clone()}}

function collide(){
  let g=null;
  for(let it=0;it<2;it++)for(const m of colliders){
    const h=m.userData.half;
    if(P.distanceTo(m.localToWorld(m.userData.center.clone()))>h.length()+R)continue;
    const l=m.worldToLocal(P.clone());
    if(m.userData.convex){
      const n=pushOut(m,l,R);if(!n)continue;
      n.applyQuaternion(worldQ(m));
      const out=m.localToWorld(l);
      if(n.y>.6){ // footing: lift straight up, so that standing on a slope does not creep down it
        P.y+=out.distanceTo(P)/n.y;vel.y=Math.max(vel.y,0);g=m;
      }else{P.copy(out);const into=vel.dot(n);if(into<0)vel.addScaledVector(n,-into)}
      continue;
    }
    const c=l.clone().clamp(h.clone().negate(),h);
    let n=l.clone().sub(c);const dist=n.length();
    if(dist>=R)continue;
    if(dist>1e-5){n.divideScalar(dist);l.copy(c).addScaledVector(n,R)}
    else{let best=1e9,axis='y';for(const a of ['x','y','z']){const d=h[a]-Math.abs(l[a]);if(d<best){best=d;axis=a}}
      n=V();n[axis]=Math.sign(l[axis])||1;l[axis]=n[axis]*(h[axis]+R)}
    P.copy(m.localToWorld(l));
    n.applyQuaternion(worldQ(m));
    const into=vel.dot(n);if(into<0)vel.addScaledVector(n,-into);
    if(n.y>.6)g=m;
  }
  return g;
}

/* ---- targeting ---- */
function arrival(mesh,point,normal){
  if(mesh.userData.convex){ // on the dragon: stand on what faces up, cling to the rest and to the beating wings
    const up=normal.clone().applyQuaternion(worldQ(mesh)).y;
    return {type:up>.5&&!mesh.userData.wing?'RIDE':'CLING',mesh,local:mesh.worldToLocal(point.clone()).addScaledVector(normal,R+.05),normal:normal.clone()};
  }
  const h=mesh.userData.half,l=mesh.worldToLocal(point.clone());
  const inside=(v,half)=>THREE.MathUtils.clamp(v,-Math.max(0,half-R),Math.max(0,half-R));
  let type;
  if(normal.y>.5){l.x=inside(l.x,h.x);l.z=inside(l.z,h.z);l.y=h.y+R;type='LAND'}
  else if(Math.abs(normal.y)<.5&&h.y-l.y<3.5){
    l.addScaledVector(normal,-(R+.4));l.x=inside(l.x,h.x);l.z=inside(l.z,h.z);l.y=h.y+R;type='LAND';
  }else{l.addScaledVector(normal,R+.05);type=Math.abs(normal.y)<.5?'WALL':'CLING'}
  if(onBeast(mesh))type=type==='LAND'?'RIDE':'CLING';
  return {type,mesh,local:l,normal:normal.clone().round()};
}
const toScreen=p=>{const s=p.clone().project(camera);return {x:(s.x+1)/2*W,y:(1-s.y)/2*H,front:s.z<1}};
function pickAt(x,y){
  ray.setFromCamera({x:x/W*2-1,y:1-y/H*2},camera);ray.far=300;
  const hit=ray.intersectObjects(colliders,false)[0];
  if(!hit)return null;
  const a=arrival(hit.object,hit.point,hit.face.normal);
  return a.mesh.localToWorld(a.local.clone()).distanceTo(P)<RANGE?a:{type:'FAR'};
}
const targetPos=a=>a.mesh.localToWorld(a.local.clone());
const usable=a=>a&&a.type!=='FAR';
function arcPoint(a,b,u,lift){
  return a.clone().lerp(b,u).add(V(0,Math.sin(u*Math.PI)*lift,0));
}
const probe=V(),mid=V();
function clearLift(a,b){
  let lift=Math.min(a.distanceTo(b)*.15,10);
  // the arc runs straight as seen from above, so anything far from that line cannot be in the way
  const dx=b.x-a.x,dz=b.z-a.z,len=dx*dx+dz*dz||1,near=[];
  for(const m of colliders){
    const h=m.userData.half,c=m.localToWorld(mid.copy(m.userData.center)),r=h.length()+1.4;
    const t=THREE.MathUtils.clamp(((c.x-a.x)*dx+(c.z-a.z)*dz)/len,0,1);
    if((a.x+dx*t-c.x)**2+(a.z+dz*t-c.z)**2<r*r)near.push({m,h,c:c.clone(),r2:r*r,inv:m.matrixWorld.clone().invert()});
  }
  const blocked=()=>{for(let i=2;i<=17;i++){const u=i/20,p=probe.lerpVectors(a,b,u);p.y+=Math.sin(u*Math.PI)*lift;
    for(const s of near){if(p.distanceToSquared(s.c)>s.r2)continue;const l=mid.copy(p).applyMatrix4(s.inv).sub(s.m.userData.center),h=s.h;
      if(Math.abs(l.x)<h.x+.8&&Math.abs(l.y)<h.y+.8&&Math.abs(l.z)<h.z+.8)return true}}
    return false};
  while(lift<60&&blocked())lift+=4;
  return lift;
}
function launch(a){
  if(!usable(a)){say(a?'Out of range':'No target there',1);return}
  const from=P.clone().add(V(0,.5,0)),to=targetPos(a);
  dart={a,t:0,from,lift:clearLift(from,to),dur:Math.min(2,.7+from.distanceTo(to)/90)};
  dlook={yaw:0,pitch:0};
  smooth();shards.burst(P,false);
}
const dartAt=u=>arcPoint(dart.from,targetPos(dart.a),THREE.MathUtils.clamp(u,0,1),dart.lift);
function finishEarly(){
  if(!dart||dart.t<.2)return;
  dart.a={type:'AIR',mesh:scene,local:dartAt(dart.t/dart.dur)};arrive();
  for(let i=0;i<3;i++)collide();
}
function lookAround(dx,dy){
  dlook.yaw=THREE.MathUtils.clamp(dlook.yaw-dx,-1.4,1.4);dlook.pitch=THREE.MathUtils.clamp(dlook.pitch+dy,-.8,.8);
}
function arrive(){
  const a=dart.a;dart=null;smooth();
  const from=P.clone(),to=targetPos(a),dir=to.clone().sub(from);
  buzz(22);P.copy(to);vel.set(0,0,0);ground=wall=cling=null;hang=kick=0;flash=.35;trail(from,P);shards.burst(P,true);
  if(Math.hypot(dir.x,dir.z)>2)yaw=Math.atan2(dir.x,dir.z); // keep facing the way you travelled
  yaw+=dlook.yaw;pitch=.15+dlook.pitch*.5; // and where you were looking
  if(a.type==='LAND'||a.type==='RIDE'){ground=a.mesh;groundLocal.copy(a.local)}
  else if(a.type==='WALL')getOnWall(a.mesh,a.normal,a.local.clone());
  else if(a.type==='CLING')cling={mesh:a.mesh,local:a.local.clone()};
  else hang=1;
}
// Nothing strikes by itself: a blink only takes you there.
function attack(){
  if(atkT>0)return;atkT=.3;
  const hit=dragon.nearest(P,REACH);
  if(won||!hit.part)return;
  health--;buzz(40);dragon.flash(hit.part);spark(hit.point);
  if(health<=0){won=true;say('The dragon is slain!',3);
    setTimeout(()=>{if(!won)return;$('result').textContent='You slew the dragon in '+elapsed.toFixed(0)+' seconds.';
      $('go').textContent=(TOUCH?'Tap':'Click')+' to play again';setPlaying(false);document.exitPointerLock?.()},1500)}
}
const sparks=Array.from({length:10},()=>{const m=new THREE.Mesh(new THREE.TetrahedronGeometry(.18),new THREE.MeshBasicMaterial({color:0xffe0a0}));m.visible=false;scene.add(m);return {m,v:V(),life:0}});
function spark(at){for(const s of sparks){s.life=.35;s.m.visible=true;s.m.position.copy(at);s.v.set(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize().multiplyScalar(6+Math.random()*6)}}

/* ---- god's-eye aim ---- */
function godPose(){
  const look=P.clone().add(V(Math.sin(god.yaw)*14,THREE.MathUtils.clamp((beast.position.y-P.y)*.6,0,22),Math.cos(god.yaw)*14)); // keep the beast in frame
  const back=V(-Math.sin(god.yaw)*Math.cos(god.tilt),Math.sin(god.tilt),-Math.cos(god.yaw)*Math.cos(god.tilt));
  return {pos:look.clone().addScaledVector(back,god.dist),look};
}
function startAim(){
  smooth();aiming=true;god={yaw,tilt:1,dist:TOUCH?46:55};aimMoved=0;cursor={x:W/2,y:H*.42};
}
function stopAim(){if(aiming)smooth();aiming=false;rmb=false;target=null}
function release(){
  if(!rmb)return;
  // lifting without having moved the target does nothing
  const a=aiming&&aimMoved>12?target:null,go=aiming&&aimMoved>12;
  stopAim();if(go)launch(a);
}
/* ---- movement ---- */
function getOnWall(mesh,n,local){
  wall={mesh,n:n.clone(),local};ground=cling=null;hang=kick=0;vel.set(0,0,0);
  const w=n.clone().applyQuaternion(worldQ(mesh));yaw=Math.atan2(-w.x,-w.z);pitch=-.1;smooth();
}
function findWall(){
  const face=V(Math.sin(yaw),0,Math.cos(yaw));
  for(const m of colliders){
    if(m.userData.convex)continue; // wall running needs a flat wall
    const h=m.userData.half,l=m.worldToLocal(P.clone());
    if(Math.abs(l.y)>h.y)continue;
    for(const [a,b] of [['x','z'],['z','x']]){
      const gap=Math.abs(l[a])-h[a];
      if(gap<-.05||gap>R+2.2||Math.abs(l[b])>h[b])continue;
      const n=V();n[a]=Math.sign(l[a]);
      if(face.dot(n.clone().applyQuaternion(worldQ(m)))>-.4)continue;
      l[a]=n[a]*(h[a]+R);
      return {mesh:m,n,local:l};
    }
  }
}
function wallRun(dt){
  const {mesh,n,local:l}=wall,h=mesh.userData.half;
  // controls are relative to the wall: W up, S down, A left, D right
  const busy=aiming||dart,x=busy?0:(keys.KeyD?1:0)-(keys.KeyA?1:0)||stick.x,y=busy?0:(keys.KeyW?1:0)-(keys.KeyS?1:0)||stick.y;
  const right=V(n.z,0,-n.x),move=right.multiplyScalar(x).add(V(0,y,0));
  if(move.lengthSq()>1)move.normalize();
  move.multiplyScalar(11);
  l.addScaledVector(move,dt);
  vel.copy(move).applyQuaternion(worldQ(mesh));
  const side=n.x?'z':'x';
  l[side]=THREE.MathUtils.clamp(l[side],-h[side],h[side]); // never slip off the edge
  if(l.y>h.y-.2){
    l.addScaledVector(n,-(R+.5));l.y=h.y+R;ground=mesh;groundLocal.copy(l);wall=null;vel.set(0,0,0);smooth();
  }else if(l.y<-h.y+R){l.y=-h.y+R;if(y<0){wall=null}}
  P.copy(mesh.localToWorld(l.clone()));
}
function moveDir(){
  if(aiming||dart)return V(); // movement keys steer the view meanwhile
  const f=V(Math.sin(yaw),0,Math.cos(yaw)),r=V(-f.z,0,f.x),d=V();
  if(keys.KeyW)d.add(f);if(keys.KeyS)d.sub(f);if(keys.KeyD)d.add(r);if(keys.KeyA)d.sub(r);
  if(d.lengthSq())return d.normalize();
  return d.addScaledVector(f,stick.y).addScaledVector(r,stick.x);
}
function jump(){
  const now=performance.now()/1000,twice=now-lastJump<.4;lastJump=now;
  if(noJump>0||dart)return;
  if(twice&&!wall){const w=findWall();if(w){getOnWall(w.mesh,w.n,w.local);noJump=.4;return}}
  if(wall){vel.copy(wall.n).applyQuaternion(worldQ(wall.mesh)).multiplyScalar(10);vel.y=12;kick=.4;wall=null;
    yaw=Math.atan2(vel.x,vel.z);smooth()}
  else if(cling){cling=null}
  else if(ground||hang>0){vel.y=12;ground=null;hang=0}
}
function step(dt,real){
  noJump=Math.max(0,noJump-real);
  if(rmb&&!aiming&&!dart){held+=real;if(held>.15)startAim()}
  if(aiming){
    god.yaw+=((keys.KeyA?1:0)-(keys.KeyD?1:0))*real*1.8;
    god.tilt=THREE.MathUtils.clamp(god.tilt+((keys.KeyW?1:0)-(keys.KeyS?1:0))*real*1.2,.3,1.45);
  }
  if(!won)elapsed+=dt;
  atkT=Math.max(0,atkT-dt);
  moveBeast(dt);
  const carried=wall||cling;
  if(carried)P.copy(carried.mesh.localToWorld(carried.local.clone()));
  else if(ground)P.add(ground.localToWorld(groundLocal.clone()).sub(P));

  if(dart){dart.t+=real;if(dart.t>=dart.dur){arrive();return}}
  kick=Math.max(0,kick-dt);
  if(wall){wallRun(dt);return}
  if(cling){vel.set(0,0,0);return}

  const want=moveDir().multiplyScalar(11),a=1-Math.exp(-(ground?14:kick>0?.5:7)*dt);
  vel.x+=(want.x-vel.x)*a;vel.z+=(want.z-vel.z)*a;
  if(hang>0){hang-=dt;vel.y=0}else vel.y=Math.max(vel.y-G*dt,-28);
  const n=Math.max(1,Math.ceil(vel.length()*dt/.35));let g=null;
  for(let i=0;i<n;i++){P.addScaledVector(vel,dt/n);g=collide()||g}
  ground=g;if(g)groundLocal.copy(g.worldToLocal(P.clone()));
  P.x=THREE.MathUtils.clamp(P.x,-150,150);P.z=THREE.MathUtils.clamp(P.z,-150,150);
}

/* ---- drawing ---- */
const $=id=>document.getElementById(id);
const tag3d=document.createElement('div');tag3d.className='hud wp';document.body.insertBefore(tag3d,$('start')); // points to the dragon
function placeCamera(real){
  let pos,q,fov=70;
  if(aiming){
    const g=godPose();pos=g.pos;fov=60;
    q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(g.pos,g.look,V(0,1,0)));
  }else if(dart){
    const u=dart.t/dart.dur,d=dartAt(u),dir=dartAt(u+.04).sub(dartAt(u-.04)).normalize();
    const h=Math.atan2(dir.x,dir.z)+dlook.yaw,v=THREE.MathUtils.clamp(Math.asin(-dir.y)+dlook.pitch,-1.2,1.2);
    const f=V(Math.sin(h)*Math.cos(v),-Math.sin(v),Math.cos(h)*Math.cos(v));
    pos=d.clone().addScaledVector(f,-6).add(V(0,3,0));fov=75;
    q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos,d.clone().addScaledVector(f,8).add(V(0,1.5,0)),V(0,1,0)));
  }else{
    const f=lookDir(),right=V(-Math.cos(yaw),0,Math.sin(yaw));
    const pivot=P.clone().add(V(0,1.8,0)).addScaledVector(right,.9);
    const reach=pivot.clone().sub(P),len=reach.length(),blocked=cast(P,reach.normalize(),len+.3);
    if(blocked)pivot.copy(P).addScaledVector(reach,Math.max(0,blocked.distance-.3));
    const back=f.clone().negate(),dist=wall?11:8.5,hit=cast(pivot,back,dist);
    pos=pivot.addScaledVector(back,hit?Math.max(1,hit.distance-.4):dist);
    q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos,pos.clone().add(f),V(0,1,0)));
  }
  if(blend){
    blend.t+=real/.28;const u=Math.min(1,blend.t),e=u*u*(3-2*u);
    camera.position.lerpVectors(blend.pos,pos,e);camera.quaternion.copy(blend.q).slerp(q,e);if(u>=1)blend=null;
  }else{camera.position.copy(pos);camera.quaternion.copy(q)}
  camera.fov+=(fov-camera.fov)*Math.min(1,real*10);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  scene.fog.near=aiming?150:80;
}
function updateView(real){
  hero.position.copy(P);
  if(wall){
    const up=wall.n.clone().applyQuaternion(worldQ(wall.mesh)),fwd=vel.lengthSq()>1?vel.clone().normalize():V(0,1,0);
    hero.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(fwd).normalize(),up,fwd));
    body.rotation.x=.5;
  }else{
    hero.rotation.set(0,Math.hypot(vel.x,vel.z)>1.5?Math.atan2(vel.x,vel.z):yaw,0);
    body.rotation.x=ground?Math.min(Math.hypot(vel.x,vel.z)*.016,.2):.3;
  }
  body.position.y=ground?Math.sin(elapsed*2.6)*.04+.04:0;
  // how the body is moving, measured, so that walls and the dragon's back count too
  moved.copy(P).sub(wasAt).divideScalar(Math.max(real,.001));wasAt.copy(P);if(moved.length()>30)moved.set(0,0,0);
  wraith.update(real,{velocity:ground&&onBeast(ground)||cling?vel:moved,attack:atkT,throwing:!!dart});
  shards.update(real);
  placeCamera(real);
  sky.position.copy(camera.position);

  // what would happen if you let go right now
  target=aiming?pickAt(cursor.x,cursor.y):null;
  const shown=dart?dart.a:target;
  const color=shown?COLORS[shown.type]||0x999999:0x999999;
  const spot=usable(shown)&&shown.type!=='AIR'?targetPos(shown):null;
  marker.visible=!!spot;mm.color.set(color);
  if(spot){marker.position.copy(spot).y-=R-.08;marker.scale.setScalar(Math.max(1,camera.position.distanceTo(spot)/22))}
  you.visible=aiming;you.position.copy(P);you.scale.setScalar(Math.max(1,camera.position.distanceTo(P)/35));
  arc.visible=aiming&&!!spot;
  if(arc.visible){arc.material.color.set(color);const lift=clearLift(P,spot),q=arcGeo.attributes.position;
    for(let i=0;i<25;i++){const p=arcPoint(P,spot,i/24,lift);q.setXYZ(i,p.x,p.y,p.z)}q.needsUpdate=true}
  dagger.visible=!!dart;
  if(dart){const u=dart.t/dart.dur;dagger.position.copy(dartAt(u));if(u<.97)dagger.lookAt(dartAt(u+.03))}
  const under=!ground&&!wall&&cast(P,V(0,-1,0),120);
  drop.visible=dropLine.visible=!!under;
  if(under){drop.position.copy(under.point).y+=.06;const q=dropLine.geometry.attributes.position;q.setXYZ(0,P.x,P.y,P.z);q.setXYZ(1,under.point.x,under.point.y,under.point.z);q.needsUpdate=true}
  for(let i=trails.length;i--;){const l=trails[i];l.userData.t-=real;l.material.opacity=Math.max(0,l.userData.t/.6);
    if(l.userData.t<=0){scene.remove(l);l.geometry.dispose();l.material.dispose();trails.splice(i,1)}}
  dragon.fade(real);
  for(const s of sparks){s.life-=real;s.m.visible=s.life>0;if(s.life>0){s.m.position.addScaledVector(s.v,real);s.m.scale.setScalar(s.life/.35)}}
  hud(real,shown,color);
}
function hud(real,shown,color){
  const [state,c]=dart?['SLOW-MO  \u00b7  FOLLOWING DAGGER','#5bf']:aiming?['SLOW-MO  \u00b7  GOD\'S-EYE AIM','#5bf']:wall?['ON WALL','#ffd34d']:cling?['CLINGING','#6bc8ff']
    :ground?[onBeast(ground)?'RIDING THE BEAST':'ON FOOT',onBeast(ground)?'#6bc8ff':'#6fa']:hang>0?['FLOATING','#fff']:['FALLING','#f96'];
  $('state').textContent=state;$('state').style.color=c;
  $('slow').style.display=aiming||dart?'block':'none';
  flash=Math.max(0,flash-real*1.8);$('flash').style.opacity=flash;
  const left=Math.ceil(health/HEALTH*100)+'%';
  if($('count').dataset.v!==left){$('count').dataset.v=left;$('count').innerHTML='DRAGON<i><b style="width:'+left+'"></b></i>'}
  $('cross').style.display='none';
  const cur=$('cursor');cur.style.display=aiming?'block':'none';
  cur.style.left=cursor.x+'px';cur.style.top=cursor.y+'px';cur.style.borderColor=hex(color);
  const tag=$('tag'),names={LAND:'LAND HERE',WALL:'GRAB WALL',RIDE:'LAND ON BEAST',CLING:'CLING',AIR:'INTO OPEN AIR',FAR:'TOO FAR'};
  tag.style.display=playing&&aiming?'block':'none';
  tag.style.left=cursor.x+22+'px';tag.style.top=cursor.y+8+'px';tag.style.color=hex(color);
  tag.textContent=shown?names[shown.type]+(usable(shown)?'  '+Math.round(P.distanceTo(targetPos(shown)))+'m':''):aiming?'NO TARGET':'';
  noteT-=real;$('msg').textContent=noteT>0?note:'';
  const k=(key,txt)=>'<b>'+key+'</b>'+txt;
  const hint=k('WASD','move / turn aim view')+k('Space','jump, twice to climb')+k('Hold right','aim')+k('Left click','strike / cancel');
  if($('keys').innerHTML!==hint)$('keys').innerHTML=hint;
  // where the dragon is, pinned to the screen edge when out of view
  const p=wpos(beast),v=p.clone().applyMatrix4(camera.matrixWorldInverse),at=toScreen(p);
  let {x,y}=at;
  const off=v.z>0||x<30||x>W-30||y<90||y>H-70;
  if(off){const a=Math.atan2(-v.y,v.x);x=W/2+Math.cos(a)*(W/2-50);y=H/2+Math.sin(a)*(H/2-100)}
  if(TOUCH&&y>H-230&&(x>W-250||x<170))y=H-230;
  tag3d.style.display=off||p.distanceTo(P)>35?'block':'none';
  tag3d.style.transform=`translate(${x}px,${y}px)`;tag3d.innerHTML='\u25c6<br>'+Math.round(p.distanceTo(P))+'m';
}

/* ---- input ---- */
function setPlaying(v){
  playing=v;$('start').style.display=v?'none':'flex';
  if(!v){for(const k in keys)keys[k]=false;stopAim();clearTouch()}
}
$('start').addEventListener('click',()=>{
  if(won)reset();
  $('result').textContent='';
  setPlaying(true);
  if(TOUCH){
    try{const p=document.documentElement.requestFullscreen();if(p)p.then(()=>screen.orientation.lock('landscape')).catch(()=>{})}catch(e){}
  }else try{const p=renderer.domElement.requestPointerLock();if(p)p.catch(()=>{})}catch(e){}
});
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)setPlaying(false)});
addEventListener('blur',()=>setPlaying(false));
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('mousemove',e=>{
  if(!playing||TOUCH)return;
  if(aiming){
    cursor.x=THREE.MathUtils.clamp(cursor.x+e.movementX*sens.aim/1.4,0,W);
    cursor.y=THREE.MathUtils.clamp(cursor.y+e.movementY*sens.aim/1.4,0,H);
    aimMoved+=Math.hypot(e.movementX,e.movementY);
  }else{
    if(dart){lookAround(e.movementX*.0022*sens.look,e.movementY*.002*sens.look);return}
    yaw-=e.movementX*.0022*sens.look;pitch=THREE.MathUtils.clamp(pitch+e.movementY*.002*sens.look,-1.35,1.35);
  }
});
addEventListener('wheel',e=>{if(aiming)god.dist=THREE.MathUtils.clamp(god.dist+e.deltaY*.04,25,110)});
addEventListener('mousedown',e=>{
  if(!playing||TOUCH||e.target.closest('#start,#dbg'))return;
  if(dart)finishEarly();
  if(e.button===0){if(rmb)stopAim();else attack()}
  if(e.button===2){rmb=true;held=0}
});
addEventListener('mouseup',e=>{if(!TOUCH&&e.button===2){release();rmb=false}});
addEventListener('keydown',e=>{
  if(e.code==='Escape'){setPlaying(false);return}
  if(!playing)return;
  if(e.code==='Space')e.preventDefault();
  keys[e.code]=true;
  if(e.repeat)return;
  if(e.code==='Space'&&!aiming)jump();
  if(e.code==='KeyR')reset();
});
addEventListener('keyup',e=>keys[e.code]=false);

/* ---- touch ---- */
const fingers=new Map();let pinch=0;
const pressed=new Map();
function press(id,el){el.classList.add('down');pressed.set(id,el)}
function unpress(e){pressed.get(e.pointerId)?.classList.remove('down');pressed.delete(e.pointerId)}
addEventListener('pointerup',unpress);addEventListener('pointercancel',unpress);
function clearTouch(){pressed.forEach(el=>el.classList.remove('down'));pressed.clear();fingers.clear();stick.x=stick.y=0;pinch=0;$('stick').style.display=$('knob').style.display='none'}
function place(id,x,y){const s=$(id).style;s.display='block';s.left=x+'px';s.top=y+'px'}
const inside=(id,x,y)=>{const r=$(id).getBoundingClientRect();return Math.hypot(x-r.left-r.width/2,y-r.top-r.height/2)<r.width/2+8};
addEventListener('pointerdown',e=>{
  if(!TOUCH||!playing||e.target.closest('#start,#dbg'))return;
  e.preventDefault();
  if(e.target.classList.contains('tb')){press(e.pointerId,e.target);buzz(8)}
  const id=e.target.id,p=toGame(e),f={x:p.x,y:p.y,x0:p.x,y0:p.y,role:'look'};
  if(id==='bDag'){if(rmb)return;finishEarly();f.role='dagger';rmb=true;held=0}
  else if(id==='bJump'){jump();return}
  else if(id==='bAtk'){finishEarly();attack();return}
  else if(id==='bPause'){setPlaying(false);return}
  else if(id==='bCancel')return;
  else if(!aiming&&!dart&&(sens.lefty?p.x>W*.55:p.x<W*.45)&&![...fingers.values()].some(q=>q.role==='move')){
    f.role='move';place('stick',f.x,f.y);place('knob',f.x,f.y)}
  if(e.target.classList.contains('tb'))press(e.pointerId,e.target);
  fingers.set(e.pointerId,f);
},{passive:false});
addEventListener('pointermove',e=>{
  const f=fingers.get(e.pointerId);if(!f)return;
  const p=toGame(e),dx=p.x-f.x,dy=p.y-f.y;f.x=p.x;f.y=p.y;
  if(f.role==='move'){
    let x=f.x-f.x0,y=f.y-f.y0;const l=Math.hypot(x,y),m=50;if(l>m){x*=m/l;y*=m/l}
    stick.x=l<8?0:x/m;stick.y=l<8?0:-y/m;place('knob',f.x0+x,f.y0+y);
  }else if(f.role==='dagger'){
    if(!aiming){if(Math.hypot(f.x-f.x0,f.y-f.y0)>14&&rmb&&!dart)startAim();return}
    const gain=THREE.MathUtils.clamp(1+Math.hypot(dx,dy)*.1,1,2.6); // slow drag = fine, fast = far
    aimMoved+=Math.hypot(dx,dy);
    cursor.x=THREE.MathUtils.clamp(cursor.x+dx*gain*sens.aim,0,W);
    cursor.y=THREE.MathUtils.clamp(cursor.y+dy*gain*sens.aim,0,H);
  }else{
    const looks=[...fingers.values()].filter(q=>q.role==='look');
    if(aiming&&looks.length>1){
      const d=Math.hypot(looks[0].x-looks[1].x,looks[0].y-looks[1].y);
      if(pinch)god.dist=THREE.MathUtils.clamp(god.dist*pinch/d,25,110);pinch=d;
    }else if(aiming){god.yaw-=dx*.008;god.tilt=THREE.MathUtils.clamp(god.tilt+dy*.006,.3,1.45)}
    else if(dart)lookAround(dx*.006*sens.look,dy*.005*sens.look);
    else{yaw-=dx*.006*sens.look;pitch=THREE.MathUtils.clamp(pitch+dy*.005*sens.look,-1.35,1.35)}
  }
});
function lift(e){
  const f=fingers.get(e.pointerId);if(!f)return;
  fingers.delete(e.pointerId);pinch=0;
  if(f.role==='move'){stick.x=stick.y=0;$('stick').style.display=$('knob').style.display='none'}
  if(f.role==='dagger'){
    if(e.type==='pointercancel'||(aiming&&inside('bCancel',e.clientX,e.clientY)))stopAim();
    else release();
    rmb=false;
  }
}
addEventListener('pointerup',lift);addEventListener('pointercancel',lift);
function touchButtons(){
  const tog=(id,c,v)=>$(id).classList.toggle(c,v);
  const show=(id,v)=>$(id).style.display=TOUCH&&playing&&v?'flex':'none';
  for(const id of ['bAtk','bDag','bJump','bCancel','bPause'])show(id,true);
  $('rest').style.display=TOUCH&&playing&&!aiming&&!dart&&![...fingers.values()].some(q=>q.role==='move')?'flex':'none';
  tog('bCancel','off',!aiming);
  tog('bAtk','ready',!!dart||dragon.nearest(P,REACH).distance<REACH);
  tog('bDag','ready',aiming||!!dart);
}

reset();
const buzz=ms=>{if(TOUCH&&sens.buzz&&navigator.vibrate&&navigator.userActivation?.hasBeenActive!==false)navigator.vibrate(ms)};
const limits={look:[.4,4,.2],aim:[.4,4,.2],size:[.8,1.3,.1]};
function showSens(){
  document.querySelectorAll('.opt[data-k]').forEach(o=>o.querySelector('span').textContent=sens[o.dataset.k].toFixed(1));
  document.querySelector('[data-t=lefty]').textContent=sens.lefty?'Left-handed':'Right-handed';
  document.querySelector('[data-t=buzz]').textContent='Vibration '+(sens.buzz?'on':'off');
  document.querySelector('[data-t=debug]').textContent='Debug info '+(sens.debug?'on':'off');
  document.documentElement.classList.toggle('lefty',TOUCH&&sens.lefty);
  document.documentElement.style.setProperty('--s',sens.size);
}
$('about').addEventListener('click',e=>e.stopPropagation());
$('restart').addEventListener('click',()=>reset()); // the click then carries on into the game
document.querySelectorAll('.opt').forEach(o=>o.addEventListener('click',e=>{
  if(e.target.id==='restart')return;
  e.stopPropagation();const k=o.dataset.k,d=+e.target.dataset.d,flag=e.target.dataset.t;
  if(flag)sens[flag]=!sens[flag];
  else if(d){const [lo,hi,by]=limits[k];sens[k]=THREE.MathUtils.clamp(+(sens[k]+d*by).toFixed(1),lo,hi)}
  else return;
  showSens();try{localStorage.setItem('blinkSens',JSON.stringify(sens))}catch(e){}
}));
showSens();
if(TOUCH){
  $('start').querySelector('table').innerHTML='<tr><td>Hold AIM and drag</td><td>Slow-mo aim, lift to throw</td></tr><tr><td>Drag onto CANCEL</td><td>Abort</td></tr><tr><td>Hold AIM in flight</td><td>Blink to the dagger and aim again (tap: just blink)</td></tr><tr><td>STRIKE</td><td>Attack. In flight: blink and attack</td></tr><tr><td>Left thumb</td><td>Move / run on walls</td></tr><tr><td>Drag open screen</td><td>Look (rotate and tilt while aiming)</td></tr><tr><td>JUMP twice by a wall</td><td>Climb</td></tr>';
  $('go').textContent='Tap to play';
}
let last=performance.now();
const debug=createDebug(renderer,()=>{renderer.setSize(W,H)});
function frame(now){
  requestAnimationFrame(frame);
  const real=Math.min(.05,(now-last)/1000);last=now;
  const t0=performance.now();
  if(playing)step(real*(aiming||dart?SLOW:1),real);
  updateView(real);touchButtons();
  const t1=performance.now();
  renderer.render(scene,camera);
  debug.frame(now,sens.debug,t1-t0,performance.now()-t1,aiming||dart?'slow-mo':'normal');
}
requestAnimationFrame(frame);

if(location.hash.includes('test'))window.game={get P(){return P},set P(v){P.copy(v);ground=wall=cling=null;hang=0;vel.set(0,0,0)},V,beast,dragon,hero,camera,colliders,
  state:()=>({ground:!!ground,beast:onBeast(ground),cling:!!cling,dart:!!dart,aiming,P:P.toArray().map(x=>+x.toFixed(2)),health}),
  render:()=>renderer.render(scene,camera),key:(c,v)=>keys[c]=v,jump,attack,arrival,launch,pickAt,toScreen,wpos,step:(n,dt=1/60)=>{for(let i=0;i<n;i++)step(dt,dt);updateView(dt);renderer.render(scene,camera)},
  play:()=>setPlaying(true),stop:()=>{playing=false},look:(y,p)=>{yaw=y;pitch=p}};
