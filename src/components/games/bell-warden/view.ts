// Draws one Sim: hall, knights, wardens, light, sparks and camera. It never changes the rules, it only reads them.
import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { ROOM, type BossKind, type Ev, type FoeKind, type Hall, type Sim } from '../../../lib/games/bell-warden/sim';
import { MOVES, level, type Finish, type Weapon } from '../../../lib/games/bell-warden/weapons';
import { applyPose, bossPose, foePose, knightPose } from './anim';
import { Cape, Particles, Trail, flame, mark, ringWave, type FxMesh } from './fx';
import { buildRig, capped, sculptMaterial, type Parts, type Rig, type RigKind, type SculptMaterial } from './model';

export interface Assets { knight: Parts; husk: Parts; folk: Parts; room: Parts; arms: Parts; boss: Partial<Record<BossKind, Parts>>; img: [CanvasImageSource, CanvasImageSource, CanvasImageSource] }
export interface ViewText { dodge: string; cover: string; broke: string; parry: string; echo: string; revive: string }
type C3 = [number, number, number];
interface Num { x: number; x0: number; lane: number; y: number; z: number; s: string; t: number; vx: number; dead?: boolean; lit?: boolean; crit?: boolean; sm?: boolean; txt?: boolean; big?: boolean; bad?: boolean; heal?: boolean }
interface FoeRig extends Rig { id: number; gear: Record<Exclude<FoeKind, 'husk'>, T.Mesh[]> }
interface BossRig extends Rig { kind: BossKind; arm?: T.Mesh; cape?: Cape }
interface MarkMesh extends FxMesh { own?: object | null; seen?: number; top?: number }

