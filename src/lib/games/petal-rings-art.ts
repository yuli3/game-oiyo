/** The petal colours and the flower's middle of Petal Rings (shared by the game and its key art). */
import type { PixelArt } from "./pixel-kit";

export const PETAL_COLORS = ["#ff8787", "#ffd43b", "#74c0fc", "#b197fc", "#8ce99a", "#ffa94d"];

export const MIDDLE_ART: PixelArt = {
  palette: { y: "#fcc419", o: "#f08c00", w: "#fff3bf" },
  rows: [".yyyy.", "yywyyy", "yyyyoy", "yoyyyy", "yyyoyy", ".yyyy."],
};

export const BEE_ART: PixelArt = {
  palette: { y: "#ffd43b", k: "#212529", w: "#e7f5ff" },
  rows: ["..ww.ww.", "...wwww.", ".yykyyk.", "yykyykyy", ".yykyyk.", "..k..k.."],
};
