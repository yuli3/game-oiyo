export type SeaEvent='breath'|'left'|'dive'|'right';
export type WhaleBuilding=Readonly<{id:number;slot:number;health:number;weight:number;people:number;braced:boolean}>;
export type WhaleCity=Readonly<{mission:number;turn:number;actions:number;fatigue:number;buildings:readonly WhaleBuilding[];phase:'sailing'|'arrived'|'lost';moves:number}>;
export function createWhaleCity(mission=0):WhaleCity{mission=Number.isFinite(mission)?Math.abs(Math.trunc(mission))%3:0;return {mission,turn:0,actions:2,fatigue:12+mission*4,phase:'sailing',moves:0,buildings:[{id:0,slot:0,health:3,weight:2,people:4,braced:false},{id:1,slot:4,health:3,weight:2,people:4,braced:false},{id:2,slot:8,health:3,weight:2,people:4,braced:false},{id:3,slot:2,health:3,weight:1,people:0,braced:false}]};}
export function seaForecast(s:WhaleCity):SeaEvent{return (['breath','left','dive','right','breath','dive','left','right','breath','left','dive','breath'] as const)[s.turn%12]!;}
export function whaleTilt(s:WhaleCity):number{return s.buildings.filter(b=>b.health>0).reduce((n,b)=>n+(b.slot%3-1)*b.weight,0);}
export function floodedSlots(s:WhaleCity):number[]{const event=seaForecast(s);if(event==='breath')return [];if(event==='left')return [0,3,6];if(event==='right')return [2,5,8];return s.mission===2?[0,1,2,3,5,6,7,8]:[0,1,2,6,7,8];}
export function moveWhaleBuilding(s:WhaleCity,id:number,slot:number):WhaleCity {
 const b=s.buildings.find(b=>b.id===id);if(s.phase!=='sailing'||s.actions<1||!b||b.health===0||!Number.isInteger(slot)||slot<0||slot>8||s.buildings.some(b=>b.health>0&&b.slot===slot))return s;
 return {...s,actions:s.actions-1,moves:s.moves+1,buildings:s.buildings.map(b=>b.id===id?{...b,slot,braced:false}:b)};
}
export function braceWhaleBuilding(s:WhaleCity,id:number):WhaleCity {const b=s.buildings.find(b=>b.id===id);if(s.phase!=='sailing'||s.actions<1||!b||b.health===0||b.braced)return s;return {...s,actions:s.actions-1,buildings:s.buildings.map(b=>b.id===id?{...b,braced:true}:b)};}
export function sootheWhale(s:WhaleCity):WhaleCity {if(s.phase!=='sailing'||s.actions<1||s.fatigue===0)return s;return {...s,actions:s.actions-1,fatigue:Math.max(0,s.fatigue-12)};}
export function whalePeople(s:WhaleCity){return s.buildings.filter(b=>b.health>0).reduce((n,b)=>n+b.people,0);}
export function whaleScore(s:WhaleCity){return whalePeople(s)*50+s.buildings.reduce((n,b)=>n+b.health*20,0)+Math.max(0,100-s.fatigue)-s.moves*2;}
export function advanceWhale(s:WhaleCity):WhaleCity {
 if(s.phase!=='sailing')return s;
 const flood=floodedSlots(s),tilt=Math.abs(whaleTilt(s));
 const buildings=s.buildings.map(b=>({...b,health:Math.max(0,b.health-(b.health>0&&flood.includes(b.slot)&&!b.braced?1:0)),braced:false}));
 const garden=buildings.find(b=>b.id===3);const fatigue=Math.max(0,s.fatigue+3+s.mission+tilt*2-(seaForecast(s)==='breath'?8:0)-(garden&&garden.health>0?2:0));
 const turn=s.turn+1,next={...s,buildings,fatigue,turn,actions:2};
 return {...next,phase:fatigue>=100||whalePeople(next)<12?'lost':turn>=12?'arrived':'sailing'};
}

