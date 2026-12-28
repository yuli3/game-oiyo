import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { sampleTerrainHeight, type Decoration } from "../../lib/games/mallow-isle";
import { MALLOW_ART } from "../../lib/games/mallow-isle-art";
import {
  buildBench,
  buildCloud,
  buildFence,
  buildFlowers,
  buildGrassTuft,
  buildIslet,
  buildRock,
  buildTree,
  modelRandom,
} from "../../lib/games/mallow-isle-models";
import { LIGHTHOUSE_SPOT, SPOT_RADIUS } from "../../lib/games/mallow-isle-idle";
import { buildIsleTree, buildLandmark, buildSails } from "../../lib/games/mallow-isle-place-models";
import { isleTheme, type IsleTheme } from "../../lib/games/mallow-isle-themes";
import { COTTAGE_SPOT, islePathX } from "../../lib/games/mallow-isle-wishes";

/** The scenery of Mallow Isle: sky, sea, ground cover, cottage and plants. Models come from mallow-isle-models.ts. */

const C = MALLOW_ART.palette;

const NOISE_GLSL = /* glsl */ `
  float miHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float miNoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(miHash(i), miHash(i + vec2(1.0, 0.0)), f.x), mix(miHash(i + vec2(0.0, 1.0)), miHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float miPathX(float z) {
    float t = clamp((5.4 - z) / 5.4, 0.0, 1.0);
    return 1.65 * t * t * (3.0 - 2.0 * t) + sin(z * 1.1) * 0.16;
  }
`;

/** Matte vertex-coloured surface with a soft light rim, shared by everything built in mallow-isle-models. */
export function createSoftMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `float miRim = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
       outgoingLight += diffuseColor.rgb * vec3(1.0, 0.93, 0.78) * miRim * 0.35;
       #include <opaque_fragment>`,
    );
  };
  material.customProgramCacheKey = () => "mallow-soft";
  return material;
}

