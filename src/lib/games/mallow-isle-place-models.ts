import * as THREE from "three";
import { MALLOW_ART } from "./mallow-isle-art";
import type { NeighbourId } from "./mallow-isle-idle";
import { arch, box, buildCottage, buildTree, leaves, limb, lumpy, merge, modelRandom, paint, tiledSlope, type Part, type Puff, type TreeModel } from "./mallow-isle-models";

/** Houses, lighthouses, growing beds, the boat and the neighbours of the eight islands, built in code. */

const C = MALLOW_ART.palette;
type P3 = [number, number, number];
const cyl = (top: number, bottom: number, height: number, low: string, high = low, sides = 20): Part => paint(new THREE.CylinderGeometry(top, bottom, height, sides, 1), low, high);
const ball = (r: number, low: string, high = low, w = 16, h = 12): Part => paint(new THREE.SphereGeometry(r, w, h), low, high);

/** What is solid and what glows (windows, lamps) are separate, so the glow can shine at night. */
export interface PlaceModel { solid: Part; glow: Part | null }

function door(parts: Part[], x: number, z: number, color: string, light: string): void {
  parts.push(paint(arch(0.86, 1.36, 0.07), C.wood[0], C.wood[1]).translate(x, 0.03, z), paint(arch(0.68, 1.24, 0.05), color, light).translate(x, 0.03, z + 0.06), ball(0.045, C.pollen[1], C.pollen[1], 8, 6).translate(x + 0.22, 0.6, z + 0.16), paint(box(1, 0.12, 0.4, 0.05), C.rock[1], C.stone).translate(x, 0.02, z + 0.24));
}
function pane(solid: Part[], glow: Part[], x: number, y: number, z: number, w = 0.5, h = 0.6): void {
  solid.push(paint(arch(w + 0.15, h + 0.13, 0.06), C.wood[0], C.wood[1]).translate(x, y - 0.06, z), paint(box(0.035, h, 0.03, 0.01), C.wood[1]).translate(x, y + h / 2, z + 0.11), paint(box(w, 0.035, 0.03, 0.01), C.wood[1]).translate(x, y + h * 0.48, z + 0.11));
  glow.push(paint(arch(w, h, 0.03), C.windowGlow).translate(x, y, z + 0.055));
}
function stones(radius: number, rows: number, low: string, high: string, random: () => number): Part[] {
  const parts: Part[] = [];
  for (let row = 0; row < rows; row += 1) {
    const count = Math.round((radius * Math.PI * 2) / 0.32);
    for (let i = 0; i < count; i += 1) parts.push(paint(box(0.3, 0.2, 0.18, 0.05), low, high, (random() - 0.5) * 0.09).translate(0, 0.08 + row * 0.19, radius).rotateY(((i + (row % 2) / 2) / count) * Math.PI * 2));
  }
  return parts;
}
/** A round roof of overlapping tiles. */
function roundRoof(radius: number, height: number, tones: readonly string[], random: () => number): Part[] {
  const parts = [paint(new THREE.ConeGeometry(radius * 0.96, height, 26), C.barkDark, C.bark).translate(0, height / 2 - 0.02, 0)];
  const rows = Math.round(Math.hypot(radius, height) / 0.2);
  const lean = Math.atan2(height, radius);
  for (let row = 0; row < rows; row += 1) {
    const t = (row + 0.35) / rows;
    const count = Math.max(5, Math.round((radius * (1 - t) * Math.PI * 2) / 0.25));
    for (let i = 0; i < count; i += 1) {
      const tone = tones[Math.floor(random() * tones.length)];
      parts.push(paint(box(((radius * (1 - t) * Math.PI * 2) / count) * 0.98, 0.05, 0.3, 0.02), tone, tone, (random() - 0.5) * 0.05).rotateX(lean).translate(0, height * t + 0.03, radius * (1 - t)).rotateY(((i + (row % 2) / 2) / count) * Math.PI * 2));
    }
  }
  return parts;
}
function gable(width: number, depth: number, wall: number, rise: number, low: string, high: string): Part {
  const profile = new THREE.Shape();
  profile.moveTo(-depth / 2, 0); profile.lineTo(depth / 2, 0); profile.lineTo(depth / 2, wall); profile.lineTo(0, wall + rise); profile.lineTo(-depth / 2, wall);
  return paint(new THREE.ExtrudeGeometry(profile, { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2).rotateY(Math.PI / 2), low, high);
}
function gableRoof(width: number, depth: number, wall: number, rise: number, tones: readonly string[], random: () => number, over = 0.34): Part[] {
  const slope = Math.hypot(depth / 2, rise) + over;
  const pitch = Math.atan2(rise, depth / 2);
  const parts: Part[] = [];
  for (const flip of [0, Math.PI]) for (const part of [paint(box(width + 0.5, 0.07, slope), C.barkDark, C.bark).translate(0, -0.03, slope / 2), ...tiledSlope(width + 0.56, slope, random, tones)]) parts.push(part.rotateX(pitch).translate(0, wall + rise + 0.03, 0).rotateY(flip));
  parts.push(cyl(0.09, 0.09, width + 0.58, tones[0], tones[1] ?? tones[0], 9).rotateZ(Math.PI / 2).translate(0, wall + rise + 0.08, 0));
  return parts;
}
function bushes(list: [number, number, number][], tones: readonly string[], random: () => number): Part[] {
  const puffs: Puff[] = list.map(([x, z, r]) => ({ x, y: r * 0.55, z, r }));
  return [...puffs.map((puff, i) => paint(lumpy(puff.r * 0.95, 2, 0.08, i), tones[0], tones[1] ?? tones[0]).translate(puff.x, puff.y, puff.z)), leaves(puffs, 260, 0.075, tones, random)];
}

/** The house at the end of each island's path. */
export function buildLandmark(island: number): PlaceModel {
  const random = modelRandom(640 + island * 19);
  const solid: Part[] = [];
  const glow: Part[] = [];
  const done = (): PlaceModel => ({ solid: merge(solid), glow: glow.length ? merge(glow) : null });
  switch (island) {
    case 0: { const model = buildCottage(); return { solid: model.house, glow: model.glass }; }
    case 1: {
      // A log cabin with crossed corners and a mossy roof.
      const [w, d, h] = [3.1, 2.4, 1.6];
      for (let row = 0; row < 8; row += 1) {
        for (const z of [-d / 2, d / 2]) solid.push(cyl(0.115, 0.115, w + 0.5, C.bark, C.wood[0], 10).rotateZ(Math.PI / 2).translate(0, 0.12 + row * 0.21, z));
        for (const x of [-w / 2, w / 2]) solid.push(cyl(0.115, 0.115, d + 0.5, C.barkDark, C.bark, 10).rotateX(Math.PI / 2).translate(x, 0.22 + row * 0.21, 0));
      }
      solid.push(gable(w - 0.1, d - 0.05, h + 0.1, 1.15, C.barkDark, C.wood[0]), ...gableRoof(w, d, h + 0.1, 1.15, ["#6d8a4c", "#85a05a", "#5e7a45", "#98ad68"], random));
      door(solid, -0.7, d / 2 + 0.08, "#9b4d3a", "#c06f52");
      pane(solid, glow, 0.75, 0.75, d / 2 + 0.07);
      for (const s of [-1, 1]) { const g: Part[] = []; const p: Part[] = []; pane(p, g, 0, 0.75, w / 2 + 0.07, 0.48, 0.58); [...p, ...g].forEach((part) => part.rotateY((s * Math.PI) / 2)); solid.push(...p); glow.push(...g); }
      for (let i = 0; i < 9; i += 1) solid.push(cyl(0.12, 0.12, 0.6, C.bark, C.wood[1], 10).rotateX(Math.PI / 2).translate(2.15 + (i % 3) * 0.25 - Math.floor(i / 3) * -0.02, 0.13 + Math.floor(i / 3) * 0.22, 0.2));
      solid.push(...stones(0.24, 9, C.rock[0], C.rock[1], random).map((part) => part.translate(0.95, 1.7, -0.45)));
      return done();
    }
    case 2: {
      // A beach hut on stilts with a palm-leaf roof, a surfboard and a lamp string.
      for (const x of [-1.35, 0, 1.35]) for (const z of [-0.95, 0.95]) solid.push(limb([x, -0.3, z], [x, 0.5, z], 0.09, 0.08, C.barkDark, C.bark));
      for (let i = 0; i < 12; i += 1) solid.push(paint(box(0.27, 0.07, 2.7, 0.02), C.wood[i % 2], C.wood[1]).translate(-1.52 + i * 0.277, 0.53, 0.18));
      solid.push(gable(2.7, 1.9, 1.35, 0.95, "#e9d3a6", "#fbeecb").translate(0, 0.55, -0.1));
      for (let i = 0; i < 14; i += 1) solid.push(limb([-1.34 + i * 0.206, 0.56, 0.87], [-1.34 + i * 0.206, 1.9, 0.87], 0.05, 0.05, "#c99a5a", "#e6c283"));
      const slope = Math.hypot(0.95, 0.95) + 0.55;
      for (const flip of [0, Math.PI]) for (let row = 0; row < 7; row += 1) for (let i = 0; i < 26; i += 1) {
        const x = -1.72 + i * 0.138 + (row % 2) * 0.07;
        solid.push(paint(new THREE.ConeGeometry(0.1, 0.62, 5).scale(1, 1, 0.3), "#c79a52", "#e8c67c", (random() - 0.5) * 0.08).rotateX(-Math.PI / 2 + Math.PI).translate(x, 0.05 + random() * 0.02, 0.25 + (row / 7) * slope).rotateX(Math.atan2(0.95, 0.95)).translate(0, 2.88, 0).rotateY(flip).translate(0, 0, -0.1));
      }
      door(solid, -0.6, 0.86, "#3f8e97", "#74bcbd");
      solid.slice(-4).forEach((part) => part.translate(0, 0.54, 0));
      pane(solid, glow, 0.62, 1.22, 0.86, 0.5, 0.5);
      solid.push(paint(new THREE.SphereGeometry(1, 16, 12).scale(0.26, 1.05, 0.05), "#e8656a", "#ffd98a").rotateZ(-0.14).translate(1.62, 1.15, 0.98), paint(box(0.035, 1.9, 0.03, 0.01), "#fff9ef").rotateZ(-0.14).translate(1.62, 1.15, 1.035));
      for (let i = 0; i < 3; i += 1) solid.push(paint(box(0.9, 0.1, 0.3, 0.03), C.wood[0], C.wood[1]).translate(-0.6, 0.38 - i * 0.18, 1.62 + i * 0.26));
      return done();
    }
    case 3: {
      // A tower mill. The sails turn, so they are built by buildSails.
      solid.push(paint(new THREE.CylinderGeometry(0.98, 1.38, 3.1, 28), C.wallShade, C.wall).translate(0, 1.55, 0), ...stones(1.36, 2, C.rock[0], C.rock[1], random), ...roundRoof(1.22, 1.05, C.roofTiles, random).map((part) => part.translate(0, 3.05, 0)));
      for (const y of [1.15, 2.15]) solid.push(paint(new THREE.TorusGeometry(1.36 - y * 0.13, 0.045, 7, 36).rotateX(Math.PI / 2), C.wood[0], C.wood[1]).translate(0, y, 0));
      door(solid, 0, 1.28, "#4f86a5", "#84b8cc");
      pane(solid, glow, 0, 2.2, 1.02, 0.4, 0.5);
      for (const [x, z, t] of [[1.75, 0.7, 0.3], [2.05, 0.15, -0.4], [1.8, 0.35, 0]] as const) solid.push(paint(lumpy(0.3, 3, 0.07, x).scale(0.85, 1.1, 0.75), "#d8bd88", "#f3dfb4").rotateY(t).translate(x, t === 0 ? 0.72 : 0.28, z));
      solid.push(...bushes([[-1.6, 0.5, 0.36], [-1.45, 0.95, 0.27]], C.leaf, random));
      return done();
    }
    case 4: {
      // A bath house beside a round stone pool.
      solid.push(gable(2.5, 1.9, 1.35, 0.85, "#e8d9bf", "#fbf3e2").translate(-0.4, 0, -1.0), ...gableRoof(2.5, 1.9, 1.35, 0.85, ["#5b6472", "#6d7786", "#4f5866", "#7d8796"], random, 0.45).map((part) => part.translate(-0.4, 0, -1.0)));
      for (const x of [-1.62, -0.4, 0.82]) solid.push(paint(box(0.13, 1.4, 0.13, 0.03), C.barkDark, C.bark).translate(x, 0.7, -0.02));
      solid.push(paint(box(2.6, 0.12, 0.12, 0.03), C.barkDark, C.bark).translate(-0.4, 1.36, -0.02));
      // Door curtain in three strips.
      for (let i = 0; i < 3; i += 1) solid.push(paint(box(0.3, 0.62, 0.03, 0.01), "#2f5d8a", "#4d7fae").rotateX(-0.05).translate(-1.32 + i * 0.32, 1.02, 0.02));
      for (let i = 0; i < 2; i += 1) glow.push(paint(box(0.48, 0.78, 0.03, 0.01), C.windowGlow).translate(-0.05 + i * 0.52, 0.72, -0.03));
      for (let i = 0; i < 3; i += 1) solid.push(paint(box(0.03, 0.8, 0.05, 0.01), C.wood[0]).translate(-0.3 + i * 0.52, 0.72, 0));
      for (let i = 0; i < 16; i += 1) { const a = (i / 16) * Math.PI * 2; solid.push(paint(lumpy(0.26 + random() * 0.1, 2, 0.16, i, true).scale(1.1, 0.7, 0.9), "#716d69", "#b0a89e").rotateY(a).translate(0.7 + Math.cos(a) * 1.3, 0.12, 1.1 + Math.sin(a) * 0.95)); }
      solid.push(paint(new THREE.CylinderGeometry(1.24, 1.24, 0.12, 36).scale(1, 1, 0.74), "#6fc0bd", "#a7e2da").translate(0.7, 0.14, 1.1));
      for (const [x, z] of [[0.3, 1.3], [1.05, 0.85], [0.85, 1.45]] as const) solid.push(ball(0.09, "#e97f1f", "#fba942", 10, 8).translate(x, 0.24, z));
      solid.push(cyl(0.06, 0.06, 0.8, "#7d9a4a", "#b5c56a", 9).rotateZ(1.15).translate(-0.55, 0.6, 0.95), cyl(0.18, 0.15, 0.2, C.wood[0], C.wood[1]).translate(-0.72, 0.1, 1.5));
      return done();
    }
    case 5: {
      // A snow house with a tunnel door, a chimney and a flag.
      solid.push(paint(new THREE.SphereGeometry(1.5, 30, 16, 0, Math.PI * 2, 0, Math.PI / 2), "#c6dcec", "#ffffff"));
      for (let row = 0; row < 6; row += 1) { const p = (row + 0.5) / 6.6; const y = Math.sin(p * Math.PI * 0.5) * 1.5; const r = Math.cos(p * Math.PI * 0.5) * 1.5; const count = Math.max(6, Math.round(r * 9)); for (let i = 0; i < count; i += 1) { const a = ((i + (row % 2) / 2) / count) * Math.PI * 2; solid.push(paint(box((r * 6.0) / count, 0.32, 0.13, 0.05), "#d3e5f1", "#ffffff", (random() - 0.5) * 0.03).rotateX(-p * Math.PI * 0.5).translate(0, y, r).rotateY(a)); } }
      const tunnel = new THREE.CylinderGeometry(0.72, 0.72, 1, 22, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2);
      solid.push(paint(tunnel, "#c6dcec", "#ffffff").translate(0, 0.05, 1.75), paint(new THREE.TorusGeometry(0.7, 0.13, 9, 26, Math.PI), "#e6f1f8", "#ffffff").translate(0, 0.05, 2.25));
      glow.push(paint(new THREE.CircleGeometry(0.62, 24, 0, Math.PI), C.windowGlow).translate(0, 0.06, 1.62), paint(new THREE.CircleGeometry(0.2, 18), C.windowGlow).translate(0, 0, 1.6).rotateX(-0.42).rotateY(0.85));
      solid.push(cyl(0.18, 0.2, 0.5, "#8f6a58", "#c08e76", 12).translate(-0.7, 1.55, -0.3), cyl(0.23, 0.23, 0.09, "#f3f8fb", "#ffffff", 12).translate(-0.7, 1.83, -0.3), limb([0.6, 1.2, -0.3], [0.68, 2.55, -0.3], 0.03, 0.025, C.barkDark, C.bark), paint(new THREE.ConeGeometry(0.22, 0.55, 3).scale(1, 1, 0.1).rotateZ(-Math.PI / 2), "#d64f55", "#ef8283").translate(0.97, 2.38, -0.3));
      for (let i = 0; i < 2; i += 1) solid.push(paint(new THREE.SphereGeometry(1, 10, 8).scale(0.08, 0.72, 0.03), "#cc6a4f", "#f0a26b").rotateZ(i ? 0.16 : -0.1).translate(1.5 + i * 0.2, 0.7, 0.9));
      return done();
    }
    case 6: {
      // A two-roofed pavilion hung with paper lanterns.
      solid.push(paint(box(3, 0.26, 2.6, 0.06), C.rock[0], C.stone).translate(0, 0.1, 0), paint(box(2.1, 1.35, 1.7, 0.03), "#e2cfb6", "#f7ead6").translate(0, 0.88, -0.1));
      for (const x of [-1.22, 1.22]) for (const z of [-1, 1]) solid.push(limb([x, 0.2, z], [x, 1.7, z], 0.085, 0.085, "#8f3a35", "#c05a4c"));
      const roof = (y: number, w: number, d: number, rise: number): void => { for (const flip of [0, 1, 2, 3]) { const side = flip % 2 ? d : w; const reach = flip % 2 ? w / 2 : d / 2; const slope = Math.hypot(reach, rise); for (let row = 0; row < Math.round(slope / 0.22); row += 1) { const t = (row + 0.5) / Math.round(slope / 0.22); const width = side * t; const n = Math.max(1, Math.round(width / 0.26)); for (let i = 0; i < n; i += 1) solid.push(paint(box(width / n - 0.01, 0.055, 0.31, 0.025), ["#3f4f66", "#4c5e78", "#36455a", "#5a6c86"][Math.floor(random() * 4)]).rotateX(Math.atan2(rise, reach)).translate(-width / 2 + (i + 0.5) * (width / n), y + rise * (1 - t) + (t > 0.85 ? 0.05 : 0), reach * t).rotateY((flip * Math.PI) / 2)); } } solid.push(paint(new THREE.ConeGeometry(0.71, rise, 4, 1).rotateY(Math.PI / 4).scale(w * 0.98, 1, d * 0.98), "#2f3c50").translate(0, y + rise / 2 - 0.05, 0)); };
      roof(1.68, 3.5, 3.1, 0.75);
      solid.push(paint(box(1.35, 0.6, 1.1, 0.03), "#e2cfb6", "#f7ead6").translate(0, 2.35, 0));
      roof(2.6, 2.15, 1.9, 0.8);
      solid.push(ball(0.11, "#d9a94a", "#ffe08a", 12, 9).translate(0, 3.48, 0));
      glow.push(paint(box(0.62, 0.95, 0.04, 0.01), C.windowGlow).translate(-0.4, 0.8, 0.76), paint(box(0.62, 0.95, 0.04, 0.01), C.windowGlow).translate(0.4, 0.8, 0.76), paint(box(0.8, 0.26, 0.04, 0.01), C.windowGlow).translate(0, 2.35, 0.55));
      for (let i = 0; i < 4; i += 1) solid.push(paint(box(0.035, 0.98, 0.05, 0.01), "#8f3a35").translate(-0.72 + i * 0.48, 0.8, 0.79));
      for (const [x, z] of [[-1.5, 1.35], [1.5, 1.35], [-1.5, -1.35], [1.5, -1.35], [0, 1.45]] as const) glow.push(paint(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 1.2, 1), "#ff9a55", "#ffdf9a").translate(x, 1.36, z));
      return done();
    }
    default: {
      // A little domed observatory resting on a cloud.
      for (let i = 0; i < 11; i += 1) { const a = (i / 11) * Math.PI * 2; solid.push(paint(lumpy(0.48 + random() * 0.2, 3, 0.08, i), "#e4dcf5", "#ffffff").translate(Math.cos(a) * 1.45, 0.12, Math.sin(a) * 1.3)); }
      solid.push(cyl(1.15, 1.22, 1.35, "#e9def5", "#fffafc", 30).translate(0, 0.72, 0), paint(new THREE.TorusGeometry(1.17, 0.075, 9, 36).rotateX(Math.PI / 2), "#d9a94a", "#ffe08a").translate(0, 1.4, 0), paint(new THREE.SphereGeometry(1.14, 30, 16, 0, Math.PI * 2, 0, Math.PI / 2), "#8fb0e6", "#d3e4ff").translate(0, 1.42, 0));
      for (let i = 0; i < 8; i += 1) solid.push(paint(new THREE.TorusGeometry(1.15, 0.022, 5, 20, Math.PI / 2), "#f5e3b0").rotateY((i / 8) * Math.PI * 2).translate(0, 1.42, 0));
      solid.push(cyl(0.17, 0.23, 1.15, "#c89b3f", "#ffe08a", 18).rotateX(0.85).translate(0, 2.35, 0.75), cyl(0.2, 0.2, 0.1, "#8f6a2c", "#d9a94a", 18).rotateX(0.85).translate(0, 2.71, 1.17));
      door(solid, 0, 1.12, "#8d74c4", "#b9a4e6");
      for (const a of [0.95, -0.95]) { const p: Part[] = []; const g: Part[] = []; pane(p, g, 0, 0.62, 1.1, 0.36, 0.42); [...p, ...g].forEach((part) => part.rotateY(a)); solid.push(...p); glow.push(...g); }
      return done();
    }
  }
}

