/* ────────────────────────────────────────────────────────────────────────────
 * Spirit Vale art direction (2026-12-07, indie bar): "a misty valley shrine".
 *
 * Palette: mist blue sky and fog over moss and cedar green, with the shrine's
 * three accents: vermilion gate lacquer, gold-leaf talisman, and sumi ink.
 * Material: washi paper. Every HUD card, battle panel and result screen is a
 * sheet of warm rice paper with a thin fibre-coloured edge, laid over the mist,
 * with ink text; actions are lacquer (go on), moss (fight) or gold (throw a
 * talisman). The 3D scene reads its sky, fog, thicket tints and the keyboard
 * focus marker from here; the DOM reads the same values through the
 * --color-vale-* tokens in src/styles/global.css (the shadcn lint keeps raw
 * colours out of class names), and spirit-vale-palette.test.ts checks that the
 * two stay identical.
 * ────────────────────────────────────────────────────────────────────────── */

export const SPIRIT_VALE_PALETTE = {
  /** Sky gradient, zenith to horizon, and the fog that dissolves the rim. */
  mistZenith: "#a6d4ea",
  mistMid: "#c3e3ef",
  mistHorizon: "#d9edf0",
  sky: "#bfe4f2",
  fog: "#cfe8f0",
  /** Washi paper: panel sheet and its fibre edge. */
  washi: "#f7f1e3",
  washiEdge: "#d9c9a8",
  /** Sumi ink: text and the dark strip behind log lines. */
  ink: "#2a2b22",
  inkSoft: "#5b5a4c",
  /** Moss: fighting moves and a win. */
  moss: "#3f6b3a",
  mossDeep: "#2c4d29",
  /** Vermilion gate lacquer: the way on, and a loss. */
  lacquer: "#b5432c",
  lacquerDeep: "#8f321f",
  /** Gold leaf: talismans, captures, and the keyboard focus marker in the valley. */
  gold: "#c99a2e",
  goldDeep: "#a57c1f",
  /** Faint thicket discs, one per element. */
  thicket: {
    wood: "#61b85c",
    fire: "#db6b47",
    earth: "#c7a152",
    metal: "#bdc7d1",
    water: "#5794d1",
  },
} as const;

/** The palette entries mirrored as --color-vale-<kebab-name> theme tokens. */
export const SPIRIT_VALE_TOKENS = [
  "mistHorizon",
  "washi",
  "washiEdge",
  "ink",
  "inkSoft",
  "moss",
  "mossDeep",
  "lacquer",
  "lacquerDeep",
  "gold",
  "goldDeep",
] as const;

export function valeTokenName(key: (typeof SPIRIT_VALE_TOKENS)[number]): string {
  return `--color-vale-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}
