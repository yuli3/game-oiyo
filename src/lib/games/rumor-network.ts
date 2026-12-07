export const RUMOR_RULESET = 'rumor-network-v1';
export type RumorEffect = 'source' | 'amplify' | 'omit' | 'twist' | 'relay' | 'target';
export type RumorMessage = readonly [number, number, number];
export type RumorState = Readonly<{seed:number; node:number; message:RumorMessage; corrections:number; phase:'playing'|'won'|'lost'; path:readonly number[]; log:readonly Readonly<{node:number; before:RumorMessage; after:RumorMessage; corrected:number|null}>[]}>;
export const RUMOR_LINKS: readonly (readonly number[])[] = [[1,2],[3,4],[4,5],[6],[6,7],[6],[7],[]];
export const ORIGINAL: RumorMessage = [0,0,0];
export function rumorEffects(seed:number):readonly RumorEffect[]{
  const rotation=Math.abs(Number.isFinite(seed)?Math.trunc(seed):0)%3;
  const kinds:readonly RumorEffect[]=['amplify','omit','twist'];
  return ['source',kinds[rotation]!,kinds[(rotation+1)%3]!,kinds[(rotation+2)%3]!,kinds[(rotation+1)%3]!,'relay','relay','target'];
}
export function createRumorNetwork(seed:number):RumorState{return {seed:Number.isFinite(seed)?Math.trunc(seed):0,node:0,message:ORIGINAL,corrections:2,phase:'playing',path:[0],log:[]};}
export function transmitRumor(state:RumorState,node:number):RumorState{
  if(state.phase!=='playing'||!RUMOR_LINKS[state.node]?.includes(node))return state;
  const message:[number,number,number]=[...state.message];
  const effect=rumorEffects(state.seed)[node];
  if(effect==='amplify')message[0]=Math.min(2,message[0]+1);
  if(effect==='omit')message[2]=1;
  if(effect==='twist')message[1]=1-message[1];
  const phase=node===7?(message.every(v=>v===0)?'won':'lost'):'playing';
  return {...state,node,message,phase,path:[...state.path,node],log:[...state.log,{node,before:state.message,after:message,corrected:null}]};
}
export function correctRumor(state:RumorState,field:number):RumorState{
  if(state.phase!=='playing'||state.corrections===0||!Number.isInteger(field)||field<0||field>2||state.message[field]===0)return state;
  const message:[number,number,number]=[...state.message];message[field]=0;
  return {...state,message,corrections:state.corrections-1,log:[...state.log,{node:state.node,before:state.message,after:message,corrected:field}]};
}
export function rumorScore(state:RumorState):number{return state.phase==='won'?100-(state.path.length-1)*5-(2-state.corrections)*10:0;}

// ─── v2: the stage game (2026-12-08, indie-bar rebuild) ──────────────────────────────────────────────────────────
// The prototype above (v1, one fixed 8-person network) stays as it was: public/prototypes/rumor-network.html still
// runs its bundled copy. The game page now plays the stage game below.
//
// The idea is the prototype's: a festival notice (quantity · time · place) passes from person to person, and each
// person has a habit that may bend it. You choose the route, and you may check the original a limited number of
// times. It has to reach the town crier intact. What v2 adds:
//   - people are named by their habit (the Boaster inflates the count, the Dreamer swaps dusk and noon, ...), so a
//     route can be read before it is taken; the Dreamer's swap undoes itself, so two Dreamers cancel out;
//   - menders (the Editor, the Harbor guide) put one fact back for free;
//   - from chapter 2 the original can only be checked at a notice board, so *where* you check matters;
//   - express ropes skip a row: a shorter route earns a star;
//   - 15 generated stages on a difficulty curve, and a daily network from the local date.
// Everything here is pure (no DOM, seeded), so the bot test plays the same functions as the page.

/** Who a person is decides what they do to the notice. */
export type RumorPersona = 'source' | 'target' | 'relay' | 'boaster' | 'hurrier' | 'dreamer' | 'gossip' | 'editor' | 'guide';
/** Quantity 0-2 (20 / 200 / 2,000 lanterns), time 0-1 (dusk / noon), place 0-1 (harbor square / omitted). */
export type RumorFields = readonly [number, number, number];
export const RUMOR_FIELD_COUNT = 3;
export const RUMOR_STAGE_COUNT = 15;
export const RUMOR_CHAPTER_SIZE = 5;

