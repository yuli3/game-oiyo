/** The soda tap, the glass's rim and the bubbles of Fizz Fill (shared by the game and its key art). */
import type { PixelArt } from "./pixel-kit";

export const TAP_ART: PixelArt = {
  palette: { s: "#adb5bd", d: "#495057", l: "#e9ecef", r: "#fa5252", k: "#212529" },
  rows: ["..rrrr..", "..rrrr..", "...dd...", "sssssssl", "sllllsss", "ssssssss", "....dds.", "....dds.", "....kk.."],
};

export const BUBBLE_ART: PixelArt = {
  palette: { w: "#ffffff", b: "#e7f5ff" },
  rows: [".ww.", "wbbw", "wbbw", ".ww."],
};

export const STRAW_ART: PixelArt = {
  palette: { r: "#ff6b6b", w: "#ffffff" },
  rows: ["rw", "wr", "rw", "wr", "rw", "wr", "rw", "wr", "rw", "wr"],
};