/** The four sails of the mill, turning about z at the hub. */
export function buildSails(): Part {
  const parts: Part[] = [cyl(0.15, 0.15, 0.3, C.barkDark, C.bark, 14).rotateX(Math.PI / 2)];
  for (let i = 0; i < 4; i += 1) {
    const sail: Part[] = [limb([0, 0, 0.05], [0, 2.15, 0.05], 0.05, 0.035, C.barkDark, C.wood[0]), paint(box(0.5, 1.6, 0.02, 0.005), "#f3e4c6", "#fffaf0").translate(0.29, 1.28, 0.03)];
    for (let r = 0; r < 8; r += 1) sail.push(paint(box(0.56, 0.03, 0.04, 0.01), C.wood[0], C.wood[1]).translate(0.28, 0.5 + r * 0.223, 0.05));
    for (const x of [0.28, 0.54]) sail.push(paint(box(0.03, 1.62, 0.04, 0.01), C.wood[0], C.wood[1]).translate(x, 1.28, 0.05));
    parts.push(...sail.map((part) => part.rotateZ((i * Math.PI) / 2)));
  }
  return merge(parts);
}

const TOWER: readonly (readonly [string, string])[] = [["#d97882", "#fff6ea"], ["#4f8a63", "#fbf1df"], ["#e58a4e", "#fff3df"], ["#4f8fb8", "#fdf7ea"], ["#b8503f", "#f7e9d6"], ["#5f8fc4", "#ffffff"], ["#6a5a9e", "#f3e6d6"], ["#d99ac0", "#fffafd"]];
/** A small striped lighthouse in the colours of its island. `glow` is the lamp. */
export function buildLighthouse(island: number): PlaceModel {
  const random = modelRandom(88 + island);
  const [stripe, plain] = TOWER[island];
  const solid = stones(0.98, 2, C.rock[0], C.rock[1], random);
  const at = (y: number): number => 0.86 - y * 0.1;
  for (let i = 0; i < 5; i += 1) { const [y0, y1] = [0.2 + i * 0.66, 0.2 + (i + 1) * 0.66]; const tone = i % 2 ? plain : stripe; solid.push(paint(new THREE.CylinderGeometry(at(y1), at(y0), 0.66, 28), tone, tone, i % 2 ? 0 : 0.02).translate(0, (y0 + y1) / 2, 0)); }
  solid.push(cyl(0.78, 0.6, 0.16, C.stoneShade, C.stone, 28).translate(0, 3.56, 0));
  for (let i = 0; i < 12; i += 1) { const a = (i / 12) * Math.PI * 2; solid.push(limb([Math.cos(a) * 0.73, 3.62, Math.sin(a) * 0.73], [Math.cos(a) * 0.73, 3.92, Math.sin(a) * 0.73], 0.018, 0.018, "#5f6b6d", "#8a979a")); }
  solid.push(paint(new THREE.TorusGeometry(0.73, 0.022, 6, 30).rotateX(Math.PI / 2), "#5f6b6d", "#8a979a").translate(0, 3.93, 0), ...roundRoof(0.62, 0.55, [stripe], random).map((part) => part.translate(0, 4.3, 0)), ball(0.075, "#d9a94a", "#ffe08a", 10, 8).translate(0, 4.92, 0));
  for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI * 2; solid.push(limb([Math.cos(a) * 0.42, 3.62, Math.sin(a) * 0.42], [Math.cos(a) * 0.42, 4.32, Math.sin(a) * 0.42], 0.028, 0.028, "#5f6b6d", "#8a979a")); }
  door(solid, 0, 0.82, stripe, plain);
  const glow = [cyl(0.36, 0.36, 0.62, "#ffe39a", "#fff6d6", 20).translate(0, 3.96, 0)];
  return { solid: merge(solid), glow: merge(glow) };
}

