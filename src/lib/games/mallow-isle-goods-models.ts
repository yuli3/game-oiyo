import * as THREE from "three";
import { MALLOW_ART } from "./mallow-isle-art";
import { FIND_KINDS, FINDS_PER_ISLAND, GOODS, findIsland, type FindKind, type GoodId } from "./mallow-isle-idle";
import { box, leaves, limb, lumpy, merge, modelRandom, paint, type Part } from "./mallow-isle-models";

/** The 24 goods and 56 finds, built in code like the rest of the island. Each fits in a unit box standing on y = 0. */

const C = MALLOW_ART.palette;
type P3 = [number, number, number];

const ball = (r: number, low: string, high = low, w = 18, h = 13): Part => paint(new THREE.SphereGeometry(r, w, h), low, high);
const cyl = (top: number, bottom: number, height: number, low: string, high = low, sides = 18): Part => paint(new THREE.CylinderGeometry(top, bottom, height, sides, 1), low, high);
const lathe = (points: [number, number][], low: string, high = low, sides = 24): Part => paint(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), sides), low, high);
const blade = (length: number, width: number, low: string, high: string): Part =>
  paint(new THREE.SphereGeometry(1, 9, 6).scale(width, length / 2, 0.02).translate(0, length / 2, 0), low, high);
/** Leaves in a ring that lean outward. */
const crown = (count: number, length: number, width: number, lean: number, low: string, high: string, at: P3, turn = 0): Part[] =>
  Array.from({ length: count }, (_, i) => blade(length, width, low, high).rotateX(lean).rotateY((i / count) * Math.PI * 2 + turn).translate(...at));
const jar = (body: string, light: string, lid: string, label: string): Part[] => [
  lathe([[0, 0], [0.27, 0], [0.31, 0.05], [0.31, 0.42], [0.25, 0.5], [0.25, 0.54], [0, 0.54]], body, light),
  cyl(0.28, 0.28, 0.11, lid).translate(0, 0.59, 0),
  paint(box(0.3, 0.2, 0.03, 0.02), label).translate(0, 0.25, 0.305),
];