const R = Math.random, TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const ease = (dt: number, k: number) => 1 - Math.exp(-dt * k);
const FINAL = {
  uniforms: { tDiffuse: { value: null }, t: { value: 0 }, hurt: { value: 0 }, ab: { value: 0 }, dead: { value: 0 }, asp: { value: 1 } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform float t,hurt,ab,dead,asp;
 vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2))+t)*43758.5);}
 void main(){vec2 c=u-.5;float d=dot(c,c);vec2 o=c*d*ab*.09;vec3 x=vec3(texture2D(tDiffuse,u-o).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u+o).b);
 x*=1.22;x=aces(x);float l=dot(x,vec3(.25,.65,.1));x=mix(vec3(l),x,1.06-.8*dead);x=mix(x*vec3(.92,.95,1.1),x*vec3(1.06,.99,.93),smoothstep(.0,.5,l));x=pow(max(x,0.),vec3(1./2.2));
 float v=smoothstep(.95,.18,length(c*vec2(min(asp,1.35),1.)*vec2(1.,1.1)));x*=mix(.34,1.,v);x=mix(x,vec3(.42,.02,.01)*(.4+l),hurt*(1.-v)*.95);x+=(h(u*900.)-.5)*.014;gl_FragColor=vec4(x,1.);}`,
};
const LIMIT = { uniforms: { tDiffuse: { value: null } }, vertexShader: FINAL.vertexShader, fragmentShader: 'varying vec2 u;uniform sampler2D tDiffuse;void main(){vec4 c=texture2D(tDiffuse,u);float m=max(c.r,max(c.g,c.b));gl_FragColor=m>=0.&&m<1e4?vec4(max(c.rgb,0.)*min(1.,3.2/max(m,1e-4)),1.):vec4(0.,0.,0.,1.);}' };
/** how each metal takes the light: tint, roughness, metal, glowing cracks */
const FIN: Record<Finish, [C3, number, number, number]> = { iron: [[1, 1, 1], 0.4, 1, 0], bronze: [[0.95, 0.6, 0.24], 0.4, 1, 0], bone: [[0.95, 0.85, 0.64], 0.75, 0.05, 0], obsidian: [[0.05, 0.045, 0.07], 0.27, 0.55, 0], moon: [[0.62, 0.78, 1.05], 0.3, 1, 0], ember: [[0.13, 0.09, 0.08], 0.6, 0.7, 1] };
/** stone, floor and moonlight of each hall */
const HALL: Record<Hall, { stone: [number, number, number, number]; floor: number; moon: number; fog: number; sky: number }> = {
  ruin: { stone: [1, 1, 1, 0], floor: 0x9a9aa2, moon: 0x86a6e8, fog: 0x05070b, sky: 0x4a5f8c },
  nave: { stone: [1.15, 0.86, 0.66, 0.6], floor: 0xa38d7c, moon: 0xa9a0e0, fog: 0x090608, sky: 0x5c4f7e },
  ring: { stone: [1.05, 0.62, 0.52, 0.62], floor: 0x9a7a72, moon: 0xd59a86, fog: 0x0a0504, sky: 0x7a4a48 },
  crypt: { stone: [0.62, 0.98, 0.8, 0.66], floor: 0x7d968a, moon: 0x7fd6b8, fog: 0x030806, sky: 0x33685a },
  court: { stone: [0.86, 1.02, 1.3, 0.62], floor: 0x9caac2, moon: 0xb4ccff, fog: 0x060a12, sky: 0x6a86bd },
  cross: { stone: [1.25, 1.04, 0.66, 0.6], floor: 0xa89c80, moon: 0x9fb4d0, fog: 0x080704, sky: 0x5e6272 },
};
const BOSSLOOK: Record<BossKind, { rig: RigKind; scale: number; mat: Parameters<typeof sculptMaterial>[0]; emis: C3; light: number; at: C3; tint: C3 }> = {
  warden: { rig: 'warden', scale: 0.94, mat: { scale: 0.75, rim: [0.11, 0.14, 0.23], bump: 0.9 }, emis: [1.9, 0.42, 0.045], light: 0xff5a18, at: [0, 0.9, 0.9], tint: [1.3, 0.09, 0.015] },
  knight: { rig: 'unlit', scale: 1.5, mat: { scale: 2.2, rim: [0.22, 0.36, 0.72], emis: [0.35, 0.9, 2.2] }, emis: [0.35, 0.9, 2.2], light: 0x5a9aff, at: [0, 0.5, 0.3], tint: [0.22, 0.5, 1.35] },
  saint: { rig: 'saint', scale: 1, mat: { scale: 1.1, rim: [0.2, 0.16, 0.12] }, emis: [1.5, 0.55, 0.1], light: 0xffa040, at: [0, 0.6, 0.6], tint: [1.35, 0.07, 0.02] },
  hound: { rig: 'hound', scale: 1, mat: { scale: 1, rim: [0.12, 0.13, 0.2] }, emis: [0.95, 0.14, 0.025], light: 0xff4a20, at: [0, 0.4, 0.8], tint: [1.3, 0.12, 0.03] },
};
const FOES = 18, SHOTS = 96, LINKS = 7;

export function dressWeapon(m: SculptMaterial, w: Weapon): void {
  const [c, rough, metal, crack] = FIN[w.finish], u = m.userData.u;
  u.uTint.value.setRGB(...c); u.uFin.value.set(w.finish === 'iron' ? 0 : 1, rough, metal, crack);
  const g = weaponGlow(w), k = [0, 0.05, 0.16, 0.34][w.rar]; u.uGlow.value.setRGB(g[0] * k, g[1] * k, g[2] * k);
}
/** the colour a weapon leaves in the air follows its strongest power */
export function weaponGlow(w: Weapon): C3 {
  const has = (...k: Parameters<typeof level>[1][]) => k.some((q) => level(w, q) > 0);
  if (w.finish === 'ember' || has('cinder', 'bonfire', 'sunlit')) return [2.6, 0.95, 0.2];
  if (w.finish === 'moon' || has('moonlit', 'ward', 'echo')) return [0.75, 1.35, 2.5];
  if (has('bleed', 'drink', 'glass')) return [2.4, 0.4, 0.35];
  if (has('ring', 'crack', 'wave')) return [2.3, 1.7, 0.6];
  return [2.2, 1.5, 0.8];
}
const partOf = (w: Weapon) => `${w.fam}${w.fam === 'flail' ? 0 : w.shape}`;

export class View {
  foot = false; bossStep = false; tx: ViewText = { dodge: '', cover: '', broke: '', parry: '', echo: '', revive: '' };
  calm: boolean;
  private A: Assets; private low: boolean; private r: T.WebGLRenderer; private s = new T.Scene(); private cam = new T.PerspectiveCamera(30, 1, 1, 90);
  private c: EffectComposer; private f: ShaderPass; private bloom: UnrealBloomPass; private w = 1; private h = 1;
  private T = 0; private stop = 0; private focus = V(0, 0, 2); private shake = 0; private zoom = 1; private hurtK = 0; private dead = 0; private won = 0; private flT = -9; private flP = 0; private moonK = 1; private gloom = 0;
  private sky: T.HemisphereLight; private moon: T.SpotLight; private lamp: T.PointLight; private fl: T.PointLight; private bl: T.PointLight; private fireL: T.PointLight[]; private lampSet = false;
  private sp: Particles; private sm: Particles; private trail: Trail; private btrail: Trail; private marks: MarkMesh[]; private rings: FxMesh[]; private fires: FxMesh[]; private rays: FxMesh[];
  private pulses: { x: number; z: number; t: number; life: number; r: number; h: number; m: FxMesh }[] = []; private puffs: { x: number; z: number; t: number; r: number }[] = [];
  private K: Rig; private arm: T.Mesh; private mk: SculptMaterial; private ma = sculptMaterial({ scale: 2.2, rim: [0.24, 0.3, 0.48] }); private mr: SculptMaterial; private cape: Cape; private glow: FxMesh; private lan: T.Mesh; private run = { ph: 0, k: 0 };
  private chain: { p: T.Vector3; o: T.Vector3 }[] = Array.from({ length: LINKS }, () => ({ p: V(), o: V() })); private head: T.Mesh; private links: T.InstancedMesh; private chainSet = false; private wep: Weapon | null = null; private tipY = 1.1;
  private hp: FoeRig[]; private B: Partial<Record<BossKind, BossRig>> = {}; private bp: { x: number; z: number } | null = null; private bm = 0; private bs = 0; private fell = false; private fade = 0;
  private floor: T.MeshStandardMaterial; private pil: T.Mesh[] = []; private bra: T.Mesh<T.BufferGeometry, SculptMaterial>[] = []; private dyn = new T.Group(); private gateGlow: FxMesh; private beam: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private hl: T.Sprite[] = [];
  private balls: T.InstancedMesh; private pools: T.InstancedMesh; private crescents: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[]; private nums: Num[] = []; private o3 = new T.Object3D(); private col = new T.Color();

  constructor(canvas: HTMLCanvasElement, A: Assets, { low = false, calm = false } = {}) {
    this.A = A; this.low = low; this.calm = calm;
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }), s = this.s;
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.NoToneMapping;
    s.background = new T.Color(0.004, 0.005, 0.008); s.fog = new T.FogExp2(0x05070b, 0.021);
    this.env();
    this.mk = sculptMaterial({ scale: 2.2, rim: [0.24, 0.3, 0.48] }); this.mr = sculptMaterial({ scale: 0.55, rim: [0.015, 0.02, 0.035], bump: 1 });
    this.sky = new T.HemisphereLight(0x4a5f8c, 0x1c120c, 0.8); s.add(this.sky);
    const m = this.moon = new T.SpotLight(0x86a6e8, 1500, 60, 0.52, 0.75, 2);
    m.position.set(-9, 19, -9); m.target.position.set(1.5, 0, 0.5); m.castShadow = true; m.shadow.mapSize.setScalar(low ? 1024 : 2048); m.shadow.bias = -0.0006; m.shadow.normalBias = 0.03; m.shadow.camera.near = 6; m.shadow.camera.far = 40; s.add(m, m.target);
    this.lamp = new T.PointLight(0xff9a4a, 30, 11, 1.9); s.add(this.lamp);
    if (!low) { this.lamp.castShadow = true; this.lamp.shadow.mapSize.set(512, 512); this.lamp.shadow.bias = -0.004; this.lamp.shadow.normalBias = 0.05; this.lamp.shadow.camera.near = 0.25; }
    this.fl = new T.PointLight(0xffc080, 0, 16, 1.8); this.bl = new T.PointLight(0xff5a18, 0, 9, 1.8); s.add(this.fl, this.bl);
    this.fireL = [0, 1, 2, 3].map(() => { const l = new T.PointLight(0xff8a38, 0, 10.5, 1.7); s.add(l); return l; });
    this.sp = new Particles(s, low ? 800 : 1700, true); this.sm = new Particles(s, low ? 180 : 340, false);
    this.trail = new Trail(s, 72); this.btrail = new Trail(s, 90, [1.5, 0.42, 0.08]);
    const pool = <M extends T.Object3D>(n: number, f: () => M): M[] => Array.from({ length: n }, () => { const o = f(); o.visible = false; s.add(o); return o; });
    this.marks = pool(28, mark) as MarkMesh[]; this.rings = pool(14, ringWave); this.fires = pool(30, () => flame(0.8, 1)); this.rays = pool(4, () => ray());
    this.floor = this.room().material; this.gateGlow = flame(3.4, 3.6); this.gateGlow.position.set(0, 0, -ROOM.d - 1); this.gateGlow.material.uniforms.k.value = 0; s.add(this.gateGlow); this.beam = this.moonbeam(); s.add(this.dyn);

    const K = this.K = buildRig('knight', A.knight, this.mk); s.add(K.root);
    this.arm = new T.Mesh(A.arms.sword0, this.ma); this.arm.castShadow = true; this.arm.rotation.x = 1.35; K.J.hR.add(this.arm);
    this.lan = new T.Mesh(A.knight.lantern, this.mk); K.J.hL.add(this.lan);
    this.head = new T.Mesh(A.arms.flailh0, this.ma); this.head.castShadow = true; this.head.visible = false; s.add(this.head);
    this.links = new T.InstancedMesh(A.arms.link, this.mk, 22); this.links.visible = false; this.links.frustumCulled = false; s.add(this.links);
    // the knight as a solid red shape wherever something stands in front of them, so a big boss never hides them
    const ghost = new T.ShaderMaterial({ vertexShader: 'varying vec3 n,e;void main(){vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-m.xyz;gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec3 n,e;void main(){float f=pow(clamp(1.-abs(dot(normalize(n),normalize(e))),0.,1.),2.4);float l=.55+.45*normalize(n).y;gl_FragColor=vec4(mix(vec3(.34,.022,.01)*l,vec3(.95,.24,.07),min(1.,f*1.1)),1.);}', depthFunc: T.GreaterDepth, depthWrite: false });
    for (const q of [...K.meshes, this.arm]) { const g = new T.Mesh(q.geometry, ghost); g.renderOrder = 9; q.renderOrder = 10; q.add(g); }
    this.cape = new Cape(s); this.cape.mesh.renderOrder = 10; this.glow = flame(0.13, 0.24); s.add(this.glow);

    this.hp = Array.from({ length: FOES }, () => {
      const mat = sculptMaterial({ scale: 2.4, rim: [0.14, 0.17, 0.27] }), h = buildRig('husk', A.husk, mat);
      const put = (g: string, j: string, y = 0, rx = 0) => { const o = new T.Mesh(A.folk[g], mat); o.position.y = y; o.rotation.x = rx; o.castShadow = true; o.visible = false; h.J[j].add(o); return o; };
      h.root.visible = false; s.add(h.root);
      return { ...h, id: 0, gear: { snuffer: [put('snufcap', 'head', 0.06), put('snufpole', 'hR', 0, 1)], caster: [put('casthood', 'head'), put('collar', 'chest', 0.42)], runner: [put('runblade', 'fR', -0.3), put('runblade', 'fL', -0.3)] } };
    });
    const glowMat = () => new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    const inst = (g: T.BufferGeometry, mat: T.Material) => { const i = new T.InstancedMesh(g, mat, SHOTS); i.count = 0; i.frustumCulled = false; i.setColorAt(0, this.col); s.add(i); return i; };
    this.balls = inst(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial({ color: 0xffffff })); const disc = glowMat(); disc.map = spot(); this.pools = inst(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), disc); this.pools.renderOrder = 3;
    this.crescents = pool(4, () => { const g = new T.RingGeometry(0.72, 1.25, 28, 1, -1.05, 2.1); g.rotateX(-Math.PI / 2); g.rotateY(-Math.PI / 2); const q = new T.Mesh(g, glowMat()); q.material.side = T.DoubleSide; return q; });
    this.hl = Array.from({ length: 6 }, () => { const q = new T.Sprite(new T.SpriteMaterial({ map: spot(), color: 0xff8a40, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); q.visible = false; s.add(q); return q; });
    for (let i = 0; i < 60; i += 1) this.mote();
    const t = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: low ? 2 : 4 }), c = this.c = new EffectComposer(r, t);
    c.addPass(new RenderPass(s, this.cam)); c.addPass(new ShaderPass(LIMIT)); this.bloom = new UnrealBloomPass(new T.Vector2(4, 4), 0.42, 0.55, 1.05); c.addPass(this.bloom); this.f = new ShaderPass(FINAL); c.addPass(this.f);
  }

  private env(): void {
    const s = new T.Scene(); s.background = new T.Color(0.012, 0.016, 0.026);
    const b = (x: number, y: number, z: number, w: number, h: number, c: C3) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(...c), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    b(-6, 9, -6, 6, 3, [1.6, 2.2, 3.6]); b(8, 2, 2, 2, 4, [4, 1.7, 0.5]); b(-8, 2, 4, 2, 3, [2.8, 1.1, 0.3]); b(1, 2, 9, 3, 2, [1.5, 0.7, 0.25]); b(0, -6, 0, 20, 20, [0.05, 0.035, 0.025]);
    this.s.environment = new T.PMREMGenerator(this.r).fromScene(s, 0.05).texture; this.s.environmentIntensity = 0.55;
  }

  private room(): T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> {
    const A = this.A, s = this.s, tex = (i: 0 | 1 | 2, srgb = false) => { const x = new T.Texture(A.img[i] as HTMLImageElement); x.wrapS = x.wrapT = T.RepeatWrapping; x.repeat.set(7, 7); x.anisotropy = 8; if (srgb) x.colorSpace = T.SRGBColorSpace; x.needsUpdate = true; return x; };
    const f = new T.Mesh(new T.PlaneGeometry(46, 46), capped(new T.MeshStandardMaterial({ map: tex(0, true), normalMap: tex(1), roughnessMap: tex(2), aoMap: tex(2), metalness: 0, normalScale: new T.Vector2(1.1, 1.1), color: 0x9a9aa2 })));
    f.rotation.x = -Math.PI / 2; f.receiveShadow = true; s.add(f);
    const put = (g: string, x: number, z: number, ry: number, sc = 1, y = 0) => { const m = new T.Mesh(A.room[g], this.mr); m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(sc); m.castShadow = m.receiveShadow = true; s.add(m); };
    const W = ROOM.w + 0.55, D = ROOM.d + 0.5; put('gate', 0, -D, 0, 1.02);
    ([[-8.2, 0], [-4.1, 1], [4.1, 1], [8.2, 2]] as const).forEach(([x, g]) => put(`wall${g}`, x, -D, 0, 1.03));
    ([[-5.6, 1, 2], [-1.5, 0, 1], [2.6, 2, 0], [6.7, 0, 2]] as const).forEach(([z, a, b]) => { put(`wall${a}`, -W, z, Math.PI / 2, 1.03); put(`wall${b}`, W, z, -Math.PI / 2, 1.03); });
    const dark = new T.Mesh(new T.PlaneGeometry(3.4, 5), new T.MeshBasicMaterial({ color: 0x020203 })); dark.position.set(0, 2, -D - 0.9); s.add(dark);
    ([[-9.6, -6.6, 0, 1.5], [9.4, -6.7, 2, 1.7], [9.7, 3.8, 1, 1.3], [-9.8, 5.9, 2, 1.6], [6.6, 7.7, 0, 1.3], [-5.4, 7.8, 1, 1.5]] as const).forEach(([x, z, g, sc]) => put(`rubble${g}`, x, z, x * z, sc));
    put('bell', -7.6, 8.9, 0.7, 0.95, -0.1);
    return f;
  }
  private moonbeam(): T.Mesh<T.BufferGeometry, T.ShaderMaterial> {
    const b = new T.Mesh(new T.CylinderGeometry(1.2, 4.6, 20, 24, 1, true), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new T.Color(0.16, 0.22, 0.36) } }, vertexShader: 'varying vec2 u;varying vec3 n,e;void main(){u=uv;vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-m.xyz;gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec2 u;varying vec3 n,e;uniform float t;uniform vec3 c;void main(){float f=pow(abs(dot(normalize(n),normalize(e))),2.2);float s=.7+.3*sin(u.x*44.+t*.2)*sin(u.x*17.);gl_FragColor=vec4(c*f*s*smoothstep(0.,.35,u.y)*.34,1.);}' }));
    b.position.set(-3.4, 9, -4); b.rotation.set(-0.42, 0, -0.5); this.s.add(b); return b;
  }
  private mote(): void { const a = R(); this.sp.add((R() * 2 - 1) * 10, R() * 4 + 0.2, (R() * 2 - 1) * 7, (R() - 0.5) * 0.25, 0.05 + R() * 0.12, (R() - 0.5) * 0.25, 4 + R() * 5, 0.018, 0.012, a < 0.5 ? 0.5 : 0.18, a < 0.5 ? 0.26 : 0.24, a < 0.5 ? 0.1 : 0.4); }

  private boss(kind: BossKind): BossRig | null {
    const had = this.B[kind], P = this.A.boss[kind]; if (had) return had; if (!P) return null;
    const L = BOSSLOOK[kind], mat = sculptMaterial(L.mat), g: BossRig = { ...buildRig(L.rig, P, mat), kind }; g.root.visible = false; g.root.scale.setScalar(L.scale); this.s.add(g.root);
    if (kind === 'warden') { g.arm = new T.Mesh(P.hammer, mat); g.arm.rotation.x = 1.5; }
    if (kind === 'knight') {
      mat.userData.u.uWash.value.set(0.34, 0.42, 0.62, 0.72); g.arm = new T.Mesh(this.A.arms.great0, sculptMaterial({ scale: 2.2, rim: [0.15, 0.25, 0.5], emis: [0.35, 0.9, 2.2] })); g.arm.rotation.x = 1.35;
      for (const j of ['uL', 'uR']) { const p = new T.Mesh(P.npaul, mat); if (j === 'uR') p.scale.x = -1; p.castShadow = true; g.J[j].add(p); }
      g.cape = new Cape(this.s, 9, 12, 0.8, 1.68, ['#1b2436', '#10172a', '#05070d'], 1.5); g.cape.mesh.visible = false;
    }
    if (g.arm) { g.arm.castShadow = true; g.J.hR.add(g.arm); }
    this.B[kind] = g; return g;
  }

  /** a new bell: put the hall together and forget the last fight */
  load(sim: Sim): void {
    const H = HALL[sim.hall], fog = this.s.fog as T.FogExp2;
    this.mr.userData.u.uWash.value.set(...H.stone); this.floor.color.set(H.floor); this.moon.color.set(H.moon); fog.color.set(H.fog); this.sky.color.set(H.sky); (this.beam.material.uniforms.c.value as T.Color).set(H.moon).multiplyScalar(0.36);
    for (const m of this.marks) { m.own = null; m.visible = false; }
    for (const m of this.dyn.children) if (m.userData.own) ((m as T.Mesh).material as T.Material).dispose();
    this.dyn.clear();
    this.pil = sim.pillars.map((p) => { const m = new T.Mesh(this.A.room.pillar, this.mr); m.position.set(p.x, 0, p.z); m.rotation.y = p.rot; m.scale.set(1, p.h, 1); m.castShadow = m.receiveShadow = true; this.dyn.add(m); return m; });
    this.bra = sim.fires.map((f) => { const m = new T.Mesh(this.A.room.brazier, sculptMaterial({ scale: 1.2, rim: [0.03, 0.03, 0.05] })); m.userData.own = true; m.position.set(f.x, 0, f.z); m.rotation.y = f.x; m.castShadow = m.receiveShadow = true; this.dyn.add(m); return m; });
    for (const l of this.fireL) l.intensity = 0;
    for (const h of this.hp) { h.root.visible = false; h.id = 0; }
    for (const b of Object.values(this.B)) { b.root.visible = false; b.root.position.y = 0; b.mat.userData.u.uDis.value = 0; b.mat.userData.u.uFlash.value = 0; if (b.cape) { b.cape.mesh.visible = false; b.cape.first = true; } }
    this.cape.first = true; this.chainSet = false; this.lampSet = false; this.nums = []; this.pulses = []; this.puffs = []; this.won = 0; this.dead = 0; this.bp = null; this.fell = false; this.fade = 0; this.wep = null;
    this.focus.set(0, 0, 5.8); this.weapon(sim.w); applyPose(this.K, knightPose(sim.p, 0, this.run, sim.w.fam), 0, true);
  }

  private weapon(w: Weapon): void {
    if (this.wep === w) return; this.wep = w; const g = this.A.arms[partOf(w)];
    this.arm.geometry = g; (this.arm.children[0] as T.Mesh).geometry = g; g.computeBoundingBox(); this.tipY = g.boundingBox!.max.y; dressWeapon(this.ma, w); const G = weaponGlow(w); this.trail.color(G[0] * 0.5, G[1] * 0.5, G[2] * 0.5);
    this.head.visible = this.links.visible = w.fam === 'flail'; if (w.fam === 'flail') this.head.geometry = this.A.arms[`flailh${w.shape}`]; this.chainSet = false;
  }

  size(w: number, h: number, d: number): void { this.w = w; this.h = h; this.r.setPixelRatio(d); this.r.setSize(w, h, false); this.c.setPixelRatio(d); this.c.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.f.uniforms.asp.value = w / h; }
  dispose(): void { this.c.dispose(); this.r.dispose(); this.r.forceContextLoss(); }

  // ── small helpers for react ──
  private spark(x: number, y: number, z: number, n: number, dir: number | null, sp = 7, c: C3 = [2.6, 1.3, 0.4]): void { for (let i = 0; i < n; i += 1) { const a = dir == null ? R() * TAU : dir + (R() - 0.5) * 1.7, v = sp * (0.3 + R()), u = R(); this.sp.add(x + (R() - 0.5) * 0.2, y + (R() - 0.5) * 0.3, z + (R() - 0.5) * 0.2, Math.sin(a) * v, 1.5 + R() * sp * 0.7, Math.cos(a) * v, 0.25 + R() * 0.5, 0.035 + u * 0.03, 0.01, c[0] * (0.6 + u), c[1] * (0.6 + u), c[2] * (0.6 + u), 14, 1.5); } }
  private smoke(x: number, z: number, n: number, r = 0.6, c: C3 = [0.09, 0.085, 0.08], y = 0.2, sp = 1): void { for (let i = 0; i < n; i += 1) { const a = R() * TAU, k = R(); this.sm.add(x + Math.sin(a) * r * k, y + R() * 0.3, z + Math.cos(a) * r * k, Math.sin(a) * sp * (0.5 + R()), 0.3 + R() * 0.9, Math.cos(a) * sp * (0.5 + R()), 0.9 + R() * 1.1, 0.45 + R() * 0.4, 1.5 + R() * 1.4, c[0], c[1], c[2], 0, 1.3); } }
  private rise(x: number, z: number, n: number, r: number, c: C3, up = 2): void { for (let i = 0; i < n; i += 1) { const a = R() * TAU, d = R() * r; this.sp.add(x + Math.sin(a) * d, 0.05 + R() * 0.8, z + Math.cos(a) * d, (R() - 0.5) * 0.8, up * (0.3 + R()), (R() - 0.5) * 0.8, 0.7 + R() * 1.2, 0.05, 0.012, c[0], c[1], c[2], -0.5, 0.8); } }
  // room light for a blow: soft, slow to fade and never more than about twice a second (WCAG 2.3.1 allows three)
  private flash(x: number, y: number, z: number, k: number, c = 0xffc080): void { if (this.calm) return; const w = this.T - this.flT; if ((w < 0.5 && k < 45) || w < 0.34) return; this.flT = this.T; this.fl.position.set(x, Math.max(y, 1.8), z); this.fl.color.set(c); this.flP = Math.min(16, k * 0.24); }
  /** each number takes a free lane next to the ones still in the air, so they never pile up unread */
  private num(x: number, y: number, z: number, s: string | number, o: Partial<Num> = {}): void {
    if (this.nums.length >= 60 || (o.sm && this.h > this.w)) return; // a tall phone has no room for the small ticks
    const near = this.nums.filter((n) => !n.txt && n.t < 0.6 && Math.hypot(n.x0 - x, n.z - z) < 2.5).map((n) => n.lane), lane = o.txt ? 0 : ([0, 1, -1, 2, -2, 3, -3].find((q) => !near.includes(q)) ?? 0);
    this.nums.push({ x: x + lane * 0.85, x0: x, lane, y, z, s: String(s), t: 0, vx: lane * 10, ...o });
  }
  private kick(k: number): void { if (!this.calm) this.shake = Math.min(0.8, Math.max(this.shake, k * 0.72) + k * 0.1); }
  private hold(t: number): void { this.stop = Math.max(this.stop, t); }
  private pulse(x: number, z: number, r: number, life = 0.5, h = 1.4): void { const used = new Set(this.pulses.map((p) => p.m)), m = this.rings.slice(8).find((q) => !used.has(q)); if (m) this.pulses.push({ x, z, t: 0, life, r, h, m }); }

  react(sim: Sim, e: Ev): void {
    const x = e.x as number, z = e.z as number, low = this.low ? 0.6 : 1, cold: C3 = [0.6, 1.1, 2.4], tint: C3 = sim.boss?.kind === 'knight' ? cold : [2.6, 1.2, 0.3];
    switch (e.k) {
      case 'hit': {
        const d = Math.hypot(e.px - x, e.pz - z) || 1, off = e.boss ? e.R * 0.84 : 0.25, X = x + ((e.px - x) / d) * off, Z = z + ((e.pz - z) / d) * off, y = e.boss ? 1.25 + R() * 0.7 : 1.1, quiet = e.kind === 'burn' || e.kind === 'bleed', top = y + (e.boss ? 1.25 : 0.63);
        if (quiet) { this.num(x, top, z, e.dmg, { sm: true, lit: e.kind === 'burn', bad: e.kind === 'bleed' }); if (e.kind === 'bleed') this.spark(x, y, z, 3, null, 2, [1.6, 0.1, 0.05]); break; }
        const extra = e.kind === 'extra', n = Math.round((e.big ? 30 : extra ? 9 : 15) * low), c: C3 = e.lit ? [3, 1.5, 0.4] : [1.5, 1.5, 1.9];
        this.spark(X, y, Z, n, e.ang, e.big ? 10 : 7, c); this.sp.add(X, y, Z, 0, 0, 0, 0.09, e.big ? 1.25 : 0.95, 0.2, e.lit ? 0.7 : 0.34, e.lit ? 0.3 : 0.36, e.lit ? 0.09 : 0.46);
        if (!extra) { this.flash(X, y + 0.3, Z, e.big ? 20 : 12, e.lit ? 0xffb060 : 0xa0b8ff); this.hold(e.big ? 0.085 : 0.045); this.kick(e.big ? 0.42 : 0.17); }
        this.smoke(X, Z, e.boss ? 3 : 2, 0.25, e.boss ? [0.12, 0.11, 0.1] : [0.05, 0.045, 0.045], y, 0.7); this.num(X, top, Z, e.dmg, { lit: e.lit, crit: e.crit, sm: extra }); break;
      }
      case 'dash': this.smoke(x, z, 5, 0.3, [0.1, 0.095, 0.09], 0.1, 1.4); break;
      case 'dodge': this.num(x, 2.3, z, this.tx.dodge, { txt: true }); this.spark(x, 1, z, 14, null, 4, [0.45, 0.6, 1]); break;
      case 'ward': this.spark(x, 1.2, z, 16, null, 5, cold); break;
      case 'cover': this.num(x, 2.3, z, this.tx.cover, { txt: true }); break;
      case 'hurt': this.kick(0.7); this.hurtK = 1; this.hold(0.08); this.spark(x, 1.1, z, 18, null, 6, [2.4, 0.35, 0.1]); this.num(x, 2.2, z, `-${e.dmg}`, { bad: true }); break;
      case 'heal': this.num(x, 2.2, z, `+${e.v}`, { heal: true }); this.rise(x, z, 16, 0.5, [1.6, 1.1, 0.4]); break;
      case 'revive': this.num(x, 2.4, z, this.tx.revive, { txt: true, big: true }); this.hold(0.2); this.flash(x, 2, z, 80, 0xffd090); this.pulse(x, z, 6, 0.8, 2); this.rise(x, z, 60, 1.2, [2.4, 1.6, 0.6], 4); break;
      case 'rise': this.smoke(x, z, 9, 0.6, [0.07, 0.062, 0.06], 0.1, 0.8); this.spark(x, 0.1, z, 12, null, 3); break;
      case 'kill': this.smoke(x, z, 8, 0.4, [0.045, 0.042, 0.042], 0.8, 0.9); this.rise(x, z, Math.round(34 * low), 0.5, [2.2, 0.7, 0.12], 2.4); break;
      case 'chime': this.pulse(x, z, 3.6, 0.45, 0.9); this.spark(x, 1.4, z, 12, null, 5, [2.4, 1.8, 0.7]); break;
      case 'echo': this.num(x, 2.7, z, this.tx.echo, { txt: true, sm: true }); this.spark(x, 1.2, z, 10, null, 5, cold); break;
      case 'cutshot': this.spark(x, 1, z, 14, null, 6, tint); this.kick(0.12); break;
      case 'bonfire': this.pulse(x, z, 3.8, 0.5, 1.8); this.puffs.push({ x, z, t: 0, r: 2.6 }); this.spark(x, 1.2, z, 40, null, 8); this.kick(0.4); break;
      case 'shoot': this.spark(x, 1, z, 3, null, 2, tint); break;
      case 'fizzle': this.smoke(x, z, 2, 0.1, [0.07, 0.065, 0.06], 0.9, 0.5); this.spark(x, 0.9, z, 5, null, 3, tint); break;
      case 'tell': if (['toll', 'snuff', 'howl', 'beam'].includes(e.m)) this.gloom = 1.6; break;
      case 'slam': this.kick(e.hound ? 0.7 : 1.05); this.hold(0.05); this.flash(x, 1, z, e.hound ? 40 : 70, 0xff7a28); this.smoke(x, z, e.hound ? 12 : 18, 1.6, [0.11, 0.1, 0.09], 0.1, 3.2); this.spark(x, 0.15, z, e.hound ? 20 : 46, null, 9); this.rise(x, z, 22, 2.2, [2.2, 0.6, 0.1], 1.6); break;
      case 'sweep': this.kick(e.knight || e.bite ? 0.32 : 0.6); for (let i = 0; i < 9; i += 1) { const a = e.whirl ? R() * TAU : e.a + (R() * 2 - 1) * (e.knight ? 1.1 : e.bite ? 0.8 : 1.7); this.smoke(x + Math.sin(a) * e.r, z + Math.cos(a) * e.r, e.knight ? 1 : 2, 0.5, [0.1, 0.095, 0.085], 0.1, 2); } if (e.whirl) this.pulse(x, z, 4.4, 0.4, 0.8); break;
      case 'toll': if (e.far) { this.kick(0.2); break; } this.kick(0.75); this.flash(x, 3.6, z, 40, 0xffc070); this.spark(x, 3, z, 20, null, 6, [2.6, 1.7, 0.6]); break;
      case 'charge': this.smoke(x, z, 10, 1, [0.1, 0.095, 0.085], 0.1, 2.4); break;
      case 'leap': this.smoke(x, z, 9, 0.8, [0.1, 0.095, 0.085], 0.1, 2.2); this.kick(0.2); break;
      case 'wall': this.kick(1); this.smoke(x, z, 18, 1.4, [0.11, 0.1, 0.09], 0.6, 2.4); this.spark(x, 1.6, z, 24, null, 7); break;
      case 'rock': this.kick(0.4); this.smoke(x, z, 9, 0.8, [0.12, 0.11, 0.1], 0.2, 2); this.spark(x, 0.3, z, 14, null, 6, [1.2, 1, 0.8]); break;
      case 'pillar': {
        const m = this.pil[e.i]; this.smoke(x, z, e.hp ? 7 : 22, e.hp ? 0.7 : 1.2, [0.12, 0.11, 0.1], e.hp ? 1 : 0.7, 2); this.spark(x, 1.3, z, e.hp ? 12 : 30, null, 6, [1.2, 1, 0.8]); this.kick(e.hp ? 0.35 : 0.95);
        if (m) { if (e.hp <= 0) { m.geometry = this.A.room.rubble2; m.scale.set(1.75, 1.5, 1.75); m.rotation.z = 0; } else { m.rotation.z = 0.045; m.position.y = -0.05; } } break;
      }
      case 'parry': this.num(x, 3.6, z, this.tx.parry, { txt: true }); this.kick(0.6); this.hold(0.09); this.spark(x, 1.8, z, 40, null, 9, cold); break;
      case 'fan': case 'drip': this.kick(0.2); this.spark(x, 1.8, z, 14, null, 5, tint); break;
      case 'beam': this.kick(0.5); this.flash(x, 2.4, z, 50, 0xffb060); break;
      case 'vanish': this.smoke(x, z, 14, 0.7, [0.13, 0.12, 0.1], 0.8, 1.2); this.rise(x, z, 30, 0.8, [2.2, 1, 0.3], 3); break;
      case 'appear': this.pulse(x, z, 2.2, 0.4, 2.4); this.rise(x, z, 24, 1, [2.2, 1, 0.3], 3); break;
      case 'nova': this.pulse(x, z, 3.2, 0.45, 2.4); this.kick(0.6); this.flash(x, 2, z, 60, 0xffb060); this.spark(x, 1.2, z, 36, null, 9); break;
      case 'burst': this.puffs.push({ x, z, t: 0, r: e.r }); this.rise(x, z, 16, e.r * 0.7, [2.5, 1, 0.2], 4); this.kick(0.22); break;
      case 'break': this.kick(1.1); this.hold(0.16); this.flash(x, 2, z, 75, 0xffc070); this.spark(x, 2.2, z, 70, null, 11, [3, 2, 0.7]); this.num(x, 4.2, z, this.tx.broke, { txt: true, big: true }); break;
      case 'snuffed': this.smoke(x, z, 9, 0.2, [0.075, 0.075, 0.085], 1.15, 0.4); break;
      case 'light': this.flash(x, 1.6, z, 60, 0xff9a40); this.spark(x, 1.2, z, 26, null, 4.5); break;
      case 'flareBurst': this.kick(0.8); this.hold(0.09); this.flash(x, 2, z, 85, 0xffb050); this.pulse(x, z, 7.4, 0.55, 2.2); this.spark(x, 1.5, z, 80, null, 12); break;
      case 'roar': this.kick(0.9); this.smoke(x, z, 14, 1.5, [0.1, 0.09, 0.085], 0.1, 3.4); break;
      case 'phase': this.hold(0.18); this.kick(0.8); break;
      case 'fissure': for (let i = 0; i < 16; i += 1) { const d = (i / 16) * e.r; this.sp.add(x + Math.sin(e.a) * d, 0.1, z + Math.cos(e.a) * d, (R() - 0.5) * 1.5, 3 + R() * 4, (R() - 0.5) * 1.5, 0.5 + R() * 0.3, 0.12, 0.02, 2.6, 0.8, 0.12, 8, 0.5); } this.smoke(x + Math.sin(e.a) * 3, z + Math.cos(e.a) * 3, 4, 2, [0.08, 0.07, 0.065], 0.1, 0.6); this.kick(0.25); break;
      case 'chose': this.weapon(sim.w); this.rise(sim.p.x, sim.p.z, 40, 0.8, weaponGlow(sim.w), 3); break;
      case 'won': this.won = 0.001; this.hold(0.35); this.kick(1.2); this.flash(x, 2.5, z, 90, 0xffb060); this.spark(x, 2.4, z, 90, null, 12); break;
      case 'lost': this.hold(0.3); break;
    }
  }

  /** how much time the rules may advance: a landed blow holds them for a few frames */
  time(dt: number): number { if (this.stop > 0) { this.stop -= dt; return dt * (this.calm ? 1 : 0.04); } return this.won && this.won < 1.6 ? dt * 0.35 : dt; }

  private flail(tip: T.Vector3, dt: number, swing: boolean): void {
    const ch = this.chain, L = swing ? 0.15 : 0.1, k = Math.min(0.02, Math.max(dt, 0.0005)), g = V();
    if (!this.chainSet) { this.chainSet = true; ch.forEach((c, i) => { c.p.copy(tip); c.p.y -= i * L; c.o.copy(c.p); }); }
    for (let i = 1; i < LINKS; i += 1) { const c = ch[i]; g.copy(c.p).sub(c.o).multiplyScalar(0.985); if (g.length() > 0.5) g.setLength(0.5); c.o.copy(c.p); c.p.add(g); c.p.y -= 12 * k * k; }
    for (let it = 0; it < 10; it += 1) { ch[0].p.copy(tip); for (let i = 0; i < LINKS - 1; i += 1) { const a = ch[i].p, b = ch[i + 1].p; g.copy(b).sub(a); const l = g.length() || 1e-4, e = (l - L) / l; if (i) { a.addScaledVector(g, e * 0.25); b.addScaledVector(g, -e * 0.75); } else b.addScaledVector(g, -e); if (b.y < 0.16) b.y = 0.16; } }
    const o = this.o3, up = V(0, 1, 0); let n = 0;
    for (let i = 0; i < LINKS - 1; i += 1) for (let q = 0; q < 3; q += 1) { g.copy(ch[i + 1].p).sub(ch[i].p); o.position.copy(ch[i].p).addScaledVector(g, (q + 0.5) / 3); o.quaternion.setFromUnitVectors(up, g.normalize()); o.rotateY(n % 2 ? 1.57 : 0); o.scale.setScalar(1.15); o.updateMatrix(); this.links.setMatrixAt(n++, o.matrix); }
    this.links.count = n; this.links.instanceMatrix.needsUpdate = true;
    const a = ch[LINKS - 2].p, b = ch[LINKS - 1].p; this.head.position.copy(b); this.head.quaternion.setFromUnitVectors(up, g.copy(a).sub(b).normalize());
  }

  frame(sim: Sim, dt: number, sdt: number): void {
    const p = sim.p, b = sim.boss, K = this.K, port = this.h > this.w; this.T += dt; const t = this.T;
    // the keeper
    const run = this.run, mv = p.st === 'idle' ? p.moving : 0, ph0 = run.ph; run.k += (mv - run.k) * Math.min(1, dt * 12); run.ph += sdt * 11.2 * Math.max(run.k, 0);
    if (run.k > 0.4 && Math.sin(ph0) * Math.sin(run.ph) < 0) { this.foot = true; this.smoke(p.x, p.z, 1, 0.15, [0.06, 0.058, 0.055], 0.02, 0.3); }
    this.weapon(sim.w); const fam = sim.w.fam, spd = sim.speed(), shot = knightPose(p, t, run, fam, spd), m = MOVES[fam], blow = m[Math.min(p.c, m.length - 1)], tt = p.t * spd, atk = p.st === 'atk' && tt > blow.hit * (blow.sw === 'spin' ? 0.5 : 0.45) && tt < (blow.sw === 'spin' ? blow.t * 0.78 : blow.hit + 0.1);
    K.root.scale.setScalar(port ? 1.24 : 1.12); K.root.position.set(p.x, 0, p.z); this.face(K.root, p.a, dt, 26); applyPose(K, shot, sdt);
    const turned = K.root.rotation.y; if (shot[2]) K.root.rotation.y += shot[2]; K.root.updateMatrixWorld(true);
    const tip = V(0, this.tipY, 0).applyMatrix4(this.arm.matrixWorld), root = V(0, this.tipY * 0.35, 0).applyMatrix4(this.arm.matrixWorld);
    if (fam === 'flail') { this.flail(tip, sdt, p.st === 'atk'); root.copy(tip); tip.copy(this.head.position); }
    this.trail.push(root, tip, sdt, K.root.position, atk);
    if (atk && sim.w.rar > 1 && R() < dt * 50) { const g = weaponGlow(sim.w); this.sp.add(tip.x, tip.y, tip.z, (R() - 0.5), R(), (R() - 0.5), 0.5, 0.05, 0.01, g[0], g[1], g[2], 1, 1); }
    this.cape.step(Math.min(0.034, Math.max(sdt, 0.0005)), K.J.chest.matrixWorld, K.root.position, sim.omen === 'wind' ? 3.4 : 1.3);
    const lp = V(0, -0.21, 0).applyMatrix4(this.lan.matrixWorld), fk = 0.96 + 0.03 * Math.sin(t * 2.9) + 0.02 * Math.sin(t * 6.7); K.root.rotation.y = turned;
    // the light hangs over the knight, not on the swinging hand: a swinging lamp throws every shadow in the hall back and forth
    { const L = this.lamp.position, k = this.lampSet ? ease(dt, 9) : 1; this.lampSet = true; L.x += (p.x - L.x) * k; L.z += (p.z + 0.25 - L.z) * k; L.y = 2.35; }
    this.lamp.intensity = 26 * fk * (p.st === 'dead' ? Math.max(0.12, 1 - p.t * 0.7) : 1); this.glow.position.copy(lp); this.glow.position.y -= 0.08; this.glow.material.uniforms.t.value = t;
    this.mk.userData.u.uFlash.value = this.ma.userData.u.uFlash.value = p.hitT > 0 && !this.calm ? p.hitT * 1.1 : 0;
    this.drawFires(sim, dt, t); const HL = this.hl[4]; HL.visible = true; HL.position.copy(lp); HL.scale.setScalar(1.7 * fk);
    this.drawFoes(sim, t, sdt); this.drawBoss(sim, dt, sdt, t); this.drawShots(sim, sdt, t); this.drawFloor(sim, dt, t);
    if (R() < dt * 9) this.mote(); this.sp.step(sdt || 0.0001); this.sm.step(sdt || 0.0001, 0.5); this.flP *= Math.exp(-dt * 4.5); this.fl.intensity += (this.flP - this.fl.intensity) * Math.min(1, dt * 22);
    this.gloom = Math.max(0, this.gloom - dt); this.moonK += ((this.gloom > 0 ? 0.55 : 1) - this.moonK) * Math.min(1, dt * 4); this.moon.intensity = 1500 * this.moonK;
    this.camera(sim, dt, t, port);
    this.hurtK = Math.max(0, this.hurtK - dt * 1.8); const F = this.f.uniforms; F.t.value = t % 7; F.hurt.value = Math.max(this.hurtK, p.hp < p.max * 0.3 && p.st !== 'dead' ? 0.4 + 0.05 * Math.sin(t * 2.6) : 0); F.ab.value = this.shake * 0.5;
    this.dead += ((p.st === 'dead' ? 1 : 0) - this.dead) * Math.min(1, dt * 1.5); F.dead.value = this.dead; this.beam.material.uniforms.t.value = t; this.bloom.strength = this.calm ? 0.22 : 0.42;
    void b; this.c.render();
  }
  private face(o: T.Object3D, a: number, dt: number, k: number): void { let d = (a - o.rotation.y) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; o.rotation.y += d * ease(dt, k); }

  private drawFires(sim: Sim, dt: number, t: number): void {
    sim.fires.forEach((f, i) => {
      f.heat += ((f.lit ? 1 : 0) - f.heat) * Math.min(1, dt * 5); const L = this.fireL[i], k = f.heat * (0.93 + 0.05 * Math.sin(t * 2.7 + i * 3) + 0.03 * Math.sin(t * 6.1 + i)), F = this.fires[i], H = this.hl[i];
      L.position.set(f.x, 1.75, f.z); L.intensity = 52 * k * (sim.omen === 'bright' ? 1.2 : 1); L.distance = 10.5 * (sim.lightR() / 4.1);
      F.visible = H.visible = f.heat > 0.03; F.position.set(f.x, 0.86, f.z); F.scale.setScalar(1.55); F.material.uniforms.k.value = f.heat; F.material.uniforms.t.value = t + i * 7; this.bra[i].material.userData.u.uEmis.value.setRGB(1.9 * f.heat + 0.03, 0.42 * f.heat, 0.045 * f.heat); H.position.set(f.x, 1.5, f.z); H.scale.setScalar(3.6 * k + 0.01);
      if (f.lit && R() < dt * 16) this.sp.add(f.x + (R() - 0.5) * 0.35, 1.2, f.z + (R() - 0.5) * 0.35, (R() - 0.5) * 0.5 + (sim.omen === 'wind' ? 1.6 : 0), 1.2 + R() * 1.7, (R() - 0.5) * 0.5, 0.9 + R() * 1.2, 0.035, 0.01, 2.4, 0.8, 0.14, -0.5, 0.6);
    });
    for (let i = sim.fires.length; i < 4; i += 1) { this.fireL[i].intensity = 0; this.fires[i].visible = this.hl[i].visible = false; }
    let n = 4; const put = (x: number, y: number, z: number, s: number, k: number, ph: number) => { const F = this.fires[n]; if (!F) return; n += 1; F.visible = true; F.position.set(x, y, z); F.scale.setScalar(s); F.material.uniforms.k.value = k; F.material.uniforms.t.value = t + ph; };
    for (const o of sim.orbs) put(o.x, 0.28 + Math.sin(t * 4 + o.x) * 0.06, o.z, 0.62, 1.1, o.x);
    for (const q of this.puffs) { q.t += dt; const u = q.t / 0.55; put(q.x, 0, q.z, 1.6 + q.r * 1.3 * (1 - (1 - u) ** 3), Math.max(0, 1.3 * (1 - u)), q.x); } this.puffs = this.puffs.filter((q) => q.t < 0.55);
    for (const z of sim.zones) if (z.k === 'fire') put(z.x, 0, z.z, 0.75 + z.r * 0.4, Math.min(1, (z.life - z.t) * 2), z.x * 3);
    for (; n < this.fires.length; n += 1) this.fires[n].visible = false;
  }

  private drawFoes(sim: Sim, t: number, sdt: number): void {
    const live = new Set(sim.foes.map((h) => h.id)); for (const h of this.hp) if (h.id && !live.has(h.id)) { h.id = 0; h.root.visible = false; }
    for (const h of sim.foes) {
      let r = this.hp.find((q) => q.id === h.id); const u = r?.mat.userData.u;
      if (!r) {
        r = this.hp.find((q) => !q.id); if (!r) continue; r.id = h.id; for (const k in r.gear) for (const m of r.gear[k as keyof FoeRig['gear']]) m.visible = k === h.kind;
        r.mat.userData.u.uWash.value.set(...(h.kind === 'runner' ? [0.95, 0.5, 0.4, 0.55] : h.kind === 'caster' ? [1.05, 0.95, 0.85, 0.55] : h.kind === 'snuffer' ? [0.55, 0.62, 0.8, 0.6] : [1, 1, 1, 0]) as [number, number, number, number]); applyPose(r, foePose({ ...h, st: 'rise', t: 0 }, t), 0, true);
      }
      r.root.visible = h.st !== 'rise' || h.t > 0; r.root.position.set(h.x, 0, h.z); r.root.rotation.y = h.a; r.root.scale.setScalar(h.big ? 1.34 : h.kind === 'runner' ? 0.96 : 1.04); applyPose(r, foePose(h, t), sdt);
      const q = u ?? r.mat.userData.u, hot = h.st === 'wind'; q.uFlash.value = this.calm ? 0 : h.hitT > 0 ? h.hitT * 3.4 : hot ? Math.min(0.18, h.t * 0.35) : 0; q.uDis.value = h.st === 'die' ? Math.max(0, (h.t - 0.25) / 0.8) : 0; q.uEmis.value.setRGB(hot ? 4.5 : 1.9, hot ? 1.1 : 0.42, 0.06);
      if (hot && h.kind === 'caster' && r.root.visible && R() < 0.5) this.sp.add(h.x + (R() - 0.5) * 1.6, 0.8 + R() * 1.6, h.z + (R() - 0.5) * 1.6, 0, 1, 0, 0.35, 0.06, 0.02, 2.4, 0.9, 0.2, 0, 1);
    }
  }

  private drawBoss(sim: Sim, dt: number, sdt: number, t: number): void {
    const b = sim.boss, B = b && this.boss(b.kind); if (!b || !B) { this.bl.intensity = 0; this.bp = null; return; }
    const L = BOSSLOOK[b.kind], u = B.mat.userData.u, pv = this.bp ?? { x: b.x, z: b.z }, sp = sdt > 0 ? Math.hypot(b.x - pv.x, b.z - pv.z) / sdt : 0, top = { warden: 1.7, knight: 3, saint: 1.6, hound: 3 }[b.kind];
    if (b.w && this.bossWep !== b.w && B.arm) { this.bossWep = b.w; const g = this.A.arms[b.w.fam === 'flail' ? 'mace1' : partOf(b.w)]; B.arm.geometry = g; g.computeBoundingBox(); dressWeapon(B.arm.material as SculptMaterial, { ...b.w, finish: 'obsidian' }); (B.arm.material as SculptMaterial).userData.u.uGlow.value.setRGB(0.12, 0.3, 0.8); }
    this.bp = { x: b.x, z: b.z }; this.bm += ((b.st === 'stalk' || b.st === 'enter' ? Math.min(1, sp / top) : 0) - this.bm) * Math.min(1, dt * 6);
    let y = 0; if (b.kind === 'hound' && b.st === 'pounce' && b.f === 1) y = Math.sin(Math.PI * Math.min(1, (b.t - 0.5) / 0.36)) * 1.5;
    B.root.position.set(b.x, y, b.z); B.root.rotation.y = b.a; const shot = bossPose(b, sim.t, this.bm); applyPose(B, shot, sdt); if (shot[2]) B.root.rotation.y += shot[2];
    if (this.bm > 0.4 && b.kind !== 'saint') { const s = Math.sin(sim.t * (b.kind === 'warden' ? 3.1 : 7.5)); if (this.bs * s < 0) { const heavy = b.kind === 'warden'; this.bossStep = true; this.kick(heavy ? 0.16 : 0.05); this.smoke(b.x + (R() - 0.5), b.z + (R() - 0.5), heavy ? 4 : 1, 0.4, [0.1, 0.092, 0.085], 0.05, 0.9); } this.bs = s; }
    B.root.updateMatrixWorld(true);
    if (B.arm) { const top2 = b.kind === 'warden' ? 1.6 : B.arm.geometry.boundingBox?.max.y ?? 1.5, on = b.kind === 'warden' ? b.st === 'sweep' && b.t > 0.76 && b.t < 1 : (b.st === 'combo' && b.t > b.tx - 0.1 && b.t < b.tx + 0.1) || (b.st === 'guard' && b.f === 1 && b.t > 2.25 && b.t < 2.6) || (b.st === 'lunge' && b.t > 0.62); if (b.kind === 'warden') this.btrail.color(1.5, 0.42, 0.08); else this.btrail.color(0.5, 1, 2.3); this.btrail.push(V(0, top2 * 0.38, 0).applyMatrix4(B.arm.matrixWorld), V(0, top2, 0).applyMatrix4(B.arm.matrixWorld), sdt * 0.7, B.root.position, on); }
    if (B.cape) { B.cape.mesh.visible = b.st !== 'die' || b.t < 3.4; B.cape.step(Math.min(0.034, Math.max(sdt, 0.0005)), B.J.chest.matrixWorld, B.root.position, 2); }
    const rage = [0, 0.9, 1.15, 1.45][b.ph], tell = ['toll', 'snuff', 'charge', 'howl', 'beam', 'guard', 'rush'].includes(b.st) ? 1 + Math.min(1, b.t) * 1.2 : 1, k = (b.st === 'broken' ? 0.35 : rage) * tell * (0.9 + 0.1 * Math.sin(t * 3)); u.uEmis.value.setRGB(L.emis[0] * k, L.emis[1] * k, L.emis[2] * k); u.uFlash.value = b.hitT > 0 && !this.calm ? b.hitT * 1.5 : 0;
    this.bl.color.set(L.light); this.bl.position.copy(V(...L.at).applyMatrix4(B.J.chest.matrixWorld)); this.fade += ((b.hide ? 1 : 0) - this.fade) * ease(dt, 9); this.bl.intensity = (b.st === 'die' ? Math.max(0, 1 - b.t * 0.5) : 1 - this.fade) * (b.kind === 'saint' || b.kind === 'hound' ? 4 : 12) * Math.min(2, k); if (b.kind === 'saint') B.mat.color.setScalar(0.6);
    if ((b.st === 'snuff' && b.t < 1.65) || (b.st === 'howl' && b.t < 0.9)) for (const f of sim.fires) if (f.lit && R() < dt * 50) { const d = Math.hypot(b.x - f.x, b.z - f.z) || 1, v = (d / 0.7) * (0.75 + R() * 0.5); this.sp.add(f.x + (R() - 0.5) * 0.7, 1.1 + R() * 0.7, f.z + (R() - 0.5) * 0.7, ((b.x - f.x) / d) * v + (R() - 0.5) * 2.6, 0.6 + R() * 2.2, ((b.z - f.z) / d) * v + (R() - 0.5) * 2.6, 0.65, 0.07, 0.03, 2.6, 0.8, 0.12, -0.6); }
    if (b.kind === 'saint' && b.st !== 'die' && !b.hide && R() < dt * 14) this.sp.add(b.x + (R() - 0.5) * 0.9, 0.5 + R() * 2, b.z + (R() - 0.5) * 0.9, 0, -0.4, 0, 0.9, 0.05, 0.02, 1.6, 0.8, 0.25, 3, 0.5);
    if (b.st === 'die') {
      u.uDis.value = Math.max(0, (b.t - 3) / 3.2); if (b.t > 2.9 && !this.fell) { this.fell = true; const heavy = b.kind === 'warden' || b.kind === 'hound'; this.kick(heavy ? 1.2 : 0.5); this.smoke(b.x, b.z, heavy ? 26 : 12, 2.2, [0.1, 0.092, 0.085], 0.1, 3); }
      if (b.t > 3 && b.t < 6 && R() < dt * 60) this.rise(b.x, b.z + 0.6, 1, 1.6, [L.emis[0] * 1.3, L.emis[1] * 1.6, L.emis[2] * 1.5], 3); B.root.visible = b.t < 6.4;
    } else { u.uDis.value = this.fade > 0.02 ? this.fade * 1.05 : 0; this.fell = false; B.root.visible = this.fade < 0.97; }
  }
  private bossWep: Weapon | null = null;

  private drawShots(sim: Sim, dt: number, t: number): void {
    const o = this.o3, cold = sim.boss?.kind === 'knight'; let n = 0, c = 0;
    for (const s of sim.shots) {
      if (s.own === 'p') { const m = this.crescents[c]; if (!m) continue; c += 1; const g = weaponGlow(sim.w), k = 1 - s.t / s.life; m.visible = true; m.position.set(s.x, 0.95, s.z); m.rotation.y = Math.atan2(s.vx, s.vz); m.material.color.setRGB(g[0] * k, g[1] * k, g[2] * k); if (R() < dt * 60) this.sp.add(s.x + (R() - 0.5) * 1.6, 0.9, s.z + (R() - 0.5) * 1.6, 0, 0.5, 0, 0.4, 0.05, 0.01, g[0], g[1], g[2]); continue; }
      if (n >= SHOTS) continue; const born = Math.min(1, s.t * 9), y = 0.92 + Math.sin(t * 7 + s.id) * 0.05; o.rotation.set(0, 0, 0); o.position.set(s.x, y, s.z); o.scale.setScalar(0.17 * born + 0.02 * Math.sin(t * 9 + s.id)); o.updateMatrix(); this.balls.setMatrixAt(n, o.matrix); this.balls.setColorAt(n, this.col.setRGB(cold ? 1 : 2.9, cold ? 1.8 : 1.5, cold ? 3 : 0.45));
      o.position.y = 0.05; o.scale.setScalar(1.7 * born); o.updateMatrix(); this.pools.setMatrixAt(n, o.matrix); this.pools.setColorAt(n, this.col.setRGB(cold ? 0.35 : 1.3, cold ? 0.7 : 0.45, cold ? 1.6 : 0.1)); n += 1;
      if (R() < dt * 26) this.sp.add(s.x, y, s.z, (R() - 0.5) * 0.6, 0.3, (R() - 0.5) * 0.6, 0.45, 0.13, 0.02, cold ? 0.4 : 1.7, cold ? 0.8 : 0.6, cold ? 1.9 : 0.12, 0, 1);
    }
    for (; c < this.crescents.length; c += 1) this.crescents[c].visible = false;
    for (const i of [this.balls, this.pools]) { i.count = n; i.instanceMatrix.needsUpdate = true; if (i.instanceColor) i.instanceColor.needsUpdate = true; }
  }

  // floor marks, bell waves, turning rays. a mark belongs to one attack; when it lands the mark burns out over a quarter second instead of vanishing
  private drawFloor(sim: Sim, dt: number, t: number): void {
    const T0 = this.T, tint = sim.boss ? BOSSLOOK[sim.boss.kind].tint : BOSSLOOK.warden.tint;
    const put = (key: object, o: { kind: number; f: number; R: number; arc?: number; W?: number; al: number; x: number; z: number; a?: number; c?: C3 }) => { const m = this.marks.find((q) => q.own === key) ?? this.marks.find((q) => !q.own); if (!m) return; m.own = key; m.seen = T0; m.top = o.al; const u = m.material.uniforms; u.kind.value = o.kind; u.f.value = o.f; u.R.value = o.R; u.arc.value = o.arc || 1; u.W.value = o.W || 1; (u.tint.value as T.Vector3).set(...(o.c ?? tint)); m.position.set(o.x, 0, o.z); m.rotation.y = o.a ?? 0; };
    let n = 0;
    for (const z of sim.zones) {
      if (z.own !== 'boss') continue;
      if (z.hold != null) {
        const len = this.reach(sim, z.x, z.z, z.a, z.r); if (z.t < z.hold) put(z, { kind: 2, f: z.t / z.hold, R: len, W: z.w, al: Math.min(1, z.t * 5) * 0.8, x: z.x, z: z.z, a: z.a });
        else { const m = this.rays[n]; if (!m) continue; n += 1; const u = m.material.uniforms; m.visible = true; m.position.set(z.x, 1.05, z.z); m.rotation.y = z.a; m.scale.set(1, 1, len); u.t.value = t; u.L.value = len; u.al.value = Math.min(1, (z.t - z.hold) * 5, (z.life - z.t) * 4); if (R() < dt * 40) this.spark(z.x + Math.sin(z.a) * len, 0.9, z.z + Math.cos(z.a) * len, 2, null, 4); }
      } else put(z, { kind: z.k === 'circle' ? 0 : z.k === 'cone' ? 1 : 2, f: z.t / z.life, R: z.r, arc: z.arc, W: z.w, al: Math.min(1, z.t * 7), x: z.x, z: z.z, a: z.a, c: z.kn === 'stone' ? [1.3, 0.09, 0.02] : undefined });
    }
    for (; n < this.rays.length; n += 1) this.rays[n].visible = false;
    for (const h of sim.foes) if (h.st === 'wind') { if (h.kind === 'caster') put(h, { kind: 2, f: Math.min(1, h.t / 0.95), R: this.reach(sim, h.x, h.z, h.a, 7), W: 0.12, al: Math.min(1, h.t * 4) * 0.5, x: h.x, z: h.z, a: h.a, c: [1.25, 0.4, 0.05] }); else put(h, { kind: 1, f: Math.min(1, h.t / (h.big ? 0.75 : 0.55)), R: h.big ? 3 : h.kind === 'runner' ? 2.9 : 2.5, arc: 0.55, al: Math.min(1, h.t * 9) * 0.85, x: h.x, z: h.z, a: h.a, c: BOSSLOOK.warden.tint }); }
    for (const m of this.marks) { if (!m.own) { m.visible = false; continue; } const k = 1 - (T0 - (m.seen ?? 0)) / 0.26; if (k <= 0) { m.own = null; m.visible = false; continue; } m.visible = true; m.material.uniforms.t.value = t; m.material.uniforms.al.value = (m.top ?? 1) * k; }
    let i = 0; for (const w of sim.waves) { if (i >= 8) break; const m = this.rings[i++], u = m.material.uniforms; m.visible = true; m.position.set(w.x, 0, w.z); m.scale.set(w.r, 1.05, w.r); u.t.value = t; u.R.value = w.r; u.al.value = Math.min(1, (22 - w.r) / 12) * Math.min(1, w.r / 1.5); if (R() < dt * 40) { const a = R() * TAU; this.sm.add(w.x + Math.sin(a) * w.r, 0.15, w.z + Math.cos(a) * w.r, Math.sin(a) * 2, 0.6, Math.cos(a) * 2, 0.7, 0.4, 1.3, 0.1, 0.09, 0.08, 0, 1.5); } }
    for (; i < 8; i += 1) this.rings[i].visible = false;
    for (let q = 8; q < this.rings.length; q += 1) this.rings[q].visible = false;
    for (const q of this.pulses) { q.t += dt; const k = q.t / q.life, u = q.m.material.uniforms, r = 0.4 + q.r * (1 - (1 - Math.min(1, k)) ** 3); q.m.visible = k < 1; q.m.position.set(q.x, 0, q.z); q.m.scale.set(r, q.h, r); u.t.value = t; u.R.value = r; u.al.value = 0.75 * (1 - k); } this.pulses = this.pulses.filter((q) => q.t < q.life);
    this.gateGlow.material.uniforms.t.value = t * 0.6; const gk = this.gateGlow.material.uniforms.k; gk.value += ((sim.phase === 'gate' || sim.boss?.st === 'enter' ? 0.9 : 0) - gk.value) * Math.min(1, dt * 3);
  }
  /** a ray stops at the first pillar or at the wall */
  private reach(sim: Sim, x: number, z: number, a: number, r: number): number {
    const s = Math.sin(a), c = Math.cos(a); let L = Math.min(r, ((s > 0 ? ROOM.w : -ROOM.w) - x) / (s || 1e-6), ((c > 0 ? ROOM.d : -ROOM.d) - z) / (c || 1e-6));
    for (const p of sim.pillars) if (p.hp > 0) { const u = (p.x - x) * s + (p.z - z) * c, v = Math.abs((p.x - x) * c - (p.z - z) * s); if (u > 0 && v < p.r + 0.05) L = Math.min(L, u - Math.sqrt(Math.max(0, (p.r + 0.05) ** 2 - v * v))); } return Math.max(0.3, L);
  }

  private camera(sim: Sim, dt: number, t: number, port: boolean): void {
    const p = sim.p, b = sim.boss, near = b && b.st !== 'die' && p.st !== 'dead' && !b.hide, tx = near ? (port ? (p.x + b.x) / 2 : p.x * 0.68 + b.x * 0.32) : p.x * (port ? 0.97 : 0.85), tz = near ? (port ? (p.z + b.z) / 2 : p.z * 0.68 + b.z * 0.32) : p.z * 0.85;
    let zt = b ? 1.12 : 1; if (sim.phase === 'intro') zt = 0.62; if (b?.st === 'enter') zt = 0.95; if (this.won) { this.won += dt; zt = 0.86; } if (p.st === 'dead') zt = 0.72;
    if (port && b && b.st !== 'enter' && !this.won && p.st !== 'dead') zt = Math.max(1.1, Math.min(1.62, (Math.abs(p.x - b.x) + 5) / ((0.536 * this.w) / this.h) / 18.5)); (this.s.fog as T.FogExp2).density = port ? 0.013 : 0.021;
    this.zoom += (zt - this.zoom) * Math.min(1, dt * 1.6); const e = sim.phase === 'intro' ? [0, p.z + (port ? 1.6 : 1.25)] : b?.st === 'enter' ? [0, b.z + 1.2] : this.won && b ? [b.x * 0.7 + p.x * 0.3, b.z * 0.7 + p.z * 0.3] : [tx, tz], lx = port ? 8.6 : 5.4;
    this.focus.x += (Math.max(-lx, Math.min(lx, e[0])) - this.focus.x) * Math.min(1, dt * 3.4); this.focus.z += (Math.max(-5, Math.min(sim.phase === 'intro' ? 9 : 4.4, e[1])) - this.focus.z) * Math.min(1, dt * 3.4);
    this.shake = Math.max(0, this.shake - dt * 2.6); const q = this.shake ** 2 * 0.42, sx = q * (Math.sin(t * 31) + Math.sin(t * 19)) * 0.6, sy = q * (Math.sin(t * 27 + 1) + Math.sin(t * 21)) * 0.6, D = (port ? 18.5 : 14.2) * this.zoom, pi = 0.86;
    this.cam.position.set(this.focus.x + sx, Math.sin(pi) * D + 0.8 + sy, this.focus.z + Math.cos(pi) * D); this.cam.lookAt(this.focus.x + sx * 0.6, 0.8 + sy * 0.6, this.focus.z); this.cam.rotation.z += q * Math.sin(t * 23) * 0.015; this.cam.updateMatrixWorld();
  }

  /** numbers keep below the boss's bars, in css pixels */
  numTop = 0;
  drawNums(x: CanvasRenderingContext2D, dt: number, k: number): void {
    x.clearRect(0, 0, this.w * k, this.h * k); x.textAlign = 'center'; x.lineJoin = 'round'; const v = V(), base = Math.max(17, Math.min(28, this.h * 0.034)), word = this.nums.some((n) => n.big) ? base * 2 * k : 0;
    for (const n of this.nums) {
      n.t += dt; const L = n.big ? 1.2 : n.txt ? 0.9 : 0.85, u = n.t / L; if (u >= 1) { n.dead = true; continue; }
      v.set(n.x, n.y, n.z).project(this.cam); const pop = n.t < 0.09 ? 0.6 + (n.t / 0.09) * 0.9 : 1.5 - Math.min(1, (n.t - 0.09) / 0.1) * 0.5, s = base * (n.crit || n.big ? 1.7 : n.sm ? 0.7 : n.txt ? 0.86 : n.lit ? 1.15 : 0.95) * pop * k, X = ((v.x * 0.5 + 0.5) * this.w + n.vx * n.t) * k, Y = ((-v.y * 0.5 + 0.5) * this.h - (1 - (1 - u) ** 2) * 46) * k, top = this.numTop * k + s + (n.big ? 0 : word);
      x.globalAlpha = Math.min(1, (1 - u) * 2.6); x.font = `${n.txt ? 700 : 800} ${s}px "Noto Serif KR",Georgia,serif`; x.lineWidth = s * 0.17; x.strokeStyle = 'rgba(8,4,2,.85)'; x.fillStyle = n.bad ? '#ff4b34' : n.heal || n.big ? '#ffe3a0' : n.txt ? '#cfe2ff' : n.crit ? '#ffd257' : n.lit ? '#ffb45c' : '#cdd3de'; const y = Math.max(top, Y); x.strokeText(n.s, X, y); x.fillText(n.s, X, y);
    }
    x.globalAlpha = 1; this.nums = this.nums.filter((n) => !n.dead);
  }
}

let dot: T.CanvasTexture | undefined;
function spot(): T.CanvasTexture {
  if (dot) return dot; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,.62)'); g.addColorStop(0.3, 'rgba(255,255,255,.17)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); dot = new T.CanvasTexture(c); return dot;
}
/** a bar of burning light, one unit long along z */
function ray(): FxMesh {
  const flat = (r: number) => new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5).rotateZ(r), a = flat(0), b = flat(Math.PI / 2), n = a.attributes.position.count, g = new T.BufferGeometry();
  for (const k of ['position', 'uv']) { const A = a.attributes[k].array as Float32Array, B = b.attributes[k].array as Float32Array, o = new Float32Array(A.length * 2); o.set(A); o.set(B, A.length); g.setAttribute(k, new T.BufferAttribute(o, k === 'uv' ? 2 : 3)); }
  const I = [...(a.index!.array as Uint16Array)]; g.setIndex([...I, ...I.map((i) => i + n)]);
  const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, L: { value: 1 }, al: { value: 1 } }, vertexShader: 'varying vec2 u;varying float d;void main(){u=uv;d=position.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;varying float d;uniform float t,L,al;void main(){float x=abs(u.x-.5)*2.;float w=.82+.18*sin(d*L*3.-t*13.);float c=pow(max(0.,1.-x/w),2.2),k=smoothstep(.26,.0,x);gl_FragColor=vec4((vec3(1.7,.52,.08)*c+vec3(1.5,1.05,.5)*k)*al*smoothstep(0.,.04,d),1.);}' }));
  m.frustumCulled = false; m.renderOrder = 5; return m;
}