/** A wooden bed of dark soil, 2.3 by 1.7, with a name post. */
export function buildBed(island: number): Part {
  const random = modelRandom(17 + island);
  const [low, high] = island === 5 ? ["#8f8478", "#c9bfae"] : island === 7 ? ["#c9a9d8", "#f3e2f7"] : [C.wood[0], C.wood[1]];
  const [soil, crumb] = island === 5 ? ["#8b7a70", "#b7a89c"] : island === 7 ? ["#d9cdf0", "#ffffff"] : island === 2 ? ["#c79a63", "#e6c48f"] : ["#6b4a33", "#8f6847"];
  const parts: Part[] = [paint(box(2.2, 0.24, 1.6, 0.06), soil, crumb).translate(0, 0.1, 0)];
  for (const z of [-0.84, 0.84]) parts.push(paint(box(2.4, 0.3, 0.12, 0.04), low, high).translate(0, 0.14, z));
  for (const x of [-1.16, 1.16]) parts.push(paint(box(0.12, 0.3, 1.6, 0.04), low, high).translate(x, 0.14, 0));
  for (const x of [-1.16, 1.16]) for (const z of [-0.84, 0.84]) parts.push(cyl(0.09, 0.1, 0.46, low, high, 10).translate(x, 0.2, z));
  for (let i = 0; i < 46; i += 1) parts.push(paint(lumpy(0.05 + random() * 0.05, 1, 0.2, i, true).scale(1, 0.6, 1), soil, crumb).translate((random() - 0.5) * 2, 0.22, (random() - 0.5) * 1.4));
  parts.push(limb([1.16, 0.2, 0.84], [1.16, 0.98, 0.84], 0.04, 0.035, low, high));
  return merge(parts);
}
/** The first leaves of anything that is still small. */
export function buildSprout(island: number): Part {
  const tones = island === 7 ? ["#a9cfe6", "#f1e2fa"] : island === 5 ? ["#5f9a86", "#c6e3d3"] : [C.leaf[0], C.leaf[3]];
  const leaf = (turn: number, lean: number, s: number): Part => paint(new THREE.SphereGeometry(1, 9, 7).scale(0.075 * s, 0.14 * s, 0.02).translate(0, 0.13 * s, 0), tones[0], tones[1]).rotateX(lean).rotateY(turn).translate(0, 0.08, 0);
  return merge([limb([0, 0, 0], [0, 0.1, 0], 0.02, 0.016, C.stem, C.leafPale), leaf(0, 0.75, 1), leaf(Math.PI, 0.75, 1), leaf(1.6, 0.3, 0.7), leaf(4.7, 0.3, 0.7)]);
}

