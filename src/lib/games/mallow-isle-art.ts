// ─── Mallow Isle art direction (2026-12-07, indie bar 13) ──────────────────────────────────────────────────────────
// "Marshmallow Meadow": a pocket island modelled in matte clay under a late-morning sun. Every solid is a soft,
// unglossed clay shape (high roughness, no metal), lit by warm cream sunlight with a sage bounce from below; the sea
// is a pale celadon glaze. The HUD and the goal-clear card are "cream paper over clay": a cream card with a thin
// white edge and a sage-tinted drop shadow, moss-green ink, blush for comfort and celebration. The scene, the HUD and
// the goal-clear card all read their colours from MALLOW_ART below (the HUD through --mi-* CSS variables set from
// it on the scene root and the title card); nothing else picks its own pastel.

export const MALLOW_ART = {
  name: "Marshmallow Meadow",
  material: "matte clay",
  palette: {
    // Sky and sea
    sky: "#b8dfd8",
    sea: "#8fcac7",
    foam: "#d6edf0",
    cloud: "#fffdf5",
    cloudShade: "#fff8eb",
    sparkle: "#fff3c4",
    // Ground
    sand: "#ead3aa",
    shore: "#c7c99c",
    grassLow: "#9fca8d",
    grassHigh: "#c1d99c",
    stone: "#e1cdb3",
    stoneShade: "#d6c3ab",
    // Plants and props
    bark: "#a67861",
    leaf: ["#9ac895", "#8fbea2", "#a9cc86"],
    leafLight: "#acd09c",
    leafPale: "#b5d49e",
    stem: "#6c9b6e",
    petals: ["#f2a8ae", "#f6d59f", "#c8b6e2"],
    benchSeat: "#dca995",
    benchBack: "#efc1a8",
    benchLeg: "#806b61",
    wall: "#f6d9bb",
    roof: "#e89fa3",
    door: "#8b6958",
    windowGlow: "#ffe6a1",
    chimney: "#c17f75",
    // Neighbours (body, accent)
    rabbit: ["#fff1e4", "#e7959a"],
    fox: ["#e9a174", "#fff0d7"],
    bear: ["#b8987f", "#e8c9ad"],
    cat: ["#b8a8cb", "#f0c1ca"],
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
    // Marks in the scene
    brush: "#fff5ca",
    focus: "#ffd166",
    tidy: "#d87878",
  },
  /** The clay every solid uses. */
  clay: { roughness: 0.92, metalness: 0 },
} as const;