function good(id: GoodId): Part[] {
  const random = modelRandom(GOODS.indexOf(id) * 31 + 5);
  switch (id) {
    case "carrot":
      return [
        lathe([[0, 0], [0.05, 0.04], [0.16, 0.34], [0.2, 0.52], [0.17, 0.6], [0, 0.62]], "#e8792f", "#f79a4a"),
        ...[0.32, 0.42, 0.5].map((y) => paint(new THREE.TorusGeometry(0.075 + y * 0.225, 0.008, 5, 20).rotateX(Math.PI / 2), "#c9611f").translate(0, y, 0)),
        ...crown(7, 0.42, 0.055, 0.35, C.leaf[0], C.leaf[3], [0, 0.58, 0]),
      ];
    case "strawberry": {
      const seeds = Array.from({ length: 26 }, (_, i) => {
        const y = 0.12 + (i / 26) * 0.36;
        const r = 0.28 * Math.sin(Math.min(1, (y + 0.03) / 0.36) * 1.5);
        return ball(0.016, "#ffe08a", "#ffe08a", 5, 4).translate(Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r);
      });
      return [
        lathe([[0, 0], [0.08, 0.03], [0.21, 0.2], [0.29, 0.38], [0.26, 0.5], [0.14, 0.56], [0, 0.57]], "#d5303f", "#f0525c"), ...seeds,
        ...crown(6, 0.24, 0.06, 1.25, C.leaf[0], C.leaf[3], [0, 0.55, 0]), limb([0, 0.55, 0], [0.03, 0.7, 0], 0.02, 0.018, C.stem, C.leafPale),
      ];
    }
    case "honey": {
      const parts: Part[] = [];
      for (let i = 0; i < 5; i += 1) {
        const r = [0.3, 0.35, 0.34, 0.27, 0.16][i];
        parts.push(paint(new THREE.TorusGeometry(r * 0.72, 0.085, 10, 26).rotateX(Math.PI / 2).scale(1.08, 1, 1.08), "#d9982f", "#f4c65a").translate(0, 0.09 + i * 0.125, 0));
      }
      parts.push(cyl(0.2, 0.24, 0.5, "#d9982f", "#eebb4b").translate(0, 0.3, 0), ball(0.1, "#eebb4b", "#f7d57c").translate(0, 0.66, 0), ball(0.075, "#5b3b22").scale(1, 1.1, 0.4).translate(0, 0.2, 0.33));
      return parts;
    }
    case "acorn":
      return [
        lathe([[0, 0], [0.04, 0.02], [0.19, 0.16], [0.23, 0.34], [0.2, 0.44], [0, 0.44]], "#a5672f", "#d29a55"),
        paint(lumpy(0.27, 3, 0.06, 4).scale(1, 0.56, 1), "#7b5232", "#a77a4e").translate(0, 0.46, 0),
        limb([0, 0.58, 0], [0.04, 0.72, 0], 0.03, 0.024, C.barkDark, C.bark),
      ];
    case "mushroom":
      return [
        lathe([[0, 0], [0.13, 0.01], [0.1, 0.12], [0.09, 0.34], [0, 0.36]], "#efdcc0", "#fff4e2"),
        lathe([[0, 0.3], [0.3, 0.29], [0.33, 0.35], [0.26, 0.5], [0.13, 0.59], [0, 0.61]], "#c14a3a", "#e4715a"),
        ...([[0.16, 0.5, 0.12, 0.05], [-0.17, 0.48, 0.1, 0.06], [0, 0.58, -0.02, 0.055], [0.05, 0.42, 0.26, 0.045], [-0.05, 0.47, -0.21, 0.055], [0.24, 0.42, -0.1, 0.045]] as const).map(([x, y, z, r]) => ball(r, "#fff6e4", "#fff6e4", 9, 7).scale(1, 0.6, 1).translate(x, y, z)),
      ];
    case "firewood": {
      const log = (x: number, y: number, turn: number): Part[] => [
        paint(new THREE.CylinderGeometry(0.12, 0.12, 0.72, 12), C.barkDark, C.bark).rotateX(Math.PI / 2).rotateY(turn).translate(x, y, 0),
        ...[-1, 1].flatMap((s) => [cyl(0.1, 0.1, 0.01, C.wood[1]).rotateX(Math.PI / 2).translate(0, 0, s * 0.363).rotateY(turn).translate(x, y, 0), paint(new THREE.TorusGeometry(0.055, 0.007, 4, 16), C.wood[0]).translate(0, 0, s * 0.369).rotateY(turn).translate(x, y, 0)]),
      ];
      return [...log(-0.24, 0.12, 0.05), ...log(0, 0.12, -0.04), ...log(0.24, 0.12, 0.03), ...log(-0.12, 0.33, -0.05), ...log(0.12, 0.33, 0.06), ...log(0, 0.54, 0)];
    }
    case "coconut":
      return [
        paint(lumpy(0.32, 4, 0.03, 2), "#5f3d27", "#8b6040").translate(0, 0.31, 0),
        ...[0, 2.1, 4.2].map((a) => ball(0.035, "#2f1d12", "#2f1d12", 7, 5).translate(Math.cos(a) * 0.075, 0.52, 0.21 + Math.sin(a) * 0.05)),
        ...Array.from({ length: 14 }, (_, i) => limb([Math.cos(i) * 0.26, 0.46, Math.sin(i) * 0.26], [Math.cos(i + 0.3) * 0.13, 0.63, Math.sin(i + 0.3) * 0.13], 0.012, 0.006, "#8b6040", "#c49a6a")),
      ];
    case "pineapple": {
      const parts = [paint(lumpy(0.25, 3, 0.02, 1).scale(1, 1.32, 1), "#cf8a24", "#f1bb42").translate(0, 0.33, 0)];
      for (let row = 0; row < 7; row += 1) for (let i = 0; i < 10; i += 1) {
        const v = (row + 0.7) / 7.4;
        const r = Math.sin(v * Math.PI) * 0.25;
        const a = ((i + (row % 2) / 2) / 10) * Math.PI * 2;
        parts.push(paint(new THREE.ConeGeometry(0.042, 0.055, 4), "#b9741c", "#8a9a3e").rotateX(Math.PI / 2).rotateY(Math.PI / 2 - a).translate(Math.cos(a) * r, 0.66 - v * 0.66, Math.sin(a) * r));
      }
      return [...parts, ...crown(7, 0.34, 0.05, 0.55, C.pine[0], C.leaf[1], [0, 0.6, 0]), ...crown(5, 0.42, 0.045, 0.18, C.pine[0], C.leaf[3], [0, 0.62, 0], 0.4)];
    }
    case "salt":
      return [
        cyl(0.26, 0.2, 0.3, C.wood[0], C.wood[1]).translate(0, 0.15, 0), ...[0.07, 0.24].map((y) => paint(new THREE.TorusGeometry(0.2 + y * 0.2, 0.016, 5, 26).rotateX(Math.PI / 2), "#8d97a0").translate(0, y, 0)),
        paint(new THREE.ConeGeometry(0.25, 0.3, 22), "#e3edf5", "#ffffff").translate(0, 0.44, 0),
        ...Array.from({ length: 18 }, () => { const a = random() * 6.28; const t = random(); return paint(new THREE.BoxGeometry(0.045, 0.045, 0.045), "#ffffff").rotateX(a).rotateZ(t * 3).translate(Math.cos(a) * 0.23 * (1 - t), 0.31 + t * 0.27, Math.sin(a) * 0.23 * (1 - t)); }),
      ];
    case "wheat": {
      const parts: Part[] = [];
      for (let s = 0; s < 9; s += 1) {
        const a = s * 2.4;
        const r = Math.sqrt(s / 9) * 0.1;
        const top: P3 = [Math.cos(a) * (r + 0.13), 0.48 + random() * 0.1, Math.sin(a) * (r + 0.13)];
        parts.push(limb([Math.cos(a) * r, 0, Math.sin(a) * r], top, 0.013, 0.011, "#b8923f", "#dcbb62"));
        for (let g = 0; g < 9; g += 1) parts.push(ball(0.032, "#d29a33", "#f3cf72", 6, 5).scale(1, 1.6, 1).translate(top[0] + (g % 2 ? 0.026 : -0.026), top[1] + g * 0.027, top[2] + (g % 3 - 1) * 0.02));
      }
      parts.push(paint(new THREE.TorusGeometry(0.13, 0.026, 7, 20).rotateX(Math.PI / 2), "#c8604f").translate(0, 0.25, 0));
      return parts;
    }
    case "milk":
      return [
        lathe([[0, 0], [0.24, 0], [0.26, 0.04], [0.26, 0.36], [0.16, 0.5], [0.15, 0.58], [0.2, 0.63], [0, 0.63]], "#c9d3da", "#f5f9fb"),
        cyl(0.18, 0.18, 0.05, "#7fb6cf").translate(0, 0.66, 0), paint(new THREE.TorusGeometry(0.263, 0.018, 6, 26).rotateX(Math.PI / 2), "#7fb6cf").translate(0, 0.13, 0),
        ...[-1, 1].map((s) => paint(new THREE.TorusGeometry(0.08, 0.02, 6, 14, Math.PI).rotateZ(-s * Math.PI / 2), "#aab6be").translate(s * 0.17, 0.53, 0)),
      ];
    case "cheese": {
      const wheel = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 34, 1, false, 0.55, Math.PI * 2 - 1.1);
      const parts = [paint(wheel, "#e0a52f", "#f8d060").translate(0, 0.13, 0)];
      for (const a of [0.55, -0.55]) parts.push(paint(new THREE.BoxGeometry(0.012, 0.25, 0.36).translate(0, 0.13, 0.18), "#fbe29a").rotateY(a));
      for (const [a, r, y, s] of [[0.55, 0.12, 0.1, 0.03], [0.55, 0.24, 0.18, 0.04], [-0.55, 0.15, 0.17, 0.036], [-0.55, 0.26, 0.08, 0.03]] as const) parts.push(ball(s, "#d99d2c", "#d99d2c", 8, 6).translate(0, y, r).rotateY(a));
      parts.push(paint(new THREE.CylinderGeometry(0.367, 0.367, 0.05, 34, 1, true, 0.55, Math.PI * 2 - 1.1), "#c3473d").translate(0, 0.13, 0));
      return parts;
    }
    case "egg": {
      const parts: Part[] = [];
      for (const [x, z, t] of [[-0.16, 0.05, 0.25], [0.15, 0.08, -0.2], [0, -0.15, 0.05]] as const) parts.push(paint(new THREE.SphereGeometry(0.15, 16, 12).scale(1, 1.3, 1), "#f2dcc0", "#fff7ea").rotateZ(t).translate(x, 0.27, z));
      for (let i = 0; i < 60; i += 1) { const a = random() * 6.28; const h = 0.04 + random() * 0.12; const r = 0.25 + h * 0.5; parts.push(limb([Math.cos(a) * r, h, Math.sin(a) * r], [Math.cos(a + 0.6) * r, h + 0.03, Math.sin(a + 0.6) * r], 0.013, 0.01, "#b98f4b", "#dfbd74")); }
      parts.push(cyl(0.3, 0.22, 0.06, "#a87f41", "#cda55e").translate(0, 0.03, 0));
      return parts;
    }
    case "tangerine":
      return [
        ...([[-0.17, 0.17, 0.06, 0.18], [0.18, 0.16, 0.05, 0.17], [0, 0.16, -0.18, 0.17], [0.01, 0.4, 0, 0.17]] as const).map(([x, y, z, r], i) => paint(lumpy(r, 4, 0.02, i).scale(1.08, 0.88, 1.08), "#e97f1f", "#fba942").translate(x, y, z)),
        ...crown(2, 0.18, 0.06, 1.1, C.pine[0], C.leaf[1], [0.01, 0.54, 0], 0.7), limb([0.01, 0.53, 0], [0.02, 0.6, 0], 0.016, 0.014, C.barkDark, C.bark),
      ];
    case "sweetpotato":
      return [
        paint(lumpy(0.2, 4, 0.06, 3).scale(0.85, 0.8, 1.75), "#8f3f55", "#bb6373").rotateY(0.5).translate(-0.1, 0.16, 0),
        paint(lumpy(0.19, 4, 0.06, 8).scale(0.85, 0.8, 1.6), "#8f3f55", "#b85e70").rotateY(-0.4).translate(0.17, 0.15, 0.04),
        paint(new THREE.SphereGeometry(0.17, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.9, 1.1, 0.9).rotateX(-Math.PI / 2), "#9d4a5e").rotateX(-0.35).translate(0, 0.42, 0.02),
        ball(0.155, "#f3a93a", "#ffd36a").scale(0.9, 0.9, 0.3).rotateX(-0.35).translate(0, 0.42, 0.03),
      ];
    case "blueberry":
      return [
        ...Array.from({ length: 10 }, (_, i) => { const layer = i < 6 ? 0 : i < 9 ? 1 : 2; const n = [6, 3, 1][layer]; const a = (i / n) * Math.PI * 2; const r = [0.2, 0.11, 0][layer]; const at: P3 = [Math.cos(a) * r, 0.12 + layer * 0.17, Math.sin(a) * r];
          return merge([ball(0.125, "#33437f", "#7387c6", 12, 9).translate(...at), paint(new THREE.TorusGeometry(0.034, 0.013, 4, 6).rotateX(Math.PI / 2), "#28325f").translate(at[0], at[1] + 0.122, at[2])]); }),
        ...crown(3, 0.24, 0.07, 1.15, C.leaf[0], C.leaf[3], [0, 0.55, 0]),
      ];
    case "yarn": {
      const parts = [ball(0.29, "#c0566a", "#dd7d8c").translate(0, 0.3, 0)];
      for (let i = 0; i < 16; i += 1) parts.push(paint(new THREE.TorusGeometry(0.285, 0.022, 5, 32), i % 2 ? "#d9717f" : "#eb98a2", "#f2abb2").rotateY(i * 0.62).rotateX(i < 8 ? 0.4 + (i % 4) * 0.12 : -0.9 + (i % 4) * 0.1).rotateY(i * 0.3).translate(0, 0.3, 0));
      for (const s of [-1, 1]) parts.push(limb([s * -0.1, 0.4, 0.02], [s * 0.36, 0.82, -0.05], 0.018, 0.018, C.wood[0], C.wood[1]), ball(0.04, C.barkDark, C.bark, 8, 6).translate(s * 0.36, 0.83, -0.05));
      return parts;
    }
    case "ice":
      return ([[-0.13, 0.15, 0.07, 0.3, 0.2], [0.17, 0.12, -0.06, 0.25, -0.4], [0, 0.4, 0, 0.24, 0.7]] as const).flatMap(([x, y, z, s, t]) => [
        paint(box(s, s, s, 0.035), "#8fcbe4", "#e6f8ff").rotateY(t).translate(x, y, z), paint(box(s * 0.5, s * 0.06, s * 0.06, 0.01), "#ffffff").rotateZ(0.6).translate(0, s * 0.12, s * 0.51).rotateY(t).translate(x, y, z),
      ]);
    case "tea": {
      const puffs = [{ x: 0, y: 0.2, z: 0, r: 0.24 }, { x: 0.18, y: 0.16, z: 0.08, r: 0.17 }, { x: -0.18, y: 0.16, z: 0.02, r: 0.18 }, { x: 0, y: 0.17, z: -0.17, r: 0.17 }];
      return [
        ...puffs.map((p, i) => paint(lumpy(p.r, 3, 0.07, i), "#3f6b3d", "#7ba353").translate(p.x, p.y, p.z)), leaves(puffs, 260, 0.05, ["#5e8f45", "#86b257", "#a8cc68", "#c6df83"], random),
        ...[[0, 0.42, 0], [0.18, 0.3, 0.1], [-0.17, 0.32, 0.04]].flatMap((at, i) => crown(3, 0.15, 0.035, 0.5, "#9cc75e", "#dcef9c", at as P3, i)),
      ];
    }
    case "peach":
      return [
        paint(lumpy(0.27, 4, 0.015, 1).scale(1, 0.98, 1), "#f6a47e", "#fbc6b1").translate(-0.02, 0.27, 0), ball(0.2, "#ef7f7c", "#f59a94").scale(0.7, 0.9, 0.7).translate(0.11, 0.31, 0.07),
        paint(new THREE.TorusGeometry(0.255, 0.012, 5, 24, Math.PI * 0.8), "#dd7d70").rotateZ(0.6).rotateY(-0.7).translate(-0.02, 0.27, 0),
        ...crown(2, 0.24, 0.07, 1.2, C.leaf[0], C.leaf[3], [0, 0.5, 0], 1), limb([0, 0.5, 0], [0.02, 0.6, 0], 0.022, 0.016, C.barkDark, C.bark),
      ];
    case "lamp": {
      const parts = [lathe([[0.1, 0.06], [0.22, 0.13], [0.28, 0.33], [0.22, 0.53], [0.1, 0.6]], "#e88a4a", "#ffd58a")];
      for (let i = 0; i < 10; i += 1) parts.push(paint(new THREE.TorusGeometry(0.262, 0.009, 4, 18, Math.PI * 0.74).rotateZ(-Math.PI * 0.37).scale(1.07, 1.05, 1).translate(0, 0.33, 0), "#c4603a").rotateY((i / 10) * Math.PI * 2));
      parts.push(cyl(0.12, 0.12, 0.06, "#4a3a3a").translate(0, 0.05, 0), cyl(0.12, 0.12, 0.06, "#4a3a3a").translate(0, 0.62, 0), paint(new THREE.TorusGeometry(0.07, 0.013, 5, 14), "#4a3a3a").translate(0, 0.7, 0), limb([0, 0.03, 0], [0, -0.0, 0], 0.03, 0.03, "#c4453a", "#c4453a"));
      return parts;
    }
    case "cottoncandy":
      return [
        limb([0, 0, 0], [0, 0.34, 0], 0.025, 0.028, "#f2e6cf", "#fff8e8"),
        ...([[0, 0.42, 0, 0.2], [0.14, 0.5, 0.05, 0.17], [-0.14, 0.5, 0, 0.17], [0.02, 0.52, -0.14, 0.16], [0, 0.55, 0.13, 0.15], [0.03, 0.68, 0, 0.17]] as const).map(([x, y, z, r], i) => paint(lumpy(r, 3, 0.1, i * 1.3), i % 2 ? "#f3a9ca" : "#c5b3ee", i % 2 ? "#ffdcec" : "#e8ddff").translate(x, y, z)),
      ];
    case "starcandy": {
      const star = (r: number, color: string, light: string): Part => {
        const parts = [ball(r * 0.72, color, light, 12, 9)];
        for (let i = 0; i < 16; i += 1) { const y = 1 - (i + 0.5) / 8; const s = Math.sqrt(1 - y * y); parts.push(ball(r * 0.27, light, "#ffffff", 7, 5).translate(Math.cos(i * 2.4) * s * r * 0.75, y * r * 0.75, Math.sin(i * 2.4) * s * r * 0.75)); }
        return merge(parts);
      };
      return [
        lathe([[0, 0], [0.22, 0], [0.33, 0.09], [0.36, 0.16], [0.33, 0.16], [0, 0.08]], "#8fb6d8", "#d8eaf7"),
        star(0.12, "#f6b3c4", "#ffdbe4").translate(-0.14, 0.2, 0.06), star(0.12, "#ffe08a", "#fff3c8").translate(0.13, 0.2, 0.08), star(0.12, "#a9d8c0", "#dcf3e6").translate(0, 0.2, -0.14), star(0.12, "#c0b2ee", "#e6dfff").translate(0.01, 0.36, 0),
      ];
    }
    case "rainbowjam": {
      const parts: Part[] = [];
      ["#8f7fd0", "#6fa9dd", "#7cc58c", "#f5d25e", "#f19a4e", "#e8656a"].forEach((tone, i) => parts.push(cyl(0.29, 0.29, 0.075, tone).translate(0, 0.06 + i * 0.075, 0)));
      parts.push(cyl(0.24, 0.3, 0.06, "#f1edf7").translate(0, 0.5, 0), paint(lumpy(0.29, 3, 0.05, 5).scale(1, 0.34, 1), "#f7e9ef", "#ffffff").translate(0, 0.57, 0), paint(new THREE.TorusGeometry(0.245, 0.02, 6, 24).rotateX(Math.PI / 2), "#d97882").translate(0, 0.52, 0), paint(box(0.24, 0.16, 0.03, 0.02), "#fff9ef").translate(0, 0.25, 0.292));
      return parts;
    }
    default:
      return jar("#d99", "#fcc", "#fff", "#fff");
  }
}

