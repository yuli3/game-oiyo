import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Sim, Bot, HOURS, HARBOR } from './sim.js';
import { T } from './text.js';
import { Sound } from './audio.js';

const $ = (s) => document.querySelector(s), Q = new URLSearchParams(location.search);
let lang = Q.get('lang') || (navigator.language || 'en').slice(0, 2); if (!T[lang]) lang = 'en';
const snd = new Sound(); const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(42, 1, 0.5, 400);
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const comp = new EffectComposer(renderer, rt); comp.addPass(new RenderPass(scene, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.55, 0.7, 0.85); comp.addPass(bloom); comp.addPass(new OutputPass());
const FOGC = new THREE.Color(0x0b1a2b); scene.fog = new THREE.FogExp2(FOGC, 0.0085);

const LH = V(-15, 0, 1), LAMP = V(-15, 17.2, 1);
const hemi = new THREE.HemisphereLight(0x9ab8e0, 0x2a3a4c, 1.35), moon = new THREE.DirectionalLight(0x9dbdf0, 1.15); moon.position.set(30, 40, -50); scene.add(hemi, moon);
const front = new THREE.DirectionalLight(0x9fb2d8, 1.3); front.position.set(-10, 25, 50); scene.add(front);
const beam = new THREE.SpotLight(0xffd79a, 0, 130, 0.12, 0.7, 0); beam.position.copy(LAMP); beam.castShadow = true; beam.shadow.mapSize.set(1024, 1024); beam.shadow.camera.near = 6; beam.shadow.camera.far = 110; scene.add(beam, beam.target);
const lampGlow = new THREE.PointLight(0xffc06a, 0, 22, 1.4); lampGlow.position.copy(LAMP); scene.add(lampGlow);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;

// ---------- sky ----------
const skyU = { dawn: { value: 0 }, flash: { value: 0 }, storm: { value: 0 }, t: { value: 0 }, haze: { value: 0 }, fogc: { value: FOGC } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform float dawn,flash,storm,t,haze;uniform vec3 fogc;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i.xyy),h((i+vec2(1,0)).xyy),f.x),mix(h((i+vec2(0,1)).xyy),h((i+1.).xyy),f.x),f.y);}
  void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 night=mix(vec3(.055,.125,.2),vec3(.008,.02,.055),smoothstep(0.,.5,y));
  vec3 day=mix(vec3(1.,.55,.28),vec3(.2,.34,.58),smoothstep(0.,.42,y));vec3 c=mix(night,day,dawn);
  vec3 q=v*150.,g=floor(q);float s=step(.994,h(g))*smoothstep(.34,.05,length(fract(q)-.5))*(1.-dawn)*(1.-storm);c+=s*vec3(.8,.9,1.)*(.65+.35*sin(t*2.+h(g+3.)*40.))*smoothstep(.03,.2,y);
  vec3 m=normalize(vec3(.36,.2,-.9));float a=dot(v,m);c+=(1.-dawn)*(1.-storm*.8)*(smoothstep(.99925,.9994,a)*vec3(.8,.78,.68)*(.75+.35*n(v.xy*110.))+pow(max(a,0.),260.)*.13*vec3(.5,.65,.95));
  vec3 sn=normalize(vec3(-.12,.035,-1.));float b=dot(v,sn);c+=dawn*(smoothstep(.9985,.999,b)*vec3(3.,2.,1.)+pow(max(b,0.),60.)*vec3(.9,.45,.15));
  float cl=n(v.xz/(v.y+.12)*1.6+t*.02)*.6+n(v.xz/(v.y+.12)*3.8+t*.03)*.4;c=mix(c,mix(vec3(.035,.06,.095),vec3(.85,.5,.42),dawn),smoothstep(.45,.85,cl)*(.35+storm*.55)*smoothstep(0.,.1,y));
  c=mix(c,fogc,haze*(1.-dawn*.6)*exp(-y*9.));c+=flash*vec3(.45,.55,.8)*(.35+cl);gl_FragColor=vec4(c,1.);}` })); scene.add(sky);

// ---------- water ----------
const MAXR = 12, MAXB = 8;
const wU = { t: skyU.t, spot: { value: V(0, 0, 0) }, rad: { value: 7 }, lamplight: { value: 0 }, eye: { value: V(0, 0, 0) }, rocks: { value: Array.from({ length: MAXR }, () => new THREE.Vector4(0, 0, 0, 0)) }, boats: { value: Array.from({ length: MAXB }, () => new THREE.Vector4(0, 0, 0, 0)) }, storm: skyU.storm, dawn: skyU.dawn, flash: skyU.flash, harbor: { value: 0 }, night: { value: 1 }, lamp: { value: LAMP }, fogc: { value: FOGC }, fk: { value: 1 } };
const WAVE = `float wv(vec2 p,float t,float s){return (sin(p.x*.22+t*.9)*.32+sin(p.y*.31-t*1.1+p.x*.12)*.28+sin((p.x+p.y)*.55+t*1.6)*.12)*(1.+s*1.8);}`;
const water = new THREE.Mesh(new THREE.PlaneGeometry(520, 420, 260, 210).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: wU,
  vertexShader: `uniform float t,storm;varying vec3 w;${WAVE}void main(){vec4 p=modelMatrix*vec4(position,1.);p.y+=wv(p.xz,t,storm)*smoothstep(150.,60.,length(p.xz));w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
  fragmentShader: `uniform float t,fk,rad,night,lamplight,storm,dawn,flash,harbor;uniform vec3 spot,eye,lamp,fogc;uniform vec4 rocks[${MAXR}],boats[${MAXB}];varying vec3 w;
  float pp(float a,float b){return exp2(b*log2(max(a,1e-5)));}float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  float hh(vec2 p){float q=t*(1.+storm*.5);return n(p*.55+vec2(q*.35,q*.2))*.55+n(p*1.3-vec2(q*.5,q*.32))*.3+n(p*3.1+vec2(-q*.6,q*.7))*.15;}
  void main(){vec2 p=w.xz;float e=.12;float a=hh(p),bx=hh(p+vec2(e,0)),bz=hh(p+vec2(0,e));float am=1.+storm*.6;vec3 N=normalize(vec3((a-bx)/e*am*.8,1.,(a-bz)/e*am*.8));vec3 E=normalize(eye-w);float fr=.03+.97*exp2(-7.5*max(dot(N,E),0.));
  vec3 deep=mix(vec3(.006,.032,.05),vec3(.05,.13,.17),dawn),skyc=mix(vec3(.05,.115,.18),vec3(.95,.55,.36),dawn);vec3 c=mix(deep*(1.+a*1.2),skyc,fr);
  vec3 L=normalize(mix(vec3(.36,.24,-.9),vec3(-.12,.12,-1.),dawn));float sp=max(dot(reflect(-L,N),E),0.);float gl=pp(sp,70.);c+=(gl*.28+pp(sp,260.)*.35)*mix(vec3(.6,.78,1.),vec3(3.4,1.8,.8),dawn)*(1.-storm*.7);
  c*=mix(night,1.,dawn);float d=length(p-spot.xz);float lit=smoothstep(rad*1.12,rad*.45,d);lit+=exp(-d*d/(rad*rad*2.6))*.22;lit*=lamplight;
  vec3 Lb=normalize(lamp-w);float s2=pp(max(dot(reflect(-Lb,N),E),0.),30.);c+=lit*(vec3(.08,.15,.11)*(.5+a*1.2)+vec3(1.,.66,.3)*(.3+s2*1.3+.3*smoothstep(.55,.8,a)));
  float foam=0.,edge=0.;for(int i=0;i<${MAXR};i++){vec4 r=rocks[i];if(r.z<=0.)continue;float q=length(p-r.xy);float rr=r.z*1.05+n(p*1.1+r.xy)*.9+sin(t*1.3+r.x)*.22;foam+=smoothstep(rr+.9,rr,q)*(.45+.55*n(p*3.4+t*.4));foam+=.4*smoothstep(.35,0.,abs(q-rr-.9-fract(t*.22+r.w)*1.5))*(1.-fract(t*.22+r.w))*n(p*2.4);}
  for(int i=0;i<${MAXB};i++){vec4 b=boats[i];if(b.w<=0.)continue;vec2 r=p-b.xy;vec2 f=vec2(sin(b.z),cos(b.z));float al=-dot(r,f),sd=abs(dot(r,vec2(f.y,-f.x)));if(al>-.8&&al<9.){float wd=.35+al*.26;foam+=b.w*smoothstep(.5,0.,abs(sd-wd))*(1.-al/9.)*(.35+.5*n(p*4.-t));}}
  foam+=smoothstep(.74-storm*.09,.86,a)*(.1+storm*.35)*n(p*5.);
  c+=min(foam,1.3)*(vec3(.075,.12,.15)+lit*vec3(.75,.62,.42)+dawn*vec3(.5,.4,.35)+flash*.35);
  float hr=length(p-vec2(${HARBOR.x.toFixed(1)},${HARBOR.z.toFixed(1)}));float ring=smoothstep(.22,0.,abs(hr-${HARBOR.r.toFixed(1)}-sin(t*1.6)*.12))+.5*smoothstep(.16,0.,abs(hr-mod(t*1.1,${HARBOR.r.toFixed(1)})))*.5+.05*smoothstep(${HARBOR.r.toFixed(1)},0.,hr);c+=harbor*ring*vec3(.25,.85,.6)*(.7+.3*a);
  c+=flash*vec3(.05,.075,.12)*(.4+a*1.2);float fd=length(eye-w);c=mix(c,fogc,1.-exp(-pp(fd*.0085*fk,2.)*(1.+storm*.6)));gl_FragColor=vec4(c,1.);}` }));
