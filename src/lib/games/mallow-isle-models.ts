import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MALLOW_ART } from "./mallow-isle-art";

/**
 * The island's models, built in code (0 KB of downloads). Every model is one merged, vertex-coloured geometry, so a
 * tree with hundreds of leaves is still a single draw. Shapes follow the cover painting: a tiled cottage on a rise,
 * leafy crowns, one blossom tree, daisies, wooden fences and rocks with grass on top.
 */

const C = MALLOW_ART.palette;

/** Small repeatable random source, so an island looks the same on every visit. */
export function modelRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export type Part = THREE.BufferGeometry;

/** Colours a part from `low` to `high` along its own height, and drops what merging does not need. */
export function paint(source: Part, low: string, high = low, shift = 0): Part {
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.deleteAttribute("uv");
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const position = geometry.getAttribute("position");
  const a = new THREE.Color(low);
  const b = new THREE.Color(high);
  const color = new THREE.Color();
  const colors = new Float32Array(position.count * 3);
  const span = Math.max(0.0001, max.y - min.y);
  for (let i = 0; i < position.count; i += 1) {
    color.copy(a).lerp(b, (position.getY(i) - min.y) / span).offsetHSL(0, 0, shift);
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function merge(parts: Part[]): Part {
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  merged.computeBoundingSphere();
  return merged;
}

const bump = (x: number, y: number, z: number) =>
  Math.sin(x * 3.1 + y * 1.7) * 0.5 + Math.sin(y * 4.3 - z * 2.9) * 0.3 + Math.sin(z * 5.3 + x * 4.1) * 0.2;

/** A ball pushed in and out by a smooth noise: foliage, rocks and cloud puffs. */
export function lumpy(radius: number, detail: number, amount: number, seed: number, faceted = false): Part {
  const raw = new THREE.IcosahedronGeometry(radius, detail);
  raw.deleteAttribute("uv");
  raw.deleteAttribute("normal");
  // Shared corners give a round, soft surface; separate ones keep the flat facets of a stone.
  const geometry = faceted ? raw : mergeVertices(raw, 0.0001);
  const position = geometry.getAttribute("position");
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    v.fromBufferAttribute(position, i);
    v.multiplyScalar(1 + bump(v.x / radius + seed, v.y / radius + seed * 1.7, v.z / radius) * amount);
    position.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export interface Puff { x: number; y: number; z: number; r: number }

/** Leaves laid over a set of puffs. Each is a small folded diamond that faces outward and takes the light of the crown. */
export function leaves(puffs: Puff[], count: number, size: number, palette: readonly string[], random: () => number): Part {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const out = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const center = new THREE.Vector3();
  const color = new THREE.Color();
  const total = puffs.reduce((sum, puff) => sum + puff.r * puff.r, 0);
  const lowest = Math.min(...puffs.map((puff) => puff.y - puff.r));
  const highest = Math.max(...puffs.map((puff) => puff.y + puff.r));
  for (const puff of puffs) {
    const share = Math.round((count * puff.r * puff.r) / total);
    for (let i = 0; i < share; i += 1) {
      out.set(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
      if (out.lengthSq() < 0.01) continue;
      out.normalize();
      center.set(puff.x, puff.y, puff.z).addScaledVector(out, puff.r * (0.94 + random() * 0.16));
      // Skip leaves buried inside a neighbouring puff.
      if (puffs.some((other) => other !== puff && Math.hypot(center.x - other.x, center.y - other.y, center.z - other.z) < other.r * 0.86)) continue;
      side.set(random() - 0.5, random() - 0.5, random() - 0.5).cross(out).normalize();
      up.copy(out).cross(side).addScaledVector(out, 0.35 + random() * 0.5).normalize();
      const s = size * (0.7 + random() * 0.6);
      const height = (center.y - lowest) / (highest - lowest);
      color.set(palette[Math.floor(random() * palette.length)]).multiplyScalar(0.72 + height * 0.4);
      const tip = center.clone().addScaledVector(up, s);
      const base = center.clone().addScaledVector(up, -s * 0.7);
      const left = center.clone().addScaledVector(side, -s * 0.55);
      const right = center.clone().addScaledVector(side, s * 0.55);
      const facing = right.clone().sub(base).cross(tip.clone().sub(base)).dot(out) > 0;
      const order = facing ? [base, right, tip, base, tip, left] : [base, tip, right, base, left, tip];
      for (const p of order) {
        positions.push(p.x, p.y, p.z);
        normals.push(out.x, out.y, out.z);
        colors.push(color.r, color.g, color.b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

export function limb(from: [number, number, number], to: [number, number, number], r0: number, r1: number, low: string, high: string): Part {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const geometry = paint(new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), 9, 3), low, high);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  const mid = a.add(b).multiplyScalar(0.5);
  return geometry.translate(mid.x, mid.y, mid.z);
}

export interface TreeModel { trunk: Part; crown: Part; pivot: number }

/** 0 = round leafy tree, 1 = pink blossom tree, 2 = pine. */
export function buildTree(variant: number, detail: "high" | "low", foliage?: readonly string[]): TreeModel {
  const random = modelRandom(71 + variant * 13);
  const rich = detail === "high";
  if (variant % 3 === 2) {
    const crown: Part[] = [];
    const tiers = 5;
    for (let i = 0; i < tiers; i += 1) {
      const radius = 1.08 - i * 0.19;
      const y = i * 0.56;
      const cone = new THREE.ConeGeometry(radius, 1.05, rich ? 26 : 16, 3);
      const position = cone.getAttribute("position");
      for (let v = 0; v < position.count; v += 1) {
        const angle = Math.atan2(position.getZ(v), position.getX(v));
        const edge = (0.525 - position.getY(v)) / 1.05;
        const scallop = 1 + Math.sin(angle * 9 + i * 1.3) * 0.09 * edge;
        position.setXYZ(v, position.getX(v) * scallop, position.getY(v) - Math.abs(Math.sin(angle * 4.5)) * 0.1 * edge, position.getZ(v) * scallop);
      }
      cone.computeVertexNormals();
      cone.translate(0, y, 0);
      crown.push(paint(cone, foliage?.[0] ?? C.pine[0], foliage?.[1] ?? C.pine[1]));
    }
    return { trunk: limb([0, 0, 0], [0, 1.1, 0], 0.2, 0.15, C.barkDark, C.bark), crown: merge(crown), pivot: 1.25 };
  }
  const blossom = variant % 3 === 1;
  const puffs: Puff[] = [{ x: 0, y: 0.35, z: 0, r: 0.98 }];
  const rings = blossom ? [[0.95, 0.05, 7, 0.62], [0.62, 0.85, 5, 0.6]] : [[0.88, 0, 6, 0.66], [0.6, 0.9, 5, 0.62]];
  for (const [distance, y, count, r] of rings) {
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + random() * 0.5;
      puffs.push({ x: Math.cos(angle) * distance, y: y + random() * 0.22, z: Math.sin(angle) * distance, r: r * (0.86 + random() * 0.3) });
    }
  }
  puffs.push({ x: 0.08, y: 1.25, z: 0, r: 0.6 });
  const tones = foliage ?? (blossom ? C.blossom : C.leaf);
  const crown = puffs.map((puff, i) => paint(lumpy(puff.r * 0.96, rich ? 3 : 2, 0.07, i * 2.1), tones[0], tones[1], -0.03).translate(puff.x, puff.y, puff.z));
  crown.push(leaves(puffs, rich ? 3_000 : 1_100, rich ? 0.075 : 0.11, tones, random));
  const trunk = merge([
    limb([0, 0, 0], [0.04, 1.35, 0], 0.27, 0.17, C.barkDark, C.bark),
    limb([0.03, 1, 0], [0.62, 1.85, 0.18], 0.12, 0.07, C.bark, C.bark),
    limb([0.02, 1.1, 0], [-0.55, 1.95, -0.15], 0.12, 0.07, C.bark, C.bark),
    ...[0, 2.1, 4.2].map((angle) => limb([Math.cos(angle) * 0.42, -0.04, Math.sin(angle) * 0.42], [0, 0.42, 0], 0.09, 0.13, C.barkDark, C.barkDark)),
  ]);
  return { trunk, crown: merge(crown), pivot: 1.95 };
}

export function flower(x: number, z: number, height: number, size: number, petal: string, random: () => number): Part[] {
  const lean = (random() - 0.5) * 0.18;
  const top: [number, number, number] = [x + lean, height, z + lean * 0.5];
  const parts = [limb([x, 0, z], top, 0.022, 0.018, C.stem, C.leafPale)];
  const petals = 6;
  for (let i = 0; i < petals; i += 1) {
    const angle = (i / petals) * Math.PI * 2;
    const shape = new THREE.SphereGeometry(1, 8, 6).scale(size * 0.5, size * 0.11, size * 0.3).translate(size * 0.52, 0, 0).rotateZ(0.3).rotateY(angle);
    parts.push(paint(shape, petal, petal, (i % 2) * 0.03));
  }
  parts.push(paint(new THREE.SphereGeometry(size * 0.24, 8, 6).scale(1, 0.7, 1), C.pollen[0], C.pollen[1]).translate(0, size * 0.08, 0));
  // The head tips toward the usual camera so the petals read from walking height.
  for (const part of parts.slice(1)) part.rotateX(0.5).translate(...top);
  const leaf = new THREE.SphereGeometry(1, 7, 5).scale(0.13, 0.02, 0.05).translate(0.12, 0, 0).rotateZ(0.6).rotateY(random() * 6.28).translate(x, height * 0.25, z);
  parts.push(paint(leaf, C.stem, C.leafPale));
  return parts;
}

export function buildFlowers(variant: number): Part {
  const random = modelRandom(301 + variant * 17);
  const parts: Part[] = [];
  for (let i = 0; i < 9; i += 1) {
    const angle = i * 2.4;
    const reach = 0.09 + Math.sqrt(i / 9) * 0.46;
    const petal = i % 4 === 3 ? C.cloud : C.petals[(variant + (i % 2)) % C.petals.length];
    parts.push(...flower(Math.cos(angle) * reach, Math.sin(angle) * reach, 0.3 + random() * 0.34, 0.15 + random() * 0.07, petal, random));
  }
  return merge(parts);
}

export const box = (w: number, h: number, d: number, r = 0.04) => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.2, h / 2.2, d / 2.2));

export function buildBench(): Part {
  const parts: Part[] = [];
  [-0.17, 0, 0.17].forEach((z, i) => parts.push(paint(box(1.4, 0.07, 0.15), C.wood[i % 2], C.wood[1]).translate(0, 0.48, z)));
  [0.72, 0.92].forEach((y, i) => parts.push(paint(box(1.4, 0.16, 0.06), C.wood[i], C.wood[1]).rotateX(-0.14).translate(0, y, -0.26 - i * 0.03)));
  for (const x of [-0.56, 0.56]) {
    parts.push(paint(box(0.1, 0.48, 0.1), C.barkDark, C.bark).translate(x, 0.24, 0.18));
    parts.push(paint(box(0.1, 1.04, 0.09), C.barkDark, C.bark).rotateX(-0.1).translate(x, 0.5, -0.24));
    parts.push(paint(box(0.09, 0.07, 0.5), C.bark, C.wood[1]).translate(x, 0.7, -0.02));
  }
  return merge(parts);
}

/** A fence along a line of points. Heights are baked in, so rebuild it when the ground changes. */
export function buildFence(points: readonly (readonly [number, number])[], groundAt: (x: number, z: number) => number): Part {
  const parts: Part[] = [];
  const posts: [number, number, number][] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const steps = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 0.95));
    for (let s = i === 0 ? 0 : 1; s <= steps; s += 1) {
      const x = ax + ((bx - ax) * s) / steps;
      const z = az + ((bz - az) * s) / steps;
      posts.push([x, groundAt(x, z), z]);
    }
  }
  posts.forEach(([x, y, z], i) => {
    parts.push(paint(new THREE.CylinderGeometry(0.095, 0.11, 0.86, 9), C.barkDark, C.wood[0]).translate(x, y + 0.36, z));
    parts.push(paint(new THREE.CylinderGeometry(0.075, 0.095, 0.035, 9), C.wood[1]).translate(x, y + 0.805, z));
    const next = posts[i + 1];
    if (!next) return;
    for (const h of [0.34, 0.62]) parts.push(limb([x, y + h, z], [next[0], next[1] + h, next[2]], 0.05, 0.045, C.wood[0], C.wood[1]));
  });
  return merge(parts);
}

export function buildRock(seed: number, mossy = true): Part {
  const painted = paint(lumpy(1, 2, 0.2, seed, true).scale(1, 0.72, 0.86), C.rock[0], C.rock[1]);
  if (!mossy) return painted;
  const normal = painted.getAttribute("normal");
  const color = painted.getAttribute("color");
  const moss = new THREE.Color(C.grassLow);
  const c = new THREE.Color();
  for (let i = 0; i < normal.count; i += 1) {
    const top = THREE.MathUtils.smoothstep(normal.getY(i), 0.72, 0.92);
    c.fromBufferAttribute(color, i).lerp(moss, top * 0.85);
    color.setXYZ(i, c.r, c.g, c.b);
  }
  return painted;
}

/** A far islet: a rock column with a grass cap and a few bushes. */
export function buildIslet(seed: number): Part {
  const random = modelRandom(900 + seed);
  const parts: Part[] = [];
  for (let i = 0; i < 4; i += 1) {
    const r = 1.5 - i * 0.22;
    parts.push(paint(lumpy(r, 2, 0.16, seed + i * 3, true).scale(1, 1.25, 0.9), C.rock[0], C.rock[1]).translate((random() - 0.5) * 1.9, 0.3 + random() * 0.5, (random() - 0.5) * 1.4));
  }
  parts.push(paint(lumpy(1.55, 3, 0.09, seed).scale(1.05, 0.62, 0.9), C.grassLow, C.grassHigh).translate(0, 1.5, 0));
  const puffs: Puff[] = Array.from({ length: 4 }, () => ({ x: (random() - 0.5) * 1.7, y: 2.4 + random() * 0.35, z: (random() - 0.5), r: 0.42 + random() * 0.3 }));
  puffs.forEach((puff, i) => parts.push(paint(lumpy(puff.r, 2, 0.09, i + seed), C.leaf[0], C.leaf[1]).translate(puff.x, puff.y, puff.z)));
  return merge(parts);
}

/** A cumulus bank with the light baked in: cream where the sun lands, a cool lilac under each puff. */
export function buildCloud(seed: number): Part {
  const random = modelRandom(500 + seed * 7);
  const parts: Part[] = [];
  const count = 15;
  for (let i = 0; i < count; i += 1) {
    const t = (i / (count - 1)) * 2 - 1;
    const tall = Math.max(0.3, 1 - t * t) * (0.75 + random() * 0.6);
    const r = 0.55 + tall * 0.62;
    parts.push(lumpy(r, 3, 0.07, seed + i * 1.9).translate(t * 3.2 + (random() - 0.5) * 0.4, tall * 1.15 + (random() - 0.5) * 0.3, (random() - 0.5) * 1.1));
    if (tall > 0.75) parts.push(lumpy(r * 0.62, 3, 0.08, seed + i).translate(t * 3 + (random() - 0.5) * 1.1, tall * 1.9 + random() * 0.4, (random() - 0.5) * 0.8));
  }
  const cloud = merge(parts.map((part) => paint(part, C.cloud)));
  const normal = cloud.getAttribute("normal");
  const position = cloud.getAttribute("position");
  const color = cloud.getAttribute("color");
  const lit = new THREE.Color(C.cloud);
  const shade = new THREE.Color(C.cloudShade);
  const c = new THREE.Color();
  for (let i = 0; i < normal.count; i += 1) {
    const light = normal.getY(i) * 0.6 - normal.getX(i) * 0.3 + normal.getZ(i) * 0.42 + position.getY(i) * 0.12;
    c.copy(shade).lerp(lit, THREE.MathUtils.smoothstep(light, -0.6, 0.5));
    color.setXYZ(i, c.r, c.g, c.b);
  }
  return cloud;
}

/** An arched panel: doors, windows and their frames. */
export function arch(width: number, height: number, depth: number): Part {
  const shape = new THREE.Shape();
  const half = width / 2;
  shape.moveTo(-half, 0);
  shape.lineTo(half, 0);
  shape.lineTo(half, height - half);
  shape.absarc(0, height - half, half, 0, Math.PI, false);
  shape.lineTo(-half, 0);
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1, curveSegments: 10 });
}