// ─── v2: the stage game (2026-12-14, indie-bar rebuild) ──────────────────────────────────────────────────────────
// The prototype above (v1: three fixed missions) stays as it was: public/prototypes/whale-city.html still runs its
// bundled copy (scripts/build-whale-city.mjs). The game page now plays the stage game below.
//
// The idea is the prototype's: a village rides on a whale's back, a 3x3 grid of plots. Each turn you see the coming
// waves on a sea chart and spend two actions (move a building, brace one, or soothe the whale) before the wave
// lands. Flooded buildings that are not braced lose one point of health; a house that reaches 0 goes under and the
// voyage is lost. Every wave tires the whale by 3 + strain + 2 x |tilt|; a breath gives 8 back and a living garden
// 2 more. At 100 fatigue the whale sounds and the voyage is lost.
// What v2 adds:
//   - the chart shows the next three waves (the player plans ahead, not just for the wave in front);
//   - the spout wave floods the middle column; the deep dive floods everything but the centre plot;
//   - barnacle reefs: plots nothing can be moved onto;
//   - the town hall: six residents and weight 3, and moving it takes both actions of a turn;
//   - cracked buildings that start below full health;
//   - 15 hand-tuned stages in three chapters, and a 13-wave daily voyage from the local date.
// Stages 2, 3 and 5 are the prototype's missions 1-3 with their exact numbers (whale-city.test.ts replays them
// move for move against the v1 functions). Everything here is pure (no DOM, seeded), so the bot test plays the
// same functions as the page.

export type WhaleWave = 'breath' | 'left' | 'right' | 'dive' | 'deep' | 'spout';
export type WhaleKind = 'house' | 'garden' | 'hall';
export const WHALE_STAGE_COUNT = 15;
export const WHALE_CHAPTER_SIZE = 5;
export const WHALE_ACTIONS = 2;
export const WHALE_FORECAST = 3;
export const WHALE_SOOTHE = 12;
export const WHALE_FATIGUE_LIMIT = 100;
/** Fatigue at or under this when the whale reaches harbour earns a star. */
export const WHALE_CALM_STAR = 40;

/** Art direction "Sea-glass and whale-hide at dusk". Kept equal to the --color-whale-* tokens (whale-city.test.ts). */
export const WHALE_DUSK = {
  night: '#0e1c26',
  deep: '#173645',
  hide: '#35505c',
  glass: '#8fd6c8',
  foam: '#eef5ef',
  plaster: '#efe2c8',
  roof: '#c4643f',
  amber: '#f4bb5c',
  moss: '#6a9a58',
  coral: '#f08a72',
  teal: '#2f8f88',
} as const;

export const WHALE_KINDS: Readonly<Record<WhaleKind, { weight: number; people: number; cost: number }>> = {
  house: { weight: 2, people: 4, cost: 1 },
  garden: { weight: 1, people: 0, cost: 1 },
  hall: { weight: 3, people: 6, cost: 2 },
};

export interface WhaleStagePiece { kind: WhaleKind; slot: number; health: number }

export interface WhaleStage {
  /** "s1".."s15" or "d2026-12-14". */
  key: string;
  /** 0, 1 or 2; a daily voyage counts as chapter 2. */
  chapter: number;
  waves: readonly WhaleWave[];
  pieces: readonly WhaleStagePiece[];
  /** Barnacle reefs: plots nothing can be moved onto. */
  reefs: readonly number[];
  /** Fatigue at the start. */
  fatigue: number;
  /** Extra fatigue every wave (the prototype's mission number). */
  strain: number;
}

export interface WhalePiece { id: number; kind: WhaleKind; slot: number; health: number; max: number; braced: boolean }

export type WhaleAction = { t: 'm'; id: number; to: number } | { t: 'b'; id: number } | { t: 's' } | { t: 'w' };

export interface WhaleWaveReport { wave: WhaleWave; flooded: readonly number[]; hit: readonly number[]; saved: readonly number[]; fallen: readonly number[]; fatigue: number }

export interface WhaleRun {
  stageKey: string;
  /** Waves met so far. */
  turn: number;
  /** Actions left this turn. */
  actions: number;
  fatigue: number;
  pieces: readonly WhalePiece[];
  moves: number;
  /** Health lost over the voyage. */
  damage: number;
  phase: 'sailing' | 'arrived' | 'lost';
  reason: null | 'house' | 'fatigue';
  log: readonly WhaleAction[];
  last: WhaleWaveReport | null;
}

