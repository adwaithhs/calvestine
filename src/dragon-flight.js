// How the dragon flies and fights. This is the flight demo's logic (assets/viewers/dragon.html), driving the game's
// dragon model, with lightning in place of its fire. view/pilot.js is where it is tried.
// The demo flies side-on in one upright plane; here it flies any way round, over ground at y = 0. Distances are in the
// demo's units. `course` is the heading it holds when it has no reason to face another way.
import * as THREE from 'three';
import {createBolt, BOLT} from './bolt.js';

const SC=2.2;                                   // the game's model is this many times the demo's size

// dragon: from createDragon. scene: what it is seen in.
export function createDragonFlight({dragon, scene}){
// ---- the model: the demo's frame is put round the game's one, so that positions come out in demo units
const root=new THREE.Group();root.scale.setScalar(1/SC);scene.add(root);root.add(dragon.group);
dragon.group.updateMatrixWorld(true);
const bones={},mass=[];
const LOW=8;                                    // the lowest it flies to
{const hips=dragon.group.getObjectByName('hips'),frame=hips.parent;
 dragon.group.position.copy(frame.position).negate();
 frame.traverse(o=>{if(o!==frame&&!o.isMesh&&o.name)bones[o.name]=o});
 for(const m of dragon.parts){
  const P=(m.geometry.index?m.geometry.toNonIndexed():m.geometry).attributes.position,a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),ctr=new THREE.Vector3();let vol=0;
  for(let i=0;i<P.count;i+=3){a.fromBufferAttribute(P,i);b.fromBufferAttribute(P,i+1);c.fromBufferAttribute(P,i+2);
    const t=a.dot(b.clone().cross(c))/6;vol+=t;ctr.addScaledVector(a.clone().add(b).add(c),t/4)}
  if(Math.abs(vol)<1e-6)continue;
  m.updateMatrix();mass.push({bone:m.parent,c:ctr.divideScalar(vol).applyMatrix4(m.matrix),m:Math.abs(vol)*(m.parent.name.startsWith('wing')?.6:1)});
}}
// the demo looks for meshes among a bone's children: only the separate solids, not the joined ones drawn instead
const solids=new Set(dragon.parts);
// ---- helpers
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,sm=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const r=Math.PI/180,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),ease=(k,dt)=>1-Math.exp(-k*dt);
const sp={};const soft=(n,goal,k,zeta,dt)=>{const s=sp[n]||(sp[n]={x:goal,v:0});s.v+=((goal-s.x)*k-s.v*2*Math.sqrt(k)*zeta)*dt;s.x+=s.v*dt;return s.x};

function centreOfMass(){root.position.set(0,0,0);root.updateMatrixWorld(true);const s=new THREE.Vector3();let M=0;
  for(const p of mass){s.addScaledVector(p.c.clone().applyMatrix4(p.bone.matrixWorld),p.m);M+=p.m}return s.divideScalar(M)}

// ---- the wingbeat: keyframes over one beat, 0 = top, 0.55 = bottom
function curve(keys){const n=keys.length;return p=>{let i=n-1;for(let k=0;k<n;k++)if(keys[k][0]<=p)i=k;
  const at=j=>{const w=Math.floor(j/n);return [keys[j-w*n][0]+w,keys[j-w*n][1]]};
  const [p0,v0]=at(i-1),[p1,v1]=at(i),[p2,v2]=at(i+1),[p3,v3]=at(i+2),h=p2-p1,t=(p-p1)/h,t2=t*t,t3=t2*t;
  const m1=(v2-v0)/(p2-p0)*h,m2=(v3-v1)/(p3-p1)*h;
  return (2*t3-3*t2+1)*v1+(t3-2*t2+t)*m1+(-2*t3+3*t2)*v2+(t3-t2)*m2}}
const K={ // raise(+)/lower, sweep back(+)/forward, leading edge down(+)/up
 shRoll: curve([[0,56],[.14,38],[.3,-8],[.46,-54],[.56,-66],[.68,-40],[.82,8],[.93,46]]),
 shSweep:curve([[0,4],[.28,-14],[.55,-4],[.76,16],[.92,10]]),
 shTwist:curve([[0,0],[.25,14],[.5,8],[.62,-10],[.8,-18],[.93,-8]]),
 elRoll: curve([[0,4],[.25,6],[.55,-4],[.7,-26],[.82,-24],[.93,-6]]),
 elSweep:curve([[0,0],[.28,-6],[.55,6],[.72,30],[.83,34],[.93,12]]),
 wrRoll: curve([[0,-4],[.2,16],[.42,18],[.58,0],[.72,-30],[.85,-26],[.94,-12]]),
 wrSweep:curve([[0,0],[.28,-4],[.55,8],[.73,46],[.85,46],[.94,16]])};
// lift follows how hard the wing is pushing down; scaled so that over one beat it exactly carries the weight
const push=p=>{const d=-(K.shRoll((p+.004)%1)-K.shRoll((p+.996)%1))/.008;return d>0?d*d:-.06*-d*-d*.15};
let mean=0;for(let i=0;i<400;i++)mean+=push(i/400)/400;
const GLIDE=.3,liftAt=p=>GLIDE+(1-GLIDE)*push(p)/mean;   // in units of body weight


// ---- the target marker
const marker=new THREE.Mesh(new THREE.OctahedronGeometry(.5),new THREE.MeshBasicMaterial({color:0xff3d7f}));scene.add(marker);
// ---- wing clearance: every body solid as a set of planes, wings sampled as points
const PAD=.55,body=[],wpts={_L:[],_R:[]};
{const V3=THREE.Vector3;for(const n in bones)for(const m of bones[n].children)if(solids.has(m))m.updateMatrix();root.updateMatrixWorld(true);
 const meshes=[];for(const n in bones)for(const m of bones[n].children)if(solids.has(m))meshes.push([n,m]);
 for(const [n,m] of meshes){const q=m.geometry.attributes.position,tri=i=>[0,1,2].map(k=>new V3().fromBufferAttribute(q,i+k));
  if(n.startsWith('wing')){const S=n.slice(-2),seen=new Set();
    for(let i=0;i<q.count;i+=3){const [a,b,c]=tri(i);
      for(const [u,v,w] of [[1,0,0],[0,1,0],[0,0,1],[.5,.5,0],[0,.5,.5],[.5,0,.5],[.34,.33,.33]]){
        const p=a.clone().multiplyScalar(u).addScaledVector(b,v).addScaledVector(c,w),key=p.toArray().map(x=>Math.round(x/(.55*SC))).join();
        if(!seen.has(key)){seen.add(key);wpts[S].push({bone:bones[n],p:p.clone().applyMatrix4(m.matrix)})}}}
  }else if(!/finger|thumb|paw|foot|head|jaw/.test(n)){
    const planes=[];for(let i=0;i<q.count;i+=3){const P=new THREE.Plane().setFromCoplanarPoints(...tri(i));if(!planes.some(o=>o.normal.dot(P.normal)>.999&&Math.abs(o.constant-P.constant)<.01))planes.push(P)}
    m.geometry.computeBoundingSphere();body.push({m,planes,c:m.geometry.boundingSphere.center,r:m.geometry.boundingSphere.radius/SC})}
 }}
const _a=new THREE.Vector3(),_b=new THREE.Vector3();
function signed(B,p){let d=-1e9;for(const P of B.planes){const v=P.distanceToPoint(p);if(v>d)d=v}return d/SC}
// points that sit at the shoulder socket already at rest are the joint itself, not a collision
for(const S in wpts)wpts[S]=wpts[S].filter(w=>{_a.copy(w.p).applyMatrix4(w.bone.matrixWorld);
  return body.every(B=>signed(B,B.m.worldToLocal(_b.copy(_a)))>PAD+.15)});
const centres=body.map(()=>new THREE.Vector3()),inv=body.map(()=>new THREE.Matrix4());
function prepare(){body.forEach((B,i)=>{B.m.updateWorldMatrix(true,false);centres[i].copy(B.c).applyMatrix4(B.m.matrixWorld);inv[i].copy(B.m.matrixWorld).invert()})}
// how deep one wing is inside the padding (0 = clear), in the dragon's own frame
function depth(S){bones['wing'+S].updateWorldMatrix(true,true);let worst=0,sum=0;const s=S==='_L'?1:-1;
  for(const w of wpts[S]){_a.copy(w.p).applyMatrix4(w.bone.matrixWorld);
    let d=PAD*.5-s*(_a.x); if(d>0){sum+=d;if(d>worst)worst=d}   // the two wings must not meet overhead
    for(let i=0;i<body.length;i++){const B=body[i],R=B.r+PAD;if(_a.distanceToSquared(centres[i])>R*R)continue;
      d=PAD-signed(B,_b.copy(_a).applyMatrix4(inv[i]));if(d>0){sum+=d;if(d>worst)worst=d}}}
  return {worst,sum}}
