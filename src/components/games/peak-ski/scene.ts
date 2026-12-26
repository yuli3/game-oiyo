// Peak Ski scene (2026-12-01). Everything drawn in the run: the real mountain with baked relief
// shadows, a close-up snow patch that follows the skier, forest, boulders, gates, jumps, the skier,
// spray, ski tracks and the chase camera. Plain three.js, driven by engine.ts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Heightfield, Slope, bakeLightMap, decodePng, hash2, heightsFromPng, kickerAt, plantForest, treeIndex, type Kicker, type Tree, type Vec3 } from '../../../lib/games/peak-ski/terrain';
import { FINISH_HALF_WIDTH, kickersFor, mapById, type Course, type CourseId } from '../../../lib/games/peak-ski/course';
import { speedOf, type SkiInput, type Skier } from '../../../lib/games/peak-ski/physics';
import { createSkier } from './skier';
import * as GLSL from './shaders';

export type Quality = 'high' | 'low';

interface Mood {
  sunAz: number; sunEl: number; sun: number; skyTop: number; skyHor: number; skyAmb: number; groundAmb: number;
  fogDen: number; fogBase: number; cloud: number; glacier: number; snowline: number; treeline: number;
  rockA: number; rockB: number; exposure: number;
}

// Light and weather per course: a crisp morning on the glacier, alpenglow on the north face, a low gold
// afternoon over the Korean ridges.
const MOODS: Record<CourseId, Mood> = {
  'vallee-blanche': { sunAz: 138, sunEl: 33, sun: 0xfff1dc, skyTop: 0x1b56b0, skyHor: 0xb9d6f0, skyAmb: 0x6f9be6, groundAmb: 0x7c8598, fogDen: 0.000024, fogBase: 2600, cloud: 0.4, glacier: 1, snowline: 1450, treeline: 2050, rockA: 0x3f3632, rockB: 0x8a6b57, exposure: 0.92 },
  'north-face': { sunAz: 68, sunEl: 20, sun: 0xffc994, skyTop: 0x27489a, skyHor: 0xf0c4ac, skyAmb: 0x6c84dc, groundAmb: 0x8a7f96, fogDen: 0.00003, fogBase: 2400, cloud: 0.55, glacier: 1, snowline: 1450, treeline: 2050, rockA: 0x3a3034, rockB: 0x86624f, exposure: 0.98 },
  rainbow: { sunAz: 242, sunEl: 22, sun: 0xffd9a8, skyTop: 0x2f6cc0, skyHor: 0xf1dcc4, skyAmb: 0x7aa0e2, groundAmb: 0x8d8a92, fogDen: 0.00007, fogBase: 800, cloud: 0.5, glacier: 0, snowline: -2000, treeline: 9000, rockA: 0x3c3a3c, rockB: 0x77706a, exposure: 0.95 },
};

const PAL = {
  snow: 0xeef4ff, conifer: 0x1d3a2a, trunk: 0x3a2a20, boulder: 0x5c5350, gateRed: 0xe5322d, gateBlue: 0x1f6fe0, pole: 0xf2f2f2,
  beamRed: 0xff7a3d, beamBlue: 0x4fd0ff, kickerLine: 0x1f6fe0, finish: 0x1b1f2a, post: 0xd9dde4,
} as const;

export interface View {
  mode: 'orbit' | 'chase' | 'finish';
  /** 0 = pure orbit, 1 = pure chase: the count-down swings the camera in behind the skier. */
  blend: number;
  time: number;
  dt: number;
  skier: Skier;
  input: SkiInput;
  nextGate: number;
  /** Extra camera shake in metres, already decaying. */
  shake: number;
  /** True while the run is live: spray and tracks are laid only then. */
  live: boolean;
}

export interface PeakScene {
  ground: Slope;
  hf: Heightfield;
  treeAt: (x: number, z: number) => Tree | null;
  kickers: Kicker[];
  resize(width: number, height: number, dpr: number): void;
  render(view: View): void;
  burst(kind: 'land' | 'crash'): void;
  resetTrail(): void;
  dispose(): void;
}

const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function loadHeights(url: string, n: number, size: number): Promise<Heightfield> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`terrain ${res.status}`);
  const png = await decodePng(await res.arrayBuffer());
  if (png.width !== n) throw new Error('terrain size');
  return new Heightfield(n, size, heightsFromPng(png));
}

