/** The candies (one per weight), the cot star and the colours of Candy Mobile (shared by the game and its key art). */
import type { PixelArt } from "./pixel-kit";

/** Candy colours by weight 1–5. */
export const CANDY_COLORS = ["#ff8787", "#ffd43b", "#69db7c", "#4dabf7", "#b197fc"];

const cache = new Map<number, PixelArt>();
/** A wrapped sweet whose size grows with its weight, with that many white dots on it. */
export function candyArt(w: number): PixelArt {
  let a = cache.get(w);
  if (a) return a;
  const c = CANDY_COLORS[(w - 1) % CANDY_COLORS.length];
  // a dot for each unit of weight, over the middle two rows
  const spots = [[0, 1], [1, 6], [0, 4], [1, 3], [0, 7]].slice(0, w);
  const mid = [0, 1].map((r) => Array.from({ length: 8 }, (_, x) => (spots.some(([sr, sx]) => sr === r && sx === x) ? "w" : "c")).join(""));
  a = { palette: { k: "#495057", c, w: "#ffffff" }, rows: ["kk........kk", "kckkkkkkkkck", `kc${mid[0]}ck`, `kc${mid[1]}ck`, "kckkkkkkkkck", "kk........kk"] };
  cache.set(w, a);
  return a;
}

export const STAR_ART: PixelArt = {
  palette: { y: "#ffd43b", o: "#f08c00" },
  rows: ["...y...", "...y...", "yyyoyyy", ".yooy..", "..yoy..", ".yy.yy.", "y.....y"],
};
