/** The wind-up key, the clock hand and the bolt of Cog Clock, and the gear colours (shared by the game and its key art). */
import type { PixelArt } from "./pixel-kit";

export const GEAR_COLORS = { brass: "#f59f00", brassDark: "#d9480f", spring: "#e03131", hand: "#1c7ed6", fixed: "#868e96", jam: "#495057" };

export const KEY_ART: PixelArt = {
  palette: { y: "#ffd43b", o: "#f08c00", k: "#5c3d00" },
  rows: [".yyy.yyy.", "yoooyoooy", "yo.oyo.oy", "yoooyoooy", ".yyyyyyy.", "....y....", "....y....", "...yyy...", "....y....", "...yyy..."],
};

export const HAND_ART: PixelArt = {
  palette: { k: "#212529", w: "#f8f9fa" },
  rows: ["...k...", "..kkk..", "..kwk..", "..kwk..", "..kwk..", "..kwk..", "...k...", "..kkk..", ".kk.kk.", "..kkk.."],
};

export const BOLT_ART: PixelArt = {
  palette: { s: "#ced4da", d: "#495057" },
  rows: [".ssss.", "sddsss", "ssddss", "sssdds", ".ssss."],
};