/** Art direction "lantern night at the harbor: indigo dusk paper and brass". Kept equal to the --color-rumor-* tokens. */
export const LANTERN_NIGHT = {
  ink: '#141a33',
  dusk: '#243058',
  paper: '#f4e7c8',
  brass: '#d9a441',
  ember: '#f2c35b',
  vermilion: '#c8442c',
  jade: '#3f9a7a',
  rope: '#8a7650',
} as const;

/** What a person does to the notice as it passes through them. Pure; returns a new tuple. */
export function applyPersona(persona: RumorPersona, m: RumorFields): RumorFields {
  const [q, t, p] = m;
  switch (persona) {
    case 'boaster': return [Math.min(2, q + 1), t, p];
    case 'hurrier': return [q, t, 1];
    case 'dreamer': return [q, 1 - t, p];
    case 'gossip': return [Math.min(2, q + 1), 1 - t, p];
    case 'editor': return [0, t, p];
    case 'guide': return [q, t, 0];
    default: return m;
  }
}

/** True for people who never bend the notice (a route through them is safe). */
export function personaBends(persona: RumorPersona): boolean {
  return persona === 'boaster' || persona === 'hurrier' || persona === 'dreamer' || persona === 'gossip';
}

export interface RumorStage {
  /** "s1".."s15" or "d2026-12-08". */
  key: string;
  /** 0, 1 or 2; a daily plays as chapter 2. */
  chapter: number;
  /** Node ids row by row: the first row is the host (0), the last is the town crier. */
  layers: readonly (readonly number[])[];
  personas: readonly RumorPersona[];
  /** Whether the original may be checked while the notice is at this node. */
  boards: readonly boolean[];
  links: readonly (readonly number[])[];
  /** Checks of the original the player has. */
  checks: number;
  /** Fewest checks any winning route needs. */
  par: number;
  /** Fewest hops among the routes that win with `par` checks. */
  minHops: number;
}

export type RumorAction = { t: 's'; n: number } | { t: 'c'; f: number };
export interface RumorLogEntry { kind: 'send' | 'check'; node: number; field: number | null; before: RumorFields; after: RumorFields }
export interface RumorRun {
  stageKey: string;
  node: number;
  message: RumorFields;
  checksLeft: number;
  checksUsed: number;
  path: readonly number[];
  phase: 'playing' | 'won' | 'lost';
  actions: readonly RumorAction[];
  log: readonly RumorLogEntry[];
}

const TRUE_NOTICE: RumorFields = [0, 0, 0];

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
export function rumorHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export interface StageRecipe {
  inner: number;
  maxWidth: number;
  slack: number;
  par: readonly [number, number];
  boardRate: number;
  pool: Partial<Record<RumorPersona, number>>;
  skip: number;
  /** Highest allowed chance that a route picked at random wins without any check. */
  luck: number;
  /** Highest allowed chance that a route picked at random can still be won with perfect checking. */
  odds: number;
}

const POOL_A = { relay: 3, boaster: 2, hurrier: 2, dreamer: 2 } as const;
const POOL_B = { relay: 2, boaster: 2, hurrier: 2, dreamer: 2, gossip: 1, editor: 1, guide: 1 } as const;
const POOL_C = { relay: 1, boaster: 2, hurrier: 2, dreamer: 3, gossip: 2, editor: 1, guide: 1 } as const;