// Correction: ease the wing part of the way toward a pose that is known to be clear. The amount needed is found
// by bisection, so it varies continuously, then it is filtered: quick to come on, slow to let go.
const ease_={_L:0,_R:0};
const SAFE=s=>({wing:[0,0,s*14],wingfore:[0,0,0],wingtip:[0,0,0]});
function clearWings(dt){
  root.position.set(0,0,0);root.rotation.set(0,0,0);root.updateMatrixWorld(true);prepare();
  for(const S of ['_L','_R']){const s=S==='_L'?1:-1,safe=SAFE(s),names=Object.keys(safe);
    const base=names.map(n=>{const e=bones[n+S].rotation;return [e.x,e.y,e.z]});
    const apply=l=>names.forEach((n,i)=>{const e=bones[n+S].rotation,g=safe[n];e.x=lerp(base[i][0],g[0]*r,l);e.y=lerp(base[i][1],g[1]*r,l);e.z=lerp(base[i][2],g[2]*r,l)});
    let need=0;
    if(depth(S).worst>.02){let lo=0,hi=1;for(let i=0;i<7;i++){const m=(lo+hi)/2;apply(m);if(depth(S).worst>.02)lo=m;else hi=m}need=hi}
    ease_[S]+=(need-ease_[S])*ease(need>ease_[S]?16:2.5,dt);
    apply(ease_[S]);
  }
}

// ---- sound
let ac=null,master=null,noiseBuf=null,muted=false;
function audio(){
  if(ac){if(ac.state==='suspended')ac.resume();return}
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;ac=new C();
  master=ac.createGain();master.gain.value=muted?0:.6;master.connect(ac.createDynamicsCompressor()).connect(ac.destination);
  noiseBuf=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
}
const env=(g,vol,up,len)=>{const n=ac.currentTime;g.gain.setValueAtTime(.0001,n);g.gain.exponentialRampToValueAtTime(vol,n+up);g.gain.exponentialRampToValueAtTime(.0001,n+len)};
function noise(type,f0,f1,vol,up,len,q=1){if(!ac)return;const n=ac.currentTime,s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();
  s.buffer=noiseBuf;s.loop=true;f.type=type;f.Q.value=q;f.frequency.setValueAtTime(f0,n);f.frequency.exponentialRampToValueAtTime(f1,n+len);env(g,vol,up,len);
  s.connect(f).connect(g).connect(master);s.start(n,Math.random());s.stop(n+len+.05)}
function tone(type,f0,f1,vol,up,len,rough=0){if(!ac)return;const n=ac.currentTime,o=ac.createOscillator(),g=ac.createGain(),f=ac.createBiquadFilter();
  o.type=type;o.frequency.setValueAtTime(f0,n);o.frequency.exponentialRampToValueAtTime(f1,n+len);env(g,vol,up,len);f.type='lowpass';f.frequency.value=420;
  if(rough){const l=ac.createOscillator(),lg=ac.createGain();l.frequency.value=rough;lg.gain.value=f0*.25;l.connect(lg).connect(o.frequency);l.start(n);l.stop(n+len)}
  o.connect(f).connect(g).connect(master);o.start(n);o.stop(n+len+.05)}
const sfx={
  flap:v=>{noise('lowpass',520,110,.5*v,.09,.42);noise('bandpass',260,120,.25*v,.06,.3)},
  // a growl that is mostly breath: soft filtered noise that swells and dies away, with a slow uneven rattle in the throat
  growl:()=>{if(!ac)return;const sr=ac.sampleRate,n=sr*1.15|0,buf=ac.createBuffer(1,n,sr),d=buf.getChannelData(0);
    let a=0,b=0,low=0,ph=0,rate=24,peak=0;
    for(let i=0;i<n;i++){const u=i/n,k=1-Math.exp(-6.283*lerp(820,380,u)/sr);
      a+=(Math.random()*2-1-a)*k;b+=(a-b)*k;low+=(b-low)*(6.283*85/sr);                   // the mouth slowly closes
      ph+=rate/sr;if(ph>=1){ph-=1;rate=19+Math.random()*11}
      d[i]=(b-low)*(.72+.28*Math.sin(6.283*ph))*sm(0,.3,u)*(1-sm(.42,1,u));peak=Math.max(peak,Math.abs(d[i]))}
    for(let i=0;i<n;i++)d[i]/=peak||1;
    const s=ac.createBufferSource(),g=ac.createGain();s.buffer=buf;g.gain.value=.42;s.connect(g).connect(master);s.start()},
  thud:()=>{tone('sine',130,34,.9,.008,.45);noise('lowpass',1400,120,.55,.005,.22)},
  swipe:()=>noise('bandpass',300,1500,.22,.12,.24,2),
  inhale:()=>noise('bandpass',350,1100,.16,.5,.72,3),
  zap:len=>{noise('highpass',2600,1800,.3,.01,len);noise('bandpass',900,300,.45,.01,len);tone('sawtooth',80,55,.3,.02,len,47)},
  snort:()=>{noise('bandpass',900,400,.3,.02,.18,2);tone('sawtooth',90,60,.12,.03,.25,30)}};

const target=new THREE.Vector3(30,30,0),mouse=target.clone();let moved=false;
// ---- the body: position and velocity of the centre of mass, plus attitude
const G=14,P=new THREE.Vector3(0,30,0),V=new THREE.Vector3(6,0,0),A=new THREE.Vector3();
let reverse=0,back=0,pitchSlow=0,gazeEl=-20*r,spin=0,spinAge=0,plan={speed:12,dive:false},think=0,tip=null,tipCool=0,swim=0,pathPitch=0,lastPitch=0,yaw=90*r,yawRate=0,pitch=0,bank=0,phase=0,effort=1,beat=1,fold=0,brake=0,course=90*r,man=null,cool=0,T=0;

// ---- planner: try each option on a simple copy of the flight rules, a few seconds ahead, keep the cheapest
const OPTIONS=[];for(const speed of [6,9,12,17])for(const dive of [false,true])OPTIONS.push({speed,dive});
const off=(to,from)=>wrap(to-from),flat=(x,z)=>Math.hypot(x,z);
function wanted(o,p,v,t){const dx=t.x-p.x,dy=t.y-p.y,dz=t.z-p.z,dist=Math.hypot(dx,dy,dz),spd=Math.min(o.speed,Math.max(0,dist-(atk?.3:2))*(atk?1.3:.85));
  const w=new THREE.Vector3(dist?dx/dist*spd:0,clamp(dy*.6,-7,o.speed*.65),dist?dz/dist*spd:0),remain=-dy+v.y*.5;
  if(o.dive&&dy<-5)w.y=-Math.min(30,Math.sqrt(30*Math.max(0,remain-1)));
  return [w,remain]}
function rollout(o,t){const p=P.clone(),v=V.clone();let e=effort,cost=0;const h=.1,diving=plan.dive||!!tip;
  if(o.dive&&!diving)cost+=.35;                       // a dive has to be launched and pulled out of
  if(o.dive!==diving)cost+=.1;if(o.speed!==plan.speed)cost+=.15;   // do not dither
  let delay=o.dive&&!diving?.7:0;
  for(let s=0;s<3.2;s+=h){
    const [w,remain]=wanted({speed:o.speed,dive:o.dive&&delay<=0},p,v,t);delay-=h;
    const tucked=o.dive&&delay<=0&&remain>6;
    const goal=clamp(1+clamp((w.y-v.y)*1.2+w.y*.55,-22,22)/G,.12,2.7)*(tucked?.2:1);
    e+=(goal-e)*Math.min(1,3.5*h);
    let ax=(w.x-v.x)*1.2,az=(w.z-v.z)*1.2;const k=Math.min(1,(ax*v.x+az*v.z<0?10:12)/(flat(ax,az)||1));
    v.x+=ax*k*h;v.z+=az*k*h;v.y+=(G*(e-1)-v.y*(tucked?.03:.55)-(tucked?9:0))*h;p.addScaledVector(v,h);
    const arrived=p.distanceTo(t)<3;
    const work=e*e*(1.3-.4*sm(2,9,v.length()))+Math.pow(flat(v.x,v.z)/11,3);                    // beating hard and flying fast both tire it
    cost+=h*(.8*work + .2*(arrived?0:5));
    if(p.y<LOW-2)cost+=h*(LOW-2-p.y)*2;
  }
  if(!o.dive)cost+=Math.max(0,P.y-t.y-13)*.09;          // a long way down is worth tucking in for
  const d=p.distanceTo(t);return cost+Math.max(0,d-2)/9*(.8*1.3+.2*5)+v.length()*(d<8?.12:0)}
function replan(t){let best=null,bc=1e9;for(const o of OPTIONS){if(o.dive&&t.y-P.y>-7)continue;const c=rollout(o,t);if(c<bc){bc=c;best=o}}
  // every dive begins with a wing stroke that throws the body over
  if(best.dive&&!plan.dive&&!tip&&tipCool<0&&!man){tip={t:0,from:pitch};tipCool=2}
  plan=best}

