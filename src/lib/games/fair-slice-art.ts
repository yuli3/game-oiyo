/** The knife, the cherry and the food colours of Fair Slice (shared by the game and its key art). */
import type { PixelArt } from "./pixel-kit";

/** Fill, rim and speckle colours, in FOODS order. */
export const FOOD_COLORS: Array<[string, string, string]> = [
  ["#f4c27a", "#b5651d", "#e8a85a"], // toast
  ["#ffd43b", "#d9480f", "#e03131"], // pizza
  ["#ffe066", "#f59f00", "#fab005"], // cheese
  ["#fff3bf", "#e67700", "#69db7c"], // sandwich
  ["#e8b36a", "#a0522d", "#5c3d1e"], // cookie
  ["#ffc9c9", "#e64980", "#ffffff"], // cake
  ["#ff6b6b", "#2f9e44", "#212529"], // melon
  ["#f2a65a", "#8d5a3b", "#c2410c"], // pie
  ["#f1d6a0", "#a16207", "#d4a373"], // cracker
  ["#ffd8a8", "#d9480f", "#ff8787"], // tart
  ["#b197fc", "#7048e8", "#e5dbff"], // jelly
  ["#f6c177", "#b45309", "#d97706"], // waffle
];

export const CHERRY_ART: PixelArt = {
  palette: { r: "#e03131", d: "#a51111", w: "#ffffff", g: "#2f9e44" },
  rows: ["...g..", "..g...", ".rrr..", "rrwrr.", "rrrrd.", ".rdd.."],
};

export const KNIFE_ART: PixelArt = {
  palette: { s: "#dee2e6", d: "#868e96", b: "#8d5a3b" },
  rows: ["s.......", "ss......", "sss.....", "dsss....", ".dsss...", "..dsss..", "...dbb..", "....bbb.", ".....bbb"],
};