/** The difficulty curve: wider and deeper networks, fewer spare checks, fewer notice boards. */
export const RUMOR_RECIPES: readonly StageRecipe[] = [
  { inner: 2, maxWidth: 2, slack: 0, par: [1, 1], boardRate: 1, pool: POOL_A, skip: 0, luck: 0.5, odds: 0.6 },
  { inner: 2, maxWidth: 3, slack: 0, par: [1, 1], boardRate: 1, pool: POOL_A, skip: 0, luck: 0.4, odds: 0.6 },
  { inner: 3, maxWidth: 2, slack: 0, par: [1, 2], boardRate: 1, pool: POOL_A, skip: 0, luck: 0.4, odds: 0.55 },
  { inner: 3, maxWidth: 3, slack: 0, par: [1, 2], boardRate: 1, pool: POOL_A, skip: 0, luck: 0.35, odds: 0.5 },
  { inner: 3, maxWidth: 3, slack: 0, par: [2, 2], boardRate: 1, pool: POOL_A, skip: 0, luck: 0.3, odds: 0.5 },
  { inner: 3, maxWidth: 3, slack: 1, par: [1, 2], boardRate: 0.5, pool: POOL_B, skip: 0.15, luck: 0.35, odds: 0.5 },
  { inner: 4, maxWidth: 3, slack: 1, par: [1, 2], boardRate: 0.5, pool: POOL_B, skip: 0.15, luck: 0.3, odds: 0.45 },
  { inner: 4, maxWidth: 3, slack: 0, par: [1, 2], boardRate: 0.45, pool: POOL_B, skip: 0.15, luck: 0.3, odds: 0.45 },
  { inner: 4, maxWidth: 3, slack: 0, par: [2, 2], boardRate: 0.45, pool: POOL_B, skip: 0.2, luck: 0.25, odds: 0.4 },
  { inner: 4, maxWidth: 3, slack: 0, par: [2, 3], boardRate: 0.4, pool: POOL_B, skip: 0.2, luck: 0.25, odds: 0.4 },
  { inner: 4, maxWidth: 3, slack: 1, par: [2, 3], boardRate: 0.4, pool: POOL_C, skip: 0.2, luck: 0.25, odds: 0.4 },
  { inner: 5, maxWidth: 3, slack: 0, par: [2, 3], boardRate: 0.35, pool: POOL_C, skip: 0.2, luck: 0.2, odds: 0.35 },
  { inner: 5, maxWidth: 3, slack: 0, par: [2, 3], boardRate: 0.35, pool: POOL_C, skip: 0.2, luck: 0.2, odds: 0.35 },
  { inner: 5, maxWidth: 3, slack: 0, par: [2, 3], boardRate: 0.3, pool: POOL_C, skip: 0.2, luck: 0.2, odds: 0.3 },
  { inner: 5, maxWidth: 3, slack: 0, par: [2, 3], boardRate: 0.3, pool: POOL_C, skip: 0.2, luck: 0.15, odds: 0.3 },
];
const DAILY_RECIPE: StageRecipe = { inner: 5, maxWidth: 3, slack: 0, par: [2, 3], boardRate: 0.35, pool: POOL_C, skip: 0.2, luck: 0.2, odds: 0.4 };

function pick<T extends string>(rand: () => number, weights: Partial<Record<T, number>>): T {
  const entries = Object.entries(weights) as [T, number][];
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [k, w] of entries) {
    r -= w;
    if (r < 0) return k;
  }
  return entries[entries.length - 1]![0];
}

function buildNetwork(recipe: StageRecipe, rand: () => number) {
  const layers: number[][] = [[0]];
  let next = 1;
  for (let i = 0; i < recipe.inner; i += 1) {
    const width = recipe.maxWidth <= 2 ? 2 : rand() < 0.7 ? 3 : 2;
    layers.push(Array.from({ length: width }, () => next++));
  }
  layers.push([next++]);
  const count = next;
  const personas: RumorPersona[] = Array.from({ length: count }, () => 'relay');
  personas[0] = 'source';
  personas[count - 1] = 'target';
  for (let n = 1; n < count - 1; n += 1) personas[n] = pick(rand, recipe.pool as Partial<Record<RumorPersona, number>>);
  const boards = Array.from({ length: count }, (_, n) => n !== 0 && n !== count - 1 && rand() < recipe.boardRate);
  const links: number[][] = Array.from({ length: count }, () => []);
  for (let i = 0; i < layers.length - 1; i += 1) {
    const here = layers[i]!;
    const there = layers[i + 1]!;
    const near = (j: number) => there.filter((_, k) => Math.abs((j + 0.5) / here.length - (k + 0.5) / there.length) <= 0.5);
    here.forEach((node, j) => {
      const options = near(j);
      if (i === 0 || i === layers.length - 2) {
        links[node]!.push(...(i === 0 ? there : options));
        return;
      }
      const first = options[Math.floor(rand() * options.length)]!;
      links[node]!.push(first);
      const rest = options.filter((o) => o !== first);
      if (rest.length && rand() < 0.6) links[node]!.push(rest[Math.floor(rand() * rest.length)]!);
    });
    // Every node of the next row is reachable.
    there.forEach((node, k) => {
      if (here.some((h) => links[h]!.includes(node))) return;
      const from = here[Math.min(here.length - 1, Math.floor(((k + 0.5) / there.length) * here.length))]!;
      links[from]!.push(node);
    });
    if (i >= 1 && i <= layers.length - 3) {
      for (const node of here) {
        if (rand() < recipe.skip) {
          const far = layers[i + 2]!;
          const target = far[Math.floor(rand() * far.length)]!;
          if (!links[node]!.includes(target)) links[node]!.push(target);
        }
      }
    }
  }
  for (const l of links) l.sort((a, b) => a - b);
  return { layers, personas, boards, links, count };
}