// ---- attacks: fly into range, wind up, strike, recover. IK makes the claw or jaws land on the spot.
let atk=null,queued=null;
const prey=new THREE.Mesh(new THREE.IcosahedronGeometry(.85),new THREE.MeshBasicMaterial({color:0xe0484e}));prey.visible=false;scene.add(prey);
const shards=Array.from({length:14},()=>{const m=new THREE.Mesh(new THREE.TetrahedronGeometry(.4),new THREE.MeshBasicMaterial({color:0xe6ebf1}));m.visible=false;scene.add(m);return{m,v:new THREE.Vector3(),life:0}});
function burst(p){for(const s of shards){s.m.visible=true;s.life=.6;s.m.position.copy(p);s.v.set(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize().multiplyScalar(9+Math.random()*9)}}
function attack(kind,at=target){
  const want={kind:kind||(['claw','bite','breath'][Math.random()*3|0]),at:at.clone().setY(Math.max(at.y,LOW-4))};
  if(atk){queued=want;return}
  const head=flat(want.at.x-P.x,want.at.z-P.z)>2?Math.atan2(want.at.x-P.x,want.at.z-P.z):course;
  atk={kind:want.kind,prey:want.at,head,stage:'approach',t:0,off:{along:{claw:4.5,bite:6,breath:11}[want.kind],up:{claw:0,bite:1.5,breath:-6}[want.kind]},hit:false,weight:0,arm:'_R',min:99,stoop:want.kind==='breath'?0:1,up:0,perched:false};
  atk.back=clamp(flat(want.at.x-P.x,want.at.z-P.z)-atk.off.along,0,PERCH.back);       // never back off to get a run at it
  prey.position.copy(atk.prey);prey.visible=true;prey.scale.setScalar(1);sfx.growl()}
// where the body has to be for the claw, jaws or breath to reach the prey
const station=out=>{const along=atk.off.along+atk.back*atk.stoop;
  return out.set(atk.prey.x-Math.sin(atk.head)*along,atk.prey.y-atk.off.up+PERCH.up*atk.stoop,atk.prey.z-Math.cos(atk.head)*along)};
let WIND,STRIKE,HOLD,BACK;
// claw and bite first perch up and back from where they will strike from, so that the target stays in front and below,
// and then come down the slant onto it
const PERCH={up:7,back:9,glide:1.1},STOOP_FALL=1.6,STOOP_NEAR=9;       // glide: seconds to come down
const TOUCH=1.6;   // the orb's radius plus the reach of a talon or tooth around the point being aimed
const TIMING={claw:[.66,.23,.18,.8],bite:[.72,.19,.18,.75],breath:[.8,.2,1,.65]};
function tip_of(a,out){ // the point that has to touch: between the talons, or between the front teeth
  return a.kind==='claw'?bones['fingers'+a.arm].localToWorld(out.set(0,-.3,.55).multiplyScalar(SC)):bones.head.localToWorld(out.set(0,-.62,1.2).multiplyScalar(SC))}
function attackClock(dt){
  if(!atk)return;[WIND,STRIKE,HOLD,BACK]=TIMING[atk.kind];atk.t+=dt;
  if(atk.stoop&&atk.stoop<=.45)atk.stoop=Math.max(0,atk.stoop-dt/PERCH.glide);     // on down, through the wind-up
  if(atk.stage==='approach'){
    const e=tip_of(atk,new THREE.Vector3()).sub(P);       // where the claw or jaws are relative to the body now
    if(atk.kind!=='breath'){atk.off.along+=(clamp(flat(e.x,e.z),3,8)-atk.off.along)*ease(3,dt);atk.off.up+=(clamp(e.y,-2,4)-(atk.kind==='bite'?2.8:1.2)-atk.off.up)*ease(3,dt);}
    if(atk.stoop){                        // to the perch first (or give up trying), then down, winding up on the way
      if(!atk.perched){atk.up+=dt;atk.perched=P.y>station(new THREE.Vector3()).y-2.5||atk.up>3;atk.t=0;if(!atk.perched)return}
      if(atk.stoop>.45){atk.stoop-=dt/PERCH.glide;return}
    }
    const d=station(new THREE.Vector3()).distanceTo(P);
    if(!man&&!tip&&(atk.kind!=='breath'&&atk.perched?tip_of(atk,new THREE.Vector3()).distanceTo(atk.prey)<STOOP_NEAR||atk.t>3.2:atk.t>.25&&(d<4.5&&V.length()<14||atk.t>3.2))&&(Math.abs(wrap(atk.head-yaw))<50*r||atk.t>5)){atk.stage='strike';atk.t=0;atk.arm=Math.sin(yaw)>0?'_R':'_L';if(atk.kind==='breath')sfx.inhale();if(atk.kind==='claw')setSwipe=true}
  }else if(atk.t>WIND+STRIKE+HOLD+BACK){
    atk=null;prey.visible=false;
    target.copy(P).addScaledVector(V,.4);mouse.copy(target);       // it stays where the fight took it
    if(queued){const q=queued;queued=null;attack(q.kind,q.at)}
  }
}
function strikeShape(late=0){ // wind-up and strike amounts, 0..1; the strike accelerates into the contact
  if(!atk||atk.stage!=='strike')return [0,0];const u=atk.t-late,v=clamp((u-WIND)/STRIKE,0,1);
  return [sm(0,WIND*.75,u)*(1-sm(WIND,WIND+STRIKE*.7,u)), Math.pow(v,1.8)*(1-sm(WIND+STRIKE+HOLD,WIND+STRIKE+HOLD+BACK,u))]}
// foreleg IK with three movements only: shoulder swing, shoulder lift, elbow flex. No twisting, so the elbow
// always points back. The elbow stops before straight in one direction and before the hand meets the chest in the other.
function reachArm(S,goal,weight){
  const s=S==='_L'?1:-1,A=bones['arm'+S],E=bones['forearm'+S],e=new THREE.Vector3();
  const fk=[A.rotation.x/r,A.rotation.z/r*s,E.rotation.x/r],lo=[-90,0,-50],hi=[30,40,28],like=[-68,12,14];
  const x=fk.map((v,i)=>clamp(v,lo[i],hi[i]));
  const put=v=>{A.rotation.set(v[0]*r,0,s*v[1]*r);E.rotation.set(v[2]*r,0,0);A.updateWorldMatrix(true,true)};
  const cost=v=>{put(v);return tip_of(atk,e).distanceTo(goal)+v.reduce((c,a,i)=>c+Math.abs(a-like[i]),0)*.016};
  let best=cost(x);
  for(let step=24;step>1;step*=.6)for(let i=0;i<3;i++)for(const d of [step,-step]){const c=x.slice();c[i]=clamp(c[i]+d,lo[i],hi[i]);const v=cost(c);if(v<best){best=v;x[i]=c[i]}}
  put(fk.map((v,i)=>lerp(v,x[i],weight)));return tip_of(atk,e).distanceTo(goal)}
// bite: aim the whole neck, biggest muscles first, each joint taking a share and none bending sharply
function aimNeck(goal,weight){
  const e=new THREE.Vector3(),j=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),q=new THREE.Quaternion(),pq=new THREE.Quaternion(),I=new THREE.Quaternion();
  [['neck1',.6,42],['neck2',.45,20],['neck3',.45,16],['head',.6,16]].forEach(([n,share,lim])=>{const bone=bones[n];bone.updateWorldMatrix(true,true);
    tip_of(atk,e);bone.getWorldPosition(j);a.copy(e).sub(j).normalize();b.copy(goal).sub(j).normalize();q.setFromUnitVectors(a,b);
    const ang=I.angleTo(q),turn=Math.min(ang*share,lim*r);q.copy(I.clone().slerp(q,ang>1e-4?turn/ang*weight:0));
    bone.parent.getWorldQuaternion(pq);bone.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq))});
  bones.neck1.updateWorldMatrix(true,true);return tip_of(atk,e).distanceTo(goal)}