water.position.set(0, 0, -130); scene.add(water);
const waveY = (x, z, t, s) => (Math.sin(x * 0.22 + t * 0.9) * 0.32 + Math.sin(z * 0.31 - t * 1.1 + x * 0.12) * 0.28 + Math.sin((x + z) * 0.55 + t * 1.6) * 0.12) * (1 + s * 1.8);

// ---------- visible light shaft ----------
const shaftU = { k: { value: 0 }, t: skyU.t };
const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 1, 1, 40, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: shaftU,
  vertexShader: 'varying float a;varying vec3 n,v,o;void main(){a=clamp(length(position.z),0.,1.);n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);o=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*p;}',
  fragmentShader: 'varying float a;varying vec3 n,v,o;uniform float k,t;void main(){float f=pow(abs(dot(normalize(n),normalize(v))),1.6);float dust=.85+.15*sin(o.x*1.3+t)*sin(o.y*1.7-t*.6);gl_FragColor=vec4(vec3(1.,.78,.45)*k*f*dust*(.34*(1.-a)+.05)*smoothstep(0.,.03,a),1.);}' })); shaft.frustumCulled = false; scene.add(shaft);

const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (let i = 0; i <= 10; i++) r.addColorStop(i / 10, `rgba(255,255,255,${Math.pow(1 - i / 10, 3.2)})`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const glow = (col, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.scale.setScalar(s); return m; };
const lampSprite = glow(0xffc879, 7); lampSprite.position.copy(LAMP); scene.add(lampSprite);

// rain
const rainN = 900, rainG = new THREE.BufferGeometry(), rp = new Float32Array(rainN * 6);
for (let i = 0; i < rainN; i++) { const x = (Math.random() - 0.5) * 90, y = Math.random() * 40, z = 22 - Math.random() * 80; rp.set([x, y, z, x - 0.25, y - 1.3, z], i * 6); }
rainG.setAttribute('position', new THREE.BufferAttribute(rp, 3)); const rain = new THREE.LineSegments(rainG, new THREE.LineBasicMaterial({ color: 0x9fc0dd, transparent: true, opacity: 0 })); rain.frustumCulled = false; scene.add(rain);

// ---------- models ----------
try { window.createImageBitmap = undefined; } catch {} // sandboxed pages may refuse fetch(blob:), so textures load as images
const M = {}; const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const names = ['lighthouse', 'keeper', 'lamp', 'boat', 'rock', 'oilcan', 'gull'];
async function loadAll() { let n = 0; await Promise.all(names.map(async (k) => { const g = await loader.loadAsync(`m/${k}.glb`); g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (k !== 'lamp' && k !== 'oilcan') { o.material.metalness = 0; o.material.roughness = 0.85; } o.material.metalnessMap = null; if (k === 'lighthouse') { o.material.roughnessMap = null; o.material.roughness = 0.9; } } }); M[k] = g.scene; $('#bar').style.transform = `scaleX(${++n / names.length})`; })); }
const put = (k, x, y, z, s, ry = 0, parent = scene) => { const o = M[k].clone(); o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.y = ry; parent.add(o); return o; };
let keeper, pierLamp, pierLight, pierGlow, oldKeeper;
function buildSet() {
  put('lighthouse', LH.x, 1.6, LH.z, 19.2, 0.5);
  for (const [x, z, s, r, y] of [[-15, 1, 15, 0.4, -4.6], [-20, 5, 11, 2.1, -2.6], [-10, 6, 9, 4, -2.4], [-19, -4, 9, 5.2, -2.6], [-10.5, -3, 6.5, 1.2, -1.8], [15, 9, 12, 0.9, -2.8], [21, 5, 9, 3.3, -2.5]]) put('rock', x, y, z, s, r);
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.95 }), dark = new THREE.MeshStandardMaterial({ color: 0x3b2a20, roughness: 1 });
  for (let i = 0; i < 17; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 3.1), wood.clone()); p.material.color.multiplyScalar(0.75 + ((i * 7919) % 10) / 22); p.position.set(-9 + i * 1.0, 1.15 + Math.sin(i * 5) * 0.03, 8.2); p.rotation.y = Math.sin(i * 3.1) * 0.03; p.receiveShadow = true; scene.add(p); }
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 3.4, 8), dark); p.position.set(-8.5 + i * 3, 0, 8.2 + s * 1.45); scene.add(p); }
  pierLamp = put('lamp', 6.4, 1.2, 8.1, 3.1, 0.4); pierLight = new THREE.PointLight(0xffb35c, 14, 16, 1.6); pierLight.position.set(6.4, 3.6, 8.6); scene.add(pierLight); pierGlow = glow(0xffb35c, 4.6); pierGlow.position.set(6.2, 3.05, 9.3); scene.add(pierGlow);
  keeper = put('keeper', 4, 1.24, 8.3, 2.5, 0); put('oilcan', 1.6, 1.24, 8.6, 1.0, 0.7); put('oilcan', 0.3, 1.24, 7.8, 0.85, 2.2);
  oldKeeper = put('keeper', 0, 0, 0, 2.3, 0); oldKeeper.visible = false; oldKeeper.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set(0x8fa2b8); } });
}

