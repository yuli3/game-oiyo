import { MALLOW_ART } from "./mallow-isle-art";
import { ISLANDS, type IslandId } from "./mallow-isle-idle";

/** How each of the eight islands looks: one light, one sea, one kind of ground. The first is the original meadow. */

const C = MALLOW_ART.palette;

export type Drift = "petals" | "leaves" | "snow" | "fireflies" | "steam" | "puffs";
export interface IsleTheme {
  readonly id: IslandId;
  /** Terrain variant: slides the hills. 0 is the original shape. */
  readonly terrain: number;
  readonly sky: { readonly top: string; readonly mid: string; readonly haze: string };
  readonly cloud: string;
  readonly stars: boolean;
  readonly sea: { readonly shallow: string; readonly sea: string; readonly deep: string; readonly foam: string };
  readonly ground: { readonly low: string; readonly high: string; readonly tip: string; readonly sand: string; readonly path: string; readonly rock: readonly [string, string] };
  /** Share of the usual grass, 0..1. */
  readonly grass: number;
  readonly light: { readonly sun: string; readonly power: number; readonly at: readonly [number, number, number]; readonly fill: number; readonly bounce: string; readonly skyLight: string; readonly exposure: number };
  /** Tree shapes (0 round, 1 blossom, 2 pine, 3 palm) with their leaf colours. */
  readonly trees: readonly { readonly shape: 0 | 1 | 2 | 3; readonly leaf?: readonly string[] }[];
  readonly treeCount: number;
  readonly drift: Drift;
}

const DAY = { sun: C.sun, power: 2.9, at: [-13, 19, 9], fill: 1.35, bounce: C.groundBounce, skyLight: C.skyLight, exposure: 1.08 } as const;
const MEADOW = { low: C.grassLow, high: C.grassHigh, tip: C.grassTip, sand: C.sand, path: C.path, rock: [C.rock[0], C.rock[1]] } as const;
const SEA = { shallow: "#a5e6d6", sea: C.sea, deep: C.seaDeep, foam: C.foam } as const;