type Net = Pick<RumorStage, 'layers' | 'personas' | 'boards' | 'links'>;

/** Best finish from a node: fewest checks, then fewest hops, or null when no finish fits `budget`. */
function bestFinish(net: Net, node: number, message: RumorFields, budget: number, memo: Map<string, { checks: number; hops: number; plan: RumorAction[] } | null>): { checks: number; hops: number; plan: RumorAction[] } | null {
  const target = net.personas.length - 1;
  if (node === target) return message.every((v) => v === 0) ? { checks: 0, hops: 0, plan: [] } : null;
  const key = `${node}|${message.join('')}|${budget}`;
  if (memo.has(key)) return memo.get(key)!;
  let best: { checks: number; hops: number; plan: RumorAction[] } | null = null;
  const better = (c: { checks: number; hops: number }) => !best || c.checks < best.checks || (c.checks === best.checks && c.hops < best.hops);
  for (const n of net.links[node]!) {
    const after = applyPersona(net.personas[n]!, message);
    const sub = bestFinish(net, n, after, budget, memo);
    if (sub) {
      const c = { checks: sub.checks, hops: sub.hops + 1, plan: [{ t: 's', n } as RumorAction, ...sub.plan] };
      if (better(c)) best = c;
    }
  }
  if (budget > 0 && net.boards[node]) {
    for (let f = 0; f < RUMOR_FIELD_COUNT; f += 1) {
      if (message[f] === 0) continue;
      const fixed = message.map((v, i) => (i === f ? 0 : v)) as unknown as RumorFields;
      const sub = bestFinish(net, node, fixed, budget - 1, memo);
      if (sub) {
        const c = { checks: sub.checks + 1, hops: sub.hops, plan: [{ t: 'c', f } as RumorAction, ...sub.plan] };
        if (better(c)) best = c;
      }
    }
  }
  memo.set(key, best);
  return best;
}

/** Chance that a route picked uniformly at each fork arrives intact without a single check. */
export function rumorLuck(net: Net, node = 0, message: RumorFields = TRUE_NOTICE): number {
  const target = net.personas.length - 1;
  if (node === target) return message.every((v) => v === 0) ? 1 : 0;
  const next = net.links[node]!;
  return next.reduce((s, n) => s + rumorLuck(net, n, applyPersona(net.personas[n]!, message)), 0) / next.length;
}

/** Fewest checks one fixed route needs (Infinity if no checking can save it). Facts change independently. */
export function rumorRouteChecks(net: Net, path: readonly number[]): number {
  let total = 0;
  for (let f = 0; f < RUMOR_FIELD_COUNT; f += 1) {
    // cost[v]: fewest checks so far to hold value v for this fact.
    let cost = [0, Infinity, Infinity];
    for (let p = 1; p < path.length; p += 1) {
      const persona = net.personas[path[p]!]!;
      const moved = [Infinity, Infinity, Infinity];
      cost.forEach((c, v) => {
        if (c === Infinity) return;
        const m = [0, 0, 0] as [number, number, number];
        m[f] = v;
        const w = applyPersona(persona, m)[f]!;
        moved[w] = Math.min(moved[w]!, c);
      });
      if (p < path.length - 1 && net.boards[path[p]!]) moved[0] = Math.min(moved[0]!, ...moved.map((c, v) => (v === 0 ? c : c + 1)));
      cost = moved;
    }
    total += cost[0]!;
  }
  return total;
}

