export type GardenPlanet = Readonly<{ baseRadius:number; flowers:number; health:number; angle:number }>;
export type OrbitGarden = Readonly<{ mission:number; planets:readonly GardenPlanet[]; seeds:number; day:number; target:number; phase:'planning'|'running'|'balanced'|'collision'|'withered' }>;
export const orbitRadius = (p:GardenPlanet) => p.baseRadius - p.flowers * 6;
export const planetSize = (p:GardenPlanet) => 8 + p.flowers;
export const planetPosition = (p:GardenPlanet) => ({x: Math.cos(p.angle)*orbitRadius(p), y:Math.sin(p.angle)*orbitRadius(p)});
export function createOrbitGarden(mission=0):OrbitGarden {
 mission=Number.isFinite(mission)?Math.abs(Math.trunc(mission))%3:0;
 return {mission,seeds:[12,9,8][mission]!,day:0,target:[90,120,150][mission]!,phase:'planning',planets:[80,132,184].map(baseRadius=>({baseRadius,flowers:0,health:40,angle:mission*.7}))};
}
export function plantOrbit(s:OrbitGarden,index:number,delta:1|-1):OrbitGarden {
 if(s.phase!=='planning'||!Number.isInteger(index)||!s.planets[index]||(delta!==1&&delta!==-1))return s;
 const p=s.planets[index]!;
 if(delta===1&&(s.seeds<1||p.flowers>=8)||delta===-1&&p.flowers===0)return s;
 return {...s,seeds:s.seeds-delta,planets:s.planets.map((p,i)=>i===index?{...p,flowers:p.flowers+delta}:p)};
}
export function orbitClearance(s:OrbitGarden):number {
 let clearance=Infinity;
 for(let i=0;i<s.planets.length;i++)for(let j=i+1;j<s.planets.length;j++) {
 const a=s.planets[i]!,b=s.planets[j]!;
 clearance=Math.min(clearance,Math.abs(orbitRadius(a)-orbitRadius(b))-planetSize(a)-planetSize(b));
 }
 return clearance;
}
function collision(planets:readonly GardenPlanet[]):boolean {
 return planets.some((a,i)=>planets.slice(i+1).some(b=>{const p=planetPosition(a),q=planetPosition(b);return Math.hypot(p.x-q.x,p.y-q.y)<=planetSize(a)+planetSize(b);}));
}
export function launchOrbit(s:OrbitGarden):OrbitGarden {
 if(s.phase!=='planning')return s;
 return {...s,phase:collision(s.planets)?'collision':'running'};
}
export function stepOrbit(s:OrbitGarden):OrbitGarden {
 if(s.phase!=='running')return s;
 // One deterministic day; collision substeps prevent fast bodies crossing undetected.
 let planets=s.planets.map(p=>({...p}));
 for(let sub=0;sub<8;sub++) {
 planets=planets.map(p=>({...p,angle:(p.angle + .06*Math.sqrt(1+p.flowers*.2)*Math.pow(80/orbitRadius(p),1.5)/8)%(2*Math.PI)}));
 if(collision(planets))return {...s,planets,day:s.day+1,phase:'collision'};
 }
 planets=planets.map(p=>({...p,health:Math.max(0,Math.min(100,p.health+(p.flowers>=2?1:-2)))}));
 const day=s.day+1;
 return {...s,planets,day,phase:planets.some(p=>p.health===0)?'withered':day>=s.target?'balanced':'running'};
}

