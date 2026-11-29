/** The cone, the scoops, the chilli and the machine's spout of Cone Catch (shared by the game and its key art). */
import type { PixelArt } from "./pixel-kit";

/** Flavours: name key, scoop colour, highlight. */
export const FLAVOURS = [
  { key: "strawberry", c: "#ff8fab", h: "#ffc2d1" },
  { key: "vanilla", c: "#fff3bf", h: "#ffffff" },
  { key: "mint", c: "#8ce99a", h: "#d3f9d8" },
  { key: "chocolate", c: "#8d5a3b", h: "#b07a55" },
  { key: "blueberry", c: "#748ffc", h: "#bac8ff" },
];

const cache = new Map<number, PixelArt>();
export function scoopArt(f: number): PixelArt {
  let a = cache.get(f);
  if (!a) {
    const fl = FLAVOURS[f % FLAVOURS.length];
    a = { palette: { c: fl.c, h: fl.h, d: "#495057" }, rows: ["..dddd..", ".dhhccd.", "dhhcccccd".slice(0, 8), "dccccccd", "dccccccd", ".dccccd.", "d.dccd.d"] };
    cache.set(f, a);
  }
  return a;
}

export const CONE_ART: PixelArt = {
  palette: { o: "#e8a85a", d: "#b5651d", l: "#f4c27a" },
  rows: ["dooooooood", "dolodolodo".slice(0, 10), ".dooooood.", ".dlodolod.", "..doooood.", "..dlodod..", "...doood..", "...dlod...", "....dod...", "....dd...."].map((r) => r.padEnd(10, ".").slice(0, 10)),
};

export const CHILLI_ART: PixelArt = {
  palette: { r: "#e03131", d: "#a51111", g: "#2f9e44", w: "#ffc9c9" },
  rows: ["....gg", "...g..", "..rrr.", ".rwrrd", "rrrrd.", "rrrd..", ".rd..."],
};

export const SPOUT_ART: PixelArt = {
  palette: { s: "#ced4da", d: "#868e96", p: "#ff8fab" },
  rows: ["ssssssss", "sppppppS".replace("S", "s"), "ssssssss", "..dssd..", "..dssd..", "...dd..."],
};
