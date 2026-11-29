/** The robot mower, the hedge and the flower bed of Lawn Glide (shared by the game and its key art). */
import type { PixelArt } from "./pixel-kit";

export const GRASS = { tall: "#69db7c", tallDark: "#51cf66", cut: "#b2f2bb", cutStripe: "#d3f9d8" };

export const MOWER_ART: PixelArt = {
  palette: { r: "#fa5252", d: "#c92a2a", w: "#f8f9fa", k: "#212529", g: "#ced4da", y: "#ffd43b" },
  rows: ["...yy...", ".rrrrrr.", "rrwwwwrr", "rwkwwkwr", "rrrrrrrr", "drrrrrrd", "kk.gg.kk", "kk....kk"],
};

export const HEDGE_ART: PixelArt = {
  palette: { g: "#2b8a3e", l: "#37b24d", d: "#1b5e20" },
  rows: ["lglglglg", "gglgglgg", "lgdglgdg", "gglgglgg", "glgdglgd", "gglgglgg", "dgdgdgdg", "dddddddd"],
};

export const BED_ART: PixelArt = {
  palette: { b: "#8d5a3b", s: "#a0703f", p: "#f783ac", y: "#ffd43b", w: "#ffffff", g: "#37b24d" },
  rows: ["bbbbbbbb", "bpgbbygb", "bwpbywyb", "bbgbbgbb", "bygbbpgb", "bwybbwpb", "bgbbbbgb", "ssssssss"],
};
