// Gravity Atlas: everything that is drawn. three.js (WebGL2) with our own shaders; see shaders.ts.
// Simulation coordinates (x, y) lie on the orbital plane and map to world (x, 0, -y).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BODY_STRIDE, type GravitySim } from '../../../lib/games/gravity-atlas/sim';
import { isSoftwareRenderer } from '../../../lib/games/gravity-atlas/backend';
import { OrbitalCameraRig } from '../../../lib/games/gravity-atlas/camera';
import { FrameBudgetGovernor, type FrameBudgetMetrics } from '../../../lib/games/gravity-atlas/frame-governor';
import { createParticlePass, packParticleOccluders, packParticleUniforms, UNIFORM_FLOATS, type ParticlePass } from '../../../lib/games/engine/webgpu-particles';
import type { BodyKind } from '../../../lib/games/gravity-atlas/systems';
import {
  ATMO_FRAG, BODY_VERT, CORONA_FRAG, CORONA_VERT, DUST_FRAG, DUST_VERT, HOLE_FRAG, PLANET_FRAG, PLUME_FRAG, RIBBON_FRAG,
  RIBBON_VERT, RING_FRAG, RING_VERT, SKYBOX_FRAG, SKY_FRAG, SKY_VERT, STAR_FRAG,
} from './shaders';

export type Quality = 'low' | 'high';

export interface VisualBody {
  id: number;
  kind: BodyKind;
  radius: number;
  seed: number;
  rings?: { inner: number; outer: number };
  discOuter?: number;
}

export interface Zone {
  x: number;
  y: number;
  radius: number;
  color: number;
  opacity: number;
  dash?: number;
  width?: number;
}

const KIND_INDEX: Record<BodyKind, number> = { terra: 0, moon: 1, gas: 2, ice: 3, lava: 4, desert: 5, star: -1, blackhole: -2 };
const ATMO_COLOR: Partial<Record<BodyKind, number>> = { terra: 0x4d8dff, gas: 0xffc38a, ice: 0x9fd8ff, lava: 0xff5a1a, desert: 0xffb070 };
const SKY_TINTS: [number, number, number][] = [
  [0x16307a, 0x0f6f7a, 0x8a2f6a],
  [0x1b3f9a, 0x0c7f86, 0x9a3a7a],
  [0x8a4a12, 0x8a2540, 0x4a2a9a],
  [0x0e6a66, 0x8a6a1a, 0x2a2f9a],
  [0x7a1420, 0x4a1a8a, 0x123a8a],
];

export function starColor(seed: number): THREE.Color {
  const warm = new THREE.Color(1.0, 0.5, 0.18);
  const mid = new THREE.Color(1.0, 0.86, 0.62);
  const cool = new THREE.Color(0.6, 0.76, 1.0);
  return seed < 0.5 ? warm.lerp(mid, seed * 2) : mid.lerp(cool, (seed - 0.5) * 2);
}

class Ribbon {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  /** Width as a share of the camera distance. */
  widthFactor: number;
  private readonly pos: Float32Array;
  private readonly side: Float32Array;
  private readonly along: Float32Array;
  private readonly geometry = new THREE.BufferGeometry();