/** Chance that a route picked uniformly at each fork can still be won with `budget` checks used perfectly. */
export function rumorRouteOdds(net: Net, budget: number, node = 0, path: readonly number[] = [0]): number {
  const target = net.personas.length - 1;
  if (node === target) return rumorRouteChecks(net, path) <= budget ? 1 : 0;
  const next = net.links[node]!;
  return next.reduce((s, n) => s + rumorRouteOdds(net, budget, n, [...path, n]), 0) / next.length;
}

const stageCache = new Map<string, RumorStage>();

function generate(key: string, chapter: number, recipe: StageRecipe): RumorStage {
  const cached = stageCache.get(key);
  if (cached) return cached;
  let fallback: RumorStage | null = null;
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const rand = mulberry32(rumorHash(`${key}#${attempt}`));
    const net = buildNetwork(recipe, rand);
    const best = bestFinish(net, 0, TRUE_NOTICE, 9, new Map());
    if (!best) continue;
    const stage: RumorStage = { key, chapter, layers: net.layers, personas: net.personas, boards: net.boards, links: net.links, checks: best.checks + recipe.slack, par: best.checks, minHops: best.hops };
    if (!fallback && best.checks >= 1) fallback = stage;
    if (best.checks < recipe.par[0] || best.checks > recipe.par[1]) continue;
    if (rumorLuck(net) > recipe.luck) continue;
    if (rumorRouteOdds(net, best.checks + recipe.slack) > recipe.odds) continue;
    // A board somewhere on the winning route (or the check budget would be useless).
    if (best.checks > 0 && !net.boards.some(Boolean)) continue;
    stageCache.set(key, stage);
    return stage;
  }
  // Never reached for the shipped stages (the tests generate all of them); kept so a daily never throws.
  const stage = fallback ?? { key, chapter, layers: [[0], [1], [2]], personas: ['source', 'relay', 'target'], boards: [false, true, false], links: [[1], [2], []], checks: 0, par: 0, minHops: 2 };
  stageCache.set(key, stage);
  return stage;
}

/** Stage n (1-based, 1..15). */
export function rumorStage(n: number): RumorStage {
  const i = Math.max(1, Math.min(RUMOR_STAGE_COUNT, Math.trunc(Number.isFinite(n) ? n : 1)));
  return generate(`s${i}`, Math.floor((i - 1) / RUMOR_CHAPTER_SIZE), RUMOR_RECIPES[i - 1]!);
}

export const RUMOR_DAY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** The daily network for a local date "YYYY-MM-DD", or null for anything else. */
export function rumorDailyStage(day: string): RumorStage | null {
  if (typeof day !== 'string' || !RUMOR_DAY_PATTERN.test(day)) return null;
  return generate(`d${day}`, 2, DAILY_RECIPE);
}

export function startRumorRun(stage: RumorStage): RumorRun {
  return { stageKey: stage.key, node: 0, message: TRUE_NOTICE, checksLeft: stage.checks, checksUsed: 0, path: [0], phase: 'playing', actions: [], log: [] };
}

/** Next people the notice can go to from where it is now (empty once the run is over). */
export function rumorChoices(stage: RumorStage, run: RumorRun): readonly number[] {
  return run.phase === 'playing' ? stage.links[run.node] ?? [] : [];
}

/** Whether the original can be checked for `field` right now. */
export function canCheckRumor(stage: RumorStage, run: RumorRun, field: number): boolean {
  return run.phase === 'playing' && run.checksLeft > 0 && Number.isInteger(field) && field >= 0 && field < RUMOR_FIELD_COUNT && run.message[field] !== 0 && stage.boards[run.node] === true;
}