/** Palm: the one tree the first island never needed. */
export function buildPalm(tones: readonly string[] = ["#5f8f4a", "#a9c765"]): TreeModel {
  const trunk: Part[] = [];
  const bend = (t: number): P3 => [Math.sin(t * 1.5) * 0.42, t * 2.7, 0];
  for (let i = 0; i < 12; i += 1) trunk.push(limb(bend(i / 12), bend((i + 1.12) / 12), 0.2 - i * 0.0075, 0.165 - i * 0.0075, C.barkDark, C.wood[0]));
  const [tx, ty] = bend(1);
  const crown: Part[] = [];
  for (let n = 0; n < 11; n += 1) {
    const frond: Part[] = [];
    const droop = 0.55 + (n % 3) * 0.28;
    const at = (t: number): P3 => [0, Math.sin(t * 1.7) * 0.42 - t * t * droop, t * 1.6];
    for (let s = 0; s < 9; s += 1) {
      const [, y, z] = at((s + 0.4) / 9);
      const size = Math.sin(((s + 1.2) / 10.4) * Math.PI) * 0.46 + 0.07;
      for (const side of [-1, 1]) frond.push(paint(new THREE.SphereGeometry(1, 7, 5).scale(size * 0.5, 0.014, 0.085).translate(size * 0.48, 0, 0), tones[0], tones[1], (s % 2) * 0.03).rotateZ(-0.35).rotateY(-0.6).scale(side, 1, 1).translate(0, y, z));
      frond.push(limb(at(s / 9), at((s + 1) / 9), 0.026, 0.02, tones[0], tones[1]));
    }
    // A mirrored leaf turns its faces inside out: put them back.
    crown.push(...frond.map((part) => { fixFaces(part); return part.rotateY((n / 11) * Math.PI * 2 + (n % 2) * 0.2); }));
  }
  for (let i = 0; i < 4; i += 1) crown.push(ball(0.13, "#6b4630", "#9a6d48", 10, 8).translate(Math.cos(i * 1.6) * 0.17, -0.12, Math.sin(i * 1.6) * 0.17));
  return { trunk: merge(trunk), crown: merge(crown).translate(tx, 0, 0), pivot: ty };
}
function fixFaces(part: Part): void {
  const position = part.getAttribute("position");
  const normal = part.getAttribute("normal");
  const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let turned = 0;
  for (let i = 0; i < Math.min(position.count, 30); i += 3) {
    a.fromBufferAttribute(position, i); b.fromBufferAttribute(position, i + 1); c.fromBufferAttribute(position, i + 2); n.fromBufferAttribute(normal, i);
    turned += b.sub(a).cross(c.sub(a)).dot(n) < 0 ? 1 : -1;
  }
  if (turned <= 0) return;
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i + 1); b.fromBufferAttribute(position, i + 2);
    position.setXYZ(i + 1, b.x, b.y, b.z); position.setXYZ(i + 2, a.x, a.y, a.z);
  }
}
export function buildIsleTree(shape: 0 | 1 | 2 | 3, detail: "high" | "low", leaf?: readonly string[]): TreeModel {
  return shape === 3 ? buildPalm(leaf) : buildTree(shape, detail, leaf);
}