/** Grass, path, sand and bare rock drawn per pixel, so the coarse sculpting grid does not show in the colour. */
export function createGroundMaterial(theme: IsleTheme): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 });
  const color = (hex: string) => ({ value: new THREE.Color(hex) });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uGrassLow: color(theme.ground.low), uGrassHigh: color(theme.ground.high), uGrassTip: color(theme.ground.tip),
      uSand: color(theme.ground.sand), uPath: color(theme.ground.path), uRockA: color(theme.ground.rock[0]), uRockB: color(theme.ground.rock[1]),
    });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vIsle; varying vec3 vIsleNormal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvIsle = position; vIsleNormal = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vIsle; varying vec3 vIsleNormal;
        uniform vec3 uGrassLow, uGrassHigh, uGrassTip, uSand, uPath, uRockA, uRockB;
        ${NOISE_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec2 g = vIsle.xz;
        float broad = miNoise(g * 0.42 + 3.0);
        float mid = miNoise(g * 1.9);
        float fine = miNoise(g * 9.0) * 0.6 + miNoise(g * 21.0) * 0.4;
        vec3 grass = mix(uGrassLow, uGrassHigh, clamp(broad * 0.75 + mid * 0.35 + (vIsle.y - 1.4) * 0.12, 0.0, 1.0));
        grass = mix(grass, uGrassTip, smoothstep(0.62, 0.95, mid) * 0.35);
        grass *= 0.86 + fine * 0.26;
        vec3 rock = mix(uRockA, uRockB, miNoise(vec2(g.x + g.y, vIsle.y * 3.0) * 1.6)) * (0.85 + fine * 0.25);
        grass = mix(rock, grass, smoothstep(0.66, 0.8, normalize(vIsleNormal).y + (mid - 0.5) * 0.12));
        float walk = abs(g.x - miPathX(g.y)) + (miNoise(g * 2.6) - 0.5) * 0.5;
        float onWalk = (1.0 - smoothstep(0.42, 0.78, walk)) * smoothstep(-0.35, 0.05, g.y);
        grass = mix(grass, uPath * (0.86 + fine * 0.24), onWalk * 0.9);
        vec3 sand = uSand * (0.9 + fine * 0.16);
        float dry = smoothstep(0.32, 0.62, vIsle.y + (mid - 0.5) * 0.22);
        vec3 ground = mix(sand, grass, dry);
        ground *= mix(0.72, 1.0, smoothstep(0.06, 0.24, vIsle.y));
        diffuseColor.rgb = ground;`);
  };
  material.customProgramCacheKey = () => "mallow-ground";
  return material;
}

function createSeaMaterial(theme: IsleTheme): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color(theme.sea.shallow) },
      uSea: { value: new THREE.Color(theme.sea.sea) },
      uDeep: { value: new THREE.Color(theme.sea.deep) },
      uFoam: { value: new THREE.Color(theme.sea.foam) },
      uHaze: { value: new THREE.Color(theme.sky.haze) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vSea;
      void main() { vSea = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vSea;
      uniform float uTime; uniform vec3 uShallow, uSea, uDeep, uFoam, uHaze;
      ${NOISE_GLSL}
      void main() {
        float r = length(vSea * vec2(0.96, 1.04));
        float wobble = (miNoise(vSea * 0.7) - 0.5) * 1.1;
        float shore = r - 11.9 + wobble * 0.5;
        vec3 color = mix(uShallow, uSea, smoothstep(0.2, 5.5, shore));
        color = mix(color, uDeep, smoothstep(6.0, 34.0, r - 8.0) * 0.85);
        vec2 drift = vec2(uTime * 0.12, uTime * 0.07);
        float swell = miNoise(vSea * vec2(0.55, 1.5) + drift) * 0.6 + miNoise(vSea * vec2(1.3, 3.4) - drift * 1.7) * 0.4;
        color += (swell - 0.5) * 0.1;
        float glint = smoothstep(0.7, 0.78, swell) * (1.0 - smoothstep(18.0, 60.0, r));
        color = mix(color, uFoam, glint * 0.4);
        float wave = fract(shore * 0.42 - uTime * 0.09);
        float line = smoothstep(0.0, 0.07, wave) * (1.0 - smoothstep(0.07, 0.24, wave));
        float ragged = smoothstep(0.32, 0.6, miNoise(vSea * 2.3 + uTime * 0.05));
        color = mix(color, uFoam, line * ragged * (1.0 - smoothstep(0.6, 4.6, shore)) * 0.85);
        color = mix(uFoam, color, smoothstep(-0.05, 0.34, shore + sin(uTime * 0.8) * 0.09) * 0.75 + 0.25);
        color = mix(color, uHaze, smoothstep(42.0, 118.0, r) * 0.8);
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
  });
}

function Sky({ theme }: { theme: IsleTheme }) {
  const geometry = useMemo(() => {
    const dome = new THREE.SphereGeometry(150, 24, 18);
    const top = new THREE.Color(theme.sky.top);
    const mid = new THREE.Color(theme.sky.mid);
    const haze = new THREE.Color(theme.sky.haze);
    const color = new THREE.Color();
    const position = dome.getAttribute("position");
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i += 1) {
      const h = Math.max(0, position.getY(i) / 150);
      if (h < 0.22) color.copy(haze).lerp(mid, h / 0.22);
      else color.copy(mid).lerp(top, Math.min(1, (h - 0.22) / 0.6));
      color.toArray(colors, i * 3);
    }
    dome.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return dome;
  }, [theme]);
  const stars = useMemo(() => {
    if (!theme.stars) return null;
    const random = modelRandom(909);
    const points: number[] = [];
    for (let i = 0; i < 260; i += 1) {
      const turn = random() * Math.PI * 2;
      const lift = 0.16 + random() * 1.3;
      points.push(Math.cos(turn) * Math.cos(lift) * 140, Math.sin(lift) * 140, Math.sin(turn) * Math.cos(lift) * 140);
    }
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  }, [theme]);
  useEffect(() => () => { geometry.dispose(); stars?.dispose(); }, [geometry, stars]);
  return (
    <>
      <mesh geometry={geometry} renderOrder={-2}>
        <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} toneMapped={false} />
      </mesh>
      {stars && (
        <points geometry={stars} renderOrder={-1}>
          <pointsMaterial color={C.sparkle} size={2.4} sizeAttenuation={false} fog={false} transparent opacity={0.85} depthWrite={false} toneMapped={false} />
        </points>
      )}
    </>
  );
}

function Clouds({ theme, coarse, still }: { theme: IsleTheme; coarse: boolean; still: boolean }) {
  const group = useRef<THREE.Group>(null);
  const models = useMemo(() => [1, 2, 3].map(buildCloud), []);
  useEffect(() => () => models.forEach((model) => model.dispose()), [models]);
  const banks = useMemo(() => {
    const random = modelRandom(77);
    const count = coarse ? 11 : 16;
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2 + random() * 0.25;
      const far = 84 + random() * 22;
      return { model: i % 3, x: Math.sin(angle) * far, y: 3 + random() * 9 + (i % 4 === 3 ? 20 : 0), z: Math.cos(angle) * far, turn: angle + Math.PI, scale: (i % 4 === 3 ? 3.4 : 5.4) + random() * 3 };
    });
  }, [coarse]);
  useFrame((_, delta) => {
    if (group.current && !still) group.current.rotation.y += delta * 0.0035;
  });
  return (
    <group ref={group}>
      {banks.map((bank, i) => (
        <mesh key={i} geometry={models[bank.model]} position={[bank.x, bank.y, bank.z]} rotation-y={bank.turn} scale={bank.scale}>
          <meshBasicMaterial vertexColors color={theme.cloud} fog={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Grass tufts and little white flowers scattered once; only their height follows the ground when it is sculpted. */
function GroundCover({ heights, spots: beds, theme, coarse, still }: SceneryProps & { theme: IsleTheme }) {
  const grass = useRef<THREE.InstancedMesh>(null);
  const daisies = useRef<THREE.InstancedMesh>(null);
  const spots = useMemo(() => {
    const random = modelRandom(1_234);
    const total = Math.round((coarse ? 1_500 : 5_200) * theme.grass);
    const list: { x: number; z: number; turn: number; size: number }[] = [];
    while (list.length < total) {
      const x = (random() * 2 - 1) * 12;
      const z = (random() * 2 - 1) * 12;
      if (Math.hypot(x, z) > 11.6) continue;
      if (z > -0.3 && Math.abs(x - islePathX(z)) < 0.62) continue;
      if (Math.hypot(x - COTTAGE_SPOT.x, z - COTTAGE_SPOT.z) < 1.5) continue;
      if (Math.hypot(x - LIGHTHOUSE_SPOT[0], z - LIGHTHOUSE_SPOT[1]) < 1.1) continue;
      if (beds.some(([bx, bz]) => Math.abs(x - bx) < 1.35 && Math.abs(z - bz) < 1.1)) continue;
      list.push({ x, z, turn: random() * 6.28, size: 0.75 + random() * 0.75 });
    }
    return list;
  }, [beds, coarse, theme]);
  const daisyCount = Math.min(spots.length, coarse ? 70 : 170);
  const tuft = useMemo(() => buildGrassTuft(theme.ground.low, theme.ground.tip), [theme]);
  const time = useMemo(() => ({ value: 0 }), []);
  const material = useMemo(() => {
    const blades = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
    blades.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = time;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          float gust = sin(uTime * 1.6 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5);
          transformed.x += gust * position.y * position.y * 0.9;
          transformed.z += gust * position.y * position.y * 0.5;`);
      // Blades take the light of the ground they stand on, whichever way they face.
      shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);");
    };
    blades.customProgramCacheKey = () => "mallow-grass";
    return blades;
  }, [time]);
  useEffect(() => () => { tuft.dispose(); material.dispose(); }, [tuft, material]);
  useEffect(() => {
    const dummy = new THREE.Object3D();
    const put = (mesh: THREE.InstancedMesh | null, count: number, lift: number, scale: number) => {
      if (!mesh) return;
      for (let i = 0; i < count; i += 1) {
        const spot = spots[i];
        const y = sampleTerrainHeight(heights, spot.x, spot.z);
        dummy.position.set(spot.x, y + lift, spot.z);
        dummy.rotation.set(0, spot.turn, 0);
        dummy.scale.setScalar(y < 0.5 ? 0 : spot.size * scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    put(grass.current, spots.length, -0.01, 1);
    put(daisies.current, daisyCount, 0.17, 1);
  }, [spots, heights, daisyCount]);
  useFrame((state) => {
    if (!still) time.value = state.clock.elapsedTime;
  });
  return (
    <>
      <instancedMesh key={spots.length} ref={grass} args={[tuft, material, spots.length]} receiveShadow frustumCulled={false} />
      <instancedMesh ref={daisies} args={[undefined, undefined, daisyCount]} frustumCulled={false}>
        <coneGeometry args={[0.055, 0.03, 7]} />
        <meshStandardMaterial color={C.cloud} emissive={C.pollen[1]} emissiveIntensity={0.12} roughness={0.9} />
      </instancedMesh>
    </>
  );
}

function PathStones({ heights }: { heights: number[] }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const stones = useMemo(() => {
    const random = modelRandom(55);
    return Array.from({ length: 34 }, (_, i) => {
      const z = 8.6 - i * 0.255;
      const side = (i % 2 ? 1 : -1) * (0.17 + random() * 0.13);
      return { x: islePathX(z) + side, z: z + (random() - 0.5) * 0.12, turn: random() * 6.28, w: 0.2 + random() * 0.1, d: 0.17 + random() * 0.08, tone: random() };
    });
  }, []);
  useEffect(() => {
    if (!mesh.current) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    stones.forEach((stone, i) => {
      dummy.position.set(stone.x, sampleTerrainHeight(heights, stone.x, stone.z) + 0.02, stone.z);
      dummy.rotation.set(0, stone.turn, 0);
      dummy.scale.set(stone.w, 0.055, stone.d);
      dummy.updateMatrix();
      mesh.current!.setMatrixAt(i, dummy.matrix);
      mesh.current!.setColorAt(i, color.set(C.stoneShade).lerp(new THREE.Color(C.stone), stone.tone));
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [stones, heights]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, stones.length]} castShadow receiveShadow frustumCulled={false}>
      <cylinderGeometry args={[0.86, 1, 1, 9]} />
      <meshStandardMaterial roughness={0.95} />
    </instancedMesh>
  );
}

const FENCES: readonly (readonly (readonly [number, number])[])[] = [
  [[4.9, 0.6], [6.6, 1.2], [8.2, 2.6]],
  [[-0.4, -0.1], [-2, -0.3], [-3.6, 0.2]],
];

/** The house at the end of the path. Each island has its own; the mill's sails turn and the chimneys smoke. */
const SMOKE: Partial<Record<number, readonly [number, number, number, number]>> = { 0: [0.95, 3.45, -0.42, 1], 1: [0.95, 3.4, -0.45, 1], 4: [0.7, 0.3, 1.1, 2.6], 5: [-0.7, 1.9, -0.3, 0.8] };
function Landmark({ heights, soft, still, island, night }: { heights: number[]; soft: THREE.Material; still: boolean; island: number; night: boolean }) {
  const model = useMemo(() => buildLandmark(island), [island]);
  const sails = useMemo(() => (island === 3 ? buildSails() : null), [island]);
  const smoke = useRef<THREE.Group>(null);
  const wheel = useRef<THREE.Mesh>(null);
  useEffect(() => () => { model.solid.dispose(); model.glow?.dispose(); sails?.dispose(); }, [model, sails]);
  const y = sampleTerrainHeight(heights, COTTAGE_SPOT.x, COTTAGE_SPOT.z);
  const from = SMOKE[island];
  useFrame((state, delta) => {
    if (still) return;
    if (wheel.current) wheel.current.rotation.z -= delta * 0.55;
    if (!smoke.current || !from) return;
    smoke.current.children.forEach((puff, i) => {
      const t = (state.clock.elapsedTime * 0.16 + i / 4) % 1;
      puff.position.set(from[0] + t * t * 0.9 + (i - 1.5) * (from[3] - 1) * 0.35, from[1] + t * 1.7, from[2] + Math.sin(t * 5 + i) * 0.1);
      puff.scale.setScalar((0.1 + t * 0.3) * from[3]);
      ((puff as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.sin(t * Math.PI) * (from[3] > 2 ? 0.34 : 0.6);
    });
  });
  return (
    <group position={[COTTAGE_SPOT.x, y - 0.06, COTTAGE_SPOT.z]} rotation-y={-0.35}>
      <mesh castShadow receiveShadow geometry={model.solid} material={soft} />
      {model.glow && (
        <mesh geometry={model.glow}>
          <meshStandardMaterial color={C.windowGlow} emissive={C.focus} emissiveIntensity={night ? 1.1 : 0.4} roughness={0.4} />
        </mesh>
      )}
      {sails && <mesh ref={wheel} castShadow geometry={sails} material={soft} position={[0, 2.95, 1.28]} />}
      {!still && from && (
        <group ref={smoke}>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={i}>
              <sphereGeometry args={[1, 10, 8]} />
              <meshBasicMaterial color={C.cloud} transparent opacity={0} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

/** The trees of islands two to eight: scattered once, clear of the path, the beds and the view from the beach. */
function Grove({ heights, spots, theme, models, coarse, still }: { heights: number[]; spots: readonly (readonly [number, number])[]; theme: IsleTheme; models: IsleModels; coarse: boolean; still: boolean }) {
  const shapes = useMemo(() => theme.trees.map(({ shape, leaf }) => buildIsleTree(shape, coarse ? "low" : "high", leaf)), [theme, coarse]);
  useEffect(() => () => shapes.forEach((tree) => { tree.trunk.dispose(); tree.crown.dispose(); }), [shapes]);
  const trees = useMemo(() => {
    const random = modelRandom(400 + theme.terrain);
    const list: Decoration[] = [];
    for (let tries = 0; list.length < theme.treeCount && tries < 900; tries += 1) {
      const angle = random() * Math.PI * 2;
      const r = 5.4 + random() * 5.4;
      const [x, z] = [Math.cos(angle) * r, Math.sin(angle) * r];
      if (z > 5 && Math.abs(x) < 7.6) continue;
      if (Math.hypot(x - COTTAGE_SPOT.x, z - COTTAGE_SPOT.z) < 3.4 || Math.hypot(x - LIGHTHOUSE_SPOT[0], z - LIGHTHOUSE_SPOT[1]) < 2.7) continue;
      if (spots.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < SPOT_RADIUS + 1.2)) continue;
      // Keep the lighthouse in view from the beach.
      if (z < 4 && Math.abs((x - 1.5) * -14.2 - (z - 8) * -9.9) / 17.3 < 1.1 && x < 0) continue;
      if (list.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 1.9)) continue;
      list.push({ id: `grove-${list.length}`, type: "tree", x, z, rotation: random() * 6.28, variant: list.length, scale: 0.8 + random() * 0.45 } as Decoration);
    }
    return list;
  }, [spots, theme]);
  if (!shapes.length) return null;
  const grove = { ...models, trees: shapes };
  return (
    <>
      {trees.map((tree) => (
        <group key={tree.id} position={[tree.x, sampleTerrainHeight(heights, tree.x, tree.z), tree.z]} scale={(tree as Decoration & { scale: number }).scale}>
          <DecorationShape decoration={{ ...tree, variant: tree.variant % shapes.length }} models={grove} coarse={coarse} still={still} />
        </group>
      ))}
    </>
  );
}

function Rocks({ heights, soft, island }: { heights: number[]; soft: THREE.Material; island: number }) {
  const rocks = useMemo(() => [2, 5, 9].map((seed) => buildRock(seed, island < 5)), [island]);
  const islets = useMemo(() => [1, 4].map(buildIslet), []);
  useEffect(() => () => [...rocks, ...islets].forEach((model) => model.dispose()), [rocks, islets]);
  const spots = useMemo(() => {
    const random = modelRandom(31);
    const shore = Array.from({ length: 26 }, (_, i) => {
      const angle = (i / 26) * Math.PI * 2 + random() * 0.2;
      const r = 10.9 + random() * 1.5;
      return { x: Math.cos(angle) * r, z: Math.sin(angle) * r, size: 0.28 + random() * 0.6, turn: random() * 6.28, model: i % 3 };
    });
    // Leave the beach open where the path meets the sea.
    return shore.filter((rock) => !(rock.z > 8 && Math.abs(rock.x) < 2.6));
  }, []);
  return (
    <>
      {spots.map((rock, i) => (
        <mesh key={i} castShadow receiveShadow geometry={rocks[rock.model]} material={soft}
          position={[rock.x, sampleTerrainHeight(heights, rock.x, rock.z) + rock.size * 0.2, rock.z]} rotation-y={rock.turn} scale={rock.size} />
      ))}
      {island !== 7 && ([[-24, -34, 1.7, 0], [27, -30, 1.9, 1], [7, -48, 2.2, 0], [-42, -9, 2, 1], [38, 2, 1.7, 0], [-30, 27, 1.6, 1], [26, 31, 1.6, 0]] as const).map(([x, z, size, model], i) => (
        <mesh key={`islet-${i}`} geometry={islets[model]} material={soft} position={[x, -0.3, z]} rotation-y={i * 1.4} scale={size} />
      ))}
    </>
  );
}

/** What floats in the air: petals, falling leaves, snow, fireflies, or little puffs of cloud. */
const DRIFT = {
  petals: { colors: [C.blossom[2], C.blossom[1], C.leaf[1]], size: 0.055, fall: 0.32, wind: 1, glow: false, many: 1 },
  steam: { colors: ["#e98544", "#f0bd55", "#c9502f"], size: 0.08, fall: 0.36, wind: 0.8, glow: false, many: 1 },
  leaves: { colors: ["#c4c26a", "#a1a94e", "#d9a95a"], size: 0.07, fall: 0.4, wind: 0.8, glow: false, many: 0.9 },
  snow: { colors: ["#ffffff", "#f1f8ff", "#ffffff"], size: 0.045, fall: 0.75, wind: 0.35, glow: false, many: 5 },
  fireflies: { colors: ["#ffe08a", "#ffd166", "#fff3c4"], size: 0.05, fall: -0.1, wind: 0.22, glow: true, many: 1.6 },
  puffs: { colors: ["#ffffff", "#fbe2f3", "#e6f0ff"], size: 0.11, fall: -0.08, wind: 0.4, glow: true, many: 1 },
} as const;
function DriftThings({ theme, coarse }: { theme: IsleTheme; coarse: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const look = DRIFT[theme.drift];
  const count = Math.round((coarse ? 16 : 34) * look.many);
  const seeds = useMemo(() => {
    const random = modelRandom(8);
    return Array.from({ length: count }, () => ({ x: random() * 26 - 13, y: random() * 5, z: random() * 24 - 12, speed: 0.5 + random() * 0.5, phase: random() * 6 }));
  }, [count]);
  useEffect(() => {
    const color = new THREE.Color();
    seeds.forEach((_, i) => mesh.current?.setColorAt(i, color.set(look.colors[i % 3])));
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [seeds, look]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame((state) => {
    if (!mesh.current) return;
    const t = state.clock.elapsedTime;
    seeds.forEach((seed, i) => {
      const x = ((((seed.x + t * seed.speed * look.wind) + 13) % 26) + 26) % 26 - 13;
      const y = 5.6 - (((seed.y + t * seed.speed * look.fall) % 5) + 5) % 5 + Math.sin(t * 1.4 + seed.phase) * 0.25;
      dummy.position.set(x, look.glow ? 0.9 + (y - 0.6) * 0.62 : y, seed.z + Math.sin(t * 0.7 + seed.phase) * 0.8);
      dummy.rotation.set(t * 1.3 + seed.phase, t * 0.9, t * 1.1);
      dummy.scale.setScalar(theme.drift === "fireflies" ? 0.35 + 0.65 * Math.abs(Math.sin(t * 1.1 + seed.phase * 3)) : 1);
      dummy.updateMatrix();
      mesh.current!.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh key={`${theme.id}-${count}`} ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}>
      {look.glow ? <sphereGeometry args={[look.size, 8, 6]} /> : <circleGeometry args={[look.size, 6]} />}
      <meshBasicMaterial side={THREE.DoubleSide} transparent opacity={look.glow ? 0.9 : 1} toneMapped={false} />
    </instancedMesh>
  );
}

function Gulls() {
  const group = useRef<THREE.Group>(null);
  useFrame((state) => {
    group.current?.children.forEach((bird, i) => {
      const t = state.clock.elapsedTime * (0.11 + i * 0.012) + i * 1.9;
      bird.position.set(Math.cos(t) * (19 + i * 4), 8.5 + i * 0.9 + Math.sin(t * 3) * 0.4, Math.sin(t) * (19 + i * 4) - 6);
      bird.rotation.y = -t;
      const flap = Math.sin(state.clock.elapsedTime * 5 + i * 2) * 0.35 + 0.2;
      bird.children[0].rotation.z = flap;
      bird.children[1].rotation.z = -flap;
    });
  });
  return (
    <group ref={group}>
      {[0, 1, 2, 3].map((i) => (
        <group key={i}>
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position-x={side * 0.42} rotation-x={-Math.PI / 2} scale={[0.86, 0.2, 1]}>
                <circleGeometry args={[0.5, 10]} />
                <meshBasicMaterial color={C.cloud} side={THREE.DoubleSide} fog={false} toneMapped={false} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

/** A soft contact shadow for phones, where real shadows are off. */
export function BlobShadow({ size }: { size: number }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const g = canvas.getContext("2d")!;
    const fade = g.createRadialGradient(32, 32, 4, 32, 32, 31);
    fade.addColorStop(0, "rgba(48,74,44,0.5)");
    fade.addColorStop(1, "rgba(48,74,44,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.06} scale={size}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}

export interface IsleModels {
  soft: THREE.MeshStandardMaterial;
  trees: ReturnType<typeof buildTree>[];
  flowers: THREE.BufferGeometry[];
  bench: THREE.BufferGeometry;
}

/** The placeable things, built once and shared by every copy on the island. */
export function useIsleModels(coarse: boolean): IsleModels {
  const models = useMemo<IsleModels>(() => ({
    soft: createSoftMaterial(),
    trees: [0, 1, 2].map((variant) => buildTree(variant, coarse ? "low" : "high")),
    flowers: [0, 1, 2].map(buildFlowers),
    bench: buildBench(),
  }), [coarse]);
  useEffect(() => () => {
    models.soft.dispose();
    models.bench.dispose();
    models.flowers.forEach((model) => model.dispose());
    models.trees.forEach((tree) => { tree.trunk.dispose(); tree.crown.dispose(); });
  }, [models]);
  return models;
}

export function DecorationShape({ decoration, models, coarse, still }: { decoration: Decoration; models: IsleModels; coarse: boolean; still: boolean }) {
  const sway = useRef<THREE.Group>(null);
  const isTree = decoration.type === "tree";
  useFrame((state) => {
    if (still || !sway.current) return;
    const wind = Math.sin(state.clock.elapsedTime * (isTree ? 1.35 : 2.1) + decoration.x * 0.5) * (isTree ? 0.022 : 0.05);
    sway.current.rotation.z = wind;
    sway.current.rotation.x = wind * 0.45;
  });
  if (decoration.type === "tree") {
    const tree = models.trees[decoration.variant % 3];
    return (
      <group rotation-y={decoration.rotation}>
        <mesh castShadow receiveShadow geometry={tree.trunk} material={models.soft} />
        <group ref={sway} position-y={tree.pivot}>
          <mesh castShadow receiveShadow geometry={tree.crown} material={models.soft} />
        </group>
        {coarse && <BlobShadow size={3.6} />}
      </group>
    );
  }
  if (decoration.type === "flowers") {
    return (
      <group ref={sway} rotation-y={decoration.rotation * 0.25}>
        <mesh castShadow geometry={models.flowers[decoration.variant % 3]} material={models.soft} />
      </group>
    );
  }
  return (
    <group rotation-y={decoration.rotation}>
      <mesh castShadow receiveShadow geometry={models.bench} material={models.soft} />
      {coarse && <BlobShadow size={2} />}
    </group>
  );
}

interface SceneryProps { heights: number[]; spots: readonly (readonly [number, number])[]; coarse: boolean; still: boolean }

/** Everything around the player that is not placed by hand. */
export function IsleScenery({ heights, spots, models, island, coarse, still }: SceneryProps & { models: IsleModels; island: number }) {
  const theme = useMemo(() => isleTheme(island), [island]);
  const soft = models.soft;
  const sea = useMemo(() => createSeaMaterial(theme), [theme]);
  useEffect(() => () => sea.dispose(), [sea]);
  useFrame((state) => {
    if (!still) sea.uniforms.uTime.value = state.clock.elapsedTime;
  });
  const fences = useMemo(() => FENCES.map((line) => buildFence(line, (x, z) => sampleTerrainHeight(heights, x, z))), [heights]);
  useEffect(() => () => fences.forEach((fence) => fence.dispose()), [fences]);
  return (
    <>
      <Sky theme={theme} />
      <Clouds theme={theme} coarse={coarse} still={still} />
      <mesh rotation-x={-Math.PI / 2} position-y={0.08} material={sea}>
        <circleGeometry args={[140, 64]} />
      </mesh>
      <Rocks heights={heights} soft={soft} island={island} />
      <PathStones heights={heights} />
      {theme.grass > 0 && <GroundCover heights={heights} spots={spots} theme={theme} coarse={coarse} still={still} />}
      {island === 0 && fences.map((fence, i) => <mesh key={i} castShadow receiveShadow geometry={fence} material={soft} />)}
      <Landmark heights={heights} soft={soft} still={still} island={island} night={theme.stars} />
      <Grove heights={heights} spots={spots} theme={theme} models={models} coarse={coarse} still={still} />
      {!still && <DriftThings theme={theme} coarse={coarse} />}
      {!still && <Gulls />}
    </>
  );
}