export const buildGood = (index: number): Part => merge(good(GOODS[index]));

// ─── Finds ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A flat shape with a little thickness, coloured from the middle to the edge. */
function slab(outline: [number, number][], depth: number, inner: string, outer: string, reach: number, marks?: (x: number, y: number) => string | null): Part {
  const shape = new THREE.Shape();
  shape.moveTo(...outline[0]);
  shape.splineThru(outline.slice(1).concat([outline[0]]).map(([x, y]) => new THREE.Vector2(x, y)));
  const flat = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 5 });
  const rich = subdivide(flat, 3);
  rich.deleteAttribute("uv");
  const position = rich.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const a = new THREE.Color(inner);
  const b = new THREE.Color(outer);
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const mark = marks?.(x, y);
    if (mark) c.set(mark);
    else c.copy(a).lerp(b, THREE.MathUtils.smoothstep(Math.hypot(x, y) / reach, 0.3, 1));
    c.toArray(colors, i * 3);
  }
  rich.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  rich.computeVertexNormals();
  return rich;
}
function subdivide(source: THREE.BufferGeometry, times: number): THREE.BufferGeometry {
  let points = Array.from(source.getAttribute("position").array);
  for (let n = 0; n < times; n += 1) {
    const next: number[] = [];
    for (let i = 0; i < points.length; i += 9) {
      const [a, b, c] = [points.slice(i, i + 3), points.slice(i + 3, i + 6), points.slice(i + 6, i + 9)];
      const mid = (p: number[], q: number[]) => p.map((v, k) => (v + q[k]) / 2);
      const [ab, bc, ca] = [mid(a, b), mid(b, c), mid(c, a)];
      next.push(...a, ...ab, ...ca, ...ab, ...b, ...bc, ...ca, ...bc, ...c, ...ab, ...bc, ...ca);
    }
    points = next;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  return geometry;
}

interface Wings { inner: string; outer: string; edge: string; spot: string | null; tail: number; body: string }
const WINGS: readonly Wings[] = [
  { inner: "#fffef4", outer: "#f6f3df", edge: "#6e6a66", spot: "#4c4a4a", tail: 0, body: "#5a534c" },
  { inner: "#26304c", outer: "#2b3558", edge: "#202842", spot: "#7fb9e8", tail: 0.04, body: "#262a3a" },
  { inner: "#ef8a2c", outer: "#f5a23f", edge: "#2b2422", spot: "#fff2dc", tail: 0, body: "#2b2422" },
  { inner: "#fbe04f", outer: "#f7cf3a", edge: "#4a3f2c", spot: "#e58a2c", tail: 0, body: "#5d5134" },
  { inner: "#f8e48f", outer: "#f3d768", edge: "#2d2b2c", spot: "#5e8fd0", tail: 0.2, body: "#2d2b2c" },
  { inner: "#f8f7f1", outer: "#e9ebec", edge: "#9ba3a8", spot: "#d2453c", tail: 0, body: "#6e6c69" },
  { inner: "#c6e9bd", outer: "#a9dba6", edge: "#b98a94", spot: "#e8c25a", tail: 0.42, body: "#f4f2e6" },
  { inner: "#3f9ff0", outer: "#2a6fd4", edge: "#1c2238", spot: "#d9efff", tail: 0, body: "#23253a" },
];
function butterfly(i: number): Part {
  const w = WINGS[i];
  const veins = (cx: number, cy: number, reach: number) => (x: number, y: number): string | null => {
    const d = Math.hypot(x - cx, y - cy) / reach;
    if (d > 0.9) return Math.hypot((x * 13) % 1 - 0.5, (y * 13) % 1 - 0.5) < 0.24 && w.spot ? w.spot : w.edge;
    const a = Math.atan2(y - cy, x - cx);
    if ((i === 2 || i === 4 || i === 5) && d > 0.25 && Math.abs(Math.sin(a * 5.5)) < 0.09) return w.edge;
    if (w.spot && Math.hypot(x - 0.31, y - (cy > 0 ? 0.3 : -0.2)) < (i === 0 ? 0.045 : 0.055)) return w.spot;
    return null;
  };
  const upper = slab([[0.02, 0.02], [0.16, 0.36], [0.44, 0.47], [0.52, 0.36], [0.4, 0.1], [0.22, -0.02]], 0.012, w.inner, w.outer, 0.6, veins(0.02, 0.06, 0.56));
  const lower = slab([[0.02, 0], [0.26, 0.02], [0.41, -0.12], [0.36, -0.3], [0.24, -0.34 - w.tail], [0.17, -0.31], [0.07, -0.18]], 0.012, w.inner, w.outer, 0.45, veins(0.02, -0.02, 0.44));
  const parts: Part[] = [];
  for (const side of [1, -1]) for (const wing of [upper, lower]) {
    const copy = wing.clone();
    if (side < 0) { copy.rotateY(Math.PI).translate(0, 0, 0.012); }
    parts.push(copy.rotateY(side * -0.32));
  }
  parts.push(paint(new THREE.CapsuleGeometry(0.032, 0.3, 5, 10), w.body), ball(0.045, w.body, w.body, 10, 8).translate(0, 0.21, 0.01));
  for (const s of [-1, 1]) parts.push(limb([0, 0.23, 0.01], [s * 0.13, 0.42, 0.05], 0.006, 0.005, w.body, w.body), ball(0.013, w.body, w.body, 6, 5).translate(s * 0.13, 0.42, 0.05));
  return merge(parts).scale(0.86, 0.86, 0.86).translate(0, 0.46, 0);
}

function spiral(turns: number, grow: number, tube: number, rise: number, tones: readonly [string, string], ribs = 0, stripe: string = tones[1]): Part {
  const parts: Part[] = [];
  const steps = Math.round(turns * 26);
  for (let i = 0; i < steps; i += 1) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const r = 0.03 + (0.3 * grow) * t ** 1.35;
    const s = tube * (0.12 + t * 0.95) * (ribs && i % ribs === 0 ? 1.1 : 1);
    parts.push(ball(s, ribs && i % ribs === 0 ? stripe : tones[0], ribs && i % ribs === 0 ? stripe : tones[1], 9, 7).translate(Math.cos(a) * r, Math.sin(a) * r, (1 - t) * rise));
  }
  return merge(parts);
}
function shell(i: number): Part {
  switch (i) {
    case 0: return merge([spiral(2.6, 1, 0.15, 0.13, ["#b98a5c", "#edd2a4"]), ball(0.13, "#7a5638", "#8f6a48").scale(1, 1.15, 0.5).translate(0.3, -0.02, 0.05)]).translate(0, 0.42, 0);
    case 1: {
      const parts = [paint(new THREE.SphereGeometry(0.2, 12, 9).scale(1, 1.4, 1), "#6d4a30").translate(0, 0.42, 0)];
      for (let n = 0; n < 78; n += 1) { const v = (n + 1) / 80; const y = 0.1 + v * 0.62; const r = Math.sin(Math.min(1, 1.12 - v * 0.98) * 1.9) * 0.26; parts.push(paint(new THREE.SphereGeometry(0.062, 7, 5).scale(1, 0.4, 1.2), "#8d6240", "#c99a68").rotateX(-0.5).translate(0, y, r).rotateY(n * 2.4)); }
      return merge(parts);
    }
    case 2: {
      const parts: Part[] = [];
      for (let n = -6; n <= 6; n += 1) { const a = n * 0.155; parts.push(paint(new THREE.SphereGeometry(1, 9, 8).scale(0.052, 0.31, 0.06).translate(0, 0.3, 0), n % 2 ? "#e98f7e" : "#f6b7a2", "#fde2d3").rotateZ(-a).translate(0, 0.12, 0)); }
      parts.push(paint(box(0.3, 0.1, 0.08, 0.03), "#e08a7a", "#f3b4a1").translate(0, 0.14, 0));
      return merge(parts);
    }
    case 3: return merge([
      ...Array.from({ length: 44 }, (_, n) => { const t = n / 44; const a = t * 5 * Math.PI * 2; const r = 0.2 * (1 - t) ** 1.1; return ball(0.02 + 0.15 * (1 - t), n % 5 === 0 ? "#f7e3c4" : "#e0a878", "#fbeed8", 9, 7).translate(Math.cos(a) * r * 0.55, 0.34 + t * 0.42, Math.sin(a) * r * 0.55); }),
      paint(new THREE.SphereGeometry(0.17, 14, 10).scale(0.7, 1.5, 0.6), "#f1a394", "#fbd3c4").rotateZ(-0.25).translate(0.13, 0.27, 0.09),
    ]);
    case 4: {
      const parts = [ball(0.13, "#e2703f", "#f59b5e", 12, 9).scale(1, 1, 0.5)];
      for (let arm = 0; arm < 5; arm += 1) for (let n = 0; n < 9; n += 1) { const t = n / 9; const a = (arm / 5) * Math.PI * 2 + Math.PI / 2; const d = 0.08 + t * 0.32; parts.push(ball(0.095 * (1 - t * 0.72), "#e2703f", "#f7a566", 9, 7).scale(1, 1, 0.55).translate(Math.cos(a) * d, Math.sin(a) * d, 0), ball(0.017, "#ffe0b8", "#fff0d6", 5, 4).translate(Math.cos(a) * d, Math.sin(a) * d, 0.05 * (1 - t * 0.6))); }
      return merge(parts).translate(0, 0.44, 0);
    }
    case 5: {
      const parts = [ball(0.31, "#7d5f8f", "#b79ac6", 24, 16).scale(1, 0.66, 1)];
      for (let r = 0; r < 10; r += 1) for (let n = 1; n < 8; n += 1) { const p = (n / 8) * Math.PI; const a = (r / 10) * Math.PI * 2; parts.push(ball(0.024, "#e6d3ee", "#f6ecfa", 6, 5).translate(Math.sin(p) * Math.cos(a) * 0.31, Math.cos(p) * 0.205, Math.sin(p) * Math.sin(a) * 0.31)); }
      return merge(parts).rotateX(0.35).translate(0, 0.36, 0);
    }
    case 6: return spiral(1.75, 1.05, 0.2, 0, ["#f1dfc8", "#fffaf0"], 4, "#b9603d").translate(0, 0.42, 0);
    default: return merge([paint(lumpy(0.36, 2, 0.1, 6, true).scale(1.05, 1, 0.35), "#8a8378", "#aca493").translate(0, 0, -0.1), spiral(3.1, 1, 0.088, 0, ["#9b7a4d", "#d8bd85"], 2)]).translate(0, 0.42, 0);
  }
}