  constructor(readonly capacity: number, color: number, widthFactor: number, lift = 0) {
    this.widthFactor = widthFactor;
    this.pos = new Float32Array(capacity * 6);
    this.side = new Float32Array(capacity * 4);
    this.along = new Float32Array(capacity * 2);
    const edge = new Float32Array(capacity * 2);
    const index = new Uint32Array((capacity - 1) * 6);
    for (let i = 0; i < capacity; i += 1) {
      edge[i * 2] = 1;
      edge[i * 2 + 1] = -1;
      this.pos[i * 6 + 1] = lift;
      this.pos[i * 6 + 4] = lift;
    }
    for (let i = 0; i < capacity - 1; i += 1) index.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geometry.setAttribute('aSide', new THREE.BufferAttribute(this.side, 2));
    this.geometry.setAttribute('aEdge', new THREE.BufferAttribute(edge, 1));
    this.geometry.setAttribute('aAlong', new THREE.BufferAttribute(this.along, 1));
    this.geometry.setIndex(new THREE.BufferAttribute(index, 1));
    this.geometry.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      vertexShader: RIBBON_VERT,
      fragmentShader: RIBBON_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color(color) }, uOpacity: { value: 1 }, uWidth: { value: 1 }, uDash: { value: 0 }, uFlow: { value: 0 },
        uFadeHead: { value: 0 }, uFadeTail: { value: 0 }, uLength: { value: 1 },
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  /** `points` holds simulation x,y pairs starting at `offset`. */
  set(points: ArrayLike<number>, count: number, closed = false, offset = 0) {
    const n = Math.min(count, this.capacity);
    let length = 0;
    for (let i = 0; i < n; i += 1) {
      const x = points[offset + i * 2];
      const y = points[offset + i * 2 + 1];
      const a = i > 0 ? i - 1 : closed ? n - 2 : 0;
      const b = i < n - 1 ? i + 1 : closed ? 1 : n - 1;
      let tx = points[offset + b * 2] - points[offset + a * 2];
      let ty = points[offset + b * 2 + 1] - points[offset + a * 2 + 1];
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      if (i > 0) length += Math.hypot(x - points[offset + i * 2 - 2], y - points[offset + i * 2 - 1]);
      const o = i * 6;
      this.pos[o] = x;
      this.pos[o + 2] = -y;
      this.pos[o + 3] = x;
      this.pos[o + 5] = -y;
      // Perpendicular on the plane, already in world x/z.
      this.side.set([-ty, -tx, -ty, -tx], i * 4);
      this.along[i * 2] = length;
      this.along[i * 2 + 1] = length;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aSide.needsUpdate = true;
    this.geometry.attributes.aAlong.needsUpdate = true;
    this.geometry.setDrawRange(0, Math.max(0, (n - 1) * 6));
    this.material.uniforms.uLength.value = length;
  }

  circle(radius: number, segments = 96) {
    const n = Math.min(segments + 1, this.capacity);
    const pts = new Float32Array(n * 2);
    for (let i = 0; i < n; i += 1) {
      const a = (i / (n - 1)) * Math.PI * 2;
      pts[i * 2] = Math.cos(a) * radius;
      pts[i * 2 + 1] = Math.sin(a) * radius;
    }
    this.set(pts, n, true);
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}

interface BodyVisual {
  id: number;
  kind: BodyKind;
  radius: number;
  group: THREE.Group;
  surface: THREE.Mesh;
  spin: number;
  corona?: THREE.Mesh;
  hole?: THREE.ShaderMaterial;
  ring?: THREE.ShaderMaterial;
  light?: THREE.Color;
}

interface Burst { ring: Ribbon; glow: THREE.Sprite; age: number; life: number; size: number }

export class AtlasScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60000);
  private readonly scene = new THREE.Scene();
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly quality: Quality;
  private readonly skyTarget: THREE.WebGLCubeRenderTarget;
  private readonly skyBakeMaterial: THREE.ShaderMaterial;
  private readonly skybox: THREE.Mesh;
  private readonly lights = {
    uLightPos: { value: [new THREE.Vector4(1, 0.4, 0.6, 0), new THREE.Vector4(0, 1, 0, 0)] },
    uLightCol: { value: [new THREE.Vector3(1.7, 1.6, 1.5), new THREE.Vector3(0, 0, 0)] },
  };
  private readonly time = { value: 0 };
  private readonly skySeed = { value: 1 };
  private readonly bodies = new Map<number, BodyVisual>();
  private readonly sphere: THREE.SphereGeometry;
  private readonly quad = new THREE.PlaneGeometry(1, 1);
  private dust: THREE.Points | null = null;
  private dustAttribute: THREE.InterleavedBuffer | null = null;
  private particlePass: ParticlePass | null = null;
  private dustSim: GravitySim | null = null;
  private dustCount = 0;
  private readonly viewProjMat = new THREE.Matrix4();
  private readonly particleUniforms = new Float32Array(UNIFORM_FLOATS);
  private readonly ship = new THREE.Group();
  private readonly shipMarker: THREE.Sprite;
  private readonly plume: THREE.ShaderMaterial;
  private readonly sun = new THREE.DirectionalLight(0xffffff, 2.2);
  private readonly path = new Ribbon(4100, 0x6fe9ff, 0.0045, 0.03);
  private readonly aim = new Ribbon(4, 0xffd27a, 0.012, 0.06);
  private readonly aimHead: THREE.Sprite;
  private readonly trail = new Ribbon(420, 0xff9a52, 0.0035, 0.02);
  private readonly trailPoints = new Float32Array(420 * 2);
  private trailCount = 0;
  private trailClock = 0;
  private readonly zones: Ribbon[] = [];
  private readonly zoneRadius: number[] = [];
  private readonly bursts: Burst[] = [];
  private readonly glowTexture: THREE.Texture;
  private readonly frameGovernor: FrameBudgetGovernor;
  private width = 1;
  private height = 1;