// ---------- game state ----------
Sim.narrow = innerWidth < innerHeight; let sim = new Sim(+Q.get('seed') || (Math.random() * 1e9) | 0), bot = null, mode = 'load', night = 1, tw = 0, dawn = 0, dawnTo = 0, camK = 0, camTo = 0, shake = 0, lampOn = 0, lampTo = 0;
const rocks = [], boats = new Map(), cans = new Map(), gulls = new Map(), bursts = [];
function buildHour() { rocks.forEach((o) => scene.remove(o)); rocks.length = 0; wU.rocks.value.forEach((v) => v.set(0, 0, 0, 0)); sim.rocks.forEach((k, i) => { rocks.push(put('rock', k.x, -0.55, k.z, k.s * 2.15, k.a)); wU.rocks.value[i].set(k.x, k.z, k.s, k.a); }); for (const m of [boats, cans, gulls]) { for (const v of m.values()) scene.remove(v); m.clear(); } }
function mkBoat(b) {
  const g = new THREE.Group(), s = (b.big ? 7.8 : b.last ? 6.6 : 6) * (sim.narrow ? 1.25 : 1); const m = M.boat.clone(); m.scale.setScalar(s); m.rotation.y = Math.PI / 2; m.position.y = -s * 0.07; g.add(m); g.m = m;
  if (!b.last) { const col = b.big ? 0xff9a5c : 0xffd58a; g.lan = glow(col, g.lanS = 2.8); g.lan.position.set(0, s * 0.34, s * 0.46); g.add(g.lan); g.li = new THREE.PointLight(col, 5, 7, 1.6); g.li.position.set(0, s * 0.45, s * 0.3); g.add(g.li); }
  else { const o = oldKeeper.clone(); o.visible = true; o.scale.setScalar(1.7); o.position.set(0, 0.35, -0.7); g.add(o); }
  g.warn = glow(0xff4b33, 3.4); g.warn.position.y = s * 0.85; g.add(g.warn); scene.add(g); return g;
}
function burst(x, z, col, n = 26, up = 7) { for (let i = 0; i < n; i++) { const s = glow(col, 0.5 + Math.random() * 0.7); s.position.set(x, 0.6, z); const a = Math.random() * 6.28, v = 1 + Math.random() * 4; s.v = V(Math.cos(a) * v, up * (0.4 + Math.random() * 0.6), Math.sin(a) * v); s.life = 1 + Math.random() * 0.5; scene.add(s); bursts.push(s); } }