const PETALS: readonly { petals: number; long: number; wide: number; low: string; high: string; heart: string; heartSize: number; layers: number; cup: number }[] = [
  { petals: 15, long: 0.25, wide: 0.05, low: "#f7f4ea", high: "#ffffff", heart: "#f3b72f", heartSize: 0.1, layers: 1, cup: 0.12 },
  { petals: 0, long: 0, wide: 0, low: "", high: "", heart: "", heartSize: 0, layers: 0, cup: 0 },
  { petals: 5, long: 0.3, wide: 0.16, low: "#c62f4c", high: "#f2687c", heart: "#ffe08a", heartSize: 0.04, layers: 1, cup: 0.3 },
  { petals: 20, long: 0.24, wide: 0.05, low: "#e79a1f", high: "#ffcf3f", heart: "#6b4426", heartSize: 0.17, layers: 2, cup: 0.1 },
  { petals: 6, long: 0.21, wide: 0.14, low: "#c9303a", high: "#ec5a5c", heart: "#f7cf57", heartSize: 0.08, layers: 2, cup: 0.6 },
  { petals: 0, long: 0, wide: 0, low: "", high: "", heart: "", heartSize: 0, layers: 0, cup: 0 },
  { petals: 4, long: 0.25, wide: 0.18, low: "#f2d13f", high: "#fff09a", heart: "#c5d45a", heartSize: 0.045, layers: 1, cup: 0.35 },
  { petals: 9, long: 0.27, wide: 0.055, low: "#e4e8dd", high: "#ffffff", heart: "#eed98a", heartSize: 0.09, layers: 2, cup: 0.05 },
];
function blossom(i: number): Part {
  const f = PETALS[i];
  const parts: Part[] = [];
  if (i === 1 || i === 5) {
    // Nodding bells on an arched stem.
    const lily = i === 1;
    const arc: P3[] = lily ? [[0, 0, 0], [0.02, 0.4, 0], [0.12, 0.68, 0], [0.3, 0.78, 0], [0.44, 0.72, 0]] : [[0, 0, 0], [0, 0.45, 0], [0.08, 0.68, 0], [0.2, 0.7, 0]];
    for (let n = 0; n < arc.length - 1; n += 1) parts.push(limb(arc[n], arc[n + 1], 0.018, 0.015, C.stem, C.leafPale));
    const bells: [number, number, number][] = lily ? [[0.1, 0.6, 0.09], [0.2, 0.64, 0.085], [0.31, 0.67, 0.075], [0.41, 0.63, 0.062]] : [[0.21, 0.62, 0.17]];
    for (const [x, y, r] of bells) {
      if (lily) parts.push(lathe([[0, r], [r * 0.7, r * 0.75], [r, 0], [r * 0.8, -r * 0.5], [r * 1.1, -r * 0.85]], "#eef3ea", "#ffffff", 12).translate(x, y, 0));
      else for (let p = 0; p < 6; p += 1) parts.push(paint(new THREE.SphereGeometry(1, 9, 7).scale(0.065, 0.16, 0.025).translate(0, -0.13, 0), p % 2 ? "#cfe3c4" : "#f4f7f4", "#ffffff").rotateX(p % 2 ? 0.16 : 0.5).rotateY((p / 6) * Math.PI * 2).translate(x, y + 0.06, 0));
    }
    for (const s of [-1, 1]) parts.push(blade(0.62, lily ? 0.13 : 0.045, C.pine[0], C.leaf[1]).rotateZ(s * 0.32).translate(s * 0.03, 0, -0.04));
    return merge(parts).translate(-0.12, 0.02, 0);
  }
  for (let layer = 0; layer < f.layers; layer += 1) for (let p = 0; p < f.petals; p += 1) {
    const size = 1 - layer * 0.25;
    const petal = new THREE.SphereGeometry(1, 9, 7).scale(f.wide * size, f.long * 0.55 * size, 0.018).translate(0, f.long * 0.6 * size + f.heartSize * 0.5, 0);
    parts.push(paint(petal, f.low, f.high, layer * 0.03).rotateX(f.cup + layer * 0.22).rotateZ(((p + layer * 0.5) / f.petals) * Math.PI * 2).translate(0, 0, 0.012 * layer));
  }
  parts.push(paint(lumpy(f.heartSize, 3, 0.08, 3).scale(1, 1, 0.55), f.heart, f.heart).translate(0, 0, 0.04));
  if (i === 2) parts.push(limb([0, 0, 0], [0.05, 0.04, 0.32], 0.018, 0.012, "#ffd0a0", "#ffe08a"), ...[0, 1, 2, 3].map((n) => ball(0.024, "#ffd35a", "#ffe89a", 6, 5).translate(0.05 + Math.cos(n * 1.6) * 0.03, 0.04 + Math.sin(n * 1.6) * 0.03, 0.27 + n * 0.02)));
  const head = merge(parts).rotateX(-0.12).translate(0, 0.62, 0.05);
  return merge([head, limb([0, 0, 0], [0, 0.62, 0], 0.022, 0.02, C.stem, C.leafPale), blade(0.3, 0.07, C.leaf[0], C.leaf[3]).rotateZ(-0.9).translate(0, 0.14, 0), blade(0.26, 0.06, C.leaf[0], C.leaf[3]).rotateZ(0.9).translate(0, 0.22, 0)]);
}