function reach(){
  const [wind,hit]=strikeShape();if(!atk||hit<=0||atk.kind==='breath')return;
  const claw=atk.kind==='claw',S=atk.arm;
  const d=claw?reachArm(S,atk.prey,hit):aimNeck(atk.prey,hit);
  if(atk.t<WIND+STRIKE+HOLD)atk.min=Math.min(atk.min,d);
  if(!atk.hit&&atk.t>=WIND+STRIKE){atk.hit=true;atk.miss=d;
    const touched=d<TOUCH;atk.hit=true;atk.landed=touched;if(touched){burst(atk.prey);prey.visible=false;impact(1)}
    V.addScaledVector(atk.prey.clone().sub(P).setZ(0).normalize(),touched?-5:2.5)}       // the blow pushes back
}
function attackPose(){
  if(!atk)return;const [wind,hit]=strikeShape(),w=Math.max(wind,hit),u=atk.stage==='strike'?atk.t:0;
  const turn=(n,x,y,z,k)=>{const e=bones[n].rotation;e.set(lerp(e.x,x*r,k),lerp(e.y,y*r,k),lerp(e.z,z*r,k))};
  const add=(n,x,y,z)=>{const e=bones[n].rotation;e.x+=x*r;e.y+=y*r;e.z+=z*r};
  const end=WIND+STRIKE+HOLD,through=sm(end-.04,end+.13,u)*(1-sm(end+.2,end+BACK,u));
  // sweep the wings back on the hit, so that they do not cross in front of the claw or jaws
  for(const [S,s] of [['_L',1],['_R',-1]]){if(atk.kind!=='breath')for(const n of ['wing','wingfore'])bones[n+S].rotation.y+=s*hit*(n==='wing'?34:14)*r;
    add('thigh'+S,-12*wind+16*hit,0,0);add('shin'+S,9*wind-7*hit,0,0)}        // legs gather, then kick back
  let twist=1;
  if(atk.kind==='breath'){
    // fill the chest with the head reared back, then thrust the head out and hold it there while the fire pours
    const out=hit;
    turn('neck1',-32,0,0,wind);turn('neck2',-24,0,0,wind);turn('neck3',26,0,0,wind);
    turn('neck1',20,0,0,out);turn('neck2',-10,0,0,out);turn('neck3',-6,0,0,out);
    add('chest',-13*wind+6*out,0,0);add('waist',-7*wind+4*out,0,0);
    bones.jaw.rotation.x=(wind*6+44*out)*r;
    add('head',0,Math.sin(u*31)*2.5*out,0);
  }else if(atk.kind==='claw'){const S=atk.arm,s=S==='_L'?1:-1,O=S==='_L'?'_R':'_L';twist=s;
    turn('arm'+S,12,0,s*34,wind);turn('forearm'+S,-40,0,0,wind);turn('paw'+S,-6,0,0,wind);turn('arm'+S,-58,0,s*12,hit);turn('forearm'+S,14,0,0,hit);turn('paw'+S,8,0,0,hit);
    turn('arm'+S,-8,0,-s*10,through);turn('forearm'+S,-10,0,0,through);turn('paw'+S,28,0,0,through);
    turn('arm'+O,-6,0,-s*12,wind);turn('forearm'+O,-36,0,0,wind);turn('paw'+O,15,0,0,wind);    // reaches ahead
    turn('arm'+O,30,0,-s*16,Math.max(hit,through*.7));turn('forearm'+O,-38,0,0,Math.max(hit,through*.7));turn('paw'+O,28,0,0,hit);   // then whips back                                               // the other arm pulls back
    turn('fingers'+S,-42,0,0,w);turn('thumb'+S,38,0,0,w);
    if(atk.landed){const c=Math.max(hit,through);turn('fingers'+S,55,0,0,c);turn('thumb'+S,-50,0,0,c)}
    // shoulders wind back and whip through, hips and tail swing against them
    add('chest',-6*wind+8*hit,(11*wind-11*hit-4*through)*s,(-4*wind+5*hit)*s);
    add('waist',-3*wind+5*hit,(4*wind-4*hit)*s,0);
    add('neck1',0,-4*wind*s+2*hit*s,0);
  }else{
    // coil: head drawn back over the shoulders in an S. strike: the S straightens, base first.
    turn('neck1',-30,0,0,wind);turn('neck2',-22,0,0,wind);turn('neck3',34,0,0,wind);turn('head',16,0,0,wind);
    [['neck1',26],['neck2',-18],['neck3',-24],['head',6]].forEach(([n,x],i)=>turn(n,x,0,0,strikeShape(i*.022)[1]));
    const open=atk.stage==='approach'?sm(0,.4,atk.t)*14:wind*26+44*sm(WIND,WIND+STRIKE*.6,u)*(u<WIND+STRIKE?1:0);
    bones.jaw.rotation.x=open*r;
    add('chest',-12*wind+10*hit,0,0);add('waist',-7*wind+8*hit,0,0);
    const shake=through*Math.sin((u-end)*17)*5;add('neck1',0,shake*.6,0);add('head',0,shake,shake);   // a wrench of the head
  }
  for(let i=1;i<5;i++)add('tail'+i,(-4*wind+6*hit),(-5*wind+7*hit)*twist*(i*.45),0);
}

// puffs of smoke for a snort: small solids that swell and drift upward
const puffGeo=new THREE.TetrahedronGeometry(.55);
const puffs=Array.from({length:40},()=>{const m=new THREE.Mesh(puffGeo,new THREE.MeshBasicMaterial({color:0xb9bdd6,transparent:true,depthWrite:false}));m.visible=false;scene.add(m);return{m,v:new THREE.Vector3(),age:0,life:0}});
let nextPuff=0;const muzzle=new THREE.Vector3();
function emit(from,vel,life){const f=puffs[nextPuff++%puffs.length];f.m.position.copy(from);f.v.copy(vel);f.age=0;f.life=life;f.m.visible=true;f.m.rotation.set(Math.random()*6,Math.random()*6,0)}
// lightning breath: the charge gathers at the mouth while the head is drawn back, then bolts hold on the target
const yellow=new THREE.MeshBasicMaterial({color:0xffd21f,side:THREE.DoubleSide}),white=new THREE.MeshBasicMaterial({color:0xfffdf0,side:THREE.DoubleSide});
const stream=[0,1,2].map(i=>{const b=createBolt(i?yellow:white);b.mesh.visible=false;scene.add(b.mesh);return b});
const splash=[0,1,2,3,4].map(i=>{const b=createBolt(i%2?white:yellow);b.mesh.visible=false;scene.add(b.mesh);return b});   // where it strikes
// The breath does not stop at its target: it runs on until the ground or something solid is in the way.
const FAR=260;
let walls=[];                                                  // boxes that stop it, besides the ground
const ray=new THREE.Ray(),end=new THREE.Vector3(),near_=new THREE.Vector3();
function reaches(from,through){
  ray.origin.copy(from);ray.direction.subVectors(through,from).normalize();
  const d=ray.direction;let far=FAR,struck=false;
  if(d.y<0&&from.y/-d.y<far){far=from.y/-d.y;struck=true}
  for(const box of walls)if(ray.intersectBox(box,near_)){const l=near_.distanceTo(from);if(l<far){far=l;struck=true}}
  ray.at(far,end);return{length:far,struck}}
// a bolt of any length: the same kinks, girth and branches all the way along
const long=(len,radius,forks)=>({...BOLT,kinks:clamp(Math.round(len/1.6),6,70),zigzag:.8,thickness:radius/len,taper:.3,forks,forkLength:Math.min(.7,9/len),forkAngle:35,seek:6});
let flicker=0,burstAt=null,posed=false;
function breathe(dt){
  const firing=!!atk&&atk.kind==='breath'&&atk.stage==='strike',u=firing?atk.t:0;
  const pouring=firing&&u>=WIND&&u<=WIND+STRIKE+HOLD;
  for(const b of stream)b.mesh.visible=pouring;
  for(const b of splash)b.mesh.visible=false;
  if(!pouring)return;
  if(!atk.roared){atk.roared=true;sfx.zap(STRIKE+HOLD+.25)}
  root.updateMatrixWorld(true);bones.head.localToWorld(muzzle.set(0,-.62,1.35).multiplyScalar(SC));
  flicker+=dt;const step_=Math.floor(flicker*24);
  const {length,struck}=reaches(muzzle,atk.prey),len=Math.max(length,1);
  stream.forEach((b,i)=>b.shape(end,muzzle,step_*7+i*101,long(len,i?.17:.26,clamp(Math.round(len/(i?12:7)),3,16))));
  if(struck)splash.forEach((b,i)=>{const a=i*1.26+step_*2.4;                     // it breaks up on what it hits
    near_.set(Math.cos(a),.25+.5*Math.abs(Math.sin(a*3.1)),Math.sin(a)).addScaledVector(ray.direction,-.6).normalize().multiplyScalar(4+3*Math.abs(Math.sin(a*1.7))).add(end);
    b.shape(near_,end,step_*13+i*31,long(end.distanceTo(near_),.16,2));b.mesh.visible=true});
  // the target takes a moment of it, then bursts
  if(u>WIND+.3&&!atk.hit){prey.scale.setScalar(1+.5*sm(WIND+.3,WIND+.75,u)*(1+.3*Math.sin(u*60)));
    if(u>WIND+.75){atk.hit=true;atk.miss=0;burst(atk.prey);prey.visible=false;impact(.6)}}
}
// the warnings shown while a charge is built up
function warnings(dt){
  if(burstAt!==null&&(burstAt+=dt/3)>=1){burstAt=null;burst(P);impact(1)}
  const breathing=atk&&atk.kind==='breath'&&atk.stage==='strike'&&atk.t<WIND;
  dragon.warn(burstAt!==null?{kind:'burst',t:burstAt}:breathing?{kind:'breath',t:atk.t/WIND}:null);
  // the charged burst also coils the body, on top of the flying pose
  if(burstAt!==null||posed){dragon.overlay();posed=burstAt!==null}
}
function drawPuffs(dt){
  for(const f of puffs){if(!f.m.visible)continue;f.age+=dt;const k=f.age/f.life;if(k>=1){f.m.visible=false;continue}
    f.v.multiplyScalar(1-dt*2.5);f.v.y+=dt*3;f.m.position.addScaledVector(f.v,dt);f.m.rotation.x+=dt*7;f.m.rotation.y+=dt*5;
    f.m.scale.setScalar(.4+1.1*k);f.m.material.opacity=.45*(1-k)}}