// ─── v2: the stage game (2026-12-14, indie-bar rebuild) ──────────────────────────────────────────────────────────
// The prototype above (v1: three fixed missions) stays as it was: public/prototypes/orbit-gardener.html still runs
// its bundled copy (scripts/build-orbit-gardener.mjs). The game page now plays the stage game below.
//
// The idea is the prototype's: three planets circle a sun, and every flower you plant on a planet pulls its orbit
// 6 closer to the sun and makes the planet a little bigger. A planet with too few flowers withers; two planets
// that touch collide. What v2 adds:
//   - every seed must be planted before launch, so spare seeds have to go somewhere safe;
//   - each planet has its own need (fewest flowers it lives on) and cap (most it can hold);
//   - the sun's scorch line (chapter 2) and an asteroid belt (chapter 3) close off orbits;
//   - orbits that overlap may still pass if the two planets never line up before the harvest (chapter 4):
//     a planet's speed depends on its orbit, so the timing is part of the plan;
//   - the closest pass of the run is measured: finding the safest garden earns the third star;
//   - 16 generated stages in 4 chapters on a difficulty curve, and a daily garden from the local date.
// Everything here is pure (no DOM, seeded), so the bot test plays the same functions as the page. Positions are
// analytic (angle = start + speed × day), so the canvas can draw any moment of a run without stepping it.

export const GARDEN_STAGE_COUNT = 16;
export const GARDEN_CHAPTER_SIZE = 4;
export const GARDEN_WORLD_COUNT = 3;
/** Orbit radius lost per flower (the prototype's rule). */
export const GARDEN_PULL = 6;
/** The sun's own radius: no planet may dip inside it, scorch line or not. */
export const GARDEN_SUN = 24;
/** Health a planet starts with; +1 a day when it has its flowers, -2 a day when it does not (withers on day 20). */
export const GARDEN_START_HEALTH = 40;
/** Collision checks per day, so fast planets cannot slip through each other between two checks. */
export const GARDEN_SUBSTEPS = 8;
/** A pass closer than this (edge to edge) is announced as a near miss. */
export const GARDEN_NEAR = 8;

/** Art direction "midnight greenhouse: night glass, wrought iron and a grow-lamp sun". Kept equal to the --color-greenhouse-* tokens. */
export const MIDNIGHT_GREENHOUSE = {
  night: '#0b191b',
  pane: '#15302e',
  iron: '#3d5c57',
  frost: '#e4f3ea',
  leaf: '#7fd39a',
  lamp: '#f5c45e',
  bloom: '#f29bb8',
  scorch: '#ef6a43',
} as const;

export interface GardenWorld {
  /** Orbit radius with no flowers. */
  base: number;
  /** Fewest flowers it lives on. */
  need: number;
  /** Most flowers it can hold. */
  cap: number;
  /** Where it starts, radians. */
  angle: number;
}

export interface GardenStage {
  /** "s1".."s16" or "d2026-12-14". */
  key: string;
  /** 0..3; a daily plays as chapter 3. */
  chapter: number;
  worlds: readonly GardenWorld[];
  /** Seeds to plant; all of them go in before launch. */
  seeds: number;
  /** Harvest day. */
  days: number;
  /** No planet's edge may come inside this radius (the sun, or its scorch line from chapter 2). */
  scorch: number;
  /** An asteroid belt between these radii, or null. */
  belt: readonly [number, number] | null;
  /** The closest pass (whole units) of the safest winning plan: matching it earns the third star. */
  best: number;
  /** How many plantings win. */
  wins: number;
}