const FISH: readonly { back: string; belly: string; mark: string; pattern: "plain" | "spots" | "bands" | "patch"; tall: number; tail: number; fin: number }[] = [
  { back: "#a9a88c", belly: "#e9e5cf", mark: "#8c8a70", pattern: "plain", tall: 0.6, tail: 0.75, fin: 0.6 },
  { back: "#7d8f86", belly: "#f3e7d8", mark: "#4c5b62", pattern: "spots", tall: 0.72, tail: 1, fin: 0.9 },
  { back: "#ef7b26", belly: "#f79a45", mark: "#ffffff", pattern: "bands", tall: 1, tail: 0.8, fin: 1 },
  { back: "#8d8348", belly: "#d9cd95", mark: "#6d6538", pattern: "plain", tall: 1.05, tail: 1, fin: 1.1 },
  { back: "#fbf6ee", belly: "#ffffff", mark: "#e2492c", pattern: "patch", tall: 0.85, tail: 1.15, fin: 1 },
  { back: "#9fb8c9", belly: "#eef6fb", mark: "#7f9cb2", pattern: "plain", tall: 0.52, tail: 0.85, fin: 0.6 },
  { back: "#3d49b8", belly: "#7b58d0", mark: "#d64f8f", pattern: "plain", tall: 0.72, tail: 2.1, fin: 2.4 },
  { back: "#3f6fae", belly: "#dbe9f5", mark: "#2f568c", pattern: "plain", tall: 0.55, tail: 1.15, fin: 0.8 },
];
function fish(i: number): Part {
  const f = FISH[i];
  const body = new THREE.SphereGeometry(0.34, 40, 26);
  const position = body.getAttribute("position");
  for (let n = 0; n < position.count; n += 1) {
    const t = position.getX(n) / 0.34;
    const pinch = t < 0 ? 1 - Math.abs(t) ** 1.6 * 0.62 : 1 - t ** 4 * 0.12;
    position.setXYZ(n, position.getX(n) * 1.16, position.getY(n) * f.tall * pinch, position.getZ(n) * 0.5 * pinch);
  }
  body.computeVertexNormals();
  const painted = paint(body, f.belly, f.back);
  const at = painted.getAttribute("position");
  const color = painted.getAttribute("color");
  const c = new THREE.Color();
  for (let n = 0; n < at.count; n += 1) {
    const x = at.getX(n);
    const y = at.getY(n);
    const hit = f.pattern === "bands" ? [0.17, -0.06, -0.29].some((b) => Math.abs(x - b) < 0.045)
      : f.pattern === "spots" ? y > -0.03 && Math.sin(x * 34) * Math.sin(y * 40 + 1) > 0.52
        : f.pattern === "patch" ? y > -0.02 && Math.sin(x * 11 + 1.2) + Math.sin(y * 17) * 0.5 > 0.35 : false;
    if (hit) { c.set(f.mark); color.setXYZ(n, c.r, c.g, c.b); }
  }
  const fin = f.pattern === "bands" ? f.back : f.mark;
  const parts = [painted];
  for (const s of [-1, 1]) {
    parts.push(paint(new THREE.SphereGeometry(1, 12, 8).scale(0.17 * f.tail, 0.075 * Math.max(1, f.tail * 0.8), 0.014).translate(-0.13 * f.tail, 0, 0), fin, f.belly).rotateZ(s * -0.55).translate(-0.33, 0, 0));
    parts.push(ball(0.04, "#ffffff", "#ffffff", 10, 8).translate(0.27, 0.035 * f.tall, s * 0.105), ball(0.024, "#23262e", "#23262e", 8, 6).translate(0.285, 0.035 * f.tall, s * 0.13));
    const wing = i === 7 ? 2.6 : 1;
    parts.push(paint(new THREE.SphereGeometry(1, 10, 7).scale(0.085 * wing, 0.045 * wing, 0.012).translate(-0.07 * wing, 0, 0), fin, f.belly).rotateY(s * 0.7).rotateZ(i === 7 ? -0.35 : 0.4).translate(0.1, -0.03, s * 0.14));
  }
  parts.push(paint(new THREE.SphereGeometry(1, 12, 8).scale(0.16, 0.085 * f.fin, 0.014), fin, f.belly).translate(-0.02, 0.33 * f.tall, 0), paint(new THREE.SphereGeometry(1, 10, 7).scale(0.09, 0.06 * f.fin, 0.012), fin, f.belly).translate(-0.12, -0.27 * f.tall, 0));
  return merge(parts).rotateZ(0.12).rotateY(-0.35).translate(0.04, 0.46, 0);
}