// ---------- hit: a freeze of a few frames, then the striking limb bounces back off what it struck
let freeze=0,since=9,setSwipe=false,swiped=false;
function impact(power){freeze=.075*power;since=0;sfx.thud()}
const bounce=()=>since<.6?(since/.085)*Math.exp(1-since/.085):0;
function rebound(){
  const b=bounce();if(!atk||atk.kind==='breath'||b<.01)return;
  if(atk.kind==='claw'){const S=atk.arm;bones['arm'+S].rotation.x+=15*b*r;bones['forearm'+S].rotation.x-=24*b*r;bones['paw'+S].rotation.x+=14*b*r}
  else{bones.neck1.rotation.x-=8*b*r;bones.neck2.rotation.x-=5*b*r;bones.neck3.rotation.x+=7*b*r;bones.head.rotation.x+=6*b*r}
  bones.chest.rotation.x-=4*b*r;for(let i=1;i<5;i++)bones['tail'+i].rotation.x-=3*b*r;
}

// ---------- left alone, it snorts now and then. It can also be told to look at a point (lookAt).
let lastMove=0,idle=null,idleWait=3,glance=0,watched=false;
const watch=new THREE.Vector3();
function idleClock(dt){
  const calm=!atk&&!man&&!tip&&(idle&&idle.asked||auto&&moved&&T-lastMove>4&&V.length()<5);
  if(!calm){idle=null;idleWait=Math.max(idleWait,2)}
  else if(idle){idle.t+=dt;
    if(!idle.puffed&&idle.t>.35){idle.puffed=true;sfx.snort();root.updateMatrixWorld(true);
      const nose_=bones.head.localToWorld(new THREE.Vector3(0,-.55,1.35).multiplyScalar(SC)),fw=new THREE.Vector3(0,-.47,.88).applyQuaternion(bones.head.getWorldQuaternion(new THREE.Quaternion()));
      for(let i=0;i<14;i++)emit(nose_,fw.clone().multiplyScalar(4+Math.random()*4).add(new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).multiplyScalar(2.5)),.7+Math.random()*.4)}
    if(idle.t>idle.len){idle=null;idleWait=2.5+Math.random()*4}}
  else if((idleWait-=dt)<0)idle={kind:'snort',t:0,len:1.3,puffed:false};
  glance+=((watched&&!atk&&!man&&!tip?1:0)-glance)*ease(2.6,dt);
}
// how far round the neck has to turn to face the watched point
const toWatch=()=>clamp(wrap(Math.atan2(watch.x-P.x,watch.z-P.z)-yaw),-1.35,1.35);
function idlePose(){
  // a slow turn of the neck towards the watched point
  if(glance>.001){const d=toWatch()*glance;
    for(const [n,k] of [['neck1',.2],['neck2',.3],['neck3',.25],['head',.25]])bones[n].rotation.y+=d*k}
  if(idle&&idle.kind==='snort'){const u=idle.t;bones.chest.rotation.x+=(-4*sm(0,.3,u)*(1-sm(.3,.45,u))+2*sm(.3,.45,u)*(1-sm(.6,1.2,u)))*r}
}

const CARRY=[58,22,-22],LIMIT=[[-35,35],[-30,32],[-30,45]];
function carriage(){
  let w=1;if(atk&&atk.stage==='strike'){const end=WIND+STRIKE+HOLD;w=1-sm(0,.25,atk.t)*(1-sm(end+.2,end+BACK,atk.t))}
  if(w<.001)return;root.rotation.set(pitch,yaw,-bank,'YXZ');root.updateMatrixWorld(true);
  // the whole neck dips a little when the body noses down, and lifts a little when the body stands on its tail
  const deg=pitch/r,offset=-clamp(deg,0,40)*.6+clamp(-deg-40,0,40)*.3,a=new THREE.Vector3(),b=new THREE.Vector3();
  const heading=yaw+(glance>.001?toWatch()*glance:0),hx=Math.sin(heading),hz=Math.cos(heading);
  ['neck1','neck2','neck3'].forEach((n,i)=>{const bone=bones[n],next=bones[['neck2','neck3','head'][i]];
    for(let k=0;k<2;k++){bone.getWorldPosition(a);next.getWorldPosition(b).sub(a);
      const flat=Math.hypot(b.x,b.z),ang=Math.atan2(b.y,b.x*hx+b.z*hz<-.25*flat?-flat:flat);
      bone.rotation.x=clamp(bone.rotation.x-wrap((CARRY[i]+offset)*r-ang)*w,LIMIT[i][0]*r,LIMIT[i][1]*r);bone.updateWorldMatrix(false,true)}})}
function snortNod(){
  if(!idle||idle.kind!=='snort')return;const u=idle.t,up=sm(0,.3,u)*(1-sm(.3,.45,u)),down=sm(.3,.45,u)*(1-sm(.6,1.2,u));
  bones.neck3.rotation.x+=(-9*up+8*down)*r;bones.head.rotation.x+=(-8*up+9*down)*r}

const sight={_L:0,_R:0};
function clearSight(dt){
  root.updateMatrixWorld(true);const striking=atk&&atk.stage==='strike';
  const eye=bones.head.localToWorld(new THREE.Vector3(0,-.02,.66).multiplyScalar(SC)),f=new THREE.Vector3(0,-.47,.88).applyQuaternion(bones.head.getWorldQuaternion(new THREE.Quaternion())).normalize();
  for(const [S,s] of [['_L',1],['_R',-1]]){
    const v=bones['fingers'+S].localToWorld(new THREE.Vector3(0,0,.5).multiplyScalar(SC)).sub(eye),need=striking?0:clamp((58-v.angleTo(f)/r)/18,0,1);
    sight[S]+=(need-sight[S])*ease(need>sight[S]?9:2.5,dt);const k=sight[S];if(k<.001)continue;
    const lower=(n,x,z)=>{const e=bones[n+S].rotation;e.x=lerp(e.x,x*r,k);e.z=lerp(e.z,s*z*r,k)};
    lower('arm',52,30);lower('forearm',-58,0);lower('paw',48,0);
  }
}

// ---------- moves on demand. With auto on, the dragon decides everything itself, as in the flight demo. With it off, the
// pointer only says where, and it dives, turns, backs up, glides or hovers when told to. Attacks work either way.
let auto=true,note='',noteLeft=0;
let reversing=false,pace=0;                    // held keys, which work whether auto is on or not
const own={speed:12,dive:false,back:false,glide:false,hover:null};
const say=text=>{note=text;noteLeft=2.5};
const stopMoves=()=>{own.dive=own.back=own.glide=false;own.hover=null};
function setAuto(on){auto=on;stopMoves();think=0}
const free=()=>{if(auto)setAuto(false);if(atk||man){say('Busy');return false}return true};
const moves={
  turn(){if(!free())return;stopMoves();tip=null;plan={speed:own.speed,dive:false};
    course=wrap(course+Math.PI);let turnBy=wrap(course-yaw);if(spin&&Math.sign(turnBy)!==spin&&Math.abs(turnBy)>100*r)turnBy+=spin*Math.PI*2;
    man={t:0,from:yaw,to:yaw+turnBy,fast:clamp(V.length()/14,0,1)}},
  dive(){if(!free())return;if(target.y-P.y>-8)return say('Aim well below it to dive');
    stopMoves();own.dive=true;plan={speed:own.speed,dive:true};tip={t:0,from:pitch}},
  back(){if(!free())return;const on=!own.back;stopMoves();own.back=on;if(on&&(target.x-P.x)*Math.sin(course)+(target.z-P.z)*Math.cos(course)>-3)say('Aim behind it to back up')},
  glide(){if(!free())return;const on=!own.glide;if(on&&V.length()<5)return say('Too slow to glide: fly somewhere first');stopMoves();own.glide=on},
  hover(){if(!free())return;const on=!own.hover;stopMoves();if(on)own.hover=new THREE.Vector3(P.x+V.x*.4,Math.max(P.y,LOW),P.z+V.z*.4)},
  snort(){if(atk||man)return say('Busy');idle={kind:'snort',t:0,len:1.3,puffed:false,asked:true}},
};