const CAMS = [{ p: V(-1, 4.2, 21.5), l: V(-0.4, 5.6, 0) }, { p: V(0, 29, 33), l: V(0, -2.5, -15.5) }];
const L0P = V(4.6, 3.4, 0), L1P = V(-3, 0, -21), cp = V(0, 0, 0), cl = V(0, 0, 0);
function setCam(dt) {
  camK += (camTo - camK) * (1 - Math.exp(-dt * 1.7)); const k = camK * camK * (3 - 2 * camK), asp = cam.aspect; const far = asp < 1.5 ? 1 + (1.5 - asp) * 0.85 : 1;
  if (asp < 1) cp.set(-3, 65 * Math.max(1, 0.5 / asp), 24); else cp.copy(CAMS[1].p).sub(CAMS[1].l).multiplyScalar(far).add(CAMS[1].l); const c0 = CAMS[0].p.clone(); if (asp < 1) c0.set(4.6, 4.3, 24);
  cam.position.lerpVectors(c0, cp, k); cl.lerpVectors(asp < 1 ? L0P : CAMS[0].l, asp < 1 ? L1P : CAMS[1].l, k); const t = skyU.t.value;
  cam.position.x += Math.sin(t * 0.3) * 0.25; cam.position.y += Math.sin(t * 0.23) * 0.15; if (shake > 0) { cam.position.x += (Math.random() - 0.5) * shake; cam.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 1.6); }
  cam.lookAt(cl); skyU.haze.value = 0.35 + 0.65 * k;
}
const ray = new THREE.Raycaster(), plane = new THREE.Plane(V(0, 1, 0), 0), hit = V(0, 0, 0);
function aimAt(px, py) { ray.setFromCamera({ x: (px / innerWidth) * 2 - 1, y: 1 - (py / innerHeight) * 2 }, cam); const ok = ray.ray.intersectPlane(plane, hit); if (!ok || hit.z < -62) { const d = ray.ray.direction; hit.set(cam.position.x + (d.x / Math.max(0.01, -d.z)) * (62 + cam.position.z), 0, -62); } sim.aim.x = Math.max(-40, Math.min(40, hit.x)); sim.aim.z = Math.max(-62, Math.min(4, hit.z)); }

