// 노을 슈트 / Dusk Suit: everything that is drawn. three.js (WebGL2) with our own shaders (shaders.ts).
// The city is one instanced mesh of boxes, the streets and water one big plane, the sky one sphere, the cars one
// point cloud moved by the GPU. The hero is modelled from primitives here; nothing is loaded from files.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { PITCH, STREET, type City, type DistrictId, type Vec3 } from '../../../lib/games/dusk-suit/city';
import type { Goal } from '../../../lib/games/dusk-suit/stages';
import {
  BEAM_FRAG, BUILDING_FRAG, BUILDING_VERT, FLAME_FRAG, GLOW_VERT, GROUND_FRAG, GROUND_VERT, POINTS_FRAG, POINTS_VERT,
  SKY_FRAG, SKY_VERT, TRAFFIC_VERT,
} from './shaders';

export type Quality = 'low' | 'high';

interface Look {
  skyTop: number; skyLow: number; horizon: number; sun: number; sunDir: [number, number, number];
  fog: number; fogDensity: number; ambient: number; lit: number; night: number; exposure: number;
  palette: number[];
}

// Art direction per district, all one family: warm dusk light, persimmon and brass, deepening into night.
const LOOKS: Record<DistrictId, Look> = {
  river: { skyTop: 0x3b5a9a, skyLow: 0xf2a46a, horizon: 0xffc98a, sun: 0xffb070, sunDir: [-0.55, 0.12, -0.83], fog: 0xe9a985, fogDensity: 0.0011, ambient: 0x8a8aa8, lit: 0.14, night: 0.15, exposure: 1.0,
    palette: [0xc9b49a, 0xb07a5c, 0xd8c8ae, 0x8e6e5a, 0xa39a8c, 0x7c8c96] },
  glass: { skyTop: 0x2a2f6e, skyLow: 0xd9768a, horizon: 0xffa07a, sun: 0xff9a6a, sunDir: [0.6, 0.07, -0.8], fog: 0xb87a8f, fogDensity: 0.0009, ambient: 0x7a7aa8, lit: 0.24, night: 0.35, exposure: 1.0,
    palette: [0x9aa6b8, 0x6c7890, 0xc2c6cc, 0x58607a, 0x8a96a6, 0x40465c] },
  harbor: { skyTop: 0x1c2b55, skyLow: 0x6a7fb8, horizon: 0xf0a77a, sun: 0xffa36e, sunDir: [-0.7, 0.04, 0.7], fog: 0x6f7ea8, fogDensity: 0.0011, ambient: 0x6070a0, lit: 0.3, night: 0.6, exposure: 1.05,
    palette: [0x8c8f96, 0x9c7a62, 0x6e7a84, 0xb0a490, 0x5a6470, 0x7a6a5e] },
  storm: { skyTop: 0x0b1020, skyLow: 0x2a3550, horizon: 0x4a5670, sun: 0x8090b0, sunDir: [0.3, 0.35, 0.88], fog: 0x1e2638, fogDensity: 0.0016, ambient: 0x3a4460, lit: 0.34, night: 1, exposure: 1.1,
    palette: [0x5c6270, 0x4a5060, 0x707684, 0x3c4250, 0x626a7a, 0x505664] },
};

const KIND_ID = { tower: 0, roof: 1, bridge: 2, crane: 3, stack: 4, hall: 0 } as const;

const col = (hex: number) => new THREE.Color(hex);

function makeGlowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The hero: Haru's suit, built from primitives. Persimmon shell, ivory plates, brass joints, a dark visor. */
class Hero {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  readonly flames: THREE.Mesh[] = [];
  private readonly flameMats: THREE.ShaderMaterial[] = [];
  readonly passenger = new THREE.Group();

  constructor(time: { value: number }) {
    const shell = new THREE.MeshStandardMaterial({ color: 0xe0582e, metalness: 0.55, roughness: 0.35 });
    const plate = new THREE.MeshStandardMaterial({ color: 0xf0e4cf, metalness: 0.2, roughness: 0.45 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc8963a, metalness: 0.9, roughness: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a1c24, metalness: 0.6, roughness: 0.25 });
    const visor = new THREE.MeshStandardMaterial({ color: 0x0c1a24, metalness: 1, roughness: 0.08, emissive: 0x39d0ff, emissiveIntensity: 0.25 });
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
    const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 6, 12);