/** Pass the notice to `node`. An illegal move returns the same run object. */
export function sendRumor(stage: RumorStage, run: RumorRun, node: number): RumorRun {
  if (run.stageKey !== stage.key || !rumorChoices(stage, run).includes(node)) return run;
  const message = applyPersona(stage.personas[node]!, run.message);
  const arrived = node === stage.personas.length - 1;
  const phase = arrived ? (message.every((v) => v === 0) ? 'won' : 'lost') : 'playing';
  return {
    ...run,
    node,
    message,
    phase,
    path: [...run.path, node],
    actions: [...run.actions, { t: 's', n: node }],
    log: [...run.log, { kind: 'send', node, field: null, before: run.message, after: message }],
  };
}

/** Check the original for one fact at a notice board. An illegal check returns the same run object. */
export function checkRumor(stage: RumorStage, run: RumorRun, field: number): RumorRun {
  if (run.stageKey !== stage.key || !canCheckRumor(stage, run, field)) return run;
  const message = run.message.map((v, i) => (i === field ? 0 : v)) as unknown as RumorFields;
  return {
    ...run,
    message,
    checksLeft: run.checksLeft - 1,
    checksUsed: run.checksUsed + 1,
    actions: [...run.actions, { t: 'c', f: field }],
    log: [...run.log, { kind: 'check', node: run.node, field, before: run.message, after: message }],
  };
}

export function applyRumorAction(stage: RumorStage, run: RumorRun, action: RumorAction): RumorRun {
  return action.t === 's' ? sendRumor(stage, run, action.n) : checkRumor(stage, run, action.f);
}

/** Rebuilds a run from saved actions; null if any action is not legal (a corrupt or foreign save). */
export function replayRumorActions(stage: RumorStage, actions: readonly unknown[]): RumorRun | null {
  let run = startRumorRun(stage);
  for (const a of actions) {
    if (!isRumorAction(a)) return null;
    const next = applyRumorAction(stage, run, a);
    if (next === run) return null;
    run = next;
  }
  return run;
}

export function isRumorAction(a: unknown): a is RumorAction {
  if (!a || typeof a !== 'object') return false;
  const o = a as Record<string, unknown>;
  if (o.t === 's') return Number.isInteger(o.n) && (o.n as number) >= 0 && (o.n as number) < 64;
  if (o.t === 'c') return Number.isInteger(o.f) && (o.f as number) >= 0 && (o.f as number) < RUMOR_FIELD_COUNT;
  return false;
}

/** The best remaining plan from the current run (fewest checks, then hops), or null when it can no longer win. */
export function rumorSolve(stage: RumorStage, run: RumorRun = startRumorRun(stage)): RumorAction[] | null {
  if (run.phase === 'won') return [];
  if (run.phase === 'lost') return null;
  const best = bestFinish(stage, run.node, run.message, run.checksLeft, new Map());
  return best ? best.plan : null;
}

/** 1-3 stars for a won run: a star off for spending more checks than needed, and one for a longer route. */
export function rumorStars(stage: RumorStage, run: RumorRun): number {
  if (run.phase !== 'won') return 0;
  const hops = run.path.length - 1;
  return 3 - (run.checksUsed > stage.par ? 1 : 0) - (hops > stage.minHops ? 1 : 0);
}

export function rumorRunScore(stage: RumorStage, run: RumorRun): number {
  if (run.phase !== 'won') return 0;
  const hops = run.path.length - 1;
  return Math.max(10, 100 + 10 * run.checksLeft - 15 * Math.max(0, run.checksUsed - stage.par) - 5 * Math.max(0, hops - stage.minHops));
}

/** Which row and column a node sits in, for drawing (the canvas and the grid overlay share it). */
export function rumorNodeSlot(stage: RumorStage, node: number): { row: number; col: number; rows: number; cols: number } {
  for (let row = 0; row < stage.layers.length; row += 1) {
    const col = stage.layers[row]!.indexOf(node);
    if (col >= 0) return { row, col, rows: stage.layers.length, cols: stage.layers[row]!.length };
  }
  return { row: 0, col: 0, rows: stage.layers.length, cols: 1 };
}

/** Node centre as a fraction of the board (0..1 both ways): rows top to bottom, each row's people spread evenly. */
export function rumorNodePoint(stage: RumorStage, node: number): { x: number; y: number } {
  const s = rumorNodeSlot(stage, node);
  return { x: (s.col + 0.5) / s.cols, y: (s.row + 0.5) / s.rows };
}