function frame(dt) {
  skyU.t.value += dt; const t = skyU.t.value; tw += dt;
  if (mode === 'play') { if (bot) bot.step(dt); let n = Math.min(4, Math.ceil(dt / 0.034)); for (let i = 0; i < n && !sim.done; i++) sim.step(dt / n); for (const e of sim.drain()) onEvent(e); hud(); }
  const st = mode === 'load' || mode === 'title' ? 0 : HOURS[sim.hour].storm ? 1 : 0; skyU.storm.value += (st - skyU.storm.value) * Math.min(1, dt * 0.8); const S = skyU.storm.value; rain.material.opacity = S * 0.32; rain.visible = S > 0.02;
  if (S > 0.02) { const a = rainG.attributes.position.array; for (let i = 0; i < rainN; i++) { let y = a[i * 6 + 1] - dt * 34; if (y < 0) y += 40; a[i * 6 + 1] = y; a[i * 6 + 4] = y - 1.3; } rainG.attributes.position.needsUpdate = true; }
  skyU.flash.value *= Math.exp(-dt * 2.6); const F = skyU.flash.value; dawn += (dawnTo - dawn) * Math.min(1, dt * 0.45); skyU.dawn.value = dawn; const early = mode === 'play' && sim.hour === 4 ? 0.1 : 0;
  const nd = mode === 'load' || mode === 'title' ? 1 : [1, 0.82, 0.66, 0.55, 0.6][sim.hour]; night += (nd - night) * Math.min(1, dt); hemi.intensity = 1.35 * night + dawn * 1.5 + F * 1.6 + early; front.intensity = 1.3 * night + dawn * 0.6; wU.night.value = night; moon.intensity = 1.15 * (1 - S * 0.5) * (1 - dawn) + dawn * 2.4 + F * 2; moon.color.set(0x9dbdf0).lerp(new THREE.Color(0xffb27a), dawn); moon.position.set(30 - dawn * 42, 40 - dawn * 24, -50);
  FOGC.set(0x0b1a2b).lerp(new THREE.Color(0xc98668), dawn).lerp(new THREE.Color(0x6f8bb4), F * 0.3); wU.fk.value = cam.aspect < 1 && camK > 0.5 ? 0.5 : 1; scene.fog.density = (0.0085 + HOURS[sim.hour].fog * 0.006 * (1 - dawn)) * wU.fk.value;
  // lamp
  lampOn += (lampTo - lampOn) * Math.min(1, dt * 1.8); const flick = 1 + Math.sin(t * 13) * 0.03 + Math.sin(t * 31) * 0.02; const foc = sim.focusing ? 1 : 0, dim = (sim.blocked ? 0.5 : 1) * (sim.oil <= 0 ? 0.55 : 1); const P = lampOn * flick * dim;
  const sp = sim.spot, tgt = wU.spot.value; tgt.set(sp.x, 0, sp.z); wU.rad.value += (sim.radius - wU.rad.value) * Math.min(1, dt * 7); const R = wU.rad.value; wU.lamplight.value = P * (1 + foc * 0.3) * (1 - dawn * 0.8);
  beam.target.position.copy(tgt); const D = LAMP.distanceTo(tgt); beam.angle = Math.min(0.6, Math.atan(R / D) * 1.05); beam.intensity = P * 5.5 * (1 + foc * 0.5) * (1 - dawn * 0.8); lampGlow.intensity = P * 26; lampSprite.material.opacity = Math.min(1, P); lampSprite.scale.setScalar(9 + foc * 2.5 + Math.sin(t * 9) * 0.2);
  shaft.position.copy(LAMP); shaft.lookAt(tgt); shaft.scale.set(R * 0.92, R * 0.92, D); shaftU.k.value = P * (0.9 + foc * 0.6) * (1 - dawn * 0.85) * camK;
  wU.eye.value.copy(cam.position); wU.harbor.value += ((mode === 'play' ? 0.75 : 0) - wU.harbor.value) * Math.min(1, dt * 2);
  // boats
  wU.boats.value.forEach((v) => (v.w = 0)); let bi = 0;
  for (const b of sim.boats) {
    let g = boats.get(b.id); if (!g) boats.set(b.id, (g = mkBoat(b))); let y = waveY(b.x, b.z, t, S);
    if (b.state === 'safe') { const slot = b.slot ?? 0, tx = -5.5 + slot * 2.7, tz = 5.1; const k = Math.min(1, dt * 1.1); b.x += (tx - b.x) * k; b.z += (tz - b.z) * k; b.a += Math.atan2(Math.sin(Math.PI - b.a), Math.cos(Math.PI - b.a)) * k; if (slot < 0 || (b.t > 9 && !b.last)) { g.scale.setScalar(Math.max(0.001, 1 - (b.t - 9))); } if (mode !== 'play') b.t += dt; }
    if (b.state === 'wreck') { y -= b.t * 0.8; g.rotation.z = Math.min(1.1, b.t * 0.6); if (mode !== 'play') b.t += dt; }
    g.position.set(b.x, y, b.z); g.rotation.y = b.a; g.m.rotation.z = Math.sin(t * 1.3 + b.id) * (0.05 + S * 0.08); g.rotation.x = Math.sin(t * 1.1 + b.id * 2) * (0.035 + S * 0.07);
    if (g.lan) { const bl = b.state === 'wreck' ? 0 : 0.75 + 0.25 * Math.sin(t * 3 + b.id); g.lan.material.opacity = bl; g.lan.scale.setScalar(g.lanS * (b.wait ? 1.9 + 0.8 * Math.sin(t * 4) : 1)); g.li.intensity = 5 * bl; }
    g.warn.material.opacity = b.danger && b.state === 'sea' ? 0.45 + 0.45 * Math.sin(t * 11) : 0;
    if (b.state === 'sea' && bi < MAXB) wU.boats.value[bi++].set(b.x, b.z, b.a, Math.min(1, (b.sp || 0) / 3));
  }
  for (const [id, g] of boats) if (!sim.boats.some((b) => b.id === id)) { scene.remove(g); boats.delete(id); }
  for (const c of sim.cans) { let g = cans.get(c.id); if (!g) { g = new THREE.Group(); g.add(M.oilcan.clone()); g.children[0].scale.setScalar(2.1); g.children[0].position.y = -0.7; g.gl = glow(0x6fe0c0, 3.4); g.gl.position.y = 0.6; g.add(g.gl); scene.add(g); cans.set(c.id, g); } g.position.set(c.x, waveY(c.x, c.z, t, S) + 0.1, c.z); g.rotation.set(Math.sin(t * 1.2 + c.id) * 0.25, c.id + t * 0.15, 0.35 + Math.sin(t + c.id) * 0.2); g.gl.material.opacity = 0.3 + 0.12 * Math.sin(t * 3) + c.got * 0.6; g.scale.setScalar(1 + c.got * 0.25); }
  for (const [id, g] of cans) if (!sim.cans.some((c) => c.id === id)) { scene.remove(g); cans.delete(id); }
  for (const s of sim.gulls) { let g = gulls.get(s.id); if (!g) { g = put('gull', 0, 0, 0, 3.4); gulls.set(s.id, g); } let k = s.state === 'come' ? Math.min(1, s.t / 4) : 1; const a = t * 1.7 + s.id; if (s.state === 'leave') { const q = s.t; g.position.set(LAMP.x + 3 * s.side + q * 9 * s.side, LAMP.y + 2 + q * 4, LAMP.z - q * 9); g.rotation.set(-0.3, Math.PI - s.side * 0.8, Math.sin(t * 16) * 0.35); } else if (s.state === 'sit') { g.position.set(LAMP.x + Math.sin(a) * 3.1, LAMP.y + 0.2 + Math.sin(t * 3) * 0.5, LAMP.z + Math.cos(a) * 3.1); g.rotation.set(0, a + Math.PI / 2, 0.35 + Math.sin(t * 14) * 0.25); } else { const e = 1 - k; g.position.set(LAMP.x + s.side * e * 34 + Math.sin(a) * 3.1 * k, LAMP.y + e * 9, LAMP.z - e * 24 + Math.cos(a) * 3.1 * k); g.rotation.set(0, -s.side * 1.1, Math.sin(t * 12) * 0.3); } }
  for (const [id, g] of gulls) if (!sim.gulls.some((s) => s.id === id)) { scene.remove(g); gulls.delete(id); }
  for (let i = bursts.length - 1; i >= 0; i--) { const s = bursts[i]; s.life -= dt; s.v.y -= 9 * dt; s.position.addScaledVector(s.v, dt); s.material.opacity = Math.max(0, s.life); if (s.life <= 0) { scene.remove(s); s.material.dispose(); bursts.splice(i, 1); } }
  if (keeper) { const j = Math.max(0, joy); joy -= dt; keeper.position.y = 1.24 + Math.abs(Math.sin(t * 9)) * 0.55 * Math.min(1, j); keeper.scale.y = 2.5 * (1 + Math.sin(t * 2.2) * 0.008); keeper.rotation.y = camTo ? Math.PI + Math.max(-0.9, Math.min(0.9, (sp.x - 4) * -0.03)) : 0.45 + Math.sin(t * 0.7) * 0.06; pierLight.intensity = (6 + Math.min(12, sim.saved)) * (0.35 + lampOn * 0.8) * flick; pierGlow.material.opacity = 0.25 + lampOn * 0.5; }
  if (oldKeeper) oldKeeper.position.set(2.2, 1.24, 8.6);
  setCam(dt); snd.storm(S); if (mode !== 'load' && mode !== 'title') snd.music(sim.hour);
  if (!window.NORENDER) comp.render(dt);
}
let joy = 0;
function onEvent(e) {
  if (e.type === 'safe') { snd.bell(); joy = 1.6; burst(e.b.x, e.b.z, 0xffd58a); pop('#saved'); }
  if (e.type === 'wreck') { snd.wreck(); shake = 1.1; burst(e.b.x, e.b.z, 0x9fc6dd, 34, 9); pop('#lamps'); }
  if (e.type === 'oil') { snd.oil(); burst(e.c.x, e.c.z, 0x6fe0c0, 16, 5); pop('#oil'); }
  if (e.type === 'horn') { snd.horn(); shake = 0.25; }
  if (e.type === 'gull') snd.gull(); if (e.type === 'flash') { skyU.flash.value = 1; snd.thunder(); }
  if (e.type === 'hour') { mode = 'wait'; setTimeout(() => (sim.hour === 4 ? ending() : (sim.startHour(sim.hour + 1), page())), sim.hour === 4 ? 1800 : 1500); if (sim.hour === 4) dawnTo = 1; }
  if (e.type === 'fail') { mode = 'wait'; lampTo = 0.08; setTimeout(fail, 1500); }
}
const pop = (s) => { const e = $(s); e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); };