function lightTexture(data: Uint8Array, n: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function gridGeometry(hf: Heightfield, stride: number): THREE.BufferGeometry {
  const m = Math.floor((hf.n - 1) / stride) + 1, half = hf.size / 2, step = hf.cell * stride;
  const pos = new Float32Array(m * m * 3);
  for (let r = 0; r < m; r++) for (let c = 0; c < m; c++) {
    const i = (r * m + c) * 3;
    pos[i] = c * step - half; pos[i + 1] = hf.cellAt(r * stride, c * stride); pos[i + 2] = r * step - half;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(gridIndex(m), 1));
  return geo;
}

/** Two triangles per quad, split along the (c, r+1)-(c+1, r) diagonal: Heightfield.meshHeightAt assumes this. */
function gridIndex(m: number): Uint32Array {
  const idx = new Uint32Array((m - 1) * (m - 1) * 6);
  let k = 0;
  for (let r = 0; r < m - 1; r++) for (let c = 0; c < m - 1; c++) {
    const a = r * m + c, b = a + m, d = a + 1, e = b + 1;
    idx[k++] = a; idx[k++] = b; idx[k++] = d; idx[k++] = b; idx[k++] = e; idx[k++] = d;
  }
  return idx;
}

function sunVector(az: number, el: number): Vec3 {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
}

function bannerTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = fg;
  for (let i = 0; i < 64; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) { g.fillRect(i * 16, j * 16, 16, 16); g.fillRect(i * 16, 96 + j * 16, 16, 16); }
  g.font = '900 56px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const x of [200, 512, 824]) g.fillText(text, x, 66);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

export async function createPeakScene(canvas: HTMLCanvasElement, course: Course, quality: Quality, onProgress: (share: number) => void): Promise<PeakScene> {
  const map = mapById(course.map), mood = MOODS[course.id], high = quality === 'high';
  onProgress(0.05);
  const [hf, far] = await Promise.all([
    loadHeights(`/games/peak-ski/${map.id}.png`, map.n, map.size),
    loadHeights(`/games/peak-ski/${map.id}-far.png`, map.farN, map.far),
  ]);
  onProgress(0.2);
  const sun = sunVector(mood.sunAz, mood.sunEl);

  // Relief light: normals, mountain shadows and openness, baked once per course.
  const fine = high ? hf.upsample(2) : hf;
  await nextFrame();
  const light = new Uint8Array(fine.n * fine.n * 4), steps = Math.ceil(3400 / fine.cell);
  for (let r = 0; r < fine.n; r += 48) {
    bakeLightMap(fine, sun, steps, light, r, Math.min(fine.n, r + 48));
    onProgress(0.2 + 0.6 * (r / fine.n));
    await nextFrame();
  }
  const farLight = bakeLightMap(far, sun, 48);
  const sampleSun = (x: number, z: number) => {
    const c = Math.max(0, Math.min(fine.n - 1, Math.round((x / fine.size + 0.5) * (fine.n - 1)))), r = Math.max(0, Math.min(fine.n - 1, Math.round((z / fine.size + 0.5) * (fine.n - 1))));
    return light[(r * fine.n + c) * 4 + 2] / 255;
  };

  const kickers = kickersFor(course, hf);
  const ground = new Slope(hf, kickers);

  // --- renderer ---------------------------------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = mood.exposure;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.6, 90000);
  const cSun = new THREE.Color(mood.sun), cSkyAmb = new THREE.Color(mood.skyAmb).multiplyScalar(0.62), cGroundAmb = new THREE.Color(mood.groundAmb).multiplyScalar(0.3);
  const SUN_POWER = 1.3;
  const atmosphere = {
    uSun: { value: new THREE.Vector3(...sun) }, uSunCol: { value: cSun }, uSkyTop: { value: new THREE.Color(mood.skyTop) }, uSkyHor: { value: new THREE.Color(mood.skyHor) },
    uFogDen: { value: mood.fogDen }, uFogBase: { value: mood.fogBase },
  };
  const lit = { uSkyAmb: { value: cSkyAmb }, uGroundAmb: { value: cGroundAmb }, uSunPower: { value: SUN_POWER } };
  const uTime = { value: 0 }, uPx = { value: 600 };
  // Snow in shade, for shadows and tracks painted on top of it.
  const shadeCol = new THREE.Color(PAL.snow).multiply(cSkyAmb).multiplyScalar(0.9);
  const sunSnow = new THREE.Color(PAL.snow).multiply(new THREE.Color().copy(cSun).multiplyScalar(SUN_POWER * 0.8).add(cSkyAmb));
  const uShade = { value: shadeCol };

  scene.add(new THREE.HemisphereLight(new THREE.Color(mood.skyAmb), new THREE.Color(PAL.snow), 1.5));
  const sunLight = new THREE.DirectionalLight(cSun, 3.2);
  scene.add(sunLight, sunLight.target);
  // Snow throws light back up: without it the skier's underside goes black.
  const bounce = new THREE.DirectionalLight(new THREE.Color(PAL.snow), 0.7);
  bounce.position.set(-sun[0], -0.8, -sun[2]);
  scene.add(bounce);

  // --- mountain ---------------------------------------------------------------------------------
  const stride = high ? 1 : 2;
  const terrainUniforms = (tex: THREE.Texture, size: number) => ({
    ...atmosphere, ...lit, uLight: { value: tex }, uSize: { value: size }, uHole: { value: new THREE.Vector3(0, 0, 0) }, uGeoNormal: { value: 0 },
    uSnowline: { value: mood.snowline }, uTreeline: { value: mood.treeline }, uGlacier: { value: mood.glacier },
    uRockA: { value: new THREE.Color(mood.rockA) }, uRockB: { value: new THREE.Color(mood.rockB) }, uDetail: { value: 1 },
  });
  const lightTex = lightTexture(light, fine.n), farTex = lightTexture(farLight, far.n);
  const terrainMat = new THREE.ShaderMaterial({ vertexShader: GLSL.TERRAIN_VERT, fragmentShader: GLSL.TERRAIN_FRAG, uniforms: terrainUniforms(lightTex, hf.size) });
  const base = new THREE.Mesh(gridGeometry(hf, stride), terrainMat);
  base.frustumCulled = false;
  const farMat = new THREE.ShaderMaterial({ vertexShader: GLSL.TERRAIN_VERT, fragmentShader: GLSL.TERRAIN_FRAG, uniforms: terrainUniforms(farTex, far.size) });
  farMat.uniforms.uHole.value.set(0, 0, hf.size / 2 - far.cell);
  farMat.uniforms.uDetail.value = 0;
  const farMesh = new THREE.Mesh(gridGeometry(far, 1), farMat);
  farMesh.frustumCulled = false;
  farMesh.position.y = -12; // sits just under the detailed map where the two overlap
  scene.add(base, farMesh);

  // Close-up patch: 3 m cells on the smooth surface the skier actually rides, stitched to the base mesh at its rim.
  const P = high ? 145 : 97, SP = 3, patchHalf = ((P - 1) / 2) * SP;
  const patchPos = new Float32Array(P * P * 3);
  const patchGeo = new THREE.BufferGeometry();
  patchGeo.setAttribute('position', new THREE.BufferAttribute(patchPos, 3));
  patchGeo.setIndex(new THREE.BufferAttribute(gridIndex(P), 1));
  const patchMat = new THREE.ShaderMaterial({ vertexShader: GLSL.TERRAIN_VERT, fragmentShader: GLSL.TERRAIN_FRAG, uniforms: terrainUniforms(lightTex, hf.size) });
  const patch = new THREE.Mesh(patchGeo, patchMat);
  patch.frustumCulled = false;
  scene.add(patch);
  let patchX = Infinity, patchZ = Infinity;
  function movePatch(x: number, z: number) {
    const cx = Math.round(x / (SP * 8)) * SP * 8, cz = Math.round(z / (SP * 8)) * SP * 8;
    if (cx === patchX && cz === patchZ) return;
    patchX = cx; patchZ = cz;
    const mid = (P - 1) / 2;
    for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) {
      const px = cx + (i - mid) * SP, pz = cz + (j - mid) * SP;
      const e = (Math.min(i, j, P - 1 - i, P - 1 - j) / (P - 1)) * 2;
      const t = Math.max(0, Math.min(1, (e - 0.06) / 0.14)), w = t * t * (3 - 2 * t);
      const low = hf.meshHeightAt(px, pz, stride);
      const k = (j * P + i) * 3;
      patchPos[k] = px; patchPos[k + 1] = w > 0 ? low + (hf.heightAt(px, pz) - low) * w : low; patchPos[k + 2] = pz;
    }
    patchGeo.attributes.position.needsUpdate = true;
    terrainMat.uniforms.uHole.value.set(cx, cz, patchHalf * 0.96);
  }

  // --- sky --------------------------------------------------------------------------------------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
    vertexShader: GLSL.SKY_VERT, fragmentShader: GLSL.SKY_FRAG, side: THREE.BackSide, depthWrite: false,
    uniforms: { ...atmosphere, uCloud: { value: mood.cloud }, uTime },
  }));
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);

  // --- forest and boulders ----------------------------------------------------------------------
  const runout: [number, number][] = [...course.line, [course.finish[0] + Math.cos(course.finish[2]) * 160, course.finish[1] + Math.sin(course.finish[2]) * 160]];
  const clear = (course.clearWidth ?? course.gateWidth) / 2 + 27;
  const trees = plantForest(hf, runout, { treeline: mood.treeline, density: 0.5, spacing: 11, clear, reach: 230, max: high ? 5200 : 2200 });
  const rocks = mood.glacier ? plantForest(hf, runout, { treeline: 9000, above: mood.treeline - 120, density: 0.5, patches: 0.07, spacing: 22, clear: clear + 10, reach: 300, max: high ? 260 : 140 }).map((t) => ({ ...t, s: t.s * (1.2 + 3.2 * hash2(Math.round(t.x * 7), Math.round(t.z * 5)) ** 2) })) : [];
  const treeIdx = treeIndex(trees), rockIdx = treeIndex(rocks, 24);
  const treeAt = (x: number, z: number) => treeIdx(x, z) ?? rockIdx(x, z, 1.0);

  const propUniforms = (baseCol: number, snowCap: number, sway: number) => ({ ...atmosphere, ...lit, uLight: { value: lightTex }, uSize: { value: hf.size }, uTime, uSway: { value: sway }, uBase: { value: new THREE.Color(baseCol) }, uTrunk: { value: new THREE.Color(PAL.trunk) }, uSnowCap: { value: snowCap } });
  const part = (g: THREE.BufferGeometry, v: number) => { g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  if (trees.length) {
    const tiers = [[2.6, 2.7, 1.0], [2.25, 2.6, 2.2], [1.85, 2.5, 3.4], [1.45, 2.4, 4.6], [1.05, 2.2, 5.8], [0.62, 2.1, 7.0]].map(([r, h, y], i) => part(new THREE.ConeGeometry(r, h, 9, 1, false).rotateY(i * 1.3).translate(Math.sin(i * 2.1) * 0.08, y + h / 2, Math.cos(i * 1.7) * 0.08), 1));
    const treeGeo = mergeGeometries([part(new THREE.CylinderGeometry(0.2, 0.28, 2.2, 6).translate(0, 1.0, 0), 0), ...tiers])!;
    const mesh = new THREE.InstancedMesh(treeGeo, new THREE.ShaderMaterial({ vertexShader: GLSL.PROP_VERT, fragmentShader: GLSL.PROP_FRAG, uniforms: propUniforms(PAL.conifer, 0.92, 1) }), trees.length);
    // Shadows: one strip per tree, draped over the snow along the sun so they follow every roll of the slope.
    const shadows = Math.min(trees.length, high ? 2600 : 900), SEG = 6;
    const sp = new Float32Array(shadows * (SEG + 1) * 6), su = new Float32Array(shadows * (SEG + 1) * 4), si = new Uint32Array(shadows * SEG * 6);
    const flat = Math.hypot(sun[0], sun[2]), sdx = -sun[0] / flat, sdz = -sun[2] / flat, reach = flat / sun[1];
    trees.forEach((t, i) => {
      const yaw = hash2(Math.round(t.x * 3), Math.round(t.z * 3)) * Math.PI * 2, wide = t.s * (0.85 + hash2(Math.round(t.z), Math.round(t.x)) * 0.35);
      m4.compose(v1.set(t.x, t.y - 0.35, t.z), q.setFromAxisAngle(Y, yaw), v2.set(wide, t.s, wide));
      mesh.setMatrixAt(i, m4);
      if (i >= shadows) return;
      const len = Math.min(30, 8.6 * t.s * reach), half = 2.7 * wide;
      for (let k = 0; k <= SEG; k++) for (const side of [-1, 1]) {
        const o = (i * (SEG + 1) + k) * 2 + (side > 0 ? 1 : 0), f = k / SEG;
        const x = t.x + sdx * len * f - sdz * side * half, z = t.z + sdz * len * f + sdx * side * half;
        sp[o * 3] = x; sp[o * 3 + 1] = hf.heightAt(x, z) + 0.22; sp[o * 3 + 2] = z;
        su[o * 2] = side > 0 ? 1 : 0; su[o * 2 + 1] = f;
      }
      for (let k = 0; k < SEG; k++) { const a0 = (i * (SEG + 1) + k) * 2, o = (i * SEG + k) * 6; si[o] = a0; si[o + 1] = a0 + 2; si[o + 2] = a0 + 1; si[o + 3] = a0 + 2; si[o + 4] = a0 + 3; si[o + 5] = a0 + 1; }
    });
    const shadowGeo = new THREE.BufferGeometry();
    shadowGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    shadowGeo.setAttribute('uv', new THREE.BufferAttribute(su, 2));
    shadowGeo.setIndex(new THREE.BufferAttribute(si, 1));
    const shadowMesh = new THREE.Mesh(shadowGeo, new THREE.ShaderMaterial({
      vertexShader: GLSL.SHADOW_VERT, fragmentShader: GLSL.SHADOW_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      uniforms: { ...atmosphere, uLight: { value: lightTex }, uSize: { value: hf.size }, uShade, uShape: { value: 0 }, uAlpha: { value: 0.8 } },
    }));
    mesh.frustumCulled = false; shadowMesh.frustumCulled = false; shadowMesh.renderOrder = 2;
    scene.add(mesh, shadowMesh);
  }
  if (rocks.length) {
    const rockGeo = new THREE.IcosahedronGeometry(1, 1);
    const rp = rockGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const k = 0.72 + hash2(Math.round(rp.getX(i) * 50), Math.round(rp.getY(i) * 50 + rp.getZ(i) * 91)) * 0.55;
      rp.setXYZ(i, rp.getX(i) * k, rp.getY(i) * k * 0.8, rp.getZ(i) * k);
    }
    rockGeo.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(part(rockGeo, 1), new THREE.ShaderMaterial({ vertexShader: GLSL.PROP_VERT, fragmentShader: GLSL.PROP_FRAG, uniforms: propUniforms(mood.rockB, 0.85, 0) }), rocks.length);
    rocks.forEach((t, i) => {
      const s = t.s * 1.1;
      m4.compose(v1.set(t.x, t.y - s * 0.15, t.z), q.setFromAxisAngle(Y, hash2(Math.round(t.x), Math.round(t.z)) * 6.28), v2.set(s * 1.2, s, s));
      mesh.setMatrixAt(i, m4);
    });
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  // --- jumps ------------------------------------------------------------------------------------
  const kickerMat = new THREE.ShaderMaterial({ vertexShader: GLSL.TERRAIN_VERT, fragmentShader: GLSL.TERRAIN_FRAG, uniforms: terrainUniforms(lightTex, hf.size), side: THREE.DoubleSide });
  kickerMat.uniforms.uGeoNormal.value = 1;
  const lineMat = new THREE.MeshBasicMaterial({ color: PAL.kickerLine });
  for (const k of kickers) {
    const NU = 16, NW = 13, dx = Math.cos(k.dir), dz = Math.sin(k.dir), pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= NU; j++) for (let i = 0; i < NW; i++) {
      // The last row drops down the lip face to the snow.
      const u = j === NU ? 0.02 : -(k.len + 1) + ((k.len + 1) * j) / (NU - 1), w = (i / (NW - 1) - 0.5) * (k.width + 1);
      const x = k.x + dx * u - dz * w, z = k.z + dz * u + dx * w;
      pos.push(x, hf.heightAt(x, z) + (j === NU ? -0.3 : kickerAt(k, x, z)[0] + 0.05), z);
    }
    for (let j = 0; j < NU; j++) for (let i = 0; i < NW - 1; i++) { const a = j * NW + i, b = a + NW; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    scene.add(new THREE.Mesh(geo, kickerMat));
    // A painted line across the lip so the jump reads from a distance.
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, k.width - 3.4), lineMat);
    stripe.position.set(k.x - dx * 0.6, ground.heightAt(k.x - dx * 0.6, k.z - dz * 0.6) + 0.07, k.z - dz * 0.6);
    stripe.rotation.y = -k.dir; stripe.rotation.z = Math.atan(kickerAt(k, k.x - dx * 0.6, k.z - dz * 0.6)[1] - hf.gradient(k.x, k.z)[0] * dx - hf.gradient(k.x, k.z)[1] * dz);
    scene.add(stripe);
  }

  // --- gates ------------------------------------------------------------------------------------
  const flagGeo = (color: number) => {
    const g = mergeGeometries([
      new THREE.CylinderGeometry(0.05, 0.05, 3.4, 6).translate(-0.7, 1.7, 0), new THREE.CylinderGeometry(0.05, 0.05, 3.4, 6).translate(0.7, 1.7, 0),
      new THREE.BoxGeometry(1.4, 1.05, 0.04).translate(0, 2.8, 0),
    ])!;
    return new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.55, emissive: color, emissiveIntensity: 0.35, side: THREE.DoubleSide }), course.gates.length + 2);
  };
  const red = flagGeo(PAL.gateRed), blue = flagGeo(PAL.gateBlue);
  let nr = 0, nb = 0;
  course.gates.forEach((g, i) => {
    const nx = -Math.sin(g[2]), nz = Math.cos(g[2]);
    for (const side of [-1, 1]) {
      const x = g[0] + nx * side * (course.gateWidth / 2 + 0.7), z = g[1] + nz * side * (course.gateWidth / 2 + 0.7);
      m4.compose(v1.set(x, ground.heightAt(x, z) - 0.1, z), q.setFromAxisAngle(Y, -(g[2] + Math.PI / 2)), v2.set(1, 1, 1));
      if (i % 2) blue.setMatrixAt(nb++, m4); else red.setMatrixAt(nr++, m4);
    }
  });
  red.count = nr; blue.count = nb; red.frustumCulled = false; blue.frustumCulled = false;
  scene.add(red, blue);

  // Light on the gate to aim for (and a fainter one on the gate after it).
  const beamGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const makeMarker = (alpha: number) => {
    const group = new THREE.Group();
    const material = new THREE.ShaderMaterial({ vertexShader: GLSL.BEAM_VERT, fragmentShader: GLSL.BEAM_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTint: { value: new THREE.Color() }, uAlpha: { value: alpha }, uTime } });
    const curtain = new THREE.Mesh(beamGeo, material); curtain.scale.set(course.gateWidth, 5, 1);
    group.add(curtain);
    for (const side of [-1, 1]) for (const turn of [0, Math.PI / 2]) {
      const beam = new THREE.Mesh(beamGeo, material);
      beam.scale.set(0.9, 70, 1); beam.position.x = side * (course.gateWidth / 2 + 0.5); beam.rotation.y = turn;
      group.add(beam);
    }
    group.visible = false; group.renderOrder = 5;
    scene.add(group);
    return { group, material };
  };
  const markers = [makeMarker(0.75), makeMarker(0.3)];
  let markedGate = -2;
  function markGates(next: number) {
    if (next === markedGate) return;
    markedGate = next;
    markers.forEach((mk, k) => {
      const g = course.gates[next + k];
      mk.group.visible = !!g;
      if (!g) return;
      mk.group.position.set(g[0], ground.heightAt(g[0], g[1]), g[1]);
      mk.group.rotation.y = -(g[2] + Math.PI / 2);
      (mk.material.uniforms.uTint.value as THREE.Color).set((next + k) % 2 ? PAL.beamBlue : PAL.beamRed);
    });
  }

  // Start and finish.
  const arch = (x: number, z: number, dir: number, text: string, width: number, height: number) => {
    const group = new THREE.Group();
    const post = new THREE.MeshStandardMaterial({ color: PAL.post, roughness: 0.5 });
    for (const side of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, height + 1, 8), post); p.position.set(side * width / 2, (height + 1) / 2 - 0.5, 0); group.add(p); }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(width, height * 0.3, 0.12), new THREE.MeshStandardMaterial({ map: bannerTexture(text, '#1b1f2a', '#ffffff'), roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.08 }));
    banner.position.y = height * 0.85;
    group.add(banner);
    group.position.set(x, ground.heightAt(x, z), z); group.rotation.y = -(dir + Math.PI / 2);
    scene.add(group);
    return group;
  };
  arch(course.finish[0], course.finish[1], course.finish[2], 'FINISH', 44, 8);
  arch(course.start[0] + Math.cos(course.start[2]) * 7, course.start[1] + Math.sin(course.start[2]) * 7, course.start[2], 'START', 7, 3.6);
  // The finish line itself, painted wide across the snow.
  {
    const [fx, fz, fd] = course.finish, nx = -Math.sin(fd), nz = Math.cos(fd), pos: number[] = [], idx: number[] = [], S = 40;
    for (let i = 0; i <= S; i++) for (const o of [-1.2, 1.2]) {
      const w = (i / S - 0.5) * 2 * FINISH_HALF_WIDTH, x = fx + nx * w + Math.cos(fd) * o, z = fz + nz * w + Math.sin(fd) * o;
      pos.push(x, ground.heightAt(x, z) + 0.12, z);
    }
    for (let i = 0; i < S; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: PAL.gateRed, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  }

  // --- skier, shadow, spray, tracks, dust -------------------------------------------------------
  const figure = createSkier();
  scene.add(figure.root);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    vertexShader: GLSL.SHADOW_VERT, fragmentShader: GLSL.SHADOW_FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { ...atmosphere, uLight: { value: lightTex }, uSize: { value: hf.size }, uShade, uShape: { value: 1 }, uAlpha: { value: 0.9 } },
  }));
  blob.renderOrder = 3;
  scene.add(blob);

  const SPRAY = high ? 900 : 360;
  const sprayPos = new Float32Array(SPRAY * 3), sprayLife = new Float32Array(SPRAY * 2).fill(1), sprayVel = new Float32Array(SPRAY * 3), sprayAge = new Float32Array(SPRAY), sprayMax = new Float32Array(SPRAY).fill(1);
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
  sprayGeo.setAttribute('aLife', new THREE.BufferAttribute(sprayLife, 2));
  const sprayTint = new THREE.Color();
  const spray = new THREE.Points(sprayGeo, new THREE.ShaderMaterial({ vertexShader: GLSL.SPRAY_VERT, fragmentShader: GLSL.SPRAY_FRAG, transparent: true, depthWrite: false, uniforms: { uPx, uTint: { value: sprayTint } } }));
  spray.frustumCulled = false; spray.renderOrder = 6;
  scene.add(spray);
  let sprayNext = 0, sprayDebt = 0;
  function puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number) {
    const i = sprayNext; sprayNext = (sprayNext + 1) % SPRAY;
    sprayPos[i * 3] = x; sprayPos[i * 3 + 1] = y; sprayPos[i * 3 + 2] = z;
    sprayVel[i * 3] = vx; sprayVel[i * 3 + 1] = vy; sprayVel[i * 3 + 2] = vz;
    sprayAge[i] = 0; sprayMax[i] = life; sprayLife[i * 2] = 0; sprayLife[i * 2 + 1] = size;
  }

  const DUST = high ? 500 : 220, dustBox = new THREE.Vector3(70, 34, 70);
  const dustPos = new Float32Array(DUST * 3), dustSeed = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) { dustPos[i * 3] = Math.random() * 70; dustPos[i * 3 + 1] = Math.random() * 34; dustPos[i * 3 + 2] = Math.random() * 70; dustSeed[i] = Math.random(); }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeed, 1));
  const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({ vertexShader: GLSL.DUST_VERT, fragmentShader: GLSL.DUST_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime, uPx, uBox: { value: dustBox }, uTint: { value: cSun } } }));
  dust.frustumCulled = false; dust.renderOrder = 7;
  scene.add(dust);

  // Ski tracks: two ribbons, four vertices per sample, shifted down the buffer as they age out.
  const TRAIL = high ? 700 : 320;
  const trailPos = new Float32Array(TRAIL * 12), trailFade = new Float32Array(TRAIL * 4), trailIdx = new Uint16Array((TRAIL - 1) * 12);
  for (let i = 0, k = 0; i < TRAIL - 1; i++) for (const o of [0, 2]) { const a = i * 4 + o, b = a + 4; trailIdx[k++] = a; trailIdx[k++] = b; trailIdx[k++] = a + 1; trailIdx[k++] = b; trailIdx[k++] = b + 1; trailIdx[k++] = a + 1; }
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('aFade', new THREE.BufferAttribute(trailFade, 1));
  trailGeo.setIndex(new THREE.BufferAttribute(trailIdx, 1));
  trailGeo.setDrawRange(0, 0);
  const trail = new THREE.Mesh(trailGeo, new THREE.ShaderMaterial({ vertexShader: GLSL.TRACK_VERT, fragmentShader: GLSL.TRACK_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { ...atmosphere, uShade } }));
  trail.frustumCulled = false; trail.renderOrder = 1;
  scene.add(trail);
  let trailCount = 0, trailX = Infinity, trailZ = Infinity;
  function layTrack(s: Skier, fx: number, fz: number, onSnow: boolean) {
    if ((s.x - trailX) ** 2 + (s.z - trailZ) ** 2 < 0.8 && trailCount) return;
    trailX = s.x; trailZ = s.z;
    if (trailCount === TRAIL) {
      const drop = 80;
      trailPos.copyWithin(0, drop * 12); trailFade.copyWithin(0, drop * 4);
      trailCount -= drop;
    }
    // Each ski sits beside the body along the heading; its groove is as wide as the ski seen along the motion.
    const rx = -fz, rz = fx, k = trailCount * 12, v0 = Math.hypot(s.vx, s.vz) || 1, mx = -s.vz / v0, mz = s.vx / v0;
    let v = 0;
    for (const side of [-1, 1]) for (const edge of [-1, 1]) {
      const x = s.x + rx * side * 0.16 + mx * edge * 0.05, z = s.z + rz * side * 0.16 + mz * edge * 0.05;
      trailPos[k + v * 3] = x; trailPos[k + v * 3 + 1] = hf.heightAt(x, z) + 0.07; trailPos[k + v * 3 + 2] = z;
      trailFade[trailCount * 4 + v] = onSnow ? 1 : 0;
      v++;
    }
    trailCount++;
    trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.aFade.needsUpdate = true;
    trailGeo.setDrawRange(0, Math.max(0, trailCount - 1) * 12);
  }

  // --- camera -----------------------------------------------------------------------------------
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3(), orbitPos = new THREE.Vector3(), orbitLook = new THREE.Vector3();
  let camYaw = course.start[2], camReady = false, fov = 62, aspect = 16 / 9, upX = 0, upY = 1, upZ = 0, crouch = 0.3, airPose = 0, pxHeight = 600;
  const fwd = new THREE.Vector3(), up = new THREE.Vector3(), right = new THREE.Vector3(), basis = new THREE.Matrix4();

  function render(view: View) {
    const s = view.skier, dt = Math.min(0.05, view.dt), speed = speedOf(s);
    uTime.value = view.time;
    movePatch(s.x + Math.cos(camYaw) * 70, s.z + Math.sin(camYaw) * 70);
    markGates(view.mode === 'finish' ? -5 : view.nextGate);
    const sunHere = sampleSun(s.x, s.z);
    sunLight.intensity = 3.2 * (0.12 + 0.88 * sunHere);
    sunLight.position.set(s.x + sun[0] * 50, s.y + sun[1] * 50, s.z + sun[2] * 50);
    sunLight.target.position.set(s.x, s.y, s.z);

    // Skier: stand on the slope, face the heading, pitch with the flight path in the air.
    const hx = Math.cos(s.heading), hz = Math.sin(s.heading);
    const n = hf.normalAt(s.x, s.z);
    const [ks] = [kickerSlope(s.x, s.z)];
    const k = 1 - Math.exp(-dt * (s.air ? 3 : 14));
    const tx = s.air ? 0 : n[0] - hx * ks * 0.9, ty = s.air ? 1 : n[1], tz = s.air ? 0 : n[2] - hz * ks * 0.9;
    upX += (tx - upX) * k; upY += (ty - upY) * k; upZ += (tz - upZ) * k;
    up.set(upX, upY, upZ).normalize();
    fwd.set(hx, 0, hz);
    if (s.air) fwd.y = Math.max(-0.7, Math.min(0.5, s.vy / Math.max(8, speed))) * 0.6;
    fwd.addScaledVector(up, -fwd.dot(up)).normalize();
    right.crossVectors(fwd, up).normalize();
    basis.makeBasis(fwd, up, right);
    figure.root.quaternion.setFromRotationMatrix(basis);
    figure.root.position.set(s.x, s.y + 0.02, s.z);
    const wantCrouch = s.air ? 0.45 : view.input.brake ? 0.2 : view.input.tuck ? 1 : 0.32 + Math.abs(s.lean) * 0.25;
    crouch += (wantCrouch - crouch) * (1 - Math.exp(-dt * 7));
    airPose += ((s.air && s.airTime > 0.12 ? 1 : 0) - airPose) * (1 - Math.exp(-dt * 9));
    figure.pose({ crouch, lean: s.lean, air: airPose, tumble: s.tumble > 0 ? 1 - s.tumble / 1.7 : 0, t: view.time });

    // Shadow on the snow, sliding away along the sun as the skier leaves the ground.
    const gh = ground.heightAt(s.x, s.z), lift = Math.max(0, s.y - gh);
    const sx = s.x - (sun[0] / sun[1]) * (lift + 0.45), sz = s.z - (sun[2] / sun[1]) * (lift + 0.45), sn = hf.normalAt(sx, sz);
    blob.position.set(sx, ground.heightAt(sx, sz) + 0.1, sz);
    v1.set(sn[0], sn[1], sn[2]);
    v2.set(-sun[0], 0, -sun[2]).addScaledVector(v1, sun[0] * sn[0] + sun[2] * sn[2]).normalize();
    v3.crossVectors(v1, v2);
    blob.matrixAutoUpdate = false;
    blob.matrix.makeBasis(v3.multiplyScalar(0.95), v1, v2.multiplyScalar(1.2 + 0.9 / Math.max(0.3, sun[1] * 2.4))).setPosition(blob.position);
    blob.matrixWorldNeedsUpdate = true;
    (blob.material as THREE.ShaderMaterial).uniforms.uAlpha.value = 0.9 / (1 + lift * 0.12);

    // Spray off the edges, a rooster tail at speed, a cloud when braking.
    sprayTint.copy(shadeCol).lerp(sunSnow, sunHere).multiplyScalar(0.9);
    if (view.live && !s.air && speed > 2) {
      const rate = Math.min(260, s.slip * 3.2 + speed * 0.9 + (view.input.brake ? speed * 9 : 0) + (s.tumble > 0 ? 160 : 0));
      sprayDebt += rate * dt;
      const out = s.lean >= 0 ? -1 : 1; // snow flies to the outside of the turn
      while (sprayDebt >= 1) {
        sprayDebt -= 1;
        const side = Math.random() < 0.5 ? -1 : 1, back = Math.random() * 0.9, power = 0.6 + Math.min(1.6, s.slip * 0.09) + (view.input.brake ? 0.8 : 0);
        puff(
          s.x - hx * back + right.x * side * 0.18, s.y + 0.08, s.z - hz * back + right.z * side * 0.18,
          s.vx * 0.3 + right.x * out * power * (1.5 + Math.random() * 2.5) + (Math.random() - 0.5), 0.6 + Math.random() * (1.2 + power * 1.6), s.vz * 0.3 + right.z * out * power * (1.5 + Math.random() * 2.5) + (Math.random() - 0.5),
          0.5 + Math.random() * 0.9 + power * 0.35, 0.5 + Math.random() * 0.7,
        );
      }
    }
    for (let i = 0; i < SPRAY; i++) {
      if (sprayLife[i * 2] >= 1) continue;
      sprayAge[i] += dt;
      const f = sprayAge[i] / sprayMax[i];
      if (f >= 1) { sprayLife[i * 2] = 1; continue; }
      sprayLife[i * 2] = f;
      const drag = Math.exp(-dt * 1.8);
      sprayVel[i * 3] *= drag; sprayVel[i * 3 + 2] *= drag; sprayVel[i * 3 + 1] = sprayVel[i * 3 + 1] * drag - 3.2 * dt;
      sprayPos[i * 3] += sprayVel[i * 3] * dt; sprayPos[i * 3 + 1] += sprayVel[i * 3 + 1] * dt; sprayPos[i * 3 + 2] += sprayVel[i * 3 + 2] * dt;
    }
    sprayGeo.attributes.position.needsUpdate = true; sprayGeo.attributes.aLife.needsUpdate = true;
    if (view.live) layTrack(s, hx, hz, !s.air && s.tumble <= 0);

    // Camera.
    const moving = speed > 3 ? Math.atan2(s.vz, s.vx) : s.heading;
    let dy = moving - camYaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    camYaw += dy * (1 - Math.exp(-dt * (view.mode === 'chase' ? 4.2 : 1.5)));
    const cx = Math.cos(camYaw), cz = Math.sin(camYaw), fast = Math.min(1, Math.max(0, (speed - 8) / 30)), tall = aspect < 1 ? 1.3 : 1;
    const dist = (5.2 + fast * 1.3) * tall, height = (2.0 + fast * 0.35) * tall;
    wantPos.set(s.x - cx * dist, s.y + height, s.z - cz * dist);
    wantPos.y = Math.max(wantPos.y, ground.heightAt(wantPos.x, wantPos.z) + 1.5);
    const ahead = 16;
    wantLook.set(s.x + cx * ahead, Math.max(ground.heightAt(s.x + cx * ahead, s.z + cz * ahead) + 1.2, s.y - ahead * 0.75), s.z + cz * ahead);
    wantLook.y += (s.y - gh) * 0.5;
    if (view.mode !== 'chase' || view.blend < 1) {
      const a = view.mode === 'finish' ? s.heading + Math.PI * 0.82 + view.time * 0.25 : course.start[2] + Math.PI * 0.78 + view.time * 0.11;
      const r = view.mode === 'finish' ? 9 : 22 * tall, h = view.mode === 'finish' ? 2.6 : 6.5 + Math.sin(view.time * 0.23) * 1.5;
      orbitPos.set(s.x + Math.cos(a) * r, s.y + h, s.z + Math.sin(a) * r);
      orbitPos.y = Math.max(orbitPos.y, ground.heightAt(orbitPos.x, orbitPos.z) + 1.6);
      orbitLook.set(s.x, s.y + (view.mode === 'finish' ? 1 : 2.6), s.z);
      const b = view.mode === 'chase' ? view.blend * view.blend * (3 - 2 * view.blend) : 0;
      wantPos.lerpVectors(orbitPos, wantPos, b); wantLook.lerpVectors(orbitLook, wantLook, b);
    }
    if (!camReady) { camPos.copy(wantPos); camLook.copy(wantLook); camReady = true; }
    const follow = 1 - Math.exp(-dt * (view.mode === 'chase' ? 9 : 3));
    camPos.lerp(wantPos, follow); camLook.lerp(wantLook, 1 - Math.exp(-dt * 7));
    camPos.y = Math.max(camPos.y, ground.heightAt(camPos.x, camPos.z) + 1.1);
    const rumble = view.shake + (view.mode === 'chase' ? fast * fast * 0.035 : 0);
    camera.position.set(camPos.x + (Math.random() - 0.5) * rumble, camPos.y + (Math.random() - 0.5) * rumble, camPos.z + (Math.random() - 0.5) * rumble);
    camera.lookAt(camLook);
    camera.rotateZ(view.mode === 'chase' ? -s.lean * 0.075 * view.blend : 0);
    const wantFov = (view.mode === 'chase' ? 58 + fast * 12 + (view.input.tuck ? fast * 3 : 0) : 50) + (aspect < 1 ? 14 : 0);
    fov += (wantFov - fov) * (1 - Math.exp(-dt * 3));
    camera.fov = fov; camera.updateProjectionMatrix();
    uPx.value = pxHeight / (2 * Math.tan((fov * Math.PI) / 360));
    sky.scale.setScalar(60000);
    renderer.render(scene, camera);
  }

  function kickerSlope(x: number, z: number): number {
    for (const k of kickers) if (Math.abs(x - k.x) < 30 && Math.abs(z - k.z) < 30) return kickerAt(k, x, z)[1];
    return 0;
  }

  return {
    ground, hf, treeAt, kickers,
    resize(width, height, dpr) {
      renderer.setPixelRatio(Math.min(dpr, high ? 2 : 1.5));
      renderer.setSize(width, height, false);
      aspect = width / Math.max(1, height); pxHeight = height * renderer.getPixelRatio();
      camera.aspect = aspect; camera.updateProjectionMatrix();
    },
    render,
    burst(kind) {
      const count = kind === 'crash' ? 90 : 46, p = figure.root.position;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * (kind === 'crash' ? 5 : 3.5);
        puff(p.x + Math.cos(a) * 0.4, p.y + 0.1, p.z + Math.sin(a) * 0.4, Math.cos(a) * r, 1 + Math.random() * 3.2, Math.sin(a) * r, 0.9 + Math.random() * 1.3, 0.6 + Math.random() * 0.8);
      }
    },
    resetTrail() { trailCount = 0; trailX = Infinity; trailGeo.setDrawRange(0, 0); sprayLife.fill(1); camReady = false; camYaw = course.start[2]; },
    dispose() {
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        for (const material of mats) { (material as THREE.MeshStandardMaterial).map?.dispose?.(); material.dispose(); }
      });
      lightTex.dispose(); farTex.dispose();
      renderer.dispose();
    },
  };
}