const COLUMN_LEFT = [0, 3, 6] as const;
const COLUMN_MID = [1, 4, 7] as const;
const COLUMN_RIGHT = [2, 5, 8] as const;

/** Plots the wave floods. */
export function whaleFlood(wave: WhaleWave): readonly number[] {
  switch (wave) {
    case 'left': return COLUMN_LEFT;
    case 'right': return COLUMN_RIGHT;
    case 'spout': return COLUMN_MID;
    case 'dive': return [0, 1, 2, 6, 7, 8];
    case 'deep': return [0, 1, 2, 3, 5, 6, 7, 8];
    default: return [];
  }
}

export function whaleAlive(p: WhalePiece): boolean {
  return p.health > 0;
}

/** Signed tilt: left column pulls -weight, right column +weight. */
export function whaleTiltOf(pieces: readonly WhalePiece[]): number {
  return pieces.filter(whaleAlive).reduce((n, p) => n + ((p.slot % 3) - 1) * WHALE_KINDS[p.kind].weight, 0);
}

export function whaleResidents(run: WhaleRun): number {
  return run.pieces.filter(whaleAlive).reduce((n, p) => n + WHALE_KINDS[p.kind].people, 0);
}

export function whaleStageResidents(stage: WhaleStage): number {
  return stage.pieces.reduce((n, p) => n + WHALE_KINDS[p.kind].people, 0);
}

export function startWhaleRun(stage: WhaleStage): WhaleRun {
  return {
    stageKey: stage.key,
    turn: 0,
    actions: WHALE_ACTIONS,
    fatigue: stage.fatigue,
    pieces: stage.pieces.map((p, id) => ({ id, kind: p.kind, slot: p.slot, health: p.health, max: 3, braced: false })),
    moves: 0,
    damage: 0,
    phase: 'sailing',
    reason: null,
    log: [],
    last: null,
  };
}

/** The wave that lands next, and the ones after it (up to `count`). */
export function whaleForecast(stage: WhaleStage, run: WhaleRun, count = WHALE_FORECAST): readonly WhaleWave[] {
  return stage.waves.slice(run.turn, run.turn + count);
}

export function whaleNextWave(stage: WhaleStage, run: WhaleRun): WhaleWave | null {
  return run.phase === 'sailing' ? stage.waves[run.turn] ?? null : null;
}

export function whalePieceAt(run: WhaleRun, slot: number): WhalePiece | null {
  return run.pieces.find((p) => whaleAlive(p) && p.slot === slot) ?? null;
}

export function whaleSlotFree(stage: WhaleStage, run: WhaleRun, slot: number): boolean {
  return Number.isInteger(slot) && slot >= 0 && slot < 9 && !stage.reefs.includes(slot) && !whalePieceAt(run, slot);
}

/** The fatigue the coming wave will add (negative when it rests the whale), from the village as it stands now. */
export function whaleFatigueDelta(stage: WhaleStage, run: WhaleRun): number {
  const wave = whaleNextWave(stage, run);
  if (!wave) return 0;
  const flood = whaleFlood(wave);
  const gardenLives = run.pieces.some((p) => p.kind === 'garden' && whaleAlive(p) && !(flood.includes(p.slot) && !p.braced && p.health === 1));
  return 3 + stage.strain + Math.abs(whaleTiltOf(run.pieces)) * 2 - (wave === 'breath' ? 8 : 0) - (gardenLives ? 2 : 0);
}

function active(stage: WhaleStage, run: WhaleRun): boolean {
  return run.stageKey === stage.key && run.phase === 'sailing';
}

export function canMoveWhalePiece(stage: WhaleStage, run: WhaleRun, id: number, to: number): boolean {
  const p = run.pieces[id];
  return active(stage, run) && !!p && whaleAlive(p) && run.actions >= WHALE_KINDS[p.kind].cost && p.slot !== to && whaleSlotFree(stage, run, to);
}

export function canBraceWhalePiece(stage: WhaleStage, run: WhaleRun, id: number): boolean {
  const p = run.pieces[id];
  return active(stage, run) && !!p && whaleAlive(p) && run.actions >= 1 && !p.braced;
}

export function canSootheWhale(stage: WhaleStage, run: WhaleRun): boolean {
  return active(stage, run) && run.actions >= 1 && run.fatigue > 0;
}