// ---------- interface ----------
function sheet(h) { const s = $('#sheet'); s.innerHTML = h; s.className = 'on'; const b = s.querySelector('button.go'); if (b) b.focus({ preventScroll: true }); return b; }
const hide = () => ($('#sheet').className = '');
function labels() { const L = T[lang]; document.documentElement.lang = lang; document.title = L.title; $('#hornb span').textContent = L.horn; $('#focb span').textContent = L.focus; $('#lang').textContent = L.lang; $('#snd').textContent = snd.on ? L.sound : L.mute; $('#oilt').textContent = L.oil; $('#savedt').textContent = L.saved; }
function title() { mode = 'title'; camTo = 0; lampTo = 0.25; dawnTo = 0; document.body.className = 'title'; const L = T[lang]; labels(); sheet(`<h1>${L.title}</h1><p>${L.sub}</p><button class="go">${L.start}</button>`).onclick = () => { snd.init(); lampTo = 1; sim.startHour(0); page(); }; }
function page() { mode = 'page'; camTo = 1; lampTo = 1; document.body.className = 'page'; buildHour(); const L = T[lang], p = L.pages[sim.hour]; sheet(`<small>${HOURS[sim.hour].clock}</small><h2>${p[0]}</h2><p>${p[1]}</p><p class="how">${p[2]}</p><button class="go">${sim.hour ? L.next : L.start}</button>`).onclick = begin; hud(); }
function begin() { hide(); mode = 'play'; document.body.className = 'play'; lampTo = 1; sim.focus = false; if (Q.has('bot')) bot = new Bot(sim, 1); $('#c').focus(); }
function fail() { document.body.className = 'page'; const L = T[lang], f = sim.h.last ? L.failLast : L.fail; mode = 'page'; sheet(`<small>${HOURS[sim.hour].clock}</small><h2>${f[0]}</h2><p>${f[1]}</p><button class="go">${L.retry}</button>`).onclick = () => { sim.retry(); buildHour(); begin(); }; }
function ending() { document.body.className = 'end'; mode = 'end'; camTo = 0.0; const L = T[lang]; const b = sim.boats.find((q) => q.last); if (b) b.t = 0; oldKeeper.visible = true; setTimeout(() => { sheet(`<small>6:52 AM</small><h2>${L.end[0]}</h2><p>${L.end[1]}</p><p class="how">${L.stat(sim.saved, sim.lost)}</p><button class="go">${L.again}</button><small>${L.made}</small>`).onclick = () => { oldKeeper.visible = false; sim = new Sim((Math.random() * 1e9) | 0); dawnTo = 0; page(); }; }, 2600); }
function tips() { const on = mode === 'play' && sim.hour === 0 && sim.saved === 0, w = on && sim.boats.find((b) => b.wait), e = $('#tip'), f = $('#finger'); const s = !on ? '' : T[lang].tips[w ? 0 : 1]; if (e.textContent !== s) e.textContent = s; f.style.opacity = w && sim.t > 1.5 ? 1 : 0; if (!w) return;
  const q = (sim.t * 0.55) % 1, k = Math.min(1, q * 1.5), z = k * k * (3 - 2 * k); tv.set(sim.spot.x + (w.x - sim.spot.x) * z, 0.5, sim.spot.z + (w.z + 3 - sim.spot.z) * z).project(cam); f.style.transform = `translate(${((tv.x + 1) / 2) * innerWidth}px,${((1 - tv.y) / 2) * innerHeight}px) scale(${q < 0.08 ? 1.5 - q * 6 : 1})`; if (q > 0.85) f.style.opacity = (1 - q) / 0.15; }