  // Camera rig: orbits a focus point on the plane. The pure rig owns current/goal
  // interpolation; this scene only feeds it input and reads the pose back.
  private readonly rig: OrbitalCameraRig;
  private readonly lookAt = new THREE.Vector3();
  /** Slow drift of the camera around the focus (title screen, result screen). */
  get drift() { return this.rig.pose.drift; }
  set drift(value: number) { this.rig.setDrift(value); }
  /** Raises the point the camera looks at (in units of camera distance), so the subject sits low in the frame. */
  get lift() { return this.rig.pose.lift; }
  set lift(value: number) { this.rig.setLift(value); }
  get reducedMotion() { return this.rig.reducedMotion; }
  set reducedMotion(value: boolean) { this.rig.setReducedMotion(value); }

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.quality = quality;
    this.rig = new OrbitalCameraRig(
      { focus: { x: 0, y: 0 }, distance: 60, azimuth: 0.6, polar: 0.95, lift: 0, drift: 0 },
      { minDistance: 4, maxDistance: 2000, focusRate: 7, angleRate: 5 },
    );
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    // A software rasteriser (no GPU acceleration) cannot hold full resolution: start small instead of freezing the page on frame one.
    const gl = this.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    this.frameGovernor = new FrameBudgetGovernor({ initialScale: isSoftwareRenderer(gpu) ? 0.3 : 1 });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(0x000004, 1);
    this.sphere = new THREE.SphereGeometry(1, quality === 'high' ? 96 : 56, quality === 'high' ? 64 : 36);

    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality === 'high' ? 4 : 0 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.34, 0.4, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    // The sky is computed once per system into a cube map, then only sampled.
    this.skyTarget = new THREE.WebGLCubeRenderTarget(quality === 'high' ? 1024 : 512, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.skyBakeMaterial = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide,
      uniforms: { uTintA: { value: new THREE.Color() }, uTintB: { value: new THREE.Color() }, uTintC: { value: new THREE.Color() }, uSeed: { value: 1 } },
    });
    this.skybox = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKYBOX_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { uSky: { value: this.skyTarget.texture }, uSeed: this.skySeed },
    }));
    this.skybox.frustumCulled = false;
    this.skybox.renderOrder = -10;
    this.scene.add(this.skybox);

    this.glowTexture = makeGlowTexture();
    this.scene.add(new THREE.AmbientLight(0x8fa4d8, 0.5), this.sun);

    // The ship: a small probe, modelled from primitives.
    const hull = new THREE.MeshStandardMaterial({ color: 0xdfe6f2, metalness: 0.75, roughness: 0.32 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a3140, metalness: 0.6, roughness: 0.5 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xe0a93a, metalness: 0.9, roughness: 0.3 });
    const panel = new THREE.MeshStandardMaterial({ color: 0x14306e, metalness: 0.5, roughness: 0.25, emissive: 0x0a2a66, emissiveIntensity: 0.6 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.62, 18), hull);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 18), gold);
    nose.position.y = 0.48;
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.26, 18, 1, true), dark);
    bell.position.y = -0.4;
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 8, 0, Math.PI * 2, 0, 1.1), hull);
    dish.position.set(0, 0.1, 0.2);
    dish.rotation.x = Math.PI / 2;
    const model = new THREE.Group();
    model.add(body, nose, bell, dish);
    for (const sideSign of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.03), dark);
      arm.position.set(sideSign * 0.3, 0, 0);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.02, 0.3), panel);
      wing.position.set(sideSign * 0.78, 0, 0);
      model.add(arm, wing);
    }
    this.plume = new THREE.ShaderMaterial({
      vertexShader: BODY_VERT, fragmentShader: PLUME_FRAG, uniforms: { uPower: { value: 0 }, uTime: this.time },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.5, 16, 1, true), this.plume);
    flame.rotation.x = Math.PI;
    flame.position.y = -1.25;
    model.add(flame);
    // The model's nose is +Y; lay it along +X on the plane so a heading angle turns it.
    model.rotation.z = -Math.PI / 2;
    this.ship.add(model);
    this.ship.visible = false;
    this.scene.add(this.ship);
    this.shipMarker = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeRingTexture(), color: 0x9ff3ff, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, blending: THREE.AdditiveBlending }));
    this.shipMarker.scale.setScalar(0.055);
    this.shipMarker.renderOrder = 20;
    this.shipMarker.visible = false;
    this.scene.add(this.shipMarker);

    this.path.material.uniforms.uDash.value = 0;
    this.path.material.uniforms.uFadeTail.value = 0.75;
    this.trail.material.uniforms.uFadeHead.value = 1;
    this.aimHead = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTexture, color: 0xffd27a, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, blending: THREE.AdditiveBlending }));
    this.aimHead.scale.setScalar(0.05);
    this.aimHead.renderOrder = 21;
    this.aimHead.visible = false;
    this.aim.mesh.visible = false;
    this.aim.mesh.renderOrder = 19;
    this.aim.material.depthTest = false;
    this.scene.add(this.path.mesh, this.trail.mesh, this.aim.mesh, this.aimHead);
  }

  // ---- world -------------------------------------------------------------------------------------------------

  setSky(seed: number) {
    const tints = SKY_TINTS[seed % SKY_TINTS.length];
    const u = this.skyBakeMaterial.uniforms;
    (u.uTintA.value as THREE.Color).set(tints[0]);
    (u.uTintB.value as THREE.Color).set(tints[1]);
    (u.uTintC.value as THREE.Color).set(tints[2]);
    u.uSeed.value = seed * 1.37 + 0.5;
    this.skySeed.value = seed * 1.37 + 0.5;
    const bake = new THREE.Scene();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), this.skyBakeMaterial);
    bake.add(shell);
    const cube = new THREE.CubeCamera(0.1, 100, this.skyTarget);
    const tone = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.NoToneMapping;
    cube.update(this.renderer, bake);
    this.renderer.toneMapping = tone;
    shell.geometry.dispose();
  }

  clearBodies() {
    for (const v of this.bodies.values()) this.removeVisual(v);
    this.bodies.clear();
    for (const b of this.bursts.splice(0)) { this.scene.remove(b.ring.mesh, b.glow); b.ring.dispose(); b.glow.material.dispose(); }
    this.trailCount = 0;
    this.trail.set(this.trailPoints, 0);
  }

  private removeVisual(v: BodyVisual) {
    this.scene.remove(v.group);
    v.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry !== this.sphere && m.geometry !== this.quad) m.geometry.dispose();
      if (m.isMesh) (m.material as THREE.Material).dispose();
    });
  }

  addBody(body: VisualBody) {
    const group = new THREE.Group();
    let surface: THREE.Mesh;
    const visual: BodyVisual = { id: body.id, kind: body.kind, radius: body.radius, group, surface: null as unknown as THREE.Mesh, spin: 0.05 + (Math.abs(Math.sin(body.seed * 91.7)) * 0.12) };
    if (body.kind === 'blackhole') {
      const extent = Math.max(body.radius * 7, (body.discOuter ?? body.radius * 6) * 1.12);
      const material = new THREE.ShaderMaterial({
        vertexShader: BODY_VERT, fragmentShader: HOLE_FRAG, defines: { STEPS: this.quality === 'high' ? 110 : 64 },
        uniforms: {
          uCentre: { value: new THREE.Vector3() }, uRs: { value: body.radius / 2.6 }, uExtent: { value: extent }, uDiscIn: { value: body.radius * 1.22 },
          uDiscOut: { value: body.discOuter ?? body.radius * 6 }, uTime: this.time, uSky: { value: this.skyTarget.texture }, uSeed: this.skySeed,
        },
        transparent: true, depthWrite: false, side: THREE.BackSide,
      });
      surface = new THREE.Mesh(this.sphere, material);
      surface.scale.setScalar(extent);
      surface.renderOrder = 2;
      visual.hole = material;
      visual.light = new THREE.Color(1.0, 0.5, 0.2).multiplyScalar(0.55);
      visual.spin = 0;
    } else if (body.kind === 'star') {
      const color = starColor(body.seed);
      surface = new THREE.Mesh(this.sphere, new THREE.ShaderMaterial({ vertexShader: BODY_VERT, fragmentShader: STAR_FRAG, uniforms: { uTime: this.time, uColor: { value: color } } }));
      surface.scale.setScalar(body.radius);
      const corona = new THREE.Mesh(this.quad, new THREE.ShaderMaterial({
        vertexShader: CORONA_VERT, fragmentShader: CORONA_FRAG,
        uniforms: { uColor: { value: color.clone().multiplyScalar(1.15) }, uTime: this.time, uSize: { value: body.radius * 4.2 }, uInner: { value: 1 / 4.2 } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      corona.frustumCulled = false;
      corona.renderOrder = 1;
      group.add(corona);
      visual.corona = corona;
      visual.light = color.clone().multiplyScalar(1.05);
    } else {
      const material = new THREE.ShaderMaterial({
        vertexShader: BODY_VERT, fragmentShader: PLANET_FRAG,
        uniforms: { ...this.lights, uKind: { value: KIND_INDEX[body.kind] }, uSeed: { value: body.seed }, uTime: this.time, uDetail: { value: 1 } },
      });
      surface = new THREE.Mesh(this.sphere, material);
      surface.scale.setScalar(body.radius);
      surface.rotation.z = 0.18 + (body.seed % 1) * 0.25;
      const air = ATMO_COLOR[body.kind];
      if (air !== undefined) {
        const shell = new THREE.Mesh(this.sphere, new THREE.ShaderMaterial({
          vertexShader: BODY_VERT, fragmentShader: ATMO_FRAG, uniforms: { ...this.lights, uColor: { value: new THREE.Color(air) } },
          side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        }));
        shell.scale.setScalar(body.radius * (body.kind === 'gas' ? 1.07 : 1.1));
        group.add(shell);
      }
      if (body.rings) {
        const ring = new THREE.ShaderMaterial({
          vertexShader: RING_VERT, fragmentShader: RING_FRAG,
          uniforms: { ...this.lights, uInner: { value: body.rings.inner }, uOuter: { value: body.rings.outer }, uPlanet: { value: body.radius }, uCentre: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color(0xd8c3a0) }, uSeed: { value: body.seed } },
          transparent: true, depthWrite: false, side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(new THREE.RingGeometry(body.rings.inner, body.rings.outer, 160, 1), ring);
        mesh.rotation.x = -Math.PI / 2;
        mesh.renderOrder = 4;
        group.add(mesh);
        visual.ring = ring;
      }
    }
    group.add(surface);
    visual.surface = surface;
    this.scene.add(group);
    this.bodies.set(body.id, visual);
  }

  /** Move every body to where the core has it; bodies the core no longer has (merged) go out with a flash. */
  syncBodies(sim: GravitySim, dt: number): number[] {
    const b = sim.bodies;
    const n = sim.bodyCount;
    const seen = new Set<number>();
    let light = 0;
    const pos = this.lights.uLightPos.value;
    const col = this.lights.uLightCol.value;
    for (let i = 0; i < n; i += 1) {
      const o = i * BODY_STRIDE;
      const v = this.bodies.get(b[o + 6]);
      if (!v) continue;
      seen.add(v.id);
      v.group.position.set(b[o], 0, -b[o + 1]);
      if (Math.abs(b[o + 5] - v.radius) > 1e-6 && v.kind !== 'blackhole') {
        v.radius = b[o + 5];
        v.surface.scale.setScalar(v.radius);
      }
      v.surface.rotation.y += v.spin * dt;
      if (v.hole) (v.hole.uniforms.uCentre.value as THREE.Vector3).copy(v.group.position);
      if (v.ring) (v.ring.uniforms.uCentre.value as THREE.Vector3).copy(v.group.position);
      if (v.light && light < 2 && (v.kind === 'star' || light === 1 || !this.hasStar())) {
        pos[light].set(v.group.position.x, v.kind === 'blackhole' ? 1.5 : 0, v.group.position.z, 1);
        col[light].set(v.light.r, v.light.g, v.light.b);
        light += 1;
      }
    }
    if (light === 0) {
      // No sun in the frame: a far star off to one side lights the scene.
      pos[0].set(0.8, 0.42, 0.55, 0);
      col[0].set(1.3, 1.24, 1.16);
      light = 1;
    }
    for (let i = light; i < 2; i += 1) col[i].set(0, 0, 0);
    if (pos[0].w > 0.5) this.sun.position.set(pos[0].x - this.ship.position.x, 6, pos[0].z - this.ship.position.z).normalize();
    else this.sun.position.set(pos[0].x, pos[0].y, pos[0].z);
    const gone: number[] = [];
    for (const [id, v] of this.bodies) {
      if (seen.has(id)) continue;
      gone.push(id);
      this.burst(v.group.position.x, -v.group.position.z, v.radius * 9, 0xffc27a);
      this.removeVisual(v);
      this.bodies.delete(id);
    }
    return gone;
  }

  private hasStar(): boolean {
    for (const v of this.bodies.values()) if (v.kind === 'star') return true;
    return false;
  }

  bodyWorld(id: number): THREE.Vector3 | null {
    return this.bodies.get(id)?.group.position ?? null;
  }

  async attachParticleOverlay(canvas: HTMLCanvasElement, maxParticles: number): Promise<void> {
    const pass = await createParticlePass(canvas, maxParticles);
    if (!pass) return;
    this.particlePass?.dispose();
    this.particlePass = pass;
    this.resize();
    if (this.dustSim && this.dustCount > 0) this.setDust(this.dustSim, this.dustCount);
  }

  get particleBackend(): 'webgpu' | 'webgl2' | 'three' {
    return this.particlePass ? this.particlePass.backend : 'three';
  }

  setDust(sim: GravitySim | null, count: number, cold = 0xff7a3a, hot = 0xbfd8ff, speedRef = 20, thickness = 0.25) {
    this.dustSim = sim;
    this.dustCount = sim && count > 0 ? count : 0;
    if (this.dust) {
      this.scene.remove(this.dust);
      this.dust.geometry.dispose();
      (this.dust.material as THREE.Material).dispose();
      this.dust = null;
      this.dustAttribute = null;
    }
    if (!sim || count <= 0 || this.particlePass) return;
    const geometry = new THREE.BufferGeometry();
    this.dustAttribute = new THREE.InterleavedBuffer(sim.particles.subarray(0, count * 4), 4);
    this.dustAttribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aState', new THREE.InterleavedBufferAttribute(this.dustAttribute, 4, 0));
    // three wants a position attribute to count vertices; the shader ignores it.
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const material = new THREE.ShaderMaterial({
      vertexShader: DUST_VERT, fragmentShader: DUST_FRAG,
      uniforms: { uSize: { value: 0.22 }, uPixel: { value: 600 }, uThickness: { value: thickness }, uColdCol: { value: new THREE.Color(cold) }, uHotCol: { value: new THREE.Color(hot) }, uSpeedRef: { value: speedRef } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.dust = new THREE.Points(geometry, material);
    this.dust.frustumCulled = false;
    this.dust.renderOrder = 1;
    this.scene.add(this.dust);
  }

  setDustLook(size: number, speedRef: number) {
    if (!this.dust) return;
    const u = (this.dust.material as THREE.ShaderMaterial).uniforms;
    u.uSize.value = size;
    u.uSpeedRef.value = speedRef;
  }

  // ---- ship and guides ----------------------------------------------------------------------------------------

  setShip(visible: boolean) {
    this.ship.visible = visible;
    this.shipMarker.visible = visible;
    if (!visible) { this.trailCount = 0; this.trail.set(this.trailPoints, 0); }
  }

  updateShip(x: number, y: number, heading: number, thrust: number, dt: number, moving: boolean) {
    this.ship.position.set(x, 0, -y);
    this.ship.rotation.y = heading;
    this.shipMarker.position.copy(this.ship.position);
    this.plume.uniforms.uPower.value += (thrust - this.plume.uniforms.uPower.value) * Math.min(1, dt * 10);
    if (!moving) return;
    this.trailClock += dt;
    if (this.trailClock < 0.03) return;
    this.trailClock = 0;
    const cap = this.trailPoints.length / 2;
    if (this.trailCount >= cap) { this.trailPoints.copyWithin(0, 2); this.trailCount = cap - 1; }
    this.trailPoints[this.trailCount * 2] = x;
    this.trailPoints[this.trailCount * 2 + 1] = y;
    this.trailCount += 1;
    this.trail.set(this.trailPoints, this.trailCount);
  }

  setPath(points: ArrayLike<number> | null, count: number, color = 0x6fe9ff, opacity = 1, dash = 0) {
    if (!points || count < 2) { this.path.mesh.visible = false; return; }
    this.path.mesh.visible = true;
    this.path.set(points, count);
    (this.path.material.uniforms.uColor.value as THREE.Color).set(color);
    this.path.material.uniforms.uOpacity.value = opacity;
    this.path.material.uniforms.uDash.value = dash;
  }

  setAim(x0: number, y0: number, x1: number, y1: number, visible: boolean) {
    this.aim.mesh.visible = visible;
    this.aimHead.visible = visible;
    if (!visible) return;
    this.aim.set([x0, y0, (x0 + x1) / 2, (y0 + y1) / 2, x1, y1], 3);
    this.aimHead.position.set(x1, 0.1, -y1);
  }

  setZones(zones: readonly Zone[]) {
    while (this.zones.length < zones.length) {
      const ribbon = new Ribbon(130, 0xffffff, 0.003, 0.04);
      this.zones.push(ribbon);
      this.zoneRadius.push(-1);
      this.scene.add(ribbon.mesh);
    }
    this.zones.forEach((ribbon, i) => {
      const z = zones[i];
      ribbon.mesh.visible = Boolean(z);
      if (!z) return;
      if (this.zoneRadius[i] !== z.radius) { ribbon.circle(z.radius, 128); this.zoneRadius[i] = z.radius; }
      ribbon.mesh.position.set(z.x, 0, -z.y);
      ribbon.widthFactor = z.width ?? 0.003;
      (ribbon.material.uniforms.uColor.value as THREE.Color).set(z.color);
      ribbon.material.uniforms.uOpacity.value = z.opacity;
      ribbon.material.uniforms.uDash.value = z.dash ?? 0;
    });
  }

  burst(x: number, y: number, size: number, color: number) {
    const ring = new Ribbon(66, color, 0.006, 0.05);
    ring.circle(1, 64);
    ring.mesh.position.set(x, 0, -y);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTexture, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.set(x, 0, -y);
    this.scene.add(ring.mesh, glow);
    this.bursts.push({ ring, glow, age: 0, life: this.reducedMotion ? 0.5 : 1.1, size });
  }

  // ---- camera -------------------------------------------------------------------------------------------------

  frame(x: number, y: number, distance: number, instant = false) { this.rig.frame(x, y, distance, instant); }

  follow(x: number, y: number) { this.rig.follow(x, y); }

  view(azimuth: number, polar: number, instant = false) { this.rig.view(azimuth, polar, instant); }

  orbit(dAzimuth: number, dPolar: number) { this.rig.orbit(dAzimuth, dPolar); }

  zoom(factor: number) { this.rig.zoom(factor); }

  get distanceTarget() { return this.rig.distanceTarget; }
  get distance() { return this.rig.pose.distance; }
  get minDistance() { return this.rig.minDistance; }
  set minDistance(value: number) { this.rig.setMinDistance(value); }
  get maxDistance() { return this.rig.maxDistance; }
  set maxDistance(value: number) { this.rig.setMaxDistance(value); }

  /** Client point -> simulation coordinates on the orbital plane. */
  toPlane(clientX: number, clientY: number, out: { x: number; y: number }): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector3(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1, 0.5).unproject(this.camera);
    const dir = ndc.sub(this.camera.position).normalize();
    if (Math.abs(dir.y) < 1e-5) return false;
    const t = -this.camera.position.y / dir.y;
    if (t <= 0) return false;
    out.x = this.camera.position.x + dir.x * t;
    out.y = -(this.camera.position.z + dir.z * t);
    return true;
  }

  /** Simulation coordinates -> pixels inside the canvas box. Returns false when behind the camera. */
  toScreen(x: number, y: number, out: { x: number; y: number }): boolean {
    const v = new THREE.Vector3(x, 0, -y).project(this.camera);
    out.x = (v.x * 0.5 + 0.5) * this.width;
    out.y = (-v.y * 0.5 + 0.5) * this.height;
    return v.z < 1 && v.z > -1;
  }

  // ---- frame --------------------------------------------------------------------------------------------------

  resize() {
    const canvas = this.renderer.domElement;
    const w = Math.max(2, canvas.clientWidth);
    const h = Math.max(2, canvas.clientHeight);
    this.width = w;
    this.height = h;
    const cap = this.quality === 'high' ? 2 : 1.5;
    const ratio = Math.min(window.devicePixelRatio || 1, cap) * this.frameGovernor.scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    // Portrait phones: widen the view so a system still fits across the narrow side.
    this.camera.fov = w < h ? 58 : 42;
    this.camera.updateProjectionMatrix();
    if (this.particlePass) this.particlePass.resize(w * ratio, h * ratio);
    if (this.dust) (this.dust.material as THREE.ShaderMaterial).uniforms.uPixel.value = (h * ratio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  render(dt: number, flow: number) {
    this.time.value += dt;
    this.rig.update(dt);
    const pose = this.rig.pose;
    const cameraPose = this.rig.cameraPose();
    this.camera.position.copy(cameraPose.position);
    this.lookAt.copy(cameraPose.lookAt);
    this.camera.lookAt(this.lookAt);
    this.skybox.position.copy(this.camera.position);
    this.skybox.scale.setScalar(1000);

    for (const r of [this.path, this.trail, this.aim, ...this.zones]) r.material.uniforms.uWidth.value = pose.distance * r.widthFactor;
    this.path.material.uniforms.uFlow.value = flow;
    for (const z of this.zones) z.material.uniforms.uFlow.value = flow * 0.25;
    // The ship is far smaller than a world; keep it readable when the camera pulls back.
    this.ship.scale.setScalar(Math.max(1, pose.distance * 0.022));
    this.shipMarker.material.opacity = THREE.MathUtils.clamp((pose.distance - 30) / 60, 0, 0.9);
    if (this.dustAttribute) this.dustAttribute.needsUpdate = true;

    for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
      const b = this.bursts[i];
      b.age += dt;
      const k = b.age / b.life;
      if (k >= 1) {
        this.scene.remove(b.ring.mesh, b.glow);
        b.ring.dispose();
        b.glow.material.dispose();
        this.bursts.splice(i, 1);
        continue;
      }
      const grow = 1 - Math.pow(1 - k, 3);
      b.ring.mesh.scale.setScalar(Math.max(0.01, b.size * grow));
      b.ring.material.uniforms.uWidth.value = (pose.distance * 0.008) / Math.max(0.01, b.size * grow);
      b.ring.material.uniforms.uOpacity.value = (1 - k) * 1.5;
      b.glow.scale.setScalar(b.size * (0.6 + grow));
      b.glow.material.opacity = Math.pow(1 - k, 2) * 1.4;
    }

    this.composer.render(dt);

    if (this.particlePass) {
      const cap = this.quality === 'high' ? 2 : 1.5;
      const ratio = Math.min(window.devicePixelRatio || 1, cap) * this.frameGovernor.scale;
      this.camera.updateMatrixWorld();
      this.viewProjMat.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
      const count = this.dustSim && this.dustCount > 0 ? this.particlePass.upload(this.dustSim.particles, this.dustCount) : 0;
      const pointSize = Math.max(2, Math.min(8, (220 / Math.max(12, pose.distance)) * ratio));
      packParticleUniforms(this.viewProjMat.elements, this.width * ratio, this.height * ratio, pointSize, this.time.value, this.particleUniforms);
      if (this.dustSim) {
        packParticleOccluders(this.camera.position, this.dustSim.bodies, this.dustSim.bodyCount, BODY_STRIDE, this.particleUniforms);
      } else {
        this.particleUniforms[23] = 0;
      }
      this.particlePass.render(this.particleUniforms, count);
    }

    // Hold the frame rate: shed pixels when frames run long, give them back when there is room.
    if (this.frameGovernor.recordFrame(dt)) this.resize();
  }

  precompile() { return this.renderer.compileAsync(this.scene, this.camera); }

  /** Lock the render scale (screenshots, tests). */
  lockScale(scale: number) { this.frameGovernor.lock(scale); this.resize(); }

  get frameMetrics(): FrameBudgetMetrics { return this.frameGovernor.metrics(); }

  dispose() {
    this.clearBodies();
    this.setDust(null, 0);
    this.particlePass?.dispose();
    this.particlePass = null;
    for (const r of [this.path, this.trail, this.aim, ...this.zones]) r.dispose();
    this.skyTarget.dispose();
    this.skyBakeMaterial.dispose();
    this.sphere.dispose();
    this.quad.dispose();
    this.glowTexture.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}

function makeGlowTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  return new THREE.CanvasTexture(canvas);
}

function makeRingTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) {
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(size / 2, size / 2, size / 2 - 8, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      g.beginPath();
      g.moveTo(size / 2 + Math.cos(a) * (size / 2 - 8), size / 2 + Math.sin(a) * (size / 2 - 8));
      g.lineTo(size / 2 + Math.cos(a) * (size / 2 - 26), size / 2 + Math.sin(a) * (size / 2 - 26));
      g.stroke();
    }
  }
  return new THREE.CanvasTexture(canvas);
}