function step(dt){
  if(freeze>0){freeze-=dt;return}
  since+=dt;noteLeft-=dt;const phaseWas=phase;
  T+=dt;cool-=dt;
  attackClock(dt);idleClock(dt);
  if(setSwipe){setSwipe=false;swiped=false}
  if(atk&&atk.kind==='claw'&&atk.stage==='strike'&&!swiped&&atk.t>WIND){swiped=true;sfx.swipe()}
  const told=!auto&&!atk;                                             // doing what it was told, not what it would choose
  const anchor=told&&own.hover;
  const goal3=atk?station(new THREE.Vector3()):anchor?anchor.clone():target.clone();
  goal3.y=Math.max(goal3.y,atk?LOW-3:LOW);
  const tx=goal3.x-P.x,tz=goal3.z-P.z,dy=goal3.y-P.y,dist=flat(tx,tz);
  const bearing=dist>.5?Math.atan2(tx,tz):course;
  // ---- decide: where to go, and whether this needs a reversal
  if(atk&&!man&&dist>1.5&&Math.abs(off(bearing,atk.head))<90*r)course=atk.head;
  const astern=Math.abs(off(bearing,course))>100*r;
  const behind=reversing&&!atk?astern&&dist>1:told?own.back&&astern&&dist>1:astern&&dist<(atk?18:14)&&(!atk||Math.abs(off(atk.head,course))<.1);
  if(!behind&&!(atk&&atk.stage==='strike')){
    if(told){if(!astern&&dist>3)course=bearing}                 // told: it steers, but turns right round only when asked
    else if(dist>6){
      if(astern&&dist>10&&!man&&cool<0){let turnBy=wrap(bearing-yaw);if(spin&&Math.sign(turnBy)!==spin&&Math.abs(turnBy)>100*r)turnBy+=spin*Math.PI*2;
        man={t:0,from:yaw,to:yaw+turnBy,fast:clamp(V.length()/14,0,1)};course=bearing}
      else if(!man)course=bearing}}
  // a heavy body does not go straight up: aim behind while there is still much height to gain
  const steep=sm(.7,2,dy/(dist+1)),runup=atk||man||tip||told?0:clamp((dy-3)*.6,0,7)*steep;
  back+=(runup-back)*ease(runup>back?2.5:1.5,dt);
  const hx=Math.sin(course),hz=Math.cos(course);
  const g=new THREE.Vector3(goal3.x-hx*back,goal3.y,goal3.z-hz*back),backing=!man&&!tip&&!plan.dive&&(back>.6&&(g.x-P.x)*hx+(g.z-P.z)*hz<0||behind);
  tipCool-=dt;think-=dt;if(told){plan={speed:own.speed,dive:own.dive};if(own.dive&&!tip&&-dy+V.y*.5<6)own.dive=plan.dive=false}
  else if(think<0){think=.2;if(atk&&atk.stage==='strike')plan={speed:9,dive:false};else{replan(g);if(atk)plan={speed:12,dive:plan.dive}}}
  const [want,remain]=wanted(pace&&!atk?{speed:pace,dive:plan.dive}:plan,P,V,g);
  if(atk&&atk.stoop<=.45&&atk.kind!=='breath'&&dy<0)want.y=Math.max(dy*STOOP_FALL,-14);     // coming down on it, it lets itself drop
  const slower=8/(flat(want.x,want.z)||1);
  if(backing&&slower<1){want.x*=slower;want.z*=slower}      // slower in reverse
  if(told&&!man&&!own.hover&&astern){if(!own.back&&!reversing)want.x=want.z=0}       // the other way only by backing or turning
  // a glide ends by itself before it runs out of speed or height
  if(own.glide&&(!told||V.length()<4||P.y<LOW+1))own.glide=false;
  const gliding=told&&own.glide&&!man;
  const speed=V.length(),hs=Math.hypot(V.x,V.z),cruise=sm(2,9,speed);
  reverse+=((backing?1:0)-reverse)*ease(3,dt);
  let pitchGoal,yawGoalRate,bankGoal,kick=0,lead=0;
  brake+=((anchor?clamp((speed-3)/8,0,1):0)-brake)*ease(5,dt);     // rears up to stop
  if(man){
    // brake and rear up, pivot over one wing, then push off the other way
    man.t+=dt;const u=man.t/2.1,f=man.fast;
    const stop=1-sm(.25,.4,u),turn=sm(.18,.72,u),go=sm(.62,.82,u)*(1-sm(.9,1,u));
    brake=stop*sm(0,.12,u)*(.4+.6*f);kick=go;
    // swing round through the side that faces the viewer
    const next=man.from+(man.to-man.from)*turn,was=yaw;yaw=wrap(next);yawRate=wrap(yaw-was)/dt;
    pitchGoal=-(58*sm(0,.2,u)*(1-sm(.55,.85,u))*(.5+.5*f))*r+go*6*r;
    bankGoal=Math.sign(man.to-man.from)*52*r*Math.sin(Math.PI*clamp((u-.18)/.54,0,1));
    lead=clamp(wrap(man.from+(man.to-man.from)*sm(0,.42,u)-yaw),-1.7,1.7);
    if(u<.55){want.set(0,remain>6?want.y:Math.max(0,want.y*.5),-P.z*.7)}
    if(u>=1){man=null;cool=.5}
  }else{
    const moving=Math.hypot(want.x,want.z)>2.5;
    const goal=atk&&atk.stage==='strike'?atk.head:backing?course:moving?Math.atan2(want.x,want.z):course;
    let err=wrap(goal-yaw);if(!atk&&spin&&Math.abs(err)>2.4&&Math.sign(err)!==spin)err+=spin*Math.PI*2;
    yawRate+=(clamp(err*2,-1.6,1.6)-yawRate)*ease(2.6,dt);yaw=wrap(yaw+yawRate*dt);
    lead=clamp(err,-1,1);
    bankGoal=clamp(Math.atan(yawRate*hs/G),-50*r,50*r);
    const climb=Math.atan2(V.y,hs+1.5);
    pitchGoal=lerp(-48*r,clamp(-climb,-68*r,76*r)+5*r,cruise*(1-.7*Math.max(sm(.5,3,back),reverse)));
  }
  let tipKick=0;
  if(tip){tip.t+=dt;const u=tip.t;
    tipKick=sm(.34,.48,u)*(1-sm(.68,.86,u));
    pitchGoal=u<.46?tip.from-6*r*sm(0,.3,u):lerp(tip.from-6*r,54*r,sm(.46,1.15,u));
    if(u>1.15||man||!plan.dive&&u<.34)tip=null}
  // turning momentum lasts only as long as the turn does: shortly after it settles, either way is open again
  if(Math.abs(yawRate)>.6){spin=Math.sign(yawRate);spinAge=0}else if((spinAge+=dt)>.35)spin=0;
  bank+=(bankGoal-bank)*ease(3,dt);
  pitch=soft('pitch',pitchGoal,tip?40:14,.9,dt);
  // ---- what the wings have to supply
  const need=want.clone().sub(V).multiplyScalar(man?1.6:1.2);if(!plan.dive)need.y+=want.y*.55;need.clampLength(0,22);if(need.y<0)need.y*=1.5;
  const plunge=(man&&man.t<.5)||(tip&&tip.t<.75)||!plan.dive?0:sm(4,11,remain)*sm(-4,3,-V.y);
  fold+=(plunge-fold)*ease(plunge>fold?2.6:6,dt);
  // still wings cannot lift more than the air going past them does: a glide always sinks
  const effortGoal=gliding?.93*sm(2,8,speed):clamp(1+need.y/G+brake*.5+kick*.6+Math.abs(yawRate)*.12,.12,2.7)*(1-fold*.8);
  effort+=(effortGoal-effort)*ease((effortGoal>effort&&V.y<-6)||(effortGoal<effort&&remain>6)?9:3.5,dt);
  // flap when work is needed, hold the wings out to glide otherwise
  const beatGoal=gliding?0:(man||speed<5||atk&&atk.kind==='breath'||anchor||(told||reversing)&&backing)?1:sm(.62,.95,effort)*(1-fold);
  beat+=(beatGoal-beat)*ease(3,dt);
  if(beat>.05)phase=(phase+dt*.85*clamp(.45+.55*effort+brake*.3+kick*.25,.6,1.4))%1;   // less effort, slower beat
  if(atk&&atk.stage==='strike'&&atk.kind!=='breath'){beat=Math.max(beat,sm(0,.2,atk.t));fold*=.8;
    // one beat, not a flurry: raise the wings by the shorter way (back up, if they were on the way down)
    if(atk.t<WIND){const gap=phaseWas<.5?-phaseWas:1-phaseWas;
      phase=(phaseWas+Math.sign(gap)*Math.min(Math.abs(gap),Math.max(Math.abs(gap)/Math.max(WIND-atk.t,dt),.3)*dt,1.3*dt)+1)%1}
    else if(atk.t<WIND+STRIKE)phase=Math.min(.56,(phase>.9?0:phase)+dt*.56/STRIKE);}          // one hard downstroke
  // ---- forces on the centre of mass
  const fwd=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw)),left=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
  const pulse=lerp(1,liftAt(phase),beat*.75);
  const F=new THREE.Vector3(0,-G,0);
  F.addScaledVector(new THREE.Vector3(0,1,0),G*effort*pulse);                       // lift
  F.addScaledVector(left,G*Math.tan(bank)*cruise*.8);                              // banked lift turns the path
  const push=clamp(need.x*fwd.x+need.z*fwd.z,-10,gliding?0:12);
  if(gliding)F.addScaledVector(fwd,Math.max(0,-V.y)*.6);                     // sinking is what keeps it moving
  F.addScaledVector(fwd,push*lerp(1,.4+.6*pulse,beat)+kick*9);                      // thrust comes in strokes
  F.addScaledVector(left,-V.dot(left)*2.2);                                         // air resists sideways motion
  F.addScaledVector(fwd,-V.dot(fwd)*(.08+brake*1.8));                               // drag, much more when braking
  F.y-=V.y*(.55-fold*.53)+fold*9;
  if(tip){F.y+=(tip.t>.55?V.y*.5:0)-G*.3*sm(.55,.8,tip.t)+G*.4*tipKick-(G*effort*pulse-G*.1)*sm(.52,.72,tip.t)*(tip.t<1.15?1:0);F.addScaledVector(fwd,8*tipKick)}                 // the launching stroke
  if(!man){F.x+=(need.x-fwd.x*(need.x*fwd.x+need.z*fwd.z))*.5;F.z+=(need.z-fwd.z*(need.x*fwd.x+need.z*fwd.z))*.5}
  if(atk&&atk.stage==='strike'&&atk.kind!=='breath'){const u=atk.t,go=sm(WIND*.8,WIND+.08,u)*(1-sm(WIND+STRIKE+HOLD*.5,WIND+STRIKE+HOLD+.15,u));
    // the lunge steers by the claw or jaws, so that it is they that arrive on the spot
    const gap=atk.prey.clone().sub(tip_of(atk,new THREE.Vector3()));
    F.addScaledVector(gap.multiplyScalar(atk.kind==='claw'?38:40).addScaledVector(V,atk.kind==='claw'?-10:-11).clampLength(0,G*5),go)}
  A.lerp(F,ease(20,dt));V.addScaledVector(F,dt);P.addScaledVector(V,dt);
  if(beat>.3&&phaseWas<.12&&phase>=.12)sfx.flap(clamp(beat*effort*.5,.12,.9));
  pose(dt,cruise,lead,fwd);
}

