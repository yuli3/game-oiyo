// ─── Mallow Isle art direction (2026-12-07, indie bar 13) ──────────────────────────────────────────────────────────
// "Marshmallow Meadow": a pocket island modelled in matte clay under a late-morning sun. Every solid is a soft,
// unglossed clay shape (high roughness, no metal), lit by warm cream sunlight with a sage bounce from below; the sea
// is a clear turquoise that pales at the shore. Since 2026-12-28 the models follow the cover painting (tiled cottage,
// leafy crowns, a blossom tree, grass, rocks, tall clouds): see mallow-isle-models.ts. The HUD and the goal-clear card are "cream paper over clay": a cream card with a thin
// white edge and a sage-tinted drop shadow, moss-green ink, blush for comfort and celebration. The scene, the HUD and
// the goal-clear card all read their colours from MALLOW_ART below (the HUD through --mi-* CSS variables set from
// it on the scene root and the title card); nothing else picks its own pastel.

export const MALLOW_ART = {
  name: "Marshmallow Meadow",
  material: "matte clay",
  palette: {
    // Sky and sea
    sky: "#9fdcdc",
    skyTop: "#4fb3c4",
    haze: "#e6f4ea",
    sea: "#5fc6c4",
    seaDeep: "#2f9db0",
    foam: "#f2fffb",
    cloud: "#fffaf0",
    cloudShade: "#cddde3",
    sparkle: "#fff3c4",
    // Ground
    sand: "#ead3aa",
    shore: "#c7c99c",
    grassLow: "#7fae55",
    grassHigh: "#a5c766",
    grassTip: "#c9de82",
    path: "#d9b98a",
    rock: ["#a89a86", "#d3c7b0"],
    stone: "#e1cdb3",
    stoneShade: "#d6c3ab",
    // Plants and props
    bark: "#a07450",
    barkDark: "#76533b",
    wood: ["#b98a5c", "#d9b080"],
    leaf: ["#6f9f4c", "#97bd5c", "#83ae52", "#adca6b"],
    blossom: ["#ea8fa3", "#fbc4cb", "#f4a9b6", "#ffd9dc"],
    pine: ["#3f7d5f", "#7fb07c"],
    pollen: ["#e9a83c", "#ffd76a"],
    leafPale: "#b5d49e",
    stem: "#6c9b6e",
    petals: ["#f48fa6", "#f9c567", "#b79be0"],
    wall: "#fbeccd",
    wallShade: "#e6cfa6",
    roofTiles: ["#d9826f", "#e59a82", "#cc7466", "#efac92"],
    door: "#5d9279",
    doorLight: "#7fb096",
    doorShade: "#46755f",
    windowGlow: "#ffe6a1",
    chimney: "#c17f75",
    // Neighbours (body, accent)
    rabbit: ["#fff1e4", "#e7959a"],
    fox: ["#ee8f4a", "#fff0d7"],
    bear: ["#a3714c", "#e2bd95"],
    cat: ["#b39bd6", "#f3c9d6"],
    scarf: { rabbit: "#6f9f6c", fox: "#5d9279", bear: "#e0a24a", cat: "#ef9fa5" },
    eye: "#40524b",
    // Light
    sun: "#ffe7bd",
    skyLight: "#fff3dc",
    groundBounce: "#6d9380",
    ambient: "#d8f2e7",
    // Paper (HUD and cards)
    cream: "#fff9ef",
    ink: "#3f554b",
    /** Small text on cream: 5.6:1. */
    moss: "#4f6b5a",
    sage: "#dcebd4",
    sageEdge: "#6d9278",
    meadowTrack: "#dbe8cf",
    blush: "#ef9fa5",
    rose: "#d97882",
    /** A name on cream: 5.5:1. */
    roseInk: "#a8434f",
    // Marks in the scene
    brush: "#fff5ca",
    focus: "#ffd166",
    tidy: "#d87878",
    // The idle game: coins and watering
    coin: "#d59a26",
    water: "#3f9fc4",
  },
  /** The clay every solid uses. */
  clay: { roughness: 0.92, metalness: 0 },
} as const;