/** Move a building to a free plot. An illegal move returns the same run object. */
export function moveWhalePiece(stage: WhaleStage, run: WhaleRun, id: number, to: number): WhaleRun {
  if (!canMoveWhalePiece(stage, run, id, to)) return run;
  const cost = WHALE_KINDS[run.pieces[id]!.kind].cost;
  return {
    ...run,
    actions: run.actions - cost,
    moves: run.moves + 1,
    pieces: run.pieces.map((p) => (p.id === id ? { ...p, slot: to, braced: false } : p)),
    log: [...run.log, { t: 'm', id, to }],
  };
}

/** Brace a building: it takes no damage from the coming wave. */
export function braceWhalePiece(stage: WhaleStage, run: WhaleRun, id: number): WhaleRun {
  if (!canBraceWhalePiece(stage, run, id)) return run;
  return { ...run, actions: run.actions - 1, pieces: run.pieces.map((p) => (p.id === id ? { ...p, braced: true } : p)), log: [...run.log, { t: 'b', id }] };
}

/** Soothe the whale: 12 less fatigue. */
export function sootheWhaleRun(stage: WhaleStage, run: WhaleRun): WhaleRun {
  if (!canSootheWhale(stage, run)) return run;
  return { ...run, actions: run.actions - 1, fatigue: Math.max(0, run.fatigue - WHALE_SOOTHE), log: [...run.log, { t: 's' }] };
}

/** The wave lands: damage, fatigue, then harbour or loss. */
export function meetWhaleWave(stage: WhaleStage, run: WhaleRun): WhaleRun {
  const wave = whaleNextWave(stage, run);
  if (!active(stage, run) || !wave) return run;
  const flood = whaleFlood(wave);
  const tilt = Math.abs(whaleTiltOf(run.pieces));
  const hit: number[] = [];
  const saved: number[] = [];
  const fallen: number[] = [];
  const pieces = run.pieces.map((p) => {
    if (!whaleAlive(p) || !flood.includes(p.slot)) return { ...p, braced: false };
    if (p.braced) {
      saved.push(p.id);
      return { ...p, braced: false };
    }
    hit.push(p.id);
    if (p.health === 1) fallen.push(p.id);
    return { ...p, health: p.health - 1, braced: false };
  });
  const garden = pieces.some((p) => p.kind === 'garden' && whaleAlive(p));
  const fatigue = Math.max(0, run.fatigue + 3 + stage.strain + tilt * 2 - (wave === 'breath' ? 8 : 0) - (garden ? 2 : 0));
  const turn = run.turn + 1;
  const sunk = pieces.some((p) => p.kind !== 'garden' && !whaleAlive(p));
  const phase = sunk || fatigue >= WHALE_FATIGUE_LIMIT ? 'lost' : turn >= stage.waves.length ? 'arrived' : 'sailing';
  return {
    ...run,
    turn,
    actions: WHALE_ACTIONS,
    fatigue,
    pieces,
    damage: run.damage + hit.length,
    phase,
    reason: phase !== 'lost' ? null : sunk ? 'house' : 'fatigue',
    log: [...run.log, { t: 'w' }],
    last: { wave, flooded: flood, hit, saved, fallen, fatigue: fatigue - run.fatigue },
  };
}

export function applyWhaleAction(stage: WhaleStage, run: WhaleRun, a: WhaleAction): WhaleRun {
  switch (a.t) {
    case 'm': return moveWhalePiece(stage, run, a.id, a.to);
    case 'b': return braceWhalePiece(stage, run, a.id);
    case 's': return sootheWhaleRun(stage, run);
    default: return meetWhaleWave(stage, run);
  }
}

