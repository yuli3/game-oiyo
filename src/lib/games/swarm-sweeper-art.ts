/** Pixel art of Swarm Sweeper (shared by the game and its key art). All original. */
import type { PixelArt } from "./pixel-kit";

export const SHIP_ART: PixelArt = {
  palette: { w: "#e7f5ff", c: "#74c0fc", b: "#1c7ed6", d: "#1864ab", r: "#ff6b6b", o: "#ffd43b", y: "#fff3bf" },
  rows: [
    ".....w.....",
    "....wcw....",
    "....wcw....",
    "...wbcbw...",
    "...wbbbw...",
    "..wwbdbww..",
    ".rwwbdbwwr.",
    "rrwwbbbwwrr",
    "rr.wwwww.rr",
    "r...o.o...r",
    "....y.y....",
  ],
};

export const WING_ART: PixelArt = {
  palette: { w: "#e7f5ff", c: "#74c0fc", b: "#1c7ed6" },
  rows: ["..w..", ".wcw.", "wbcbw", "w.b.w"],
};

export const BLOB_ART: PixelArt = {
  palette: { g: "#2b8a3e", G: "#69db7c", l: "#d3f9d8", k: "#212529" },
  rows: [
    "...ggg...",
    "..gGGlg..",
    ".gGGGGlg.",
    ".gGkGkGg.",
    "gGGGGGGGg",
    "gGGGGGGGg",
    ".gGgGgGg.",
    "..g.g.g..",
  ],
};

export const PEBBLE_ART: PixelArt = {
  palette: { d: "#5c3d2e", m: "#a47148", l: "#d4a373" },
  rows: [".dmm.", "dmllm", "dmmlm", "ddmmd", ".ddd."],
};

export const ROCK_ART: PixelArt = {
  palette: { d: "#5c3d2e", m: "#a47148", l: "#d4a373", k: "#2b1d14", e: "#ffd43b" },
  rows: [
    "...dddd....",
    "..dmmllmd..",
    ".dmmmlllmd.",
    "dmmkmmmkmmd",
    "dmmemmmemmd",
    "dmmmmmmmmld",
    ".dmmdmmmmd.",
    ".ddmmmmdd..",
    "...dddd....",
  ],
};

export const BEE_ART: PixelArt = {
  palette: { y: "#fcc419", k: "#212529", w: "#e7f5ff", r: "#e03131" },
  rows: [
    ".ww...ww.",
    "wwww.wwww",
    ".wwykyww.",
    "..ykykk..",
    ".kykykyk.",
    ".ykykyky.",
    "..ykyky..",
    "...rkr...",
    "....k....",
  ],
};

export const SHELL_ART: PixelArt = {
  palette: { d: "#1864ab", b: "#4dabf7", l: "#d0ebff", w: "#ffffff", k: "#0b2545" },
  rows: [
    "...ddddd...",
    "..dblbbld..",
    ".dblllbbbd.",
    "dbbbllbbbbd",
    "dbkbbbbbkbd",
    "dbwkbbbwkbd",
    "dbbbbbbbbbd",
    ".dbdbdbdbd.",
    "..ddddddd..",
    "...d...d...",
  ],
};

export const BOMBER_ART: PixelArt = {
  palette: { k: "#343a40", r: "#e03131", R: "#ff8787", o: "#ffa94d", y: "#ffe066", w: "#ffffff" },
  rows: [
    "......oy.",
    ".....o...",
    "...kkk...",
    "..rRRrr..",
    ".rRwRrrr.",
    ".rRRrrrr.",
    ".rrrrrrr.",
    "..rrrrr..",
    "...kkk...",
  ],
};

export const WISP_ART: PixelArt = {
  palette: { p: "#9c36b5", P: "#e599f7", w: "#f8f0fc", k: "#2b0a3d" },
  rows: [
    "...pp...",
    "..pPPp..",
    ".pPwwPp.",
    ".pPkkPp.",
    "pPPwwPPp",
    "pPPPPPPp",
    ".pPPPPp.",
    ".p.pp.p.",
    "p..p..p.",
  ],
};

/** One boss body, recoloured per chapter. */
export const BOSS_ART: PixelArt = {
  palette: { d: "#2b8a3e", m: "#51cf66", l: "#b2f2bb", k: "#212529", w: "#ffffff", y: "#ffd43b", r: "#e03131" },
  rows: [
    "....y...y...y....",
    "....yy.yyy.yy....",
    "....yyyyyyyyy....",
    "...ddddddddddd...",
    "..dmmmmmmmmmmmd..",
    ".dmmllmmmmmllmmd.",
    "dmmmwwkmmmwwkmmmd",
    "dmmmwkkmmmwkkmmmd",
    "dmmmmmmmmmmmmmmmd",
    "dmmmmrrrrrrrmmmmd",
    "dmmmmrwrwrwrmmmmd",
    ".dmmmmmmmmmmmmmd.",
    "..dmdmmdmdmmdmd..",
    "...d.d..d..d.d...",
  ],
};

export const BOSS_TINTS: ReadonlyArray<Partial<Record<string, string>>> = [
  { d: "#2b8a3e", m: "#51cf66", l: "#b2f2bb" },
  { d: "#5c3d2e", m: "#a47148", l: "#e6ccb2" },
  { d: "#e67700", m: "#fcc419", l: "#fff3bf" },
  { d: "#1864ab", m: "#4dabf7", l: "#d0ebff" },
  { d: "#a61e4d", m: "#ff6b6b", l: "#ffc9c9" },
  { d: "#5f3dc4", m: "#9775fa", l: "#e5dbff" },
];

export const GEM_ART: PixelArt = {
  palette: { c: "#3bc9db", w: "#e3fafc", d: "#0c8599" },
  rows: [".w.", "wcc", "ccd", ".d."],
};

export const BIG_GEM_ART: PixelArt = {
  palette: { c: "#f06595", w: "#fff0f6", d: "#a61e4d" },
  rows: ["..w..", ".wcc.", "wcccd", ".ccd.", "..d.."],
};

/** Particle colours per enemy kind (first = main body). */
export const KIND_COLORS: Record<string, readonly string[]> = {
  blob: ["#69db7c", "#d3f9d8", "#2b8a3e"],
  pebble: ["#d4a373", "#a47148"],
  rock: ["#a47148", "#d4a373", "#ffd43b"],
  bee: ["#fcc419", "#fff3bf", "#e7f5ff"],
  shell: ["#4dabf7", "#d0ebff", "#ffffff"],
  bomber: ["#ff8787", "#ffa94d", "#ffe066"],
  wisp: ["#e599f7", "#f8f0fc", "#9c36b5"],
  boss: ["#ffd43b", "#ffffff", "#ff6b6b", "#74c0fc"],
};

/** Per chapter: sky top, sky bottom, two nebula colours. */
export const CHAPTER_SKY: ReadonlyArray<readonly [string, string, string, string]> = [
  ["#071a24", "#0e2f3a", "#1b998b55", "#2f9e4455"],
  ["#140e0a", "#2d1d14", "#a4714855", "#e8590c44"],
  ["#1a1204", "#33220a", "#fcc41944", "#e6770055"],
  ["#06142a", "#0f2747", "#4dabf755", "#d0ebff33"],
  ["#1f0606", "#3d0c0c", "#ff6b6b55", "#ffa94d44"],
  ["#0d0618", "#1c0c33", "#9775fa55", "#e599f744"],
];