const FEATHERS: readonly { low: string; high: string; band: string; bands: number; wide: number; eye?: boolean; tip?: string }[] = [
  { low: "#c8a67d", high: "#8d6643", band: "#5e432e", bands: 3, wide: 0.12 },
  { low: "#2c2c31", high: "#36363c", band: "#f5f3ee", bands: 6, wide: 0.12 },
  { low: "#ffffff", high: "#c9d2d9", band: "#c9d2d9", bands: 0, wide: 0.14, tip: "#3b4048" },
  { low: "#ffffff", high: "#f3f1ec", band: "#f3f1ec", bands: 0, wide: 0.15, tip: "#23252b" },
  { low: "#d99a57", high: "#a85e2b", band: "#4b2b1a", bands: 9, wide: 0.09 },
  { low: "#ffffff", high: "#f6f8fa", band: "#9ba4ac", bands: 4, wide: 0.15 },
  { low: "#7fa547", high: "#3f8d6a", band: "#7fa547", bands: 0, wide: 0.17, eye: true },
  { low: "#ffffff", high: "#fbfbfb", band: "#ffffff", bands: 0, wide: 0.13, tip: "#c93a3a" },
];
function feather(i: number): Part {
  const f = FEATHERS[i];
  const outline: [number, number][] = [];
  for (let n = 0; n <= 14; n += 1) { const t = n / 14; outline.push([f.wide * Math.sin(Math.PI * t ** 0.8) * (n % 4 === 3 ? 0.86 : 1), t * 0.78]); }
  for (let n = 13; n > 0; n -= 1) { const t = n / 14; outline.push([-f.wide * 0.8 * Math.sin(Math.PI * t ** 0.8) * (n % 5 === 2 ? 0.84 : 1), t * 0.78]); }
  const vane = slab(outline, 0.014, f.low, f.high, 0.8, (x, y) => {
    if (f.eye) { const d = Math.hypot(x * 1.15, y - 0.55); if (d < 0.05) return "#23306f"; if (d < 0.085) return "#2f9fb0"; if (d < 0.115) return "#c9a03f"; }
    if (f.tip && y > 0.62) return f.tip;
    if (f.bands && (y * f.bands * 1.28 + Math.abs(x) * 1.6) % 1 < 0.32 && y > 0.1) return f.band;
    return null;
  });
  return merge([vane, limb([0, -0.17, 0.007], [0, 0.72, 0.007], 0.014, 0.005, "#efe4cf", "#d8c7a6")]).rotateX(-0.12).rotateZ(-0.42).translate(-0.18, 0.2, 0);
}