export function isWhaleAction(a: unknown): a is WhaleAction {
  if (!a || typeof a !== 'object') return false;
  const o = a as Record<string, unknown>;
  const int = (v: unknown, hi: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < hi;
  if (o.t === 'm') return int(o.id, 9) && int(o.to, 9);
  if (o.t === 'b') return int(o.id, 9);
  return o.t === 's' || o.t === 'w';
}

/** Rebuilds a run from saved actions; null if any action is not legal (a corrupt or foreign save). */
export function replayWhaleActions(stage: WhaleStage, actions: readonly unknown[]): WhaleRun | null {
  let run = startWhaleRun(stage);
  for (const a of actions) {
    if (!isWhaleAction(a)) return null;
    const next = applyWhaleAction(stage, run, a);
    if (next === run) return null;
    run = next;
  }
  return run;
}

/** The run as it stood before the last action of this turn (undo); the same run when nothing can be undone. */
export function undoWhaleAction(stage: WhaleStage, run: WhaleRun): WhaleRun {
  const last = run.log[run.log.length - 1];
  if (!active(stage, run) || !last || last.t === 'w') return run;
  return replayWhaleActions(stage, run.log.slice(0, -1)) ?? run;
}

/** Three stars: one for reaching harbour, one for no damage at all, one for a calm whale (fatigue 40 or less). */
export function whaleStarParts(run: WhaleRun): readonly [boolean, boolean, boolean] {
  const arrived = run.phase === 'arrived';
  return [arrived, arrived && run.damage === 0, arrived && run.fatigue <= WHALE_CALM_STAR];
}

export function whaleStars(run: WhaleRun): number {
  return whaleStarParts(run).filter(Boolean).length;
}

/** The prototype's score: residents x 50 + health x 20 + calm (100 - fatigue) - 2 per move. 0 for a lost voyage. */
export function whaleRunScore(run: WhaleRun): number {
  if (run.phase !== 'arrived') return 0;
  return whaleResidents(run) * 50 + run.pieces.reduce((n, p) => n + p.health * 20, 0) + Math.max(0, 100 - run.fatigue) - run.moves * 2;
}

// ── Turn planning: shared by the solver bot, the chart planner, and the daily generator. ──

function stateKey(run: WhaleRun): string {
  return `${run.turn}|${run.fatigue}|${run.pieces.map((p) => `${p.slot}${p.health}${p.braced ? 1 : 0}`).join('')}`;
}

export interface WhaleTurnOption { actions: WhaleAction[]; run: WhaleRun }

/**
 * Every distinct way to spend this turn's actions, followed by the wave, as runs after the wave. Braces are only
 * tried on buildings the wave floods (a brace anywhere else is wasted), so this is the useful choice set.
 */
export function whaleTurnOptions(stage: WhaleStage, run: WhaleRun): WhaleTurnOption[] {
  if (!active(stage, run)) return [];
  const wave = whaleNextWave(stage, run)!;
  const flood = whaleFlood(wave);
  const seen = new Map<string, WhaleTurnOption>();
  const walk = (r: WhaleRun, acts: WhaleAction[]) => {
    const key = stateKey(r);
    if (seen.has(key)) return;
    seen.set(key, { actions: acts, run: r });
    if (r.actions <= 0) return;
    for (const p of r.pieces) {
      if (!whaleAlive(p)) continue;
      if (!p.braced && flood.includes(p.slot)) {
        const b = braceWhalePiece(stage, r, p.id);
        if (b !== r) walk(b, [...acts, { t: 'b', id: p.id }]);
      }
      for (let to = 0; to < 9; to += 1) {
        const m = moveWhalePiece(stage, r, p.id, to);
        if (m !== r) walk(m, [...acts, { t: 'm', id: p.id, to }]);
      }
    }
    const s = sootheWhaleRun(stage, r);
    if (s !== r) walk(s, [...acts, { t: 's' }]);
  };
  walk(run, []);
  const out = new Map<string, WhaleTurnOption>();
  for (const o of seen.values()) {
    const after = meetWhaleWave(stage, o.run);
    const key = stateKey(after);
    const prev = out.get(key);
    if (!prev || o.actions.length < prev.actions.length) out.set(key, { actions: [...o.actions, { t: 'w' }], run: after });
  }
  return [...out.values()];
}

/** How good a run looks after a wave, for ordering the search: health first, then a rested whale. */
export function whaleHeuristic(run: WhaleRun): number {
  if (run.phase === 'lost') return -1e9;
  let min = 3;
  let total = 0;
  for (const p of run.pieces) {
    if (p.kind === 'garden') { total += p.health * 4; continue; }
    total += p.health * 10;
    min = Math.min(min, p.health);
  }
  return total + min * 25 - run.fatigue * 0.6 - run.moves * 0.05;
}

/**
 * The bot: a full depth-first search over turns (it knows every wave), returning a winning plan from `run`, or null
 * when none exists (or the search gives up after `budget` turn expansions).
 */
export function whaleSolve(stage: WhaleStage, run: WhaleRun = startWhaleRun(stage), budget = 200000): WhaleAction[] | null {
  if (run.phase === 'arrived') return [];
  if (run.phase === 'lost') return null;
  const dead = new Set<string>();
  let spent = 0;
  const dfs = (r: WhaleRun): WhaleAction[] | null => {
    if (r.phase === 'arrived') return [];
    if (r.phase === 'lost') return null;
    const key = stateKey(r);
    if (dead.has(key) || spent > budget) return null;
    spent += 1;
    const options = whaleTurnOptions(stage, r).filter((o) => o.run.phase !== 'lost').sort((a, b) => whaleHeuristic(b.run) - whaleHeuristic(a.run));
    for (const o of options) {
      const rest = dfs(o.run);
      if (rest) return [...o.actions, ...rest];
    }
    dead.add(key);
    return null;
  };
  return dfs(run);
}

/**
 * A planner that sees only what the sea chart shows (the next three waves): each turn it searches those waves
 * with a beam and commits to the first turn of the best line. Used by the bot proof to show the stages are fair.
 */
export function whaleChartTurn(stage: WhaleStage, run: WhaleRun, beam = 24): WhaleTurnOption | null {
  const horizon = Math.min(WHALE_FORECAST, stage.waves.length - run.turn);
  const first = whaleTurnOptions(stage, run);
  if (!first.length) return null;
  const score = (r: WhaleRun) => (r.phase === 'lost' ? -1e9 : whaleHeuristic(r) + (r.phase === 'arrived' ? 1000 : 0));
  type Node = { root: number; run: WhaleRun; value: number };
  const best = new Map<number, number>();
  const record = (n: Node) => best.set(n.root, Math.max(best.get(n.root) ?? -Infinity, n.value));
  let frontier: Node[] = first.map((o, root) => ({ root, run: o.run, value: score(o.run) }));
  for (let depth = 1; depth < horizon; depth += 1) {
    frontier.filter((n) => n.run.phase !== 'sailing').forEach(record);
    const kept = frontier.filter((n) => n.run.phase === 'sailing').sort((a, b) => b.value - a.value).slice(0, beam);
    frontier = kept.flatMap((n) => whaleTurnOptions(stage, n.run).map((o) => ({ root: n.root, run: o.run, value: score(o.run) })));
  }
  frontier.forEach(record);
  let pick = 0;
  let value = -Infinity;
  for (const [root, v] of best) {
    if (v > value || (v === value && whaleHeuristic(first[root]!.run) > whaleHeuristic(first[pick]!.run))) {
      value = v;
      pick = root;
    }
  }
  return first[pick]!;
}

/**
 * A player who only looks at the wave in front: the turn with the least damage now, then the least fatigue, then the
 * fewest moves. The bot proof shows this player loses every chapter 2 and 3 voyage; the daily asks the same.
 */
export function whaleGreedyTurn(stage: WhaleStage, run: WhaleRun): WhaleTurnOption | null {
  let best: WhaleTurnOption | null = null;
  const rank = (o: WhaleTurnOption) => [o.run.phase === 'lost' ? 1 : 0, o.run.damage, o.run.fatigue, o.run.moves];
  for (const o of whaleTurnOptions(stage, run)) {
    if (!best) { best = o; continue; }
    const a = rank(o);
    const b = rank(best);
    const i = a.findIndex((v, k) => v !== b[k]);
    if (i >= 0 && a[i]! < b[i]!) best = o;
  }
  return best;
}

/** Plays a whole voyage one planner turn at a time. */
export function whalePlayOut(stage: WhaleStage, turn: (stage: WhaleStage, run: WhaleRun) => WhaleTurnOption | null): WhaleRun {
  let run = startWhaleRun(stage);
  while (run.phase === 'sailing') {
    const next = turn(stage, run);
    if (!next) break;
    run = next.run;
  }
  return run;
}

// ── Stages ──

const S = (kind: WhaleKind, slot: number, health = 3): WhaleStagePiece => ({ kind, slot, health });
const V1_CYCLE: readonly WhaleWave[] = ['breath', 'left', 'dive', 'right', 'breath', 'dive', 'left', 'right', 'breath', 'left', 'dive', 'breath'];
const V1_PIECES = [S('house', 0), S('house', 4), S('house', 8), S('garden', 2)];
const w = (text: string): WhaleWave[] => text.split(' ').map((c) => ({ b: 'breath', l: 'left', r: 'right', d: 'dive', D: 'deep', s: 'spout' } as const)[c as 'b']);

/**
 * The 15 voyages. Chapter 1 is hand-written (stages 2, 3 and 5 are the prototype's missions); chapters 2 and 3 were
 * picked from a search for voyages that a one-wave greedy player loses and the chart planner clears, then fixed here
 * by hand. whale-city-bot.test.ts holds every stage to its bot, planner, greedy and random-play numbers.
 */
export const WHALE_STAGES: readonly Omit<WhaleStage, 'key' | 'chapter'>[] = [
  // Chapter 1, Calm Bay: learn the waves.
  { waves: w('b l b r b b'), pieces: [S('house', 3), S('house', 4), S('house', 5), S('garden', 1)], reefs: [], fatigue: 0, strain: 0 },
  { waves: V1_CYCLE, pieces: V1_PIECES, reefs: [], fatigue: 12, strain: 0 },
  { waves: V1_CYCLE, pieces: V1_PIECES, reefs: [], fatigue: 16, strain: 1 },
  { waves: w('b s l b s r d b s'), pieces: [S('house', 1), S('house', 4), S('house', 6), S('garden', 8)], reefs: [], fatigue: 10, strain: 1 },
  { waves: V1_CYCLE.map((x) => (x === 'dive' ? 'deep' : x)), pieces: V1_PIECES, reefs: [], fatigue: 20, strain: 2 },
  // Chapter 2, Open Sea: barnacle reefs, cracked houses and the town hall. Reacting to the next wave is not enough.
  { waves: w('b l d s l d r l l r r l'), pieces: [S('house', 7, 2), S('house', 0, 1), S('house', 3, 1), S('garden', 4)], reefs: [1], fatigue: 13, strain: 1 },
  { waves: w('b d d d s b s b d r s l'), pieces: [S('house', 1, 1), S('house', 8, 1), S('house', 7), S('garden', 3)], reefs: [2], fatigue: 16, strain: 1 },
  { waves: w('b l r s d l l d d r s l'), pieces: [S('hall', 6, 2), S('house', 2, 2), S('house', 8, 1), S('garden', 5)], reefs: [4, 7], fatigue: 10, strain: 1 },
  { waves: w('b r d l b l b d d r b d l'), pieces: [S('house', 8, 1), S('house', 2, 2), S('house', 6, 1), S('garden', 4)], reefs: [0, 3], fatigue: 13, strain: 1 },
  { waves: w('b d r r b d b s d d d s d'), pieces: [S('hall', 7, 2), S('house', 0, 1), S('house', 8, 2), S('garden', 6)], reefs: [3], fatigue: 10, strain: 1 },
  // Chapter 3, Deep Trench: deep dives leave one safe plot, and the whale tires faster.
  { waves: w('b D s l D l d b r s b D r'), pieces: [S('house', 8, 2), S('house', 7, 2), S('house', 6), S('garden', 5)], reefs: [0], fatigue: 13, strain: 2 },
  { waves: w('b D s l D b d D b s l s D'), pieces: [S('house', 2), S('house', 8, 1), S('house', 6), S('garden', 3)], reefs: [0, 7], fatigue: 19, strain: 2 },
  { waves: w('b d b b D D s b l d D s s'), pieces: [S('hall', 8), S('house', 7, 1), S('house', 1, 2), S('garden', 4)], reefs: [3], fatigue: 13, strain: 2 },
  { waves: w('b b l l l d r r D D s D l'), pieces: [S('house', 2, 2), S('house', 4, 2), S('house', 5), S('house', 8, 2), S('garden', 7)], reefs: [0], fatigue: 22, strain: 2 },
  { waves: w('b d l l r l D r D r r D l'), pieces: [S('house', 7), S('house', 6, 1), S('house', 5, 1), S('garden', 2)], reefs: [3, 8], fatigue: 22, strain: 2 },
];

const stageCache = new Map<string, WhaleStage>();

/** Stage n (1-based, 1..15). */
export function whaleStage(n: number): WhaleStage {
  const i = Math.max(1, Math.min(WHALE_STAGE_COUNT, Math.trunc(Number.isFinite(n) ? n : 1)));
  const key = `s${i}`;
  const cached = stageCache.get(key);
  if (cached) return cached;
  const stage: WhaleStage = { key, chapter: Math.floor((i - 1) / WHALE_CHAPTER_SIZE), ...WHALE_STAGES[i - 1]! };
  stageCache.set(key, stage);
  return stage;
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
export function whaleHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** A random player: up to two random legal actions a turn, then the wave. Used by tests and the daily check. */
export function whaleRandomRun(stage: WhaleStage, rand: () => number): WhaleRun {
  let run = startWhaleRun(stage);
  while (run.phase === 'sailing') {
    const want = Math.floor(rand() * 3);
    for (let k = 0; k < want && run.actions > 0; k += 1) {
      const r = rand();
      const alive = run.pieces.filter(whaleAlive);
      const p = alive[Math.floor(rand() * alive.length)]!;
      const next = r < 0.4 ? moveWhalePiece(stage, run, p.id, Math.floor(rand() * 9)) : r < 0.75 ? braceWhalePiece(stage, run, p.id) : sootheWhaleRun(stage, run);
      run = next;
    }
    run = meetWhaleWave(stage, run);
  }
  return run;
}

export const WHALE_DAY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const WHALE_DAILY_WAVES = 13;

function buildDaily(rand: () => number): Omit<WhaleStage, 'key' | 'chapter'> {
  const pool: WhaleWave[] = ['left', 'right', 'spout', 'dive', 'deep', 'left', 'right', 'spout', 'dive'];
  const waves: WhaleWave[] = [];
  for (let i = 0; i < WHALE_DAILY_WAVES; i += 1) waves.push(i === 0 || rand() < 0.16 ? 'breath' : pool[Math.floor(rand() * pool.length)]!);
  const slots = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  for (let i = slots.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [slots[i], slots[j]] = [slots[j]!, slots[i]!];
  }
  const hall = rand() < 0.5;
  const pieces: WhaleStagePiece[] = [];
  if (hall) pieces.push(S('hall', slots.pop()!, rand() < 0.5 ? 2 : 3));
  for (let i = 0; i < (hall ? 2 : 3); i += 1) pieces.push(S('house', slots.pop()!, [1, 2, 2, 3][Math.floor(rand() * 4)]));
  pieces.push(S('garden', slots.pop()!));
  const reefs = slots.slice(0, rand() < 0.5 ? 1 : 2).sort((a, b) => a - b);
  return { waves, pieces, reefs, fatigue: 10 + Math.floor(rand() * 5) * 3, strain: 2 };
}

/** The daily voyage for a local date "YYYY-MM-DD" (the same for everyone), or null for anything else. */
export function whaleDailyStage(day: string): WhaleStage | null {
  if (typeof day !== 'string' || !WHALE_DAY_PATTERN.test(day)) return null;
  const key = `d${day}`;
  const cached = stageCache.get(key);
  if (cached) return cached;
  let fallback: WhaleStage | null = null;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const stage: WhaleStage = { key, chapter: 2, ...buildDaily(mulberry32(whaleHash(`${key}#${attempt}`))) };
    if (!whaleSolve(stage, undefined, 4000)) continue;
    fallback ??= stage;
    if (whalePlayOut(stage, whaleGreedyTurn).phase !== 'lost') continue;
    const rand = mulberry32(whaleHash(`${key}#random`));
    let clears = 0;
    for (let k = 0; k < 24; k += 1) if (whaleRandomRun(stage, rand).phase === 'arrived') clears += 1;
    if (clears > 1) continue;
    // Fair: a player who reads only the three charted waves can bring it home.
    if (whalePlayOut(stage, whaleChartTurn).phase !== 'arrived') continue;
    stageCache.set(key, stage);
    return stage;
  }
  // A solvable voyage is always found within the attempts for real dates (the tests sample them); never throw.
  const stage = fallback ?? { ...whaleStage(10), key };
  stageCache.set(key, stage);
  return stage;
}