export function tiledSlope(width: number, length: number, random: () => number, tones: readonly string[] = C.roofTiles): Part[] {
  const parts: Part[] = [];
  const rows = Math.round(length / 0.22);
  const columns = Math.round(width / 0.27);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = (column + 0.5 + (row % 2 ? 0.25 : -0.25)) * (width / columns) - width / 2;
      const tile = box(width / columns - 0.012, 0.055, 0.32, 0.026);
      const tone = Math.floor(random() * tones.length);
      parts.push(paint(tile, tones[tone], tones[tone], (random() - 0.5) * 0.05).rotateX(0.1).translate(x, 0.04 + random() * 0.012, (row + 0.5) * (length / rows)));
    }
  }
  return parts;
}

export interface CottageModel { house: Part; glass: Part }

/** The cottage of the cover: stone foot, plaster walls, a gable of clay tiles, a green arched door and flower boxes. */
export function buildCottage(): CottageModel {
  const random = modelRandom(42);
  const parts: Part[] = [];
  const glass: Part[] = [];
  const W = 3.2;
  const D = 2.5;
  const H = 1.75;
  const RISE = 1.35;
  // Side gables: the ridge runs along x.
  const profile = new THREE.Shape();
  profile.moveTo(-D / 2, 0);
  profile.lineTo(D / 2, 0);
  profile.lineTo(D / 2, H);
  profile.lineTo(0, H + RISE);
  profile.lineTo(-D / 2, H);
  parts.push(paint(new THREE.ExtrudeGeometry(profile, { depth: W, bevelEnabled: false }).translate(0, 0, -W / 2).rotateY(Math.PI / 2), C.wallShade, C.wall));
  // Stone foot and corner stones.
  for (const [length, x, z, turn] of [[W, 0, D / 2, 0], [W, 0, -D / 2, 0], [D, W / 2, 0, 1], [D, -W / 2, 0, 1]] as const) {
    const count = Math.round(length / 0.3);
    for (let i = 0; i < count; i += 1) {
      for (let row = 0; row < 2; row += 1) {
        const along = (i + 0.5 + (row ? 0.3 : 0)) * (length / count) - length / 2;
        const stone = box(0.27 + random() * 0.05, 0.19, 0.14, 0.05);
        if (turn) stone.rotateY(Math.PI / 2);
        parts.push(paint(stone, C.rock[0], C.rock[1], (random() - 0.5) * 0.08).translate(x + (turn ? 0 : along), 0.08 + row * 0.19 - 0.05, z + (turn ? along : 0)));
      }
    }
  }
  for (const x of [-W / 2, W / 2]) for (let i = 0; i < 6; i += 1) {
    parts.push(paint(box(i % 2 ? 0.3 : 0.2, 0.2, i % 2 ? 0.2 : 0.3, 0.04), C.rock[1], C.stone, (random() - 0.5) * 0.05).translate(x, 0.5 + i * 0.22, D / 2));
  }
  // Roof: two tiled slopes with an overhang, a ridge and bargeboards.
  const slope = Math.hypot(D / 2, RISE) + 0.36;
  const pitch = Math.atan2(RISE, D / 2);
  for (const flip of [0, Math.PI]) {
    const under = paint(box(W + 0.5, 0.07, slope), C.barkDark, C.bark).translate(0, -0.03, slope / 2);
    for (const part of [under, ...tiledSlope(W + 0.56, slope, random)]) parts.push(part.rotateX(pitch).translate(0, H + RISE + 0.03, 0).rotateY(flip));
  }
  for (let i = 0; i < 13; i += 1) {
    parts.push(paint(new THREE.CylinderGeometry(0.1, 0.11, 0.3, 9), C.roofTiles[i % 3]).rotateZ(Math.PI / 2).translate(-W / 2 - 0.16 + i * 0.295, H + RISE + 0.09, 0));
  }
  // Door under a small tiled canopy.
  const front = D / 2;
  const doorX = -0.72;
  parts.push(paint(arch(0.92, 1.42, 0.07), C.wood[0], C.wood[1]).translate(doorX, 0.03, front));
  parts.push(paint(arch(0.72, 1.3, 0.05), C.door, C.doorLight).translate(doorX, 0.03, front + 0.06));
  for (const x of [-0.18, 0, 0.18]) parts.push(paint(box(0.018, 1.05, 0.02, 0.005), C.doorShade).translate(doorX + x, 0.58, front + 0.13));
  parts.push(paint(new THREE.SphereGeometry(0.045, 8, 6), C.pollen[1]).translate(doorX + 0.25, 0.62, front + 0.17));
  parts.push(paint(box(1.05, 0.12, 0.42, 0.05), C.rock[1], C.stone).translate(doorX, 0.02, front + 0.24));
  for (const part of tiledSlope(1.3, 0.62, random)) parts.push(part.rotateX(0.62).translate(doorX, 1.86, front - 0.03));
  for (const x of [-0.56, 0.56]) parts.push(limb([doorX + x, 1.2, front], [doorX + x, 1.52, front + 0.42], 0.035, 0.035, C.bark, C.wood[0]));
  // Windows with shutters and flower boxes.
  const window = (x: number, y: number, w: number, h: number, planter: boolean): Part[] => {
    const frame = paint(arch(w + 0.16, h + 0.14, 0.06), C.wood[0], C.wood[1]).translate(x, y - 0.06, 0);
    const pane = paint(arch(w, h, 0.03), C.windowGlow).translate(x, y, 0.055);
    glass.push(pane);
    const made = [
      frame,
      paint(box(0.035, h, 0.03, 0.01), C.wood[1]).translate(x, y + h / 2, 0.11),
      paint(box(w, 0.035, 0.03, 0.01), C.wood[1]).translate(x, y + h * 0.48, 0.11),
    ];
    if (planter) {
      for (const s of [-1, 1]) made.push(paint(box(0.2, h * 0.82, 0.045, 0.02), C.doorShade, C.door).translate(x + s * (w / 2 + 0.2), y + h * 0.41, 0.04));
      made.push(paint(box(w + 0.32, 0.17, 0.2, 0.03), C.barkDark, C.bark).translate(x, y - 0.14, 0.14));
      for (let i = 0; i < 9; i += 1) {
        const fx = x + (i / 8 - 0.5) * (w + 0.22);
        made.push(paint(lumpy(0.075, 1, 0.1, i), C.leaf[0], C.leaf[1]).translate(fx, y - 0.04, 0.16));
        made.push(paint(new THREE.SphereGeometry(0.05, 7, 5), C.petals[i % 3], C.cloud).translate(fx + 0.02, y + 0.03 + (i % 2) * 0.03, 0.2));
      }
    }
    return made;
  };
  const place = (made: Part[], from: number, turn: number, x: number, z: number) => {
    for (const part of made) parts.push(part.rotateY(turn).translate(x, 0, z));
    for (let i = from; i < glass.length; i += 1) glass[i].rotateY(turn).translate(x, 0, z);
  };
  let from = glass.length;
  place(window(0.72, 0.78, 0.56, 0.72, true), from, 0, 0, front);
  for (const s of [-1, 1]) {
    from = glass.length;
    place([...window(0, 0.74, 0.52, 0.7, true), ...window(0, 1.72, 0.4, 0.56, false)], from, (s * Math.PI) / 2, (s * W) / 2, 0);
  }
  // Chimney of small stones.
  for (let row = 0; row < 7; row += 1) for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI * 2 + (row % 2 ? Math.PI / 4 : 0);
    parts.push(paint(box(0.26, 0.17, 0.26, 0.05), C.rock[0], C.chimney, (random() - 0.5) * 0.08).rotateY(-angle).translate(0.95 + Math.cos(angle) * 0.11, 2.15 + row * 0.17, -0.42 + Math.sin(angle) * 0.11));
  }
  parts.push(paint(box(0.52, 0.09, 0.52, 0.03), C.rock[1], C.stone).translate(0.95, 3.32, -0.42));
  // Bushes that settle the house into the grass.
  const bushes: Puff[] = [[1.75, 1.2, 0.36], [1.45, 1.5, 0.28], [-1.75, 1.15, 0.34], [-1.85, 0.6, 0.27], [1.95, -0.6, 0.4], [-1.9, -0.8, 0.42]].map(([x, z, r]) => ({ x, y: r * 0.55, z, r }));
  bushes.forEach((puff, i) => parts.push(paint(lumpy(puff.r * 0.95, 2, 0.08, i), C.leaf[0], C.leaf[1]).translate(puff.x, puff.y, puff.z)));
  parts.push(leaves(bushes, 420, 0.075, C.leaf, random));
  return { house: merge(parts), glass: merge(glass) };
}

/** One tuft of grass: five bent blades, dark at the root and light at the tip. */
export function buildGrassTuft(root: string = C.grassLow, tip: string = C.grassTip): Part {
  const random = modelRandom(9);
  const positions: number[] = [];
  const colors: number[] = [];
  const low = new THREE.Color(root).multiplyScalar(0.86);
  const high = new THREE.Color(tip);
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2 + random();
    const x = Math.cos(angle) * 0.07;
    const z = Math.sin(angle) * 0.07;
    const height = 0.15 + random() * 0.13;
    const lean = 0.05 + random() * 0.08;
    const wx = Math.cos(angle + 1.57) * 0.021;
    const wz = Math.sin(angle + 1.57) * 0.021;
    positions.push(x - wx, 0, z - wz, x + wx, 0, z + wz, x + Math.cos(angle) * lean, height, z + Math.sin(angle) * lean);
    colors.push(low.r, low.g, low.b, low.r, low.g, low.b, high.r, high.g, high.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geometry;
}