    // Torso, chest plate, belt and the jet pack.
    this.body.add(mesh(cap(0.25, 0.42), shell, 0, 0.05, 0));
    const chest = mesh(new THREE.BoxGeometry(0.42, 0.3, 0.12), plate, 0, 0.17, -0.18);
    chest.rotation.x = 0.12;
    this.body.add(chest);
    this.body.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 16), visor, 0, 0.17, -0.245).rotateX(Math.PI / 2));
    this.body.add(mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 24), brass, 0, -0.18, 0).rotateX(Math.PI / 2));
    this.body.add(mesh(new THREE.BoxGeometry(0.36, 0.42, 0.16), dark, 0, 0.1, 0.24));
    for (const x of [-0.11, 0.11]) this.body.add(mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 14), brass, x, -0.16, 0.27));
    // Head: helmet with a visor band and a persimmon crest.
    const head = new THREE.Group();
    head.position.set(0, 0.55, 0);
    head.add(mesh(new THREE.SphereGeometry(0.17, 20, 16), plate));
    const band = mesh(new THREE.SphereGeometry(0.172, 20, 10, Math.PI * 0.62, Math.PI * 0.76, Math.PI * 0.36, Math.PI * 0.24), visor);
    head.add(band);
    head.add(mesh(new THREE.BoxGeometry(0.04, 0.05, 0.26), shell, 0, 0.16, 0.02));
    this.body.add(head);
    // Limbs pivot at the shoulder and hip.
    const limb = (g: THREE.Group, x: number, y: number, len: number, r: number, end: THREE.Material) => {
      g.position.set(x, y, 0);
      g.add(mesh(cap(r, len), shell, 0, -len / 2 - r, 0));
      g.add(mesh(new THREE.SphereGeometry(r * 1.15, 12, 10), brass, 0, 0, 0));
      g.add(mesh(new THREE.CylinderGeometry(r * 1.25, r * 1.05, 0.12, 14), end, 0, -len - r * 1.6, 0));
      this.body.add(g);
    };
    limb(this.armL, -0.33, 0.3, 0.42, 0.075, plate);
    limb(this.armR, 0.33, 0.3, 0.42, 0.075, plate);
    limb(this.legL, -0.12, -0.25, 0.55, 0.095, dark);
    limb(this.legR, 0.12, -0.25, 0.55, 0.095, dark);
    this.root.add(this.body);

    // Jets: two palms, two boots, two on the pack.
    const flameGeo = new THREE.ConeGeometry(0.09, 1, 12, 1, true);
    flameGeo.translate(0, -0.5, 0);
    const mount = (parent: THREE.Object3D, x: number, y: number, z: number, color: number) => {
      const m = new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: FLAME_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uColor: { value: col(color) }, uPower: { value: 0 }, uTime: time } });
      const f = new THREE.Mesh(flameGeo, m);
      f.position.set(x, y, z);
      parent.add(f);
      this.flames.push(f);
      this.flameMats.push(m);
    };
    mount(this.armL, 0, -0.66, 0, 0x5fd8ff);
    mount(this.armR, 0, -0.66, 0, 0x5fd8ff);
    mount(this.legL, 0, -0.86, 0, 0xffa14a);
    mount(this.legR, 0, -0.86, 0, 0xffa14a);
    mount(this.body, -0.11, -0.28, 0.27, 0xff7a3a);
    mount(this.body, 0.11, -0.28, 0.27, 0xff7a3a);

    // The person being carried: a small figure in a teal coat, hanging from Haru's left hand.
    const coat = new THREE.MeshStandardMaterial({ color: 0x2f8f8a, roughness: 0.8 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xe8c3a0, roughness: 0.7 });
    this.passenger.add(mesh(cap(0.18, 0.4), coat, 0, -0.5, 0));
    this.passenger.add(mesh(new THREE.SphereGeometry(0.13, 14, 12), skin, 0, -0.05, 0));
    this.passenger.add(mesh(cap(0.05, 0.35), coat, -0.06, -1.05, 0));
    this.passenger.add(mesh(cap(0.05, 0.35), coat, 0.06, -1.05, 0));
    this.passenger.add(mesh(cap(0.045, 0.3), coat, 0, 0.18, 0));
    this.passenger.position.set(-0.35, -0.75, 0);
    this.passenger.visible = false;
    this.root.add(this.passenger);
    this.root.traverse((o) => { o.castShadow = false; });
  }

  /** Pose from flight state: hover (upright, palms down) blending into boost (flat, arms back). */
  pose(flight: number, lean: number, thrust: number, boosting: boolean, t: number) {
    const k = flight;
    this.body.rotation.x = -k * 1.35; // pitch forward into the flight
    this.body.rotation.z = -lean * 0.5;
    const bob = (1 - k) * Math.sin(t * 2.1) * 0.04;
    this.body.position.y = bob;
    const spread = 0.35 * (1 - k);
    this.armL.rotation.set(k * 0.15 + (1 - k) * 0.25, 0, -spread - k * 0.05);
    this.armR.rotation.set(k * 0.15 + (1 - k) * 0.25, 0, spread + k * 0.05);
    this.legL.rotation.set(k * 0.1 + Math.sin(t * 1.7) * 0.05 * (1 - k), 0, -0.05);
    this.legR.rotation.set(k * 0.05 + 0.12 * (1 - k), 0, 0.05);
    const palms = 0.35 + thrust * 0.65;
    const len = (on: number) => Math.max(0.05, on);
    this.flames.forEach((f, i) => {
      const pack = i >= 4;
      const power = pack ? (boosting ? 1 : 0.08) : palms * (boosting ? 0.6 : 1);
      this.flameMats[i].uniforms.uPower.value = power;
      f.scale.set(1, len(pack ? (boosting ? 1.6 : 0.2) : 0.35 + palms * 0.5), 1);
    });
    this.passenger.rotation.z = Math.sin(t * 2.6) * 0.15 + lean * 0.3;
    this.passenger.rotation.x = k * 1.2;
  }
}