const THEMES: Record<IslandId, Omit<IsleTheme, "id">> = {
  mallow: {
    terrain: 0, sky: { top: C.skyTop, mid: C.sky, haze: C.haze }, cloud: "#ffffff", stars: false, sea: SEA, ground: MEADOW, grass: 1, light: DAY,
    trees: [], treeCount: 0, drift: "petals",
  },
  pine: {
    terrain: 11, sky: { top: "#5b9fb0", mid: "#a9cfc9", haze: "#e3ead8" }, cloud: "#f4f3e8", stars: false,
    sea: { shallow: "#9fd3c0", sea: "#4fa0a0", deep: "#2c6f80", foam: "#eef8ef" },
    ground: { low: "#5f8a4a", high: "#83a556", tip: "#a8bf6a", sand: "#cdb78f", path: "#a98962", rock: ["#8c8577", "#b9b09c"] }, grass: 0.8,
    light: { ...DAY, sun: "#ffe2b0", power: 2.6, at: [-15, 14, 6], bounce: "#5c7a5e" },
    trees: [{ shape: 2 }, { shape: 2, leaf: ["#2f6650", "#67996a"] }, { shape: 0, leaf: ["#8a9a45", "#b6b75a", "#a1a94e", "#c4c26a"] }], treeCount: 17, drift: "leaves",
  },
  sunset: {
    terrain: 23, sky: { top: "#5d7fb0", mid: "#f3a883", haze: "#ffd9a8" }, cloud: "#ffd6c0", stars: false,
    sea: { shallow: "#ffd3a6", sea: "#d98e88", deep: "#6d6f9f", foam: "#fff0dc" },
    ground: { low: "#a9ae5c", high: "#c9c274", tip: "#e2d58c", sand: "#f0cf9c", path: "#e6bd86", rock: ["#a98676", "#d3b096"] }, grass: 0.5,
    light: { sun: "#ffb676", power: 3.1, at: [-18, 9, -6], fill: 1.25, bounce: "#b07a6a", skyLight: "#ffd9c0", exposure: 1.04 },
    trees: [{ shape: 3 }, { shape: 3, leaf: ["#7d9a4a", "#b9c569"] }], treeCount: 11, drift: "petals",
  },
  windmill: {
    terrain: 37, sky: { top: "#4a9fd2", mid: "#a5d8ea", haze: "#f3f1dc" }, cloud: "#ffffff", stars: false,
    sea: { shallow: "#b0e4e0", sea: "#5bb7d2", deep: "#2f86b0", foam: "#f5fdff" },
    ground: { low: "#a9ae4f", high: "#d0c063", tip: "#ecd983", sand: "#ecd6a8", path: "#d2ae7c", rock: ["#aa9d88", "#d8cbb2"] }, grass: 1,
    light: { ...DAY, power: 3.1, at: [-10, 21, 10] },
    trees: [{ shape: 0 }, { shape: 0, leaf: ["#8fae4b", "#c0cf66", "#a7bf57", "#d3d97d"] }], treeCount: 7, drift: "petals",
  },
  spring: {
    terrain: 41, sky: { top: "#7fa6b8", mid: "#d3dcd2", haze: "#f3e6d3" }, cloud: "#fff3e6", stars: false,
    sea: { shallow: "#bfe5da", sea: "#6fb3b0", deep: "#3f7f8e", foam: "#fbf8ef" },
    ground: { low: "#8d9a52", high: "#b3ac62", tip: "#cdb96f", sand: "#dcc7a2", path: "#b99f7d", rock: ["#7f7a75", "#b0a89e"] }, grass: 0.6,
    light: { ...DAY, sun: "#ffdcae", power: 2.7, at: [-14, 15, 8], bounce: "#8a6f5a" },
    trees: [{ shape: 0, leaf: ["#c9502f", "#e98544", "#d9683a", "#f0a45a"] }, { shape: 0, leaf: ["#d98a2f", "#f0bd55", "#e3a141", "#f6d078"] }], treeCount: 11, drift: "steam",
  },
  snow: {
    terrain: 53, sky: { top: "#7fb2d8", mid: "#c6e1ee", haze: "#f0f5f8" }, cloud: "#f7fbff", stars: false,
    sea: { shallow: "#cdeef2", sea: "#7fbdd4", deep: "#3f7ba6", foam: "#ffffff" },
    ground: { low: "#dfe9f2", high: "#f7fafd", tip: "#ffffff", sand: "#cfdde8", path: "#c3cfdb", rock: ["#8f9db0", "#cfd8e2"] }, grass: 0,
    light: { sun: "#fff1dc", power: 2.3, at: [-13, 15, 9], fill: 1.05, bounce: "#8fb0c8", skyLight: "#eaf4ff", exposure: 0.98 },
    trees: [{ shape: 2, leaf: ["#7fa7a5", "#f4f9fc"] }, { shape: 2, leaf: ["#94b6b8", "#ffffff"] }], treeCount: 15, drift: "snow",
  },
  lantern: {
    terrain: 67, sky: { top: "#232a58", mid: "#5b4f8d", haze: "#e59a80" }, cloud: "#a98fb8", stars: true,
    sea: { shallow: "#8f88b8", sea: "#4c5590", deep: "#262d5c", foam: "#e9d3df" },
    ground: { low: "#4f6b58", high: "#6f8a66", tip: "#97a878", sand: "#a8957f", path: "#9b826c", rock: ["#5f6078", "#8d8a9d"] }, grass: 0.8,
    light: { sun: "#ffb58a", power: 1.6, at: [-17, 9, 6], fill: 1.15, bounce: "#4a4a78", skyLight: "#b3a9e6", exposure: 1.16 },
    trees: [{ shape: 1 }, { shape: 0, leaf: ["#4c7060", "#7c9a72", "#5f836a", "#92ab7e"] }], treeCount: 11, drift: "fireflies",
  },
  cloud: {
    terrain: 79, sky: { top: "#6fa5e6", mid: "#cfd6fb", haze: "#ffeaf2" }, cloud: "#ffffff", stars: true,
    sea: { shallow: "#ffffff", sea: "#f3eefb", deep: "#d8d9f4", foam: "#ffffff" },
    ground: { low: "#a9d6c0", high: "#c8e8cf", tip: "#e6f7dc", sand: "#fdf3f7", path: "#f3dbe4", rock: ["#cbbfe0", "#f0e8fa"] }, grass: 0.9,
    light: { sun: "#fff0d6", power: 2.6, at: [-12, 19, 9], fill: 1.25, bounce: "#c9b8e2", skyLight: "#fbf4ff", exposure: 1.02 },
    trees: [{ shape: 0, leaf: ["#e6b9e0", "#fbe2f3", "#f1cdea", "#ffffff"] }, { shape: 0, leaf: ["#b6cdf3", "#e6f0ff", "#cbdcf8", "#ffffff"] }], treeCount: 10, drift: "puffs",
  },
};

export const isleTheme = (island: number): IsleTheme => ({ id: ISLANDS[island], ...THEMES[ISLANDS[island]] });