const STROKE={share:.85,most:55},X_=new THREE.Vector3(1,0,0),stroke_=new THREE.Quaternion();
function pose(dt,cruise,lead,fwd){
  const p=phase,wing=(n,s,x,y,z)=>bones[n+(s>0?'_L':'_R')].rotation.set(x*r,s*y*r,s*z*r,'YZX');
  const amp=clamp(.7+.3*effort,.65,1.12);
  for(const s of [1,-1]){
    // in a turn the outer wing reaches and beats harder, the inner one is drawn in
    const inner=clamp(yawRate*s*.55,-1,1),a=beat*amp*(1-inner*.3),tuck=Math.max(0,inner);
    wing('wing',s,K.shTwist(p)*a-brake*34-fold*6,K.shSweep(p)*a-brake*24+fold*58+tuck*12,K.shRoll(p)*a+(1-beat)*9+brake*10+fold*10);
    wing('wingfore',s,K.shTwist((p+.95)%1)*.4*a-brake*10,K.elSweep(p)*a+fold*26+tuck*16,K.elRoll(p)*a-(1-beat)*4-fold*6);
    wing('wingtip',s,K.shTwist((p+.9)%1)*.5*a,K.wrSweep(p)*a+fold*24+tuck*22-brake*8,K.wrRoll(p)*a+(1-beat)*5);
  }
  if(tip){const u=tip.t,w=sm(0,.25,u)*(1-sm(.8,1.15,u)),st=sm(.36,.74,u);
    const mix=(o,i,v)=>{const a=['x','y','z'][i];o.rotation[a]=lerp(o.rotation[a],v*r,w)};
    for(const [S,s] of [['_L',1],['_R',-1]]){
      mix(bones['wing'+S],2,s*lerp(60,-62,st));mix(bones['wing'+S],1,s*lerp(8,-20,st));mix(bones['wing'+S],0,lerp(-10,26,st));
      mix(bones['wingfore'+S],1,0);mix(bones['wingfore'+S],2,s*lerp(4,-6,st));mix(bones['wingtip'+S],1,0);mix(bones['wingtip'+S],2,s*lerp(-6,16,st))}}
  // A wing only lifts by pushing air down, so the stroke stays near level when the body tips up: the shoulders turn
  // back by most of the body's pitch. Not while braking, when the wings are meant to face forward.
  const level_=clamp(-pitch*STROKE.share,0,STROKE.most*r)*beat*(1-brake)*(1-fold);
  if(level_>.001){stroke_.setFromAxisAngle(X_,level_);for(const S of ['_L','_R'])bones['wing'+S].quaternion.premultiply(stroke_)}
  const g=clamp((A.y)/G,-1.2,1.2),f=clamp(A.dot(fwd)/G,-1.2,1.2),hang=1-cruise;
  const turn=soft('turn',yawRate,18,.85,dt),lk=soft('look',clamp(lead,-.55,.55),14,1,dt)/r;
  const set=(n,x,y=0,z=0)=>bones[n].rotation.set(x*r,y*r,z*r);
  // tail: counterweight and rudder. One signal starts at the hips and travels down to the tip.
  const pr=(pitch-lastPitch)/Math.max(dt,1e-4);lastPitch=pitch;
  pathPitch+=(-Math.atan2(V.y,Math.hypot(V.x,V.z)+4)-pathPitch)*ease(3,dt);
  const level=clamp((pathPitch-pitch)/r,-45,45)*cruise*(1-brake);        // stream along the flight path
  const pitchSig=level*.8 - clamp(pr/r*.22,-22,22)                       // push against the body pitching
    - clamp(A.y/G,-1,1.2)*5*beat + 2*cruise - hang*24 - brake*48;       // pump against each wingbeat
  const yawSig=-clamp(yawRate*22,-42,42)-lead*8;                         // swing out against head and turn
  const rollSig=clamp(bank/r*.45,-22,22);
  let px=pitchSig,yx=yawSig,zx=rollSig;
  [.3,.27,.27,.27].forEach((w,i)=>{const n='tail'+(i+1),s=sp[n]||(sp[n]={p:px,y:yx,z:zx}),k=ease([11,10,8,6.5][i],dt);
    s.p+=(px-s.p)*k;s.y+=(yx-s.y)*k;s.z+=(zx-s.z)*k;px=s.p;yx=s.y;zx=s.z;
    // each wingbeat runs on down it, reaching the tip last
    set(n,s.p*w*(i<2?1:1.2)+Math.sin(phase*6.283-2.2-i*.9)*[0,1.5,3.5,5][i]*beat,s.y*w*(i<2?1.1:1.35),s.z*w)});
  // The torso is what moves: it curves towards where the head is going, chest first and waist after it, and each
  // wingbeat runs down it from the chest to the tail.
  const curve_=clamp(wrap(headYaw-yaw)/r*.5,-15,15),cy=soft('cy',curve_,14,.9,dt),wy=soft('wy',cy,10,.9,dt);
  const wave=phase*6.283,much=beat*clamp(.5+.5*effort,.5,1.2)*(1-.75*reverse);   // quieter when backing: the wings work hardest then
  bones.waist.rotation.set((clamp(-pitchSig*.06,-3,3)+Math.sin(wave-1.5)*4.5*much+3*cruise)*r,wy*r,clamp(bank/r*.06,-3,3)*r);
  bones.chest.rotation.set((-Math.sin(wave-.3)*5*much)*r,cy*r,clamp(-bank/r*.14,-7,7)*r);
  // the wings ride on the chest: take the torso's rocking out of their stroke
  stroke_.setFromAxisAngle(X_,-(bones.chest.rotation.x+bones.waist.rotation.x-3*cruise*r)*beat);
  for(const S of ['_L','_R'])bones['wing'+S].quaternion.premultiply(stroke_);
  const leg=soft('leg',g*8+f*14,38,.38,dt),arm=soft('arm',g*6+f*9,52,.45,dt),paw=soft('paw',g*3,30,.9,dt);
  const swing=soft('swing',turn*3.5,22,.8,dt);
  swim+=dt*Math.PI*2*(.55+.2*cruise);
  const stroke=(1-fold)*(1-brake);
  for(const [S,s] of [['_L',1],['_R',-1]]){
    const q=swim+(s>0?0:Math.PI),reach=Math.sin(q)*stroke,recover=Math.max(0,Math.cos(q))*stroke;
    set('thigh'+S,lerp(-6,48,cruise)-leg-brake*48,0,s*swing);set('shin'+S,lerp(32,22,cruise)-leg*.6);
    set('hock'+S,lerp(-12,5,cruise)+leg*.8);set('foot'+S,lerp(30,45,cruise)+leg-brake*20);
    set('arm'+S,lerp(10,34,cruise)+arm-brake*30-reach*7,0,s*(6+brake*14+swing*.5));set('forearm'+S,lerp(-48,-60,cruise)-arm*.7+brake*22+reach*5-recover*6);
    set('paw'+S,lerp(30,46,cruise)+paw-brake*14-reach*3+recover*4);set('fingers'+S,-brake*7);set('thumb'+S,brake*6);
  }
  // head leads the turn and stays level; the neck soaks up the bob
  const bob=soft('neck',g*.4,40,.9,dt),stretch=cruise*(1-brake);
  set('neck1',lerp(12,3,stretch)+bob);set('neck2',lerp(10,-18,stretch)+bob*.3);
  set('neck3',lerp(8,-4,stretch)-bob*.6);set('head',lerp(2,7,stretch)-bob*.7-(pitch/r+lerp(48,0,stretch))*.35,0,-bank/r*.9);
  set('jaw',brake*16);
  // the neck takes up the body's rocking, so that the head rides level
  pitchSlow+=(pitch-pitchSlow)*ease(2.5,dt);
  bones.neck1.rotation.x-=clamp((pitch-pitchSlow)+bones.chest.rotation.x+bones.waist.rotation.x-3*cruise*r,-20*r,20*r);
  attackPose();
  idlePose();
  carriage();
  clearSight(dt);
  clearWings(dt);
  root.rotation.set(pitch,yaw,-bank,'YXZ');
  const com=centreOfMass();root.position.copy(P).sub(com);root.updateMatrixWorld(true);
  // Attacking, the tilt comes first, so that it cannot disturb the heading. Flying, it comes second: the head then moves
  // less when steering.
  if(atk){gaze(dt);steady(dt)}else{steady(dt);gaze(dt)}
  snortNod();
  reach();
  rebound();
  warnings(dt);
  breathe(dt);
}
// The head holds a heading of its own in the world: it goes to where the dragon is going, smoothly and not fast, and
// stays there while the body swings under it. The neck takes up the difference.
let headYaw=90*r;
const HEAD={rate:.55,follow:.9,reach:55},UP=new THREE.Vector3(0,1,0),side_=new THREE.Vector3();
let byNose=1;
function steady(dt){
  const to=atk?atk.prey:target,far=flat(to.x-P.x,to.z-P.z)>6;
  const bearing=Math.atan2(to.x-P.x,to.z-P.z);
  const goal=man?man.to:far&&Math.abs(off(bearing,course))<100*r?bearing:course;        // not at what it is backing away from
  headYaw=wrap(headYaw+clamp(wrap(goal-headYaw)*ease(HEAD.follow,dt),-HEAD.rate*dt,HEAD.rate*dt));
  headYaw=wrap(yaw+clamp(wrap(headYaw-yaw),-HEAD.reach*r,HEAD.reach*r));       // as far as the neck goes
  // A claw or bite takes the neck over for the hit. The breath does not: letting go as it fired swung the head back
  // towards the body in a tenth of a second.
  const hit=strikeShape()[1],breathing=atk&&atk.kind==='breath',w=(breathing?1:1-hit)*(1-glance);
  // Flying, the heading is where the snout points. Attacking, the head rears until the snout points straight up, where
  // it has no compass heading (reading it there swung the neck sideways in the breath's wind-up), so it is read off the
  // head's side-to-side axis. One fades into the other.
  bones.head.getWorldQuaternion(hq);
  side_.set(1,0,0).applyQuaternion(hq);nose.set(0,0,1).applyQuaternion(hq);
  byNose+=((atk?0:1)-byNose)*ease(atk?6:2,dt);
  const flying=Math.atan2(nose.x,nose.z),heading=flying*byNose+(flying+wrap(Math.atan2(-side_.z,side_.x)-flying))*(1-byNose);
  const shake=breathing?Math.sin(atk.t*31)*2.5*r*hit:0;
  const err=wrap(headYaw+shake-heading)*w;
  const q=new THREE.Quaternion(),pq=new THREE.Quaternion();
  for(const [n,share] of [['neck1',.25],['neck2',.25],['neck3',.25],['head',.25]]){
    const bone=bones[n];bone.parent.getWorldQuaternion(pq);q.setFromAxisAngle(UP,err*share);
    bone.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));bone.updateWorldMatrix(false,true)}
}
// carriage of the head: always looking down the nose, at the thing below if there is one. Held steady in the world.
const nose=new THREE.Vector3(),eyeAt=new THREE.Vector3(),hq=new THREE.Quaternion();
function gaze(dt){
  const at=atk?atk.prey:glance>.5?watch:target;bones.head.getWorldPosition(eyeAt);
  // 0..1, how far into pouring out the breath: it fades in, as a switch flicked the neck over in one frame
  const firing=atk&&atk.kind==='breath'&&atk.stage==='strike'?sm(WIND*.5,WIND*1.2,atk.t):0;
  const want_=Math.atan2(at.y-eyeAt.y,Math.max(3,Math.hypot(at.x-eyeAt.x,at.z-eyeAt.z)));
  const el=clamp(want_,lerp(-42,-65,firing)*r,lerp(-18,15,firing)*r);
  gazeEl+=(el-gazeEl)*ease(lerp(3,9,firing),dt);
  const w=lerp(1-strikeShape()[1]*(atk&&atk.kind==='bite'?1:.4),1,firing);
  for(const [n,share] of [['neck3',.5*firing],['head',1]]){
    nose.set(0,-.47,.88).applyQuaternion(bones.head.getWorldQuaternion(hq)).normalize();
    bones[n].rotation.x-=clamp(gazeEl-Math.asin(clamp(nose.y,-1,1)),-55*r,55*r)*share*w;bones[n].updateWorldMatrix(true,true)}
}