/** A small sailing boat for the jetty. */
export function buildBoat(): Part {
  const hull = new THREE.SphereGeometry(1, 26, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.62, 0.5, 1.35);
  const parts = [paint(hull, "#8a4a3a", "#c8705a").translate(0, 0.42, 0), paint(new THREE.TorusGeometry(1, 0.05, 7, 40).rotateX(Math.PI / 2).scale(0.62, 1.2, 1.35), C.wood[0], C.wood[1]).translate(0, 0.43, 0), paint(new THREE.CircleGeometry(1, 30).rotateX(-Math.PI / 2).scale(0.6, 1, 1.32), C.wood[0], C.wood[1]).translate(0, 0.36, 0)];
  for (const z of [-0.55, 0.5]) parts.push(paint(box(1, 0.06, 0.24, 0.02), C.barkDark, C.bark).translate(0, 0.47, z));
  parts.push(limb([0, 0.4, 0.05], [0, 2.7, 0.05], 0.045, 0.03, C.barkDark, C.wood[0]));
  const cloth = new THREE.BufferGeometry();
  const points: number[] = [];
  const steps = 7;
  const sail = (u: number, v: number): P3 => { const w = (1 - v) * 1.15 * u; return [Math.sin(u * Math.PI) * 0.2 * (1 - v), 0.75 + v * 1.8, 0.02 - w]; };
  for (let i = 0; i < steps; i += 1) for (let j = 0; j < steps; j += 1) { const q = [sail(i / steps, j / steps), sail((i + 1) / steps, j / steps), sail((i + 1) / steps, (j + 1) / steps), sail(i / steps, (j + 1) / steps)]; for (const tri of [[0, 1, 2], [0, 2, 3], [0, 2, 1], [0, 3, 2]]) for (const k of tri) points.push(...q[k]); }
  cloth.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  cloth.computeVertexNormals();
  parts.push(paint(cloth, "#f5e2c4", "#fffaf0"), paint(new THREE.ConeGeometry(0.08, 0.3, 3).rotateX(Math.PI / 2).scale(0.2, 1, 1), "#d97882").translate(0, 2.66, -0.1));
  return merge(parts);
}
export function buildJetty(): Part {
  const parts: Part[] = [];
  for (let i = 0; i < 13; i += 1) parts.push(paint(box(1.15, 0.08, 0.25, 0.02), C.wood[i % 2], C.wood[1], (i % 3) * 0.02).translate(0, 0.42, i * 0.28));
  for (let i = 0; i < 4; i += 1) for (const x of [-0.55, 0.55]) parts.push(cyl(0.075, 0.085, 1.1, C.barkDark, C.bark, 9).translate(x, 0.12, 0.1 + i * 1.08));
  parts.push(paint(new THREE.TorusGeometry(0.1, 0.03, 6, 14).rotateX(Math.PI / 2), "#e8d6b0").translate(0.55, 0.55, 2.26));
  return merge(parts);
}