const GEMS: readonly { low: string; high: string; shape: "cluster" | "drop" | "pearl" | "cut" | "stone" }[] = [
  { low: "#e08fa5", high: "#ffd9e2", shape: "cluster" }, { low: "#c4701c", high: "#ffc25a", shape: "drop" }, { low: "#d9cfd4", high: "#ffffff", shape: "pearl" },
  { low: "#d99a1e", high: "#ffe27a", shape: "cluster" }, { low: "#7f1530", high: "#d6455c", shape: "cut" }, { low: "#58aecb", high: "#d3f4fb", shape: "cut" },
  { low: "#6b3fa8", high: "#c8a5f0", shape: "cluster" }, { low: "#a7d5e0", high: "#ffe6f2", shape: "stone" },
];
function gem(i: number): Part {
  const g = GEMS[i];
  if (g.shape === "cluster") {
    const parts = [paint(lumpy(0.3, 2, 0.16, i, true).scale(1.1, 0.42, 0.9), C.rock[0], C.rock[1]).translate(0, 0.1, 0)];
    for (const [x, z, h, tiltX, tiltZ, r] of [[0, 0, 0.62, 0, 0, 0.12], [0.16, 0.04, 0.44, 0.1, -0.35, 0.09], [-0.16, 0.05, 0.48, 0.05, 0.32, 0.095], [0.04, 0.17, 0.32, 0.45, -0.08, 0.075], [-0.05, -0.15, 0.4, -0.35, 0.1, 0.085], [0.24, -0.08, 0.28, -0.2, -0.6, 0.065]] as const) {
      const prism = merge([paint(new THREE.CylinderGeometry(r, r * 0.9, h * 0.75, 6), g.low, g.high).translate(0, h * 0.375, 0), paint(new THREE.ConeGeometry(r, h * 0.28, 6), g.high, "#ffffff").translate(0, h * 0.89, 0)]);
      parts.push(facet(prism).rotateX(tiltX).rotateZ(tiltZ).translate(x, 0.12, z));
    }
    return merge(parts);
  }
  if (g.shape === "cut") return facet(merge([paint(new THREE.CylinderGeometry(0.2, 0.34, 0.14, 8), g.high, "#ffffff").translate(0, 0.62, 0), paint(new THREE.CylinderGeometry(0.34, 0.02, 0.44, 8), g.low, g.high).translate(0, 0.33, 0)])).rotateX(0.25);
  if (g.shape === "pearl") return merge([ball(0.21, g.low, g.high, 28, 20).translate(0, 0.36, 0.06), ...[-1, 1].map((s) => paint(new THREE.SphereGeometry(0.36, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.42, 0.9), s < 0 ? "#b9a79a" : "#cbb8ab", "#efe4da").rotateX(s < 0 ? Math.PI : -0.75).translate(0, s < 0 ? 0.2 : 0.32, s < 0 ? 0.05 : -0.16))]);
  const stone = paint(lumpy(0.32, 4, 0.05, i).scale(1.05, 0.86, 0.72), g.low, g.high).translate(0, 0.36, 0);
  if (g.shape === "stone") {
    const color = stone.getAttribute("color");
    const at = stone.getAttribute("position");
    const c = new THREE.Color();
    for (let n = 0; n < color.count; n += 1) { c.setHSL((0.45 + Math.sin(at.getX(n) * 9 + at.getY(n) * 7) * 0.22 + Math.sin(at.getZ(n) * 13) * 0.12 + 1) % 1, 0.55, 0.82); color.setXYZ(n, c.r, c.g, c.b); }
    return stone;
  }
  return merge([stone, ball(0.035, "#5a2f12", "#5a2f12", 8, 6).scale(1, 1.6, 0.8).translate(0.04, 0.38, 0.22), ...[-1, 1].map((s) => limb([0.04, 0.38, 0.225], [0.04 + s * 0.07, 0.42, 0.23], 0.006, 0.004, "#5a2f12", "#5a2f12"))]);
}
/** Flat faces, for cut stones. */
function facet(part: Part): Part {
  part.deleteAttribute("normal");
  part.computeVertexNormals();
  return part;
}