const tv = V(0, 0, 0);
function hud() { tips(); $('#oilb').style.transform = `scaleX(${sim.oil / 100})`; $('#oil').classList.toggle('low', sim.oil < 20); $('#savedn').textContent = sim.saved; $('#clock').textContent = HOURS[sim.hour].clock; $('#lamps').innerHTML = [0, 1, 2].map((i) => `<i class="${i < sim.lamps ? 'a' : ''}"></i>`).join(''); $('#hornb').style.setProperty('--k', 1 - sim.horn / 8); $('#hornb').classList.toggle('call', sim.blocked && sim.horn <= 0); }
const cv = $('#c'); let ptr = null;
addEventListener('pointermove', (e) => { if (mode === 'play' && !bot && !e.target.closest('button')) aimAt(e.clientX, e.clientY - (e.pointerType === 'touch' ? 46 : 0)); });
cv.addEventListener('pointerdown', (e) => { if (mode !== 'play' || bot) return; aimAt(e.clientX, e.clientY - (e.pointerType === 'touch' ? 46 : 0)); if (e.pointerType === 'mouse') { sim.focus = true; } });
addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') sim.focus = false; });
$('#hornb').onclick = () => mode === 'play' && sim.blowHorn(); const fb = $('#focb'); fb.onpointerdown = (e) => { e.preventDefault(); sim.focus = true; }; fb.onpointerup = fb.onpointercancel = fb.onpointerleave = () => (sim.focus = false);
const keys = {}; addEventListener('keydown', (e) => { keys[e.code] = 1; if (mode === 'play') { if (e.code === 'Space') { e.preventDefault(); sim.blowHorn(); } if (e.code.startsWith('Shift')) sim.focus = true; } }); addEventListener('keyup', (e) => { keys[e.code] = 0; if (e.code.startsWith('Shift')) sim.focus = false; });
function keyAim(dt) { const x = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), z = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0); if (x || z) { sim.aim.x = Math.max(-40, Math.min(40, sim.aim.x + x * dt * 30)); sim.aim.z = Math.max(-62, Math.min(4, sim.aim.z + z * dt * 30)); } }
$('#lang').onclick = () => { lang = lang === 'en' ? 'ko' : 'en'; labels(); if (mode === 'title') title(); else if (mode === 'page' && !sim.done) page(); }; $('#snd').onclick = () => { snd.toggle(); labels(); };
let scale = 1, slow = 0;
function resize() { const w = innerWidth, h = innerHeight; Sim.narrow = w < h; const d = Math.min(devicePixelRatio, 1.75) * scale; renderer.setPixelRatio(d); renderer.setSize(w, h, false); comp.setPixelRatio(d); comp.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? 56 : 42; cam.updateProjectionMatrix(); } addEventListener('resize', resize);
let last = 0; function loop(now) { requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; const dt = Math.min(0.06, raw); if (document.hidden) return; if (raw > 0.024 && raw < 0.5) slow += raw; else slow = Math.max(0, slow - raw * 2); if (slow > 2.5 && scale > 0.5) { scale -= 0.15; slow = 0; resize(); } if (mode === 'play') keyAim(dt); frame(dt); }
resize(); loadAll().then(() => { buildSet(); $('#load').remove(); title(); window.G = { frame, get sim() { return sim; }, begin, page, title, ending, get mode() { return mode; }, set cam(v) { camK = camTo = v; }, set dawn(v) { dawn = dawnTo = v; }, set lamp(v) { lampOn = lampTo = v; }, setBot: (k) => (bot = k == null ? null : new Bot(sim, k)), skyU }; if (!Q.has('manual')) requestAnimationFrame((n) => { last = n; loop(n); }); }).catch((e) => { $('#load').textContent = 'Could not load: ' + e.message; });