// ─── The neighbours ─────────────────────────────────────────────────────────────────────────────────────────────────

export type AnimalKind = NeighbourId | "rabbit" | "grandma";
interface Look { body: string; belly: string; muzzle: string; scarf: string }
const LOOKS: Record<AnimalKind, Look> = {
  rabbit: { body: C.rabbit[0], belly: "#ffffff", muzzle: C.rabbit[1], scarf: C.scarf.rabbit },
  grandma: { body: "#e9e2dc", belly: "#ffffff", muzzle: "#dba0a3", scarf: "#8d74b8" },
  fox: { body: C.fox[0], belly: C.fox[1], muzzle: C.fox[1], scarf: C.scarf.fox },
  bear: { body: C.bear[0], belly: C.bear[1], muzzle: C.bear[1], scarf: C.scarf.bear },
  cat: { body: C.cat[0], belly: "#e3d8f2", muzzle: C.cat[1], scarf: C.scarf.cat },
  squirrel: { body: "#b9683a", belly: "#ffe7c9", muzzle: "#ffe7c9", scarf: "#5f8a4a" },
  otter: { body: "#83624c", belly: "#e8d3b8", muzzle: "#efdcc4", scarf: "#4fa0a8" },
  sheep: { body: "#fffaf0", belly: "#ffffff", muzzle: "#f1cdb5", scarf: "#5b9ac4" },
  tanuki: { body: "#93775d", belly: "#ead8bc", muzzle: "#f3e5cd", scarf: "#c9553f" },
  penguin: { body: "#3f5270", belly: "#ffffff", muzzle: "#f2a23c", scarf: "#d95a5f" },
  owl: { body: "#8c6d55", belly: "#ecd9ba", muzzle: "#e9a83c", scarf: "#7d6bb5" },
  deer: { body: "#cc9a68", belly: "#fff1dc", muzzle: "#fff1dc", scarf: "#d99ac0" },
};
/** One small animal as a single model: round body, big head, scarf, and what makes it that animal. */
export function buildAnimal(kind: AnimalKind): Part {
  const look = LOOKS[kind];
  const eye = C.eye;
  const parts: Part[] = [];
  const add = (part: Part, x: number, y: number, z: number): void => { parts.push(part.translate(x, y, z)); };
  const orb = (sx: number, sy: number, sz: number, low: string, high = low, w = 26, h = 18): Part => paint(new THREE.SphereGeometry(1, w, h).scale(sx, sy, sz), low, high);
  const shade = (hex: string, by: number): string => `#${new THREE.Color(hex).offsetHSL(0, 0, by).getHexString()}`;
  const body = shade(look.body, -0.06);
  if (kind === "sheep") {
    for (let i = 0; i < 26; i += 1) { const y = 1 - ((i + 0.5) / 26) * 2; const s = Math.sqrt(1 - y * y); add(ball(0.19, "#eadfce", "#fffdf6", 11, 8), Math.cos(i * 2.4) * s * 0.42, 0.6 + y * 0.44, Math.sin(i * 2.4) * s * 0.38); }
    add(orb(0.46, 0.45, 0.42, "#f0c9ac", "#fbdfc8"), 0, 1.34, 0.08);
    for (let i = 0; i < 16; i += 1) { const a = (i / 16) * 6.283; add(ball(0.19, "#f0e6d6", "#fffdf6", 11, 8), Math.cos(a) * 0.4 * (i % 2 ? 1 : 0.6), 1.7 + (i % 2 ? 0 : 0.14), Math.sin(a) * 0.36 * (i % 2 ? 1 : 0.6) - 0.06); }
    for (const s of [-1, 1]) parts.push(orb(0.21, 0.09, 0.07, "#f0c9ac", "#fbdfc8", 12, 8).rotateZ(s * -0.4).translate(s * 0.55, 1.36, 0));
  } else {
    add(orb(0.45, 0.56, 0.41, body, look.body), 0, 0.58, 0);
    add(orb(0.58, 0.54, 0.52, body, look.body), 0, 1.35, 0);
  }
  add(orb(0.3, 0.38, 0.12, look.belly), 0, 0.55, 0.32);
  // Face
  const big = kind === "owl";
  for (const s of [-1, 1]) {
    if (kind === "tanuki") parts.push(orb(0.17, 0.13, 0.06, "#5a4436").rotateZ(s * -0.35).translate(s * 0.24, 1.4, 0.455));
    if (kind === "penguin") add(orb(0.25, 0.3, 0.12, "#ffffff"), s * 0.17, 1.33, 0.4);
    if (big) { add(orb(0.23, 0.24, 0.08, "#f6e8cd"), s * 0.21, 1.41, 0.43); add(orb(0.105, 0.115, 0.05, eye), s * 0.2, 1.42, 0.5); }
    else add(orb(0.062, 0.078, 0.035, eye), s * 0.24, 1.42, kind === "tanuki" ? 0.515 : kind === "sheep" ? 0.475 : 0.5);
    add(ball(0.022, "#ffffff", "#ffffff", 7, 5), s * (big ? 0.2 : 0.24) + 0.025, big ? 1.47 : 1.45, big ? 0.55 : kind === "sheep" ? 0.505 : 0.53);
    if (!big) add(orb(0.095, 0.058, 0.035, C.blush), s * 0.37, 1.23, kind === "sheep" ? 0.36 : 0.4);
    add(orb(0.23, 0.12, 0.3, kind === "penguin" || big ? "#f2a23c" : body, kind === "penguin" || big ? "#f7bd62" : look.body, 14, 9), s * 0.26, 0.08, 0.08);
    // Arms or wings
    parts.push(orb(kind === "penguin" || big ? 0.09 : 0.105, kind === "penguin" || big ? 0.34 : 0.25, kind === "penguin" || big ? 0.18 : 0.11, body, look.body, 13, 9).rotateZ(s * 0.42).translate(s * 0.45, 0.68, 0.08));
  }
  if (kind === "penguin" || big) parts.push(paint(new THREE.ConeGeometry(0.085, 0.2, 10).rotateX(Math.PI / 2), "#dd8a28", "#f9bf62").translate(0, big ? 1.3 : 1.28, 0.56));
  else {
    if (kind !== "rabbit" && kind !== "grandma" && kind !== "sheep") add(orb(0.19, 0.135, 0.12, look.muzzle), 0, 1.23, 0.46);
    add(orb(0.06, 0.042, 0.035, kind === "rabbit" || kind === "grandma" || kind === "sheep" ? look.muzzle === "#f1cdb5" ? "#b9786a" : look.muzzle : "#4b3a35", undefined, 10, 8), 0, 1.27, kind === "sheep" ? 0.5 : 0.565);
  }
  // Ears, antlers, tails
  const ears: Partial<Record<AnimalKind, () => void>> = {
    rabbit: () => { for (const s of [-1, 1]) parts.push(orb(0.13, 0.42, 0.1, body, look.body).rotateZ(s * -0.09).translate(s * 0.23, 2.12, 0), orb(0.065, 0.3, 0.03, look.muzzle).rotateZ(s * -0.09).translate(s * 0.23, 2.12, 0.085)); },
    grandma: () => { for (const s of [-1, 1]) parts.push(orb(0.13, 0.38, 0.1, body, look.body).rotateZ(s * -0.55).translate(s * 0.42, 1.95, -0.04), orb(0.065, 0.27, 0.03, look.muzzle).rotateZ(s * -0.55).translate(s * 0.42, 1.95, 0.045)); for (const s of [-1, 1]) parts.push(paint(new THREE.TorusGeometry(0.12, 0.014, 6, 24), "#b98a3a", "#e8c46a").translate(s * 0.21, 1.4, 0.56)); parts.push(limb([-0.09, 1.41, 0.57], [0.09, 1.41, 0.57], 0.012, 0.012, "#b98a3a", "#e8c46a"), orb(0.56, 0.3, 0.5, "#8d74b8", "#b9a4dd").translate(0, 0.78, 0)); },
    fox: () => { for (const s of [-1, 1]) parts.push(paint(new THREE.ConeGeometry(0.2, 0.44, 18).scale(1, 1, 0.55), body, "#5b3a2c").rotateZ(s * -0.3).translate(s * 0.36, 1.86, 0), paint(new THREE.ConeGeometry(0.11, 0.28, 14).scale(1, 1, 0.4), look.belly).rotateZ(s * -0.3).translate(s * 0.35, 1.83, 0.07)); parts.push(orb(0.2, 0.46, 0.2, body, look.body).rotateZ(-0.95).translate(0.55, 0.55, -0.34), orb(0.14, 0.18, 0.14, "#fff0d7").rotateZ(-0.95).translate(0.85, 0.77, -0.34)); },
    bear: () => { for (const s of [-1, 1]) { add(orb(0.17, 0.17, 0.1, body, look.body), s * 0.41, 1.78, 0); add(orb(0.095, 0.095, 0.04, look.belly), s * 0.41, 1.78, 0.08); } add(ball(0.13, body, look.body), 0, 0.42, -0.42); },
    cat: () => { for (const s of [-1, 1]) parts.push(paint(new THREE.ConeGeometry(0.19, 0.34, 16).scale(1, 1, 0.55), body, look.body).rotateZ(s * -0.32).translate(s * 0.35, 1.83, 0), paint(new THREE.ConeGeometry(0.1, 0.2, 12).scale(1, 1, 0.4), look.muzzle).rotateZ(s * -0.32).translate(s * 0.34, 1.81, 0.07)); for (let i = 0; i < 9; i += 1) { const t = i / 8; add(ball(0.085, body, look.body, 10, 8), 0.38 + Math.sin(t * 2.2) * 0.3, 0.3 + t * 0.75, -0.36); } for (const s of [-1, 1]) for (const y of [1.2, 1.27]) parts.push(limb([s * 0.2, y, 0.52], [s * 0.5, y + (y > 1.22 ? 0.05 : -0.03), 0.42], 0.007, 0.004, "#ffffff", "#ffffff")); },
    squirrel: () => { for (const s of [-1, 1]) parts.push(orb(0.09, 0.2, 0.07, body, look.body).rotateZ(s * -0.25).translate(s * 0.33, 1.87, 0)); for (let i = 0; i < 12; i += 1) { const t = i / 11; const a = -0.6 + t * 3.5; add(ball(0.2 + Math.sin(t * Math.PI) * 0.12, "#a4552c", "#d98a52", 13, 10), 0, 0.72 - Math.cos(a) * 0.5 * (1 - t * 0.35) + t * 0.55, -0.5 - Math.sin(a) * 0.24); } for (const s of [-1, 1]) add(orb(0.13, 0.1, 0.09, look.belly), s * 0.15, 1.19, 0.44); parts.push(paint(new THREE.BoxGeometry(0.08, 0.07, 0.02), "#ffffff").translate(0, 1.13, 0.56)); },
    otter: () => { for (const s of [-1, 1]) { add(orb(0.11, 0.1, 0.07, body, look.body), s * 0.45, 1.67, 0); for (const y of [1.17, 1.24]) parts.push(limb([s * 0.16, y, 0.56], [s * 0.42, y - 0.02, 0.5], 0.007, 0.004, "#fff4e0", "#fff4e0")); } parts.push(orb(0.12, 0.42, 0.09, body, look.body).rotateX(1.15).translate(0, 0.22, -0.6)); for (const s of [-1, 1]) add(orb(0.13, 0.1, 0.09, look.muzzle), s * 0.09, 1.2, 0.48); },
    tanuki: () => { for (const s of [-1, 1]) { add(orb(0.15, 0.15, 0.09, "#5a4436", look.body), s * 0.4, 1.77, 0); } for (let i = 0; i < 5; i += 1) add(orb(0.17 + Math.sin((i / 5) * 3) * 0.07, 0.17, 0.17, i % 2 ? "#5a4436" : look.body), 0.4 + i * 0.13, 0.3 + i * 0.09, -0.36); parts.push(orb(0.17, 0.02, 0.12, "#5f9a4a", "#8fc05f").rotateX(-0.25).translate(0, 1.92, 0.08)); },
    owl: () => { for (const s of [-1, 1]) parts.push(paint(new THREE.ConeGeometry(0.13, 0.36, 12), body, "#6b4f3c").rotateZ(s * -0.55).translate(s * 0.4, 1.83, 0.05)); for (let row = 0; row < 3; row += 1) for (let i = 0; i < 4 - (row % 2); i += 1) add(orb(0.07, 0.05, 0.03, "#a8855f"), (i - (3 - (row % 2)) / 2) * 0.13, 0.42 + row * 0.12, 0.42); },
    penguin: () => { parts.push(paint(new THREE.ConeGeometry(0.05, 0.22, 8), body).rotateX(-0.7).translate(0, 1.93, -0.06), paint(new THREE.ConeGeometry(0.12, 0.26, 8), body).rotateX(-2).translate(0, 0.2, -0.42)); },
    deer: () => { for (const s of [-1, 1]) { parts.push(orb(0.24, 0.1, 0.07, body, look.body).rotateZ(s * 0.35).translate(s * 0.6, 1.62, 0), orb(0.15, 0.055, 0.03, "#f4c9b8").rotateZ(s * 0.35).translate(s * 0.6, 1.62, 0.06)); const horn = (a: P3, b: P3, r: number): void => { parts.push(limb([s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], r, r * 0.75, "#8a6242", "#d9b483")); }; horn([0.2, 1.8, 0], [0.34, 2.2, -0.05], 0.045); horn([0.34, 2.2, -0.05], [0.29, 2.55, 0], 0.036); horn([0.34, 2.2, -0.05], [0.57, 2.4, 0.02], 0.032); horn([0.3, 2.06, -0.03], [0.17, 2.28, 0.08], 0.028); } for (let i = 0; i < 9; i += 1) add(orb(0.04, 0.04, 0.02, "#fff1dc"), Math.cos(i * 2.4) * 0.3, 0.78 + Math.sin(i * 1.7) * 0.18, -0.37); add(ball(0.12, "#fff1dc", "#ffffff"), 0, 0.5, -0.43); },
    sheep: () => undefined,
  };
  ears[kind]?.();
  if (kind === "rabbit" || kind === "grandma") add(ball(0.15, "#f6ece2", "#ffffff"), 0, 0.42, -0.42);
  parts.push(paint(new THREE.TorusGeometry(0.35, 0.1, 10, 30).rotateX(Math.PI / 2 - 0.08).scale(1, 1.15, 0.94), shade(look.scarf, -0.04), shade(look.scarf, 0.05)).translate(0, 0.98, 0.02), orb(0.105, 0.21, 0.045, look.scarf, shade(look.scarf, 0.05), 12, 8).rotateZ(0.3).rotateX(-0.25).translate(0.17, 0.8, 0.42));
  return merge(parts);
}