export interface GoalView { goals: Goal[]; index: number; drone: Vec3 | null; roofTarget: boolean[] }

export class SuitScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.3, 5000);
  readonly time = { value: 0 };
  readonly quality: Quality;
  private readonly composer: EffectComposer | null;
  private readonly bloom: UnrealBloomPass | null;
  private pixelScale = 1;
  width = 1;
  height = 1;

  private readonly shared = {
    uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0.001 }, uSunDir: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color() },
    uSkyTop: { value: new THREE.Color() }, uSkyLow: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uAmbient: { value: new THREE.Color() },
    uLit: { value: 0.3 }, uNight: { value: 0 }, uFlash: { value: 0 }, uTime: this.time, uPixel: { value: 600 },
  };
  private readonly sunLight = new THREE.DirectionalLight(0xffffff, 2.2);
  private readonly hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 1.1);
  private city: THREE.InstancedMesh | null = null;
  private readonly ground: THREE.Mesh;
  private readonly groundMat: THREE.ShaderMaterial;
  private readonly sky: THREE.Mesh;
  private traffic: THREE.Points | null = null;
  private lamps: THREE.Points | null = null;
  readonly hero: Hero;
  private readonly heroLight = new THREE.PointLight(0xffa060, 0, 18, 2);
  private readonly goalGroup = new THREE.Group();
  private ringMeshes: THREE.Mesh[] = [];
  private beacons: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; marker: THREE.Mesh; figure: THREE.Object3D | null }[] = [];
  private drone: THREE.Group | null = null;
  private readonly droneLight: THREE.Mesh;
  private readonly glowTexture: THREE.Texture;
  private particles: { points: THREE.Points; pos: Float32Array; vel: Float32Array; life: Float32Array; size: Float32Array; color: Float32Array; alpha: Float32Array; next: number };
  private rain: THREE.Points | null = null;
  private flashLeft = 0;
  private nextFlash = 6;
  district: DistrictId = 'river';
  reducedMotion = false;

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high', alpha: false, powerPreference: 'high-performance' });
    const gl = this.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    // A software rasteriser cannot hold full resolution: start small instead of freezing the page.
    if (/swiftshader|llvmpipe|software|basic render/i.test(gpu) && !new URLSearchParams(window.location.search).has('suit-hq')) this.pixelScale = 0.35;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    if (quality === 'high') {
      const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.5, 0.92);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    } else {
      this.composer = null;
      this.bloom = null;
    }
    this.glowTexture = makeGlowTexture();

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, uniforms: this.shared,
    }));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);

    this.groundMat = new THREE.ShaderMaterial({
      vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG,
      uniforms: { ...this.shared, uHalf: { value: 400 }, uPitch: { value: PITCH }, uStreet: { value: STREET }, uWater: { value: new THREE.Vector4() }, uOutside: { value: 0 } },
    });
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), this.groundMat);
    this.ground.rotation.x = -Math.PI / 2;
    this.scene.add(this.ground);

    this.scene.add(this.sunLight, this.hemi, this.heroLight);
    this.hero = new Hero(this.time);
    this.hero.root.add(this.heroLight);
    this.heroLight.position.set(0, -0.6, 0);
    this.scene.add(this.hero.root);
    this.scene.add(this.goalGroup);

    this.droneLight = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.5, 0.4) }));

    // Exhaust and spark particles: one pool, recycled.
    const N = quality === 'high' ? 900 : 450;
    const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N), size = new Float32Array(N), color = new Float32Array(N * 3), alpha = new Float32Array(N);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(color, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    const points = new THREE.Points(geo, new THREE.ShaderMaterial({ vertexShader: POINTS_VERT, fragmentShader: POINTS_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPixel: this.shared.uPixel } }));
    points.frustumCulled = false;
    this.scene.add(points);
    this.particles = { points, pos, vel, life, size, color, alpha, next: 0 };
  }

  // ---- the district --------------------------------------------------------------------------------------------

  setCity(city: City) {
    this.district = city.def.id;
    const look = LOOKS[city.def.id];
    const s = this.shared;
    s.uSkyTop.value.set(look.skyTop); s.uSkyLow.value.set(look.skyLow); s.uHorizon.value.set(look.horizon);
    s.uSunColor.value.set(look.sun); s.uSunDir.value.set(...look.sunDir).normalize();
    s.uFogColor.value.set(look.fog); s.uFogDensity.value = look.fogDensity; s.uAmbient.value.set(look.ambient);
    s.uLit.value = look.lit; s.uNight.value = look.night;
    this.renderer.toneMappingExposure = look.exposure;
    this.renderer.setClearColor(look.fog, 1);
    this.sunLight.color.set(look.sun);
    this.sunLight.intensity = 2.4 * (1 - look.night * 0.75);
    this.sunLight.position.set(...look.sunDir).multiplyScalar(100);
    this.hemi.color.set(look.skyTop).lerp(col(look.skyLow), 0.5);
    this.hemi.groundColor.set(0x2a2622);
    this.hemi.intensity = 1.2;
    this.heroLight.intensity = 2 + look.night * 8;

    const gu = this.groundMat.uniforms;
    gu.uHalf.value = city.half;
    const w = city.water;
    gu.uWater.value.set(w[0]?.[0] ?? 0, w[0]?.[1] ?? 0, w[1]?.[0] ?? 0, w[1]?.[1] ?? 0);
    gu.uOutside.value = city.def.water === 'sea' ? 1 : 0;

    // Buildings: one box geometry, one instance per box.
    if (this.city) { this.scene.remove(this.city); this.city.geometry.dispose(); (this.city.material as THREE.Material).dispose(); }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const n = city.boxes.length;
    const style = new Float32Array(n);
    const kind = new Float32Array(n);
    const mat = new THREE.ShaderMaterial({
      vertexShader: BUILDING_VERT, fragmentShader: BUILDING_FRAG,
      uniforms: { ...this.shared, uPalette: { value: look.palette.map((h) => col(h)) } },
    });
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const m = new THREE.Matrix4();
    city.boxes.forEach((b, i) => {
      m.makeScale(b.hx * 2, b.y1 - b.y0, b.hz * 2);
      m.setPosition(b.x, (b.y0 + b.y1) / 2, b.z);
      mesh.setMatrixAt(i, m);
      style[i] = b.style;
      kind[i] = KIND_ID[b.kind];
    });
    geo.setAttribute('aStyle', new THREE.InstancedBufferAttribute(style, 1));
    geo.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 1));
    mesh.frustumCulled = false;
    this.city = mesh;
    this.scene.add(mesh);

    // Traffic: lights that drive along the streets (and only over bridges where the river cuts the street).
    if (this.traffic) { this.scene.remove(this.traffic); this.traffic.geometry.dispose(); }
    const lanes: number[] = [];
    const ranges: number[] = [];
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const per = this.quality === 'high' ? 9 : 5;
    const bridges = new Set([2, 5, 7]);
    city.lines.forEach((line, li) => {
      for (const axis of [0, 1]) {
        let spans: [number, number][] = [[-city.half, city.half]];
        if (axis === 1 && city.water.length) {
          const [z0, z1] = city.water[0];
          const sea = city.def.water === 'sea';
          if (sea) spans = [[Math.max(z1, -city.half), city.half]];
          else if (!bridges.has(li)) spans = [[-city.half, z0], [z1, city.half]];
        }
        if (axis === 0 && city.isWater(0, line)) continue;
        for (const [a, b] of spans) {
          for (let k = 0; k < per; k += 1) {
            const dir = rnd() < 0.5 ? 1 : -1;
            lanes.push(line, axis, dir, 7 + rnd() * 9);
            ranges.push(a, b, rnd() * (b - a));
          }
        }
      }
    });
    const tg = new THREE.BufferGeometry();
    const count = lanes.length / 4;
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    tg.setAttribute('aLane', new THREE.BufferAttribute(new Float32Array(lanes), 4));
    tg.setAttribute('aRange', new THREE.BufferAttribute(new Float32Array(ranges), 3));
    this.traffic = new THREE.Points(tg, new THREE.ShaderMaterial({ vertexShader: TRAFFIC_VERT, fragmentShader: POINTS_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: this.time, uPixel: this.shared.uPixel } }));
    this.traffic.frustumCulled = false;
    this.scene.add(this.traffic);

    // Street lamps along every kerb.
    if (this.lamps) { this.scene.remove(this.lamps); this.lamps.geometry.dispose(); }
    const lp: number[] = [], ls: number[] = [], lc: number[] = [], la: number[] = [];
    const warm = (0.6 + look.night * 1.6);
    for (const line of city.lines) {
      for (let s2 = -city.half; s2 <= city.half; s2 += 30) {
        for (const side of [-1, 1]) {
          for (const [x, z] of [[s2, line + side * (STREET / 2 + 1)], [line + side * (STREET / 2 + 1), s2]]) {
            if (city.isWater(x, z)) continue;
            lp.push(x, 6, z); ls.push(3.2); lc.push(1 * warm, 0.72 * warm, 0.42 * warm); la.push(1);
          }
        }
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lp), 3));
    lg.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(ls), 1));
    lg.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(lc), 3));
    lg.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(la), 1));
    this.lamps = new THREE.Points(lg, new THREE.ShaderMaterial({ vertexShader: POINTS_VERT, fragmentShader: POINTS_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPixel: this.shared.uPixel } }));
    this.lamps.frustumCulled = false;
    this.scene.add(this.lamps);

    // Rain on the storm night: streaks that fall around the camera.
    if (this.rain) { this.scene.remove(this.rain); this.rain.geometry.dispose(); this.rain = null; }
    if (city.def.wind > 0) {
      const R = this.quality === 'high' ? 2400 : 1000;
      const rp = new Float32Array(R * 3), rs = new Float32Array(R), rc = new Float32Array(R * 3), ra = new Float32Array(R);
      for (let i = 0; i < R; i += 1) {
        rp[i * 3] = (Math.random() - 0.5) * 120; rp[i * 3 + 1] = Math.random() * 80; rp[i * 3 + 2] = (Math.random() - 0.5) * 120;
        rs[i] = 0.5; rc.set([0.55, 0.62, 0.8], i * 3); ra[i] = 0.5;
      }
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
      rg.setAttribute('aSize', new THREE.BufferAttribute(rs, 1));
      rg.setAttribute('aColor', new THREE.BufferAttribute(rc, 3));
      rg.setAttribute('aAlpha', new THREE.BufferAttribute(ra, 1));
      this.rain = new THREE.Points(rg, new THREE.ShaderMaterial({ vertexShader: POINTS_VERT, fragmentShader: POINTS_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPixel: this.shared.uPixel } }));
      this.rain.frustumCulled = false;
      this.scene.add(this.rain);
    }
  }

  // ---- goals -------------------------------------------------------------------------------------------------

  setGoals(goals: Goal[], start: Vec3) {
    for (const child of [...this.goalGroup.children]) this.goalGroup.remove(child);
    this.ringMeshes = [];
    this.beacons = [];
    this.drone = null;
    const torus = new THREE.TorusGeometry(1, 0.06, 10, 48);
    const beamGeo = new THREE.CylinderGeometry(1.6, 1.6, 260, 20, 1, true);
    beamGeo.translate(0, 130, 0);
    let prev = start;
    goals.forEach((g) => {
      if (g.type === 'ring') {
        const m = new THREE.Mesh(torus, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.9, 0.6), transparent: true, opacity: 1 }));
        m.position.set(g.p.x, g.p.y, g.p.z);
        m.scale.setScalar(g.r);
        m.lookAt(prev.x, prev.y, prev.z);
        this.goalGroup.add(m);
        this.ringMeshes.push(m);
        prev = g.p;
      } else if (g.type === 'pickup' || g.type === 'drop') {
        const pickup = g.type === 'pickup';
        const mat = new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
          uniforms: { uColor: { value: pickup ? new THREE.Color(1.0, 0.55, 0.25) : new THREE.Color(0.3, 1.0, 0.65) }, uPower: { value: 1 }, uTime: this.time } });
        const beam = new THREE.Mesh(beamGeo, mat);
        beam.position.set(g.p.x, g.p.y - 1.2, g.p.z);
        const marker = new THREE.Mesh(new THREE.RingGeometry(g.r - 0.5, g.r, 40), new THREE.MeshBasicMaterial({ color: pickup ? new THREE.Color(2.4, 1.2, 0.4) : new THREE.Color(0.5, 2.4, 1.3), side: THREE.DoubleSide, transparent: true }));
        marker.rotation.x = -Math.PI / 2;
        marker.position.set(g.p.x, g.p.y - 1.1, g.p.z);
        let figure: THREE.Object3D | null = null;
        if (pickup) {
          figure = this.hero.passenger.clone();
          figure.visible = true;
          figure.position.set(g.p.x + 1.4, g.p.y - 1.2 + 1.35, g.p.z);
          this.goalGroup.add(figure);
        }
        this.goalGroup.add(beam, marker);
        this.beacons.push({ mesh: beam, mat, marker, figure });
      } else {
        const d = new THREE.Group();
        const shell = new THREE.MeshStandardMaterial({ color: 0x20242c, metalness: 0.7, roughness: 0.3 });
        const arm = new THREE.MeshStandardMaterial({ color: 0xd8dde6, metalness: 0.4, roughness: 0.4 });
        d.add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.35, 1.2), shell));
        for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const a = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 1.3), arm);
          a.position.set(x * 0.6, 0.1, z * 0.6);
          a.rotation.y = Math.atan2(x, z);
          const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.03, 18), new THREE.MeshBasicMaterial({ color: 0xaab4c4, transparent: true, opacity: 0.35 }));
          rotor.position.set(x * 1.0, 0.25, z * 1.0);
          d.add(a, rotor);
        }
        d.add(this.droneLight);
        this.droneLight.position.set(0, -0.25, 0);
        d.scale.setScalar(1.6);
        this.goalGroup.add(d);
        this.drone = d;
      }
    });
  }

  updateGoals(view: GoalView, dt: number) {
    const t = this.time.value;
    let ring = 0;
    let beacon = 0;
    view.goals.forEach((g, i) => {
      if (g.type === 'ring') {
        const m = this.ringMeshes[ring++];
        const mat = m.material as THREE.MeshBasicMaterial;
        m.visible = i >= view.index;
        const now = i === view.index;
        const pulse = now ? 1 + 0.08 * Math.sin(t * 6) : 1;
        m.scale.setScalar(g.r * pulse);
        mat.color.setRGB(now ? 3.2 : 0.9, now ? 2.0 : 0.75, now ? 0.6 : 0.6);
        mat.opacity = now ? 1 : i === view.index + 1 ? 0.6 : 0.25;
      } else if (g.type === 'pickup' || g.type === 'drop') {
        const b = this.beacons[beacon++];
        const now = i === view.index;
        b.mesh.visible = now;
        b.marker.visible = i >= view.index;
        b.mat.uniforms.uPower.value = now ? 0.9 : 0;
        if (b.figure) {
          b.figure.visible = i >= view.index;
          b.figure.rotation.z = Math.sin(t * 5) * 0.25; // waving
        }
      } else if (this.drone && view.drone) {
        this.drone.visible = i >= view.index;
        const prev = this.drone.position.clone();
        this.drone.position.set(view.drone.x, view.drone.y, view.drone.z);
        const dx = this.drone.position.x - prev.x, dz = this.drone.position.z - prev.z;
        if (Math.hypot(dx, dz) > 1e-3) this.drone.rotation.y = Math.atan2(dx, dz);
        this.drone.rotation.z = Math.sin(t * 3) * 0.08;
        this.droneLight.visible = Math.sin(t * 9) > 0;
      }
    });
    void dt;
  }

  // ---- effects -------------------------------------------------------------------------------------------------

  emit(at: Vec3, vel: Vec3, n: number, color: [number, number, number], size: number, life: number, spread: number) {
    const P = this.particles;
    const N = P.life.length;
    for (let k = 0; k < n; k += 1) {
      const i = P.next;
      P.next = (P.next + 1) % N;
      P.pos[i * 3] = at.x; P.pos[i * 3 + 1] = at.y; P.pos[i * 3 + 2] = at.z;
      P.vel[i * 3] = vel.x + (Math.random() - 0.5) * spread;
      P.vel[i * 3 + 1] = vel.y + (Math.random() - 0.5) * spread;
      P.vel[i * 3 + 2] = vel.z + (Math.random() - 0.5) * spread;
      P.life[i] = life * (0.6 + Math.random() * 0.4);
      P.size[i] = size;
      P.color[i * 3] = color[0]; P.color[i * 3 + 1] = color[1]; P.color[i * 3 + 2] = color[2];
    }
  }

  burst(at: Vec3, kind: 'ring' | 'spark' | 'catch' | 'heal') {
    const c: [number, number, number] = kind === 'ring' ? [3, 2, 0.6] : kind === 'spark' ? [3, 1.6, 0.6] : kind === 'catch' ? [0.6, 2.2, 3] : [0.6, 3, 1.4];
    this.emit(at, { x: 0, y: 0, z: 0 }, kind === 'spark' ? 30 : 60, c, kind === 'spark' ? 0.25 : 0.4, kind === 'spark' ? 0.5 : 0.9, kind === 'spark' ? 14 : 18);
  }

  private updateParticles(dt: number) {
    const P = this.particles;
    const N = P.life.length;
    for (let i = 0; i < N; i += 1) {
      if (P.life[i] <= 0) { P.alpha[i] = 0; continue; }
      P.life[i] -= dt;
      P.pos[i * 3] += P.vel[i * 3] * dt;
      P.pos[i * 3 + 1] += P.vel[i * 3 + 1] * dt;
      P.pos[i * 3 + 2] += P.vel[i * 3 + 2] * dt;
      P.vel[i * 3] *= 0.96; P.vel[i * 3 + 1] *= 0.96; P.vel[i * 3 + 2] *= 0.96;
      P.alpha[i] = Math.max(0, Math.min(1, P.life[i] * 2));
    }
    const g = P.points.geometry;
    (g.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
  }

  /** Jet exhaust from the hero's nozzles this frame. */
  exhaust(thrust: number, boosting: boolean, vel: Vec3) {
    const tmp = new THREE.Vector3();
    this.hero.flames.forEach((f, i) => {
      const pack = i >= 4;
      if (pack && !boosting) return;
      if (!pack && Math.random() > 0.25 + thrust * 0.6) return;
      f.getWorldPosition(tmp);
      const down = new THREE.Vector3(0, -1, 0).applyQuaternion(f.getWorldQuaternion(new THREE.Quaternion()));
      const sp = pack ? 18 : 7;
      this.emit({ x: tmp.x + down.x * 0.5, y: tmp.y + down.y * 0.5, z: tmp.z + down.z * 0.5 }, { x: vel.x * 0.6 + down.x * sp, y: vel.y * 0.6 + down.y * sp, z: vel.z * 0.6 + down.z * sp },
        1, pack ? [2.4, 1.1, 0.4] : [0.6, 1.6, 2.4], pack ? 0.5 : 0.28, pack ? 0.35 : 0.25, 1.2);
    });
  }

  // ---- frame -------------------------------------------------------------------------------------------------

  resize() {
    const canvas = this.renderer.domElement;
    const w = Math.max(2, canvas.clientWidth);
    const h = Math.max(2, canvas.clientHeight);
    this.width = w;
    this.height = h;
    const cap = this.quality === 'high' ? 2 : 1.25;
    const ratio = Math.min(window.devicePixelRatio || 1, cap) * this.pixelScale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.shared.uPixel.value = (h * ratio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  setFov(fov: number) {
    if (Math.abs(this.camera.fov - fov) < 0.05) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    this.shared.uPixel.value = (this.renderer.domElement.height) / (2 * Math.tan((fov * Math.PI) / 360));
  }

  /** Lower the drawing resolution when frames run long. */
  degrade() {
    if (this.pixelScale <= 0.4) return false;
    this.pixelScale = Math.max(0.4, this.pixelScale * 0.8);
    this.resize();
    return true;
  }

  project(p: Vec3, out: { x: number; y: number; behind: boolean }) {
    const v = new THREE.Vector3(p.x, p.y, p.z).project(this.camera);
    out.behind = v.z > 1;
    out.x = (v.x * 0.5 + 0.5) * this.width;
    out.y = (-v.y * 0.5 + 0.5) * this.height;
    if (out.behind) { out.x = this.width - out.x; out.y = this.height - out.y; }
    return out;
  }

  render(dt: number) {
    this.time.value += dt;
    this.updateParticles(dt);
    this.sky.position.copy(this.camera.position);
    if (this.rain) {
      const g = this.rain.geometry.getAttribute('position') as THREE.BufferAttribute;
      const a = g.array as Float32Array;
      const c = this.camera.position;
      for (let i = 0; i < a.length; i += 3) {
        a[i + 1] -= 40 * dt;
        a[i] += 6 * dt;
        if (a[i + 1] < c.y - 40) { a[i + 1] = c.y + 40; a[i] = c.x + (Math.random() - 0.5) * 120; a[i + 2] = c.z + (Math.random() - 0.5) * 120; }
      }
      g.needsUpdate = true;
      // Lightning: a flash every so often, then a short afterglow.
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) { this.flashLeft = 0.35; this.nextFlash = 7 + Math.random() * 9; }
      this.flashLeft = Math.max(0, this.flashLeft - dt);
      this.shared.uFlash.value = this.reducedMotion ? 0 : this.flashLeft > 0 ? (Math.sin(this.flashLeft * 60) > 0 ? 1 : 0.3) * this.flashLeft * 2.5 : 0;
    } else this.shared.uFlash.value = 0;
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  precompile() { return this.renderer.compileAsync(this.scene, this.camera); }

  dispose() {
    this.renderer.dispose();
    this.composer?.dispose();
    this.glowTexture.dispose();
  }
}