/** Flowers per planet. */
export type GardenPlan = readonly number[];
export type GardenFate = 'harvest' | 'collision' | 'withered' | 'scorched' | 'struck';
export interface GardenPass { day: number; a: number; b: number; gap: number }
export interface GardenOutcome {
  fate: GardenFate;
  /** The day the run ended (the harvest day, or when it went wrong; fractional for a collision). */
  day: number;
  /** Planets involved in a failure (the pair that collided, the ones that withered, scorched or were struck). */
  culprits: readonly number[];
  /** Closest edge-to-edge pass of the run so far, whole units (0 for a failure at launch). */
  pass: number;
  /** Near misses, in time order, for the sound and the canvas. */
  passes: readonly GardenPass[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a: a stable 32-bit seed from a string. */
export function gardenHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Orbit radius of a world with `flowers`. */
export const worldOrbit = (w: GardenWorld, flowers: number): number => w.base - GARDEN_PULL * flowers;
/** Planet radius with `flowers` (the prototype's 8 + flowers). */
export const worldSize = (flowers: number): number => 8 + flowers;
/** Radians a day: inner orbits run faster (Kepler-like), and a heavier garden spins a little faster. */
export function worldSpeed(w: GardenWorld, flowers: number): number {
  const r = Math.max(1, worldOrbit(w, flowers));
  return 0.06 * Math.sqrt(1 + flowers * 0.2) * Math.pow(80 / r, 1.5);
}
/** Planet centre on `day` (fractional), sun at the origin. */
export function worldPosition(w: GardenWorld, flowers: number, day: number): { x: number; y: number } {
  const r = worldOrbit(w, flowers);
  const a = w.angle + worldSpeed(w, flowers) * day;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}
/** Health on `day`: rises to 100 with enough flowers, falls by 2 a day without. */
export function worldHealth(w: GardenWorld, flowers: number, day: number): number {
  const d = Math.max(0, day);
  return flowers >= w.need ? Math.min(100, GARDEN_START_HEALTH + d) : Math.max(0, GARDEN_START_HEALTH - 2 * d);
}
/** The day a planet short of flowers withers (Infinity when it has enough). */
export function worldWitherDay(w: GardenWorld, flowers: number): number {
  return flowers >= w.need ? Infinity : GARDEN_START_HEALTH / 2;
}

export function emptyPlan(stage: GardenStage): number[] {
  return stage.worlds.map(() => 0);
}
export function plantedCount(plan: GardenPlan): number {
  return plan.reduce((s, v) => s + v, 0);
}
export function seedsLeft(stage: GardenStage, plan: GardenPlan): number {
  return stage.seeds - plantedCount(plan);
}

/** A plan that fits this stage: one count per world, each within its cap, no more than the seeds. */
export function isGardenPlan(stage: GardenStage, plan: unknown): plan is GardenPlan {
  return Array.isArray(plan) && plan.length === stage.worlds.length
    && plan.every((v, i) => Number.isInteger(v) && v >= 0 && v <= stage.worlds[i]!.cap)
    && plantedCount(plan as number[]) <= stage.seeds;
}

export function canPlant(stage: GardenStage, plan: GardenPlan, i: number): boolean {
  return Number.isInteger(i) && i >= 0 && i < stage.worlds.length && seedsLeft(stage, plan) > 0 && plan[i]! < stage.worlds[i]!.cap;
}
export function canPrune(stage: GardenStage, plan: GardenPlan, i: number): boolean {
  return Number.isInteger(i) && i >= 0 && i < stage.worlds.length && plan[i]! > 0;
}
/** Plant one flower on world i. An illegal plant returns the same plan object. */
export function plantFlower(stage: GardenStage, plan: GardenPlan, i: number): GardenPlan {
  return canPlant(stage, plan, i) ? plan.map((v, k) => (k === i ? v + 1 : v)) : plan;
}
/** Take one flower off world i (the seed comes back). An illegal prune returns the same plan object. */
export function pruneFlower(stage: GardenStage, plan: GardenPlan, i: number): GardenPlan {
  return canPrune(stage, plan, i) ? plan.map((v, k) => (k === i ? v - 1 : v)) : plan;
}
/** The garden may be launched once every seed is planted. */
export function canLaunch(stage: GardenStage, plan: GardenPlan): boolean {
  return isGardenPlan(stage, plan) && seedsLeft(stage, plan) === 0;
}

/** Whether two worlds' orbit bands overlap (they can meet, depending on timing). */
export function orbitsOverlap(stage: GardenStage, plan: GardenPlan, a: number, b: number): boolean {
  const ra = worldOrbit(stage.worlds[a]!, plan[a]!);
  const rb = worldOrbit(stage.worlds[b]!, plan[b]!);
  return Math.abs(ra - rb) < worldSize(plan[a]!) + worldSize(plan[b]!);
}
/** Worlds whose edge dips inside the scorch line. */
export function scorchedWorlds(stage: GardenStage, plan: GardenPlan): number[] {
  return stage.worlds.flatMap((w, i) => (worldOrbit(w, plan[i]!) - worldSize(plan[i]!) < stage.scorch ? [i] : []));
}
/** Worlds whose orbit band crosses the asteroid belt. */
export function struckWorlds(stage: GardenStage, plan: GardenPlan): number[] {
  const belt = stage.belt;
  if (!belt) return [];
  return stage.worlds.flatMap((w, i) => {
    const r = worldOrbit(w, plan[i]!);
    const s = worldSize(plan[i]!);
    return r + s > belt[0] && r - s < belt[1] ? [i] : [];
  });
}

/**
 * Launches a fully planted garden and plays it to the end: scorch line and belt at launch, then day by day
 * (GARDEN_SUBSTEPS checks a day) until two planets touch, a planet withers or the harvest day comes.
 * Deterministic; the page plays the returned outcome back, the bot reads it.
 */
export function launchGarden(stage: GardenStage, plan: GardenPlan): GardenOutcome {
  const scorched = scorchedWorlds(stage, plan);
  if (scorched.length) return { fate: 'scorched', day: 0, culprits: scorched, pass: 0, passes: [] };
  const struck = struckWorlds(stage, plan);
  if (struck.length) return { fate: 'struck', day: 0, culprits: struck, pass: 0, passes: [] };
  const n = stage.worlds.length;
  const wither = Math.min(...stage.worlds.map((w, i) => worldWitherDay(w, plan[i]!)));
  const end = Math.min(stage.days, wither);
  const passes: GardenPass[] = [];
  const last: number[] = [];
  const falling: boolean[] = [];
  let closest = Infinity;
  const steps = Math.ceil(end * GARDEN_SUBSTEPS);
  for (let k = 0; k <= steps; k += 1) {
    const day = Math.min(end, k / GARDEN_SUBSTEPS);
    const pos = stage.worlds.map((w, i) => worldPosition(w, plan[i]!, day));
    let pair = 0;
    for (let a = 0; a < n; a += 1) {
      for (let b = a + 1; b < n; b += 1, pair += 1) {
        const gap = Math.hypot(pos[a]!.x - pos[b]!.x, pos[a]!.y - pos[b]!.y) - worldSize(plan[a]!) - worldSize(plan[b]!);
        if (gap <= 0) return { fate: 'collision', day, culprits: [a, b], pass: 0, passes };
        closest = Math.min(closest, gap);
        // A near miss: the gap stopped shrinking while closer than GARDEN_NEAR.
        if (k > 0 && falling[pair] && gap > last[pair]! && last[pair]! < GARDEN_NEAR) passes.push({ day: (k - 1) / GARDEN_SUBSTEPS, a, b, gap: last[pair]! });
        falling[pair] = k === 0 ? true : gap < last[pair]!;
        last[pair] = gap;
      }
    }
  }
  const pass = Math.floor(closest);
  if (wither <= stage.days) {
    return { fate: 'withered', day: wither, culprits: stage.worlds.flatMap((w, i) => (worldWitherDay(w, plan[i]!) === wither ? [i] : [])), pass, passes };
  }
  return { fate: 'harvest', day: stage.days, culprits: [], pass, passes };
}

/**
 * A launched garden saved mid-orbit at a whole day: the same deterministic outcome to resume from `orbitDay`, with
 * how many near misses were already passed by then (so they are not announced again). Null when the saved garden
 * cannot launch or its orbit had already ended by that day.
 */
export function resumeGarden(stage: GardenStage, plan: GardenPlan, orbitDay: number): { outcome: GardenOutcome; announced: number } | null {
  if (!Number.isInteger(orbitDay) || orbitDay < 0 || !canLaunch(stage, plan)) return null;
  const outcome = launchGarden(stage, plan);
  if (orbitDay >= outcome.day) return null;
  return { outcome, announced: orbitDay > 0 ? outcome.passes.filter((p) => p.day <= orbitDay).length : 0 };
}

/** Every full planting of the stage (all seeds in, each world within its cap). */
export function gardenPlans(stage: Pick<GardenStage, 'worlds' | 'seeds'>): number[][] {
  const out: number[][] = [];
  const caps = stage.worlds.map((w) => w.cap);
  const walk = (i: number, left: number, acc: number[]) => {
    if (i === caps.length - 1) {
      if (left <= caps[i]!) out.push([...acc, left]);
      return;
    }
    for (let v = 0; v <= Math.min(caps[i]!, left); v += 1) walk(i + 1, left - v, [...acc, v]);
  };
  walk(0, stage.seeds, []);
  return out;
}

/** Chance that a player planting each seed on a random planet with room (then launching) harvests. */
export function gardenLuck(stage: GardenStage, wins: (plan: GardenPlan) => boolean = (p) => launchGarden(stage, p).fate === 'harvest'): number {
  const memo = new Map<string, number>();
  const go = (plan: number[]): number => {
    const key = plan.join(',');
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let value: number;
    if (seedsLeft(stage, plan) === 0) value = wins(plan) ? 1 : 0;
    else {
      const open = plan.flatMap((v, i) => (v < stage.worlds[i]!.cap ? [i] : []));
      value = open.length ? open.reduce((s, i) => s + go(plan.map((v, k) => (k === i ? v + 1 : v))), 0) / open.length : 0;
    }
    memo.set(key, value);
    return value;
  };
  return go(emptyPlan(stage));
}

/** The safest winning plan (largest closest pass; ties go to the first found), or null if none wins. */
export function solveGarden(stage: GardenStage): number[] | null {
  let best: { plan: number[]; pass: number } | null = null;
  for (const plan of gardenPlans(stage)) {
    const o = launchGarden(stage, plan);
    if (o.fate === 'harvest' && (!best || o.pass > best.pass)) best = { plan, pass: o.pass };
  }
  return best ? best.plan : null;
}

/** 1-3 stars for a harvest: 3 for matching the safest garden's closest pass, 2 for at least half of it. */
export function gardenStars(stage: GardenStage, outcome: GardenOutcome): number {
  if (outcome.fate !== 'harvest') return 0;
  if (outcome.pass >= stage.best) return 3;
  return outcome.pass >= Math.ceil(stage.best / 2) ? 2 : 1;
}

export function gardenScore(stage: GardenStage, outcome: GardenOutcome): number {
  if (outcome.fate !== 'harvest') return 0;
  return Math.min(999, 100 + 5 * outcome.pass + 25 * (gardenStars(stage, outcome) - 1));
}

interface GardenRecipe {
  /** Seeds beyond the sum of the needs. */
  extra: readonly [number, number];
  need: readonly [number, number];
  /** Cap beyond the need. */
  room: readonly [number, number];
  /** Gap between neighbouring base orbits. */
  spacing: readonly [number, number];
  days: number;
  /** Scorch line radius range, or null for just the sun. */
  scorch: readonly [number, number] | null;
  belt: boolean;
  /** Every winning plan needs two overlapping orbits that pass by timing. */
  overlap: boolean;
  /** Most winning plans allowed (fewer = harder). */
  maxWins: number;
  /** Highest allowed chance that random planting harvests. */
  luck: number;
}

/** The difficulty curve: more seeds to place, tighter spacing, the scorch line, the belt, then timed passes. */
export const GARDEN_RECIPES: readonly GardenRecipe[] = [
  // Chapter 1: seedlings. Needs and collisions.
  { extra: [0, 0], need: [2, 2], room: [2, 2], spacing: [52, 52], days: 30, scorch: null, belt: false, overlap: false, maxWins: 1, luck: 0.2 },
  { extra: [1, 2], need: [1, 2], room: [2, 3], spacing: [44, 54], days: 32, scorch: null, belt: false, overlap: false, maxWins: 4, luck: 0.3 },
  { extra: [2, 3], need: [1, 3], room: [2, 4], spacing: [24, 32], days: 36, scorch: null, belt: false, overlap: false, maxWins: 5, luck: 0.3 },
  { extra: [3, 4], need: [1, 3], room: [2, 4], spacing: [24, 30], days: 40, scorch: null, belt: false, overlap: false, maxWins: 5, luck: 0.28 },
  // Chapter 2: the sun's heat. A scorch line closes the inner orbits.
  { extra: [2, 3], need: [1, 2], room: [3, 4], spacing: [40, 50], days: 40, scorch: [44, 54], belt: false, overlap: false, maxWins: 4, luck: 0.25 },
  { extra: [3, 4], need: [1, 3], room: [3, 5], spacing: [38, 48], days: 44, scorch: [48, 58], belt: false, overlap: false, maxWins: 3, luck: 0.22 },
  { extra: [3, 5], need: [1, 3], room: [3, 5], spacing: [36, 46], days: 48, scorch: [50, 62], belt: false, overlap: false, maxWins: 3, luck: 0.2 },
  { extra: [4, 5], need: [2, 3], room: [3, 5], spacing: [36, 44], days: 50, scorch: [52, 64], belt: false, overlap: false, maxWins: 2, luck: 0.18 },
  // Chapter 3: the asteroid belt. A band no orbit may cross.
  { extra: [2, 4], need: [1, 2], room: [3, 5], spacing: [42, 52], days: 44, scorch: [40, 48], belt: true, overlap: false, maxWins: 4, luck: 0.25 },
  { extra: [3, 4], need: [1, 3], room: [3, 5], spacing: [40, 50], days: 48, scorch: [44, 54], belt: true, overlap: false, maxWins: 3, luck: 0.22 },
  { extra: [3, 5], need: [1, 3], room: [3, 5], spacing: [38, 48], days: 52, scorch: [46, 56], belt: true, overlap: false, maxWins: 3, luck: 0.2 },
  { extra: [4, 5], need: [2, 3], room: [3, 5], spacing: [38, 46], days: 56, scorch: [48, 58], belt: true, overlap: false, maxWins: 2, luck: 0.18 },
  // Chapter 4: close passes. Orbits must overlap, and the planets must not line up before the harvest.
  { extra: [3, 4], need: [1, 2], room: [3, 5], spacing: [30, 40], days: 40, scorch: [40, 48], belt: false, overlap: true, maxWins: 4, luck: 0.25 },
  { extra: [3, 5], need: [1, 3], room: [3, 5], spacing: [30, 40], days: 44, scorch: [42, 52], belt: false, overlap: true, maxWins: 3, luck: 0.22 },
  { extra: [3, 5], need: [1, 3], room: [3, 5], spacing: [32, 42], days: 48, scorch: [44, 54], belt: true, overlap: true, maxWins: 3, luck: 0.2 },
  { extra: [4, 5], need: [2, 3], room: [3, 5], spacing: [32, 42], days: 52, scorch: [46, 56], belt: true, overlap: true, maxWins: 2, luck: 0.18 },
];
const DAILY_RECIPE: GardenRecipe = { extra: [3, 5], need: [1, 3], room: [3, 5], spacing: [34, 46], days: 48, scorch: [42, 56], belt: true, overlap: false, maxWins: 4, luck: 0.22 };

const between = (rand: () => number, [lo, hi]: readonly [number, number]) => lo + Math.floor(rand() * (hi - lo + 1));

function buildStage(key: string, chapter: number, recipe: GardenRecipe, rand: () => number): GardenStage {
  const first = 64 + Math.floor(rand() * 30);
  const bases = [first];
  for (let i = 1; i < GARDEN_WORLD_COUNT; i += 1) bases.push(bases[i - 1]! + between(rand, recipe.spacing));
  const worlds: GardenWorld[] = bases.map((base) => {
    const need = between(rand, recipe.need);
    return { base, need, cap: need + between(rand, recipe.room), angle: Math.round(rand() * 628) / 100 };
  });
  const seeds = worlds.reduce((s, w) => s + w.need, 0) + between(rand, recipe.extra);
  const scorch = recipe.scorch ? between(rand, recipe.scorch) : GARDEN_SUN;
  let belt: [number, number] | null = null;
  if (recipe.belt) {
    const lo = worlds[0]!.base - 10;
    const hi = worlds[GARDEN_WORLD_COUNT - 1]!.base + 6;
    const width = 12 + Math.floor(rand() * 9);
    const at = lo + Math.floor(rand() * Math.max(1, hi - lo - width));
    belt = [at, at + width];
  }
  return { key, chapter, worlds, seeds: Math.min(seeds, worlds.reduce((s, w) => s + w.cap, 0)), days: recipe.days, scorch, belt, best: 0, wins: 0 };
}

const stageCache = new Map<string, GardenStage>();

/** Searches seeded candidates until one fits the recipe (solvable, on its curve, its new rule matters). */
function generate(key: string, chapter: number, recipe: GardenRecipe, fixed?: GardenStage): GardenStage {
  const cached = stageCache.get(key);
  if (cached) return cached;
  let fallback: GardenStage | null = null;
  for (let attempt = 0; attempt < 600; attempt += 1) {
    const draft = fixed ?? buildStage(key, chapter, recipe, mulberry32(gardenHash(`${key}#${attempt}`)));
    const plans = gardenPlans(draft);
    const results = plans.map((plan) => ({ plan, o: launchGarden(draft, plan) }));
    const winning = results.filter((r) => r.o.fate === 'harvest');
    if (!winning.length) continue;
    const best = Math.max(...winning.map((r) => r.o.pass));
    const stage: GardenStage = { ...draft, best, wins: winning.length };
    if (fixed) { stageCache.set(key, stage); return stage; }
    fallback ??= stage;
    if (winning.length > recipe.maxWins || best < 2) continue;
    if (recipe.scorch) {
      // The scorch line must close off a garden that would otherwise have been harvested.
      const open = { ...draft, scorch: GARDEN_SUN };
      if (!results.some((r) => r.o.fate === 'scorched' && launchGarden(open, r.plan).fate === 'harvest')) continue;
    }
    if (recipe.belt) {
      const open = { ...draft, belt: null };
      if (!results.some((r) => r.o.fate === 'struck' && launchGarden(open, r.plan).fate === 'harvest')) continue;
    }
    if (recipe.overlap && !winning.every((r) => r.plan.some((_, a) => r.plan.some((__, b) => a < b && orbitsOverlap(draft, r.plan, a, b))))) continue;
    if (gardenLuck(stage) > recipe.luck) continue;
    stageCache.set(key, stage);
    return stage;
  }
  // Never reached for the shipped stages (the tests generate all of them); kept so a daily never throws.
  const stage = fallback ?? generate(`${key}~`, chapter, GARDEN_RECIPES[0]!, FIRST_GARDEN);
  stageCache.set(key, stage);
  return stage;
}

/** Stage 1 is drawn by hand: the prototype's first mission, where two flowers on each planet is the answer. */
const FIRST_GARDEN: GardenStage = {
  key: 's1', chapter: 0, seeds: 6, days: 30, scorch: GARDEN_SUN, belt: null, best: 0, wins: 0,
  worlds: [{ base: 80, need: 2, cap: 4, angle: 0 }, { base: 132, need: 2, cap: 4, angle: 2.1 }, { base: 184, need: 2, cap: 4, angle: 4.2 }],
};

/** Stage n (1-based, 1..16). */
export function gardenStage(n: number): GardenStage {
  const i = Math.max(1, Math.min(GARDEN_STAGE_COUNT, Math.trunc(Number.isFinite(n) ? n : 1)));
  return generate(`s${i}`, Math.floor((i - 1) / GARDEN_CHAPTER_SIZE), GARDEN_RECIPES[i - 1]!, i === 1 ? FIRST_GARDEN : undefined);
}

export const GARDEN_DAY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** The daily garden for a local date "YYYY-MM-DD", or null for anything else. */
export function gardenDailyStage(day: string): GardenStage | null {
  if (typeof day !== 'string' || !GARDEN_DAY_PATTERN.test(day)) return null;
  return generate(`d${day}`, 3, DAILY_RECIPE);
}

/** Outer edge of everything drawn (the outermost base orbit plus its biggest planet), for scaling the board. */
export function gardenReach(stage: GardenStage): number {
  return Math.max(...stage.worlds.map((w) => w.base + worldSize(w.cap)), stage.belt ? stage.belt[1] : 0) + 6;
}
