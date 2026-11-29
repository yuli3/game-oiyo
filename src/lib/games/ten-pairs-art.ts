/** The tile colours and the little pencil of Ten Pairs (shared by the game and its key art). */
import type { PixelArt } from "./pixel-kit";

export const TILE = { face: "#fff9db", edge: "#f59f00", ink: "#343a40", gone: "#e9ecef", goneInk: "#ced4da", pick: "#74c0fc", hint: "#b2f2bb" };

/** A colour per digit, for the numbers' ink. */
export const DIGIT_INK = ["", "#e03131", "#1971c2", "#2f9e44", "#9c36b5", "#e8590c", "#0c8599", "#c2255c", "#5c940d", "#495057"];

export const PENCIL_ART: PixelArt = {
  palette: { y: "#ffd43b", o: "#f08c00", p: "#ffa8a8", k: "#343a40", w: "#f1d6a0" },
  rows: ["pp......", "ppyy....", ".oyyy...", "..oyyy..", "...oyyy.", "....oyyw", ".....oww", "......wk"],
};