function keepsake(i: number): Part {
  switch (i) {
    case 0: {
      const parts = [lathe([[0, 0.34], [0.2, 0.33], [0.23, 0.26], [0.24, 0.1], [0.46, 0.05], [0.47, 0.07], [0.25, 0.13]], "#d9b05c", "#f3d791", 36), paint(new THREE.CylinderGeometry(0.247, 0.25, 0.08, 36, 1, true), "#c8505f").translate(0, 0.17, 0)];
      for (const s of [-1, 1]) parts.push(paint(new THREE.SphereGeometry(1, 9, 7).scale(0.09, 0.05, 0.03), "#c8505f", "#e2788a").rotateZ(s * 0.5).translate(s * 0.08, 0.17, 0.26));
      return merge(parts).rotateX(0.35).translate(0, 0.2, 0);
    }
    case 1: {
      const parts = [cyl(0.36, 0.36, 0.1, "#a87a2f", "#e5bd62", 36), cyl(0.31, 0.31, 0.02, "#fdf6e4", "#fdf6e4", 36).translate(0, 0.055, 0)];
      for (let n = 0; n < 12; n += 1) parts.push(paint(new THREE.BoxGeometry(0.014, 0.008, n % 3 ? 0.035 : 0.07), "#6b563a").translate(0, 0.068, 0.265).rotateY((n / 12) * Math.PI * 2));
      parts.push(paint(new THREE.ConeGeometry(0.045, 0.23, 4).rotateX(Math.PI / 2).scale(1, 0.25, 1), "#cf4436").translate(0, 0.08, 0.11).rotateY(0.5), paint(new THREE.ConeGeometry(0.045, 0.23, 4).rotateX(-Math.PI / 2).scale(1, 0.25, 1), "#46525c").translate(0, 0.08, -0.11).rotateY(0.5), ball(0.03, "#e5bd62", "#fbe09a", 10, 8).translate(0, 0.085, 0), paint(new THREE.TorusGeometry(0.075, 0.02, 7, 18).rotateX(Math.PI / 2), "#a87a2f", "#e5bd62").translate(0, 0, -0.43));
      return merge(parts).rotateX(1.05).translate(0, 0.45, 0);
    }
    case 2: {
      const parts: Part[] = [];
      for (let n = 0; n < 30; n += 1) { const a = Math.PI * (0.12 + (n / 29) * 0.76); parts.push(ball(0.028, n % 2 ? "#f7ead8" : "#e8c9b4", "#ffffff", 8, 6).translate(Math.cos(a) * 0.36, 0.78 - Math.sin(a) * 0.52, 0)); }
      for (const [x, y, s] of [[0, 0.17, 1], [-0.16, 0.22, 0.72], [0.16, 0.22, 0.72]] as const) for (let n = -3; n <= 3; n += 1) parts.push(paint(new THREE.SphereGeometry(1, 7, 6).scale(0.03 * s, 0.11 * s, 0.035 * s).translate(0, 0.09 * s, 0), n % 2 ? "#ef9d8c" : "#fbc9b8", "#fff0e6").rotateZ(-n * 0.26).translate(x, y - 0.14, 0.02));
      return merge(parts).translate(0, 0.06, 0);
    }
    case 3: {
      const parts = [cyl(0.36, 0.28, 0.24, "#a87541", "#d3a166", 28).scale(1, 1, 0.72).translate(0, 0.13, 0)];
      for (let row = 0; row < 4; row += 1) for (let n = 0; n < 22; n += 1) { const a = ((n + (row % 2) / 2) / 22) * Math.PI * 2; const r = 0.295 + row * 0.021; parts.push(ball(0.036, "#b98449", "#e3ba7c", 6, 5).scale(1.2, 0.7, 0.8).translate(Math.cos(a) * r, 0.05 + row * 0.06, Math.sin(a) * r * 0.72)); }
      parts.push(paint(new THREE.TorusGeometry(0.31, 0.024, 7, 26, Math.PI), "#a87541", "#d3a166").translate(0, 0.24, 0));
      for (const [x, z, t] of [[-0.12, 0.04, 0.5], [0.13, 0.02, -0.4], [0, -0.08, 0.1]] as const) parts.push(paint(new THREE.SphereGeometry(0.12, 14, 10).scale(0.8, 0.75, 1.5), "#c47a35", "#edb86a").rotateY(t).translate(x, 0.29, z));
      return merge(parts);
    }
    case 4: return merge([
      lathe([[0, 0.1], [0.1, 0.1], [0.24, 0.22], [0.28, 0.44], [0.26, 0.44], [0.2, 0.22], [0, 0.17]], "#dfe8ec", "#ffffff", 32), lathe([[0, 0.06], [0.2, 0.06], [0.4, 0.12], [0.4, 0.135], [0.2, 0.085], [0, 0.085]], "#cfdde4", "#ffffff", 32),
      cyl(0.245, 0.24, 0.01, "#a8672c", "#c98540", 28).translate(0, 0.38, 0), paint(new THREE.TorusGeometry(0.1, 0.022, 7, 18), "#e9f0f3", "#ffffff").translate(0.33, 0.31, 0),
      ...Array.from({ length: 7 }, (_, n) => { const a = n * 0.9; return ball(0.032, n % 2 ? "#5d8fc4" : "#dd7787", "#a8c8e8", 7, 5).scale(1, 1, 0.5).rotateY(Math.PI / 2 - a).translate(Math.cos(a) * 0.268, 0.32, Math.sin(a) * 0.268); }),
    ]);
    case 5: {
      const mitt = (s: number): Part => merge([
        paint(lumpy(0.17, 4, 0.02, 2).scale(0.95, 1.28, 0.5), "#3f7f9a", "#79b4c9").translate(0, 0.45, 0), paint(new THREE.SphereGeometry(0.075, 12, 9).scale(0.8, 1.3, 0.6), "#4a8aa4", "#79b4c9").rotateZ(s * 0.6).translate(-s * 0.17, 0.4, 0),
        ...Array.from({ length: 13 }, (_, n) => { const a = (n / 13) * Math.PI * 2; return limb([Math.cos(a) * 0.13, 0.13, Math.sin(a) * 0.075], [Math.cos(a) * 0.14, 0.29, Math.sin(a) * 0.08], 0.027, 0.027, "#f4ede0", "#fffaf0"); }),
        ...[0, 1, 2].map((n) => paint(new THREE.BoxGeometry(0.15, 0.018, 0.012), "#fffaf0").rotateZ((n * Math.PI) / 3).translate(0, 0.48, 0.088)),
      ]);
      return merge([mitt(1).rotateZ(0.16).translate(-0.2, 0, 0), mitt(-1).rotateZ(-0.16).translate(0.2, 0.02, 0.02)]);
    }
    case 6: {
      const parts = [paint(box(0.5, 0.62, 0.05, 0.03), "#5c2f3d", "#8a4a58").translate(0, 0.42, 0.075), paint(box(0.5, 0.62, 0.05, 0.03), "#5c2f3d", "#8a4a58").translate(0, 0.42, -0.075), paint(box(0.46, 0.57, 0.11, 0.01), "#efe2c4", "#fff8e4").translate(0.015, 0.42, 0), paint(box(0.05, 0.62, 0.18, 0.02), "#4c2532", "#73394a").translate(-0.24, 0.42, 0)];
      parts.push(paint(box(0.1, 0.035, 0.2, 0.01), "#d9a94a").translate(0.22, 0.42, 0), paint(box(0.24, 0.15, 0.012, 0.01), "#f4e3b8").translate(0.02, 0.54, 0.104));
      // A small lighthouse pressed into the cover.
      parts.push(paint(new THREE.CylinderGeometry(0.024, 0.044, 0.15, 10).scale(1, 1, 0.3), "#e5c069").translate(0.02, 0.32, 0.104), ball(0.03, "#ffe08a", "#fff3c4", 8, 6).scale(1, 1, 0.4).translate(0.02, 0.42, 0.104));
      return merge(parts).rotateY(-0.35);
    }
    default: {
      const parts = [paint(new THREE.TorusGeometry(0.15, 0.036, 10, 28), "#b07d28", "#f3cd6a").translate(0, 0.72, 0), cyl(0.032, 0.032, 0.48, "#a87423", "#ecc25c", 12).translate(0, 0.34, 0), ...[0.5, 0.56].map((y) => paint(new THREE.TorusGeometry(0.036, 0.018, 7, 14).rotateX(Math.PI / 2), "#f3cd6a").translate(0, y, 0))];
      parts.push(paint(box(0.17, 0.05, 0.045, 0.01), "#b07d28", "#ecc25c").translate(0.09, 0.13, 0), paint(box(0.12, 0.05, 0.045, 0.01), "#b07d28", "#ecc25c").translate(0.07, 0.22, 0), paint(box(0.035, 0.08, 0.045, 0.01), "#c9932f").translate(0.16, 0.11, 0));
      for (let n = 0; n < 5; n += 1) parts.push(ball(0.036, "#ffe08a", "#fff6cf", 8, 6).translate(Math.cos((n / 5) * 6.283 + 1.57) * 0.06, 0.72 + Math.sin((n / 5) * 6.283 + 1.57) * 0.06, 0));
      return merge(parts).rotateZ(-0.35).translate(-0.12, 0.05, 0);
    }
  }
}

const BUILDERS: Record<FindKind, (i: number) => Part> = { butterfly, shell, flower: blossom, fish, feather, gem, keepsake };
export function buildFind(find: number): Part {
  const kind = find % FINDS_PER_ISLAND === FINDS_PER_ISLAND - 1 ? "keepsake" : FIND_KINDS[find % FINDS_PER_ISLAND];
  return BUILDERS[kind](findIsland(find));
}