let name='';
function draw(dt){
  drawPuffs(dt);
  marker.position.copy(target);marker.rotation.y=T*3;marker.visible=!atk;prey.rotation.y=T*2;
  for(const s of shards){if(s.life<=0){s.m.visible=false;continue}s.life-=dt;s.v.y-=G*dt;s.m.position.addScaledVector(s.v,dt);s.m.rotation.x+=dt*9;s.m.scale.setScalar(Math.max(0,s.life/.6))}
  name=(atk&&atk.stage==='strike'?({claw:'Claw strike',bite:'Bite',breath:'Lightning breath'}[atk.kind]):atk?'Closing in':tip?'Launching dive':man?'Reversing':fold>.45?'Plunging':V.length()<5?'Hovering':beat<.45?'Gliding':V.y>5?'Climbing':'Flying')+(plan.dive?'':(pace||plan.speed)<10?' · easy':(pace||plan.speed)>14?' · hurrying':'');}

return {
  step,draw,
  // where to fly to. byHand: the player has just moved it, so it is not left alone
  point(at,byHand){mouse.copy(at);target.copy(at);moved=true;if(byHand)lastMove=T},
  attack,moves,setAuto,
  // what stops the breath, besides the ground: a list of Box3
  solids(boxes){walls=boxes},
  // put it somewhere afresh: at pos, moving at vel and facing that way
  place(pos,vel){P.copy(pos);V.copy(vel);A.set(0,0,0);yaw=course=headYaw=Math.atan2(vel.x,vel.z);yawRate=pitch=bank=0;spin=0;
    atk=queued=man=tip=null;burstAt=null;prey.visible=false;target.copy(pos).addScaledVector(vel,2);mouse.copy(target)},
  // turn the head to a point, or back again with null
  lookAt(at){watched=!!at;if(at)watch.copy(at)},
  reverse(on){reversing=on},                 // fly backwards towards a target behind, without turning
  pace(v){pace=v},                           // 0 leaves the speed to it
  get mode(){return {auto,...own}},
  // what is driving the movement just now, for the pilot page's readout
  get info(){return {effort,beat,phase,fold,pitch,bank,yaw,planned:pace||plan.speed}},
  burst(){burstAt=0},
  sound:audio,
  mute(){muted=!muted;if(master)master.gain.value=muted?0:.6},
  get miss(){return atk&&atk.hit?atk.min:null},
  get state(){return noteLeft>0?note:burstAt!==null?'Charged burst':!auto&&!atk&&!man&&!tip?(own.dive?'Diving':own.hover?'Hovering':own.back?'Backing up':own.glide?'Gliding':name):name},
  get at(){return {pos:P,vel:V,yaw,course,speed:V.length(),target,busy:!!(atk||man),attacking:!!atk,diving:own.dive||plan.dive||!!tip}},
};
}
