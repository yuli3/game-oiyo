/**
 * Orbit Fleet (초거대 우주전함 함대 · 새 판) — pure deterministic game rules,
 * procedural 12-stage generator, formation/ring-completion tactics, planetary
 * fracture -> satellite belt transition, continuous close-to-star-system camera
 * math, and distance-based LOD fleet clustering.
 *
 * 규칙 한 줄: 함대를 고리의 빈 칸으로 보내 모두 잠그면 행성이 갈라져 위성 띠가 된다.
 * 한 칸에 1턴, 대형이 다르면 1턴 더. 폭풍은 정해진 방향으로 돌고, 잠근 칸 위는 안전하다.
 */

export const STAR_FLEET_STAGE_COUNT = 12;
export const STAR_FLEET_MAX_SHIPS = 3200;
export const STAR_FLEET_CLUSTER_CAP = 64;

export type FormationKind = 'equatorial' | 'polar' | 'cross';
export const FORMATIONS: readonly FormationKind[] = ['equatorial', 'polar', 'cross'] as const;

export type FleetRank = 'S' | 'A' | 'B' | 'C';
export type FleetLodTier = 0 | 1 | 2;
export type FleetLodLabel = 'closeup' | 'formation' | 'cluster';

export type FleetPhase = 'active' | 'belt_formed' | 'failed';
export type FleetFailReason = 'hull_breach' | 'out_of_pulses';

export interface RingSectorSpec {
  readonly index: number;
  readonly angleRad: number;
  /** 이 칸을 잠그려면 함대가 갖춰야 하는 대형. 다르면 떠나기 전에 1턴을 들여 바꾼다. */
  readonly preferredFormation: FormationKind;
  /** 이 턴까지 잠그지 못하면 칸이 터져 내구가 1 준다. null이면 기한이 없다. */
  readonly deadline: number | null;
}

/** 고리를 따라 도는 폭풍. `every`턴마다 `dir` 방향으로 한 칸 움직인다. */
export interface StormSpec {
  readonly start: number;
  readonly dir: 1 | -1;
  readonly every: 1 | 2;
}

export interface StarFleetStageSpec {
  readonly stage: number; // 1..12
  readonly chapter: 0 | 1 | 2;
  readonly seed: number;
  readonly planetRadius: number;
  readonly planetTiltRad: number;
  readonly planetPalette: 0 | 1 | 2 | 3; // oceanic, desert-terracotta, ice-slate, volcanic-amber
  readonly ringRadius: number;
  readonly sectorCount: number;
  /** 처음부터 잠겨 있는 모항 칸. 함대는 여기서 출발한다. */
  readonly startSector: number;
  readonly initialShips: number;
  readonly targetShips: number;
  readonly maxHull: number;
  /** 폭풍을 한 번도 맞지 않고 고리를 닫는 가장 적은 턴 수(전수 탐색으로 구한 값). */
  readonly par: number;
  readonly maxPulses: number;
  readonly storms: readonly StormSpec[];
  readonly sectors: readonly RingSectorSpec[];
}

export type FleetAction =
  | { readonly type: 'deploy'; readonly sector: number; readonly dir: 1 | -1 }
  | { readonly type: 'stabilize' };

export type FleetLastEvent = 'ready' | 'sector_locked' | 'storm_hit' | 'sector_burst' | 'stabilized' | 'ring_complete' | 'failed';

/** 한 번의 비행: 화면이 그대로 따라 움직이고, 출발 전 미리보기로도 쓴다. */
export interface FleetRoute {
  readonly from: number;
  readonly to: number;
  readonly dir: 1 | -1;
  readonly steps: number;
  readonly refit: boolean;
  readonly turns: number;
  /** 지나가다 폭풍을 만나는 칸 번호. */
  readonly hits: readonly number[];
  /** 이 비행이 끝나기 전에 기한이 지나 터지는 칸. */
  readonly bursts: readonly number[];
  /** 간발: 지나온 칸을 바로 다음 턴에 폭풍이 덮거나, 기한 마지막 턴에 도착한 횟수. */
  readonly close: number;
}

export interface StarFleetRun {
  readonly stage: number;
  readonly seed: number;
  readonly pulse: number;
  readonly pulsesLeft: number;
  readonly hull: number;
  readonly maxHull: number;
  readonly position: number;
  readonly formation: FormationKind;
  readonly locked: readonly boolean[];
  readonly burst: readonly boolean[];
  readonly lockedFormation: readonly (FormationKind | null)[];
  readonly ships: number;
  readonly damageTaken: number;
  readonly closeCalls: number;
  /** 다치지도 기다리지도 않고 잇달아 잠근 칸 수와, 그렇게 모은 점수. */
  readonly streak: number;
  readonly bestStreak: number;
  readonly streakScore: number;
  readonly phase: FleetPhase;
  readonly failReason: FleetFailReason | null;
  readonly beltFormed: boolean;
  readonly score: number;
  readonly rank: FleetRank;
  readonly stars: 0 | 1 | 2 | 3;
  readonly lastEvent: FleetLastEvent;
  readonly lastRoute: FleetRoute | null;
  readonly actions: readonly FleetAction[];
}

/** Deterministic PRNG (Mulberry32). */
export function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeSeed(raw: number): number {
  const n = Math.floor(Math.abs(Number.isFinite(raw) ? raw : 1)) % 999999;
  return n === 0 ? 137042 : n;
}

export function freshFleetSeed(now = Date.now(), random = Math.random): number {
  const mixed = ((now & 0xfffff) ^ Math.floor(random() * 0xfffff)) >>> 0;
  return normalizeSeed(mixed + 100001);
}

interface StageCurve {
  readonly sectors: number;
  readonly kinds: 1 | 2 | 3;
  readonly slowStorms: number;
  readonly fastStorms: number;
  readonly deadlines: number;
  readonly slack: number;
  readonly hull: number;
  readonly ships: number;
}

/** 단계마다 요소가 하나씩 늘어난다: 폭풍 → 대형 두 가지 → 빠른 폭풍 → 대형 세 가지와 기한 칸 → 여유 턴 축소. */
const STAGE_CURVE: readonly StageCurve[] = [
  { sectors: 5, kinds: 1, slowStorms: 1, fastStorms: 0, deadlines: 0, slack: 4, hull: 3, ships: 320 },
  { sectors: 6, kinds: 2, slowStorms: 1, fastStorms: 0, deadlines: 0, slack: 4, hull: 3, ships: 480 },
  { sectors: 7, kinds: 2, slowStorms: 1, fastStorms: 1, deadlines: 0, slack: 5, hull: 3, ships: 680 },
  { sectors: 7, kinds: 2, slowStorms: 1, fastStorms: 1, deadlines: 1, slack: 3, hull: 3, ships: 900 },
  { sectors: 8, kinds: 3, slowStorms: 2, fastStorms: 0, deadlines: 1, slack: 3, hull: 2, ships: 1180 },
  { sectors: 8, kinds: 3, slowStorms: 1, fastStorms: 1, deadlines: 1, slack: 3, hull: 2, ships: 1480 },
  { sectors: 9, kinds: 3, slowStorms: 1, fastStorms: 2, deadlines: 1, slack: 3, hull: 2, ships: 1760 },
  { sectors: 9, kinds: 3, slowStorms: 1, fastStorms: 2, deadlines: 2, slack: 3, hull: 2, ships: 2040 },
  { sectors: 10, kinds: 3, slowStorms: 2, fastStorms: 1, deadlines: 2, slack: 3, hull: 2, ships: 2360 },
  { sectors: 10, kinds: 3, slowStorms: 1, fastStorms: 2, deadlines: 2, slack: 3, hull: 2, ships: 2680 },
  { sectors: 11, kinds: 3, slowStorms: 2, fastStorms: 2, deadlines: 2, slack: 2, hull: 2, ships: 2940 },
  { sectors: 12, kinds: 3, slowStorms: 2, fastStorms: 2, deadlines: 3, slack: 2, hull: 2, ships: 3200 },
];

export function clampStage(stage: number): number {
  if (!Number.isFinite(stage)) return 1;
  return Math.max(1, Math.min(STAR_FLEET_STAGE_COUNT, Math.round(stage)));
}

type RuleBoard = Pick<StarFleetStageSpec, 'sectorCount' | 'startSector' | 'storms' | 'sectors'>;

function stormSectorAt(storm: StormSpec, turn: number, n: number): number {
  const moved = storm.start + storm.dir * Math.floor(turn / storm.every);
  return ((moved % n) + n) % n;
}

/** `turn`번째 턴에 폭풍이 덮고 있는 칸들(중복 없음, 오름차순). */
export function hazardsAtPulse(spec: Pick<StarFleetStageSpec, 'sectorCount' | 'storms'>, turn: number): readonly number[] {
  return [...new Set(spec.storms.map((s) => stormSectorAt(s, turn, spec.sectorCount)))].sort((a, b) => a - b);
}

function chapterOf(stage: number): 0 | 1 | 2 {
  return stage <= 4 ? 0 : stage <= 8 ? 1 : 2;
}

interface BestPlan {
  readonly turns: number;
  readonly actions: readonly FleetAction[];
}

/**
 * 폭풍을 맞지 않고 기한도 지키면서 고리를 닫는 가장 빠른 순서를 전수 탐색으로 구한다.
 * 함대는 늘 잠긴(안전한) 칸에서 쉬므로, 같은 상태라면 먼저 도착한 쪽이 항상 낫다.
 */
function findBestPlan(board: RuleBoard): BestPlan | null {
  const n = board.sectorCount;
  const full = (1 << n) - 1;
  const size = (full + 1) * n;
  const time = new Int16Array(size).fill(-1);
  const prev = new Int32Array(size).fill(-1);
  const via = new Int8Array(size); // dir * (기다린 턴 + 1)
  const horizon = 96;
  const storm = new Uint8Array((horizon + 1) * n);
  for (let t = 0; t <= horizon; t += 1) for (const s of hazardsAtPulse(board, t)) storm[t * n + s] = 1;
  const kinds = board.sectors.map((s) => FORMATIONS.indexOf(s.preferredFormation));
  const limits = board.sectors.map((s) => s.deadline ?? 999);

  time[(1 << board.startSector) * n + board.startSector] = 0;
  for (let mask = 1; mask < full; mask += 1) {
    for (let pos = 0; pos < n; pos += 1) {
      const id = mask * n + pos;
      const t0 = time[id]!;
      if (t0 < 0) continue;
      let limit = 999;
      for (let s = 0; s < n; s += 1) if (!(mask & (1 << s))) limit = Math.min(limit, limits[s]!);
      for (let to = 0; to < n; to += 1) {
        if (mask & (1 << to)) continue;
        const refit = kinds[pos] === kinds[to] ? 0 : 1;
        for (const dir of [1, -1] as const) {
          const steps = (((to - pos) * dir) % n + n) % n;
          for (let wait = 0; wait < 9; wait += 1) {
            const depart = t0 + wait + refit;
            const arrive = depart + steps;
            if (arrive > horizon || arrive > limit) break;
            let clear = true;
            for (let k = 1, at = pos; k <= steps; k += 1) {
              at = (at + dir + n) % n;
              if (!(mask & (1 << at)) && storm[(depart + k) * n + at]) { clear = false; break; }
            }
            if (!clear) continue;
            const nid = (mask | (1 << to)) * n + to;
            if (time[nid]! < 0 || arrive < time[nid]!) {
              time[nid] = arrive;
              prev[nid] = id;
              via[nid] = dir * (wait + 1);
            }
            break;
          }
        }
      }
    }
  }
  let bestId = -1;
  for (let pos = 0; pos < n; pos += 1) {
    const id = full * n + pos;
    if (time[id]! >= 0 && (bestId < 0 || time[id]! < time[bestId]!)) bestId = id;
  }
  if (bestId < 0) return null;
  const actions: FleetAction[] = [];
  for (let id = bestId; prev[id]! >= 0; id = prev[id]!) {
    const v = via[id]!;
    actions.push({ type: 'deploy', sector: id % n, dir: v > 0 ? 1 : -1 });
    for (let w = 1; w < Math.abs(v); w += 1) actions.push({ type: 'stabilize' });
  }
  return { turns: time[bestId]!, actions: actions.reverse() };
}

/** 눈앞의 가장 싼 칸만 고르는 사람이 쓰는 턴 수. 판이 너무 뻔한지 재는 데만 쓴다. */
function greedyTurns(board: RuleBoard): number {
  const n = board.sectorCount;
  let mask = 1 << board.startSector;
  let pos = board.startSector;
  let t = 0;
  while (mask !== (1 << n) - 1 && t < 90) {
    let pick: { to: number; cost: number } | null = null;
    for (let to = 0; to < n; to += 1) {
      if (mask & (1 << to)) continue;
      const refit = board.sectors[pos]!.preferredFormation === board.sectors[to]!.preferredFormation ? 0 : 1;
      for (const dir of [1, -1]) {
        const steps = (((to - pos) * dir) % n + n) % n;
        let clear = true;
        for (let k = 1, at = pos; k <= steps; k += 1) {
          at = (at + dir + n) % n;
          if (!(mask & (1 << at)) && hazardsAtPulse(board, t + refit + k).includes(at)) clear = false;
        }
        if (clear && (!pick || steps + refit < pick.cost)) pick = { to, cost: steps + refit };
      }
    }
    if (!pick) { t += 1; continue; }
    t += pick.cost;
    pos = pick.to;
    mask |= 1 << pos;
  }
  return t;
}

/** `(stage, seed)`마다 같은 판을 만든다. 풀 수 있고, 뒤로 갈수록 뻔하지 않은 판만 고른다. */
export function generateStarFleetStage(stageInput: number, seedInput: number): StarFleetStageSpec {
  const stage = clampStage(stageInput);
  const seed = normalizeSeed(seedInput);
  const curve = STAGE_CURVE[stage - 1]!;
  const n = curve.sectors;
  const rng = createSeededRng((seed * 2654435761) ^ (stage * 40503));
  const pick = (k: number) => Math.floor(rng() * k);

  let chosen: { board: RuleBoard; par: number } | null = null;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const kindShift = pick(3);
    const kinds = Array.from({ length: n }, (_, i) => FORMATIONS[(kindShift + (i % curve.kinds)) % 3]!);
    for (let i = n - 1; i > 0; i -= 1) {
      const j = pick(i + 1);
      [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!];
    }
    const startSector = pick(n);
    const storms: StormSpec[] = [];
    for (let i = 0; i < curve.slowStorms + curve.fastStorms; i += 1) {
      storms.push({
        start: (startSector + 2 + pick(n - 3)) % n,
        dir: rng() < 0.5 ? 1 : -1,
        every: i < curve.slowStorms ? 2 : 1,
      });
    }
    const makeSectors = (deadlines: ReadonlyMap<number, number>): RingSectorSpec[] =>
      kinds.map((preferredFormation, index) => ({
        index,
        angleRad: (index / n) * Math.PI * 2,
        preferredFormation,
        deadline: deadlines.get(index) ?? null,
      }));

    let board: RuleBoard = { sectorCount: n, startSector, storms, sectors: makeSectors(new Map()) };
    let plan = findBestPlan(board);
    if (!plan) continue;
    if (curve.deadlines > 0) {
      // 기한은 실제로 풀리는 순서에서 뽑아, 언제나 지킬 수 있으면서 순서를 고민하게 만든다.
      const arrivals: { sector: number; at: number }[] = [];
      let run = startStarFleetRun({ ...board, stage, seed } as StarFleetStageSpec);
      for (const action of plan.actions) {
        run = stepFleet(board, run, action);
        if (action.type === 'deploy') arrivals.push({ sector: action.sector, at: run.pulse });
      }
      const limits = new Map<number, number>();
      const usable = arrivals.slice(1, Math.max(2, Math.ceil(arrivals.length * 0.75)));
      while (limits.size < curve.deadlines && usable.length > 0) {
        const [a] = usable.splice(pick(usable.length), 1);
        limits.set(a!.sector, a!.at + 1);
      }
      board = { ...board, sectors: makeSectors(limits) };
      plan = findBestPlan(board);
      if (!plan) continue;
    }
    const gap = greedyTurns(board) - plan.turns;
    const wanted = stage <= 2 ? 0 : stage <= 6 ? 1 : 2;
    if (!chosen || gap >= wanted) chosen = { board, par: plan.turns };
    if (gap >= wanted) break;
  }
  const { board, par } = chosen!;

  const planetPalette = ((stage - 1 + pick(4)) % 4) as 0 | 1 | 2 | 3;
  const planetRadius = 11 + (stage % 3) * 0.8 + rng() * 0.9;
  return {
    ...board,
    stage,
    chapter: chapterOf(stage),
    seed,
    planetRadius,
    planetTiltRad: 0.06 + rng() * 0.16,
    planetPalette,
    ringRadius: planetRadius * (2.15 + rng() * 0.2),
    initialShips: Math.round(curve.ships * 0.4),
    targetShips: curve.ships,
    maxHull: curve.hull,
    par,
    maxPulses: par + curve.slack,
  };
}

export function startStarFleetRun(spec: StarFleetStageSpec): StarFleetRun {
  const home = spec.sectors[spec.startSector]!;
  return {
    stage: spec.stage,
    seed: spec.seed,
    pulse: 0,
    pulsesLeft: spec.maxPulses ?? 99,
    hull: spec.maxHull ?? 9,
    maxHull: spec.maxHull ?? 9,
    position: spec.startSector,
    formation: home.preferredFormation,
    locked: spec.sectors.map((s) => s.index === spec.startSector),
    burst: Array(spec.sectorCount).fill(false),
    lockedFormation: spec.sectors.map((s) => (s.index === spec.startSector ? s.preferredFormation : null)),
    ships: spec.initialShips ?? 0,
    damageTaken: 0,
    closeCalls: 0,
    streak: 0,
    bestStreak: 0,
    streakScore: 0,
    phase: 'active',
    failReason: null,
    beltFormed: false,
    score: 0,
    rank: 'C',
    stars: 0,
    lastEvent: 'ready',
    lastRoute: null,
    actions: [],
  };
}

export function isFleetAction(v: unknown): v is FleetAction {
  if (!v || typeof v !== 'object') return false;
  const a = v as Record<string, unknown>;
  if (a.type === 'stabilize') return true;
  return a.type === 'deploy' && (a.dir === 1 || a.dir === -1) && Number.isInteger(a.sector) && (a.sector as number) >= 0 && (a.sector as number) < 16;
}

export function lockedSectorCount(run: StarFleetRun): number {
  return run.locked.filter(Boolean).length;
}

export function ringCompletionRatio(run: StarFleetRun): number {
  return run.locked.length === 0 ? 0 : lockedSectorCount(run) / run.locked.length;
}

function burstsBy(board: RuleBoard, run: StarFleetRun, turn: number, arriving: number | null): number[] {
  return board.sectors
    .filter((s) => s.index !== arriving && !run.locked[s.index] && !run.burst[s.index] && s.deadline !== null && turn > s.deadline)
    .map((s) => s.index);
}

/** 출발하기 전에 이 비행이 몇 턴 걸리고 무엇을 만나는지 그대로 계산한다. */
export function previewRoute(board: RuleBoard, run: StarFleetRun, sector: number, dir: 1 | -1): FleetRoute | null {
  const n = board.sectorCount;
  const target = board.sectors[sector];
  if (run.phase !== 'active' || !target || run.locked[sector]) return null;
  const refit = run.formation !== target.preferredFormation;
  const steps = (((sector - run.position) * dir) % n + n) % n;
  const depart = run.pulse + (refit ? 1 : 0);
  const hits: number[] = [];
  let close = 0;
  for (let k = 1, at = run.position; k <= steps; k += 1) {
    at = (at + dir + n) % n;
    if (!run.locked[at] && hazardsAtPulse(board, depart + k).includes(at)) hits.push(at);
    else if (!run.locked[at] && hazardsAtPulse(board, depart + k + 1).includes(at)) close += 1;
  }
  const turns = steps + (refit ? 1 : 0);
  // 가는 칸도 기한을 넘겨 도착하면 터진 뒤에 잠근다.
  const late = target.deadline !== null && !run.burst[sector] && run.pulse + turns > target.deadline;
  if (target.deadline !== null && !run.burst[sector] && run.pulse + turns === target.deadline) close += 1;
  return {
    from: run.position, to: sector, dir, steps, refit, turns, hits, close,
    bursts: [...burstsBy(board, run, run.pulse + turns, sector), ...(late ? [sector] : [])],
  };
}

/** 두 방향 중 피해가 적은 쪽, 같으면 빠른 쪽. */
export function bestRoute(board: RuleBoard, run: StarFleetRun, sector: number): FleetRoute | null {
  const a = previewRoute(board, run, sector, 1);
  const b = previewRoute(board, run, sector, -1);
  if (!a || !b) return null;
  const harm = (r: FleetRoute) => (r.hits.length + r.bursts.length) * 100 + r.turns;
  return harm(b) < harm(a) ? b : a;
}

/** 점수와 등급 없이 판만 한 수 진행한다(생성기와 실제 규칙이 같은 함수를 쓴다). */
function stepFleet(board: RuleBoard, run: StarFleetRun, action: FleetAction): StarFleetRun {
  if (action.type === 'stabilize') {
    const pulse = run.pulse + 1;
    const bursts = burstsBy(board, run, pulse, null);
    const healed = Math.min(run.maxHull, run.hull + 1);
    return {
      ...run,
      pulse,
      pulsesLeft: run.pulsesLeft - 1,
      hull: healed - bursts.length,
      damageTaken: run.damageTaken + bursts.length,
      streak: 0,
      burst: run.burst.map((b, i) => b || bursts.includes(i)),
      lastEvent: bursts.length > 0 ? 'sector_burst' : 'stabilized',
      lastRoute: null,
      actions: [...run.actions, action],
    };
  }
  const route = previewRoute(board, run, action.sector, action.dir);
  if (!route) return run;
  const damage = route.hits.length + route.bursts.length;
  const kind = board.sectors[action.sector]!.preferredFormation;
  const streak = damage === 0 ? run.streak + 1 : 0;
  return {
    ...run,
    streak,
    bestStreak: Math.max(run.bestStreak, streak),
    streakScore: run.streakScore + streakBonus(streak),
    pulse: run.pulse + route.turns,
    pulsesLeft: run.pulsesLeft - route.turns,
    hull: run.hull - damage,
    damageTaken: run.damageTaken + damage,
    // 다친 비행은 간발로 치지 않는다.
    closeCalls: run.closeCalls + (damage === 0 ? route.close : 0),
    position: action.sector,
    formation: kind,
    locked: run.locked.map((l, i) => l || i === action.sector),
    lockedFormation: run.lockedFormation.map((f, i) => (i === action.sector ? kind : f)),
    burst: run.burst.map((b, i) => b || route.bursts.includes(i)),
    lastEvent: route.hits.length > 0 ? 'storm_hit' : route.bursts.length > 0 ? 'sector_burst' : 'sector_locked',
    lastRoute: route,
    actions: [...run.actions, action],
  };
}

/** 간발 한 번의 점수. 한 턴(150점)보다 작아서 일부러 기다려 모으는 쪽이 이득이 되지 않는다. */
export const CLOSE_CALL_SCORE = 120;
/** 연속 배수는 5에서 멈춘다. 가장 큰 보너스도 한 턴 점수보다 작다. */
export const MAX_STREAK = 5;
export const streakBonus = (streak: number): number => 30 * Math.max(0, Math.min(MAX_STREAK, streak) - 1);

/** 별 3개는 피해 없이 최단 턴 +1 안, S는 피해 없이 최단 턴 그대로. */
function gradeRun(spec: StarFleetStageSpec, run: StarFleetRun): { score: number; rank: FleetRank; stars: 0 | 1 | 2 | 3 } {
  const done = lockedSectorCount(run) - 1;
  if (run.phase !== 'belt_formed') return { score: done * 60, rank: 'C', stars: 0 };
  const over = run.pulse - spec.par;
  const clean = run.damageTaken === 0;
  const stars = clean && over <= 1 ? 3 : clean || over <= 1 ? 2 : 1;
  const rank: FleetRank = clean && over <= 0 ? 'S' : stars === 3 ? 'A' : stars === 2 ? 'B' : 'C';
  const score = 500 + spec.stage * 150 + Math.max(0, run.pulsesLeft) * 150 + Math.max(0, run.hull) * 100 + (clean ? 300 : 0) + (rank === 'S' ? 400 : 0) + run.closeCalls * CLOSE_CALL_SCORE + run.streakScore;
  return { score, rank, stars };
}

/** 플레이어와 봇이 함께 쓰는 유일한 진행 함수. 둘 수 없는 수면 같은 객체를 그대로 돌려준다. */
export function applyFleetAction(spec: StarFleetStageSpec, run: StarFleetRun, action: FleetAction): StarFleetRun {
  if (run.phase !== 'active') return run;
  const next = stepFleet(spec, run, action);
  if (next === run) return run;
  const done = lockedSectorCount(next);
  const open = spec.sectorCount - done;
  const breached = next.hull <= 0;
  const complete = !breached && open === 0 && next.pulsesLeft >= 0;
  const stuck = !breached && !complete && next.pulsesLeft < Math.max(1, open);
  const failed = breached || stuck;
  const progress = (done - 1) / (spec.sectorCount - 1);
  const settled: StarFleetRun = {
    ...next,
    hull: Math.max(0, next.hull),
    pulsesLeft: Math.max(0, next.pulsesLeft),
    ships: Math.round(spec.initialShips + (spec.targetShips - spec.initialShips) * progress),
    phase: complete ? 'belt_formed' : failed ? 'failed' : 'active',
    failReason: breached ? 'hull_breach' : stuck ? 'out_of_pulses' : null,
    beltFormed: complete,
    lastEvent: complete ? 'ring_complete' : failed ? 'failed' : next.lastEvent,
  };
  return { ...settled, ...gradeRun(spec, settled) };
}

/** Replays a saved action sequence through the exact rules; returns null if invalid. */
export function replayFleetActions(spec: StarFleetStageSpec, actions: readonly FleetAction[]): StarFleetRun | null {
  let run = startStarFleetRun(spec);
  for (const a of actions) {
    const next = applyFleetAction(spec, run, a);
    if (next === run) return null;
    run = next;
  }
  return run;
}

/* ── 봇: 화면에 보이는 정보(칸 대형, 폭풍 위치·방향, 기한)만 쓴다 ───────── */

/** 가장 짧은 계획을 실제 규칙으로 끝까지 둔다. */
export function solveStarFleetStage(spec: StarFleetStageSpec): { run: StarFleetRun; actions: readonly FleetAction[] } {
  const plan = findBestPlan(spec);
  let run = startStarFleetRun(spec);
  for (const action of plan?.actions ?? []) run = applyFleetAction(spec, run, action);
  return { run, actions: plan?.actions ?? [] };
}

/** 미리보기만 보고 눈앞의 가장 싼 안전한 칸을 고르는 평범한 사람. */
export function playGreedyFleetRun(spec: StarFleetStageSpec): StarFleetRun {
  let run = startStarFleetRun(spec);
  while (run.phase === 'active') {
    let best: FleetRoute | null = null;
    for (let i = 0; i < spec.sectorCount; i += 1) {
      const r = bestRoute(spec, run, i);
      if (r && r.hits.length === 0 && (!best || r.turns < best.turns)) best = r;
    }
    run = applyFleetAction(spec, run, best ? { type: 'deploy', sector: best.to, dir: best.dir } : { type: 'stabilize' });
  }
  return run;
}

/** 아무 칸이나 짧은 쪽으로 누르는 사람. */
export function playRandomFleetRun(spec: StarFleetStageSpec, rng: () => number): StarFleetRun {
  let run = startStarFleetRun(spec);
  while (run.phase === 'active') {
    const open = spec.sectors.filter((s) => !run.locked[s.index]);
    const s = open[Math.floor(rng() * open.length)]!.index;
    const a = previewRoute(spec, run, s, 1)!;
    const b = previewRoute(spec, run, s, -1)!;
    run = applyFleetAction(spec, run, { type: 'deploy', sector: s, dir: a.steps <= b.steps ? 1 : -1 });
  }
  return run;
}

/* ── Continuous Camera (Close-Up Flagship <-> Full Star System) & LOD ───── */

export const CAMERA_MIN_DIST = 14;
export const CAMERA_MAX_DIST = 340;

/**
 * Exponential continuous camera distance from normalized zoom `t` in `[0, 1]`.
 * - `t = 0`: `14` units (flagship hull close-up)
 * - `t = 0.44`: ~`57` units (orbital ring command view)
 * - `t = 1`: `340` units (entire star system + companion orbits)
 */
export function cameraDistanceForZoom(zoom: number): number {
  const t = Math.max(0, Math.min(1, Number.isFinite(zoom) ? zoom : 0.5));
  return CAMERA_MIN_DIST * Math.pow(CAMERA_MAX_DIST / CAMERA_MIN_DIST, t);
}

export function zoomForCameraDistance(distance: number): number {
  const clamped = Math.max(CAMERA_MIN_DIST, Math.min(CAMERA_MAX_DIST, distance));
  return Math.log(clamped / CAMERA_MIN_DIST) / Math.log(CAMERA_MAX_DIST / CAMERA_MIN_DIST);
}

/**
 * Selects LOD tier purely from camera distance and mobile budget:
 * - LOD 0 (`closeup`): close flagship + nearby escort cruisers rendered with detailed multi-part hulls
 * - LOD 1 (`formation`): mid-range instanced low-poly chevron warships
 * - LOD 2 (`cluster`): star-system scale clustered armada groups (<= 64 clusters for 3,200 ships)
 */
export function selectFleetLod(distance: number, isMobile = false): { tier: FleetLodTier; label: FleetLodLabel } {
  const nearCut = isMobile ? 36 : 44;
  const farCut = 150;
  if (distance < nearCut) return { tier: 0, label: 'closeup' };
  if (distance < farCut) return { tier: 1, label: 'formation' };
  return { tier: 2, label: 'cluster' };
}

export interface FleetShipKinematics {
  /** Number of logical ships represented. */
  readonly count: number;
  /** Packed stride-6 float array: [x, y, z, dirX, dirZ, formationId] */
  readonly data: Float32Array;
}

export interface FleetClusterBatch {
  readonly tier: FleetLodTier;
  readonly label: FleetLodLabel;
  readonly logicalShips: number;
  readonly detailCount: number;
  readonly hullCount: number;
  readonly clusterCount: number;
  /** Packed stride-6 floats per rendered cluster: [x, y, z, radius, formationId, countNorm] */
  readonly clusters: Float32Array;
}

/** 화면에서 지금 보여 줄 함대 상태. 비행 중에는 규칙 상태보다 조금 늦게 따라간다. */
export interface FleetPose {
  /** 기함이 떠 있는 고리 위 각도(라디안). */
  readonly angle: number;
  readonly dir: 1 | -1;
  readonly formation: number;
  /** 아직 도착하지 않아 잠기지 않은 것으로 그릴 칸. */
  readonly pending: number | null;
}

export function restingPose(spec: StarFleetStageSpec, run: StarFleetRun): FleetPose {
  return {
    angle: spec.sectors[run.position]!.angleRad,
    dir: run.lastRoute?.dir ?? 1,
    formation: FORMATIONS.indexOf(run.formation),
    pending: null,
  };
}

/** 편대 모양: 원형, 쐐기, 십자. `(앞뒤, 좌우)` 좌표를 돌려준다. */
function formationSlot(kind: number, i: number): [number, number] {
  if (kind === 1) {
    const row = Math.floor((Math.sqrt(8 * i + 1) - 1) / 2);
    const col = i - (row * (row + 1)) / 2;
    return [2.2 - row * 0.62, (col - row / 2) * 0.72];
  }
  if (kind === 2) {
    const arm = i % 4;
    const reach = 0.5 + Math.floor(i / 8) * 0.55;
    const side = (Math.floor(i / 4) % 2 === 0 ? 1 : -1) * 0.24;
    return arm === 0 ? [reach, side] : arm === 1 ? [-reach, side] : arm === 2 ? [side, reach] : [side, -reach];
  }
  const ring = Math.floor(i / 16);
  const a = (i / 16) * Math.PI * 2 + ring * 0.2;
  return [Math.cos(a) * (2.4 - ring * 0.5), Math.sin(a) * (2.4 - ring * 0.5)];
}

/**
 * 잠긴 칸을 채운 전함과 기함을 따라 나는 편대의 위치를 `out`에 쓴다(프레임마다 새 메모리를 만들지 않는다).
 * 0번이 기함이고, 앞쪽 번호가 기함 편대다.
 */
export function computeFleetPositions(
  spec: StarFleetStageSpec,
  run: StarFleetRun,
  timeSec: number,
  out: Float32Array,
  pose: FleetPose = restingPose(spec, run),
): number {
  const count = Math.min(run.ships, Math.floor(out.length / 6));
  const held = spec.sectors.filter((s) => run.locked[s.index] && s.index !== pose.pending);
  const wing = Math.min(count, held.length === 0 ? count : 72);
  const span = (Math.PI * 2) / spec.sectorCount;
  const cosT = Math.cos(spec.planetTiltRad);
  const sinT = Math.sin(spec.planetTiltRad);

  for (let i = 0; i < count; i += 1) {
    let angle: number;
    let radius: number;
    let height: number;
    let kind: number;
    let dir = 1;
    if (i < wing) {
      kind = pose.formation;
      dir = pose.dir;
      const [ahead, side] = i === 0 ? [0, 0] : formationSlot(kind, i - 1);
      radius = spec.ringRadius + side;
      angle = pose.angle + (ahead * dir) / spec.ringRadius;
      height = 1.5 + Math.sin(timeSec * 1.3 + i * 0.4) * 0.1;
    } else {
      const slot = held[i % held.length]!;
      kind = FORMATIONS.indexOf(run.lockedFormation[slot.index] ?? slot.preferredFormation);
      const n = i - wing;
      const along = ((n * 0.618034 + timeSec * 0.02) % 1) - 0.5;
      const lane = (n % 7) - 3;
      angle = slot.angleRad + along * span * 0.86;
      radius = spec.ringRadius + lane * 0.42;
      height = ((n % 5) - 2) * 0.24;
    }
    const cx = Math.cos(angle) * radius;
    const cz = Math.sin(angle) * radius;
    const base = i * 6;
    out[base] = cx;
    out[base + 1] = height * cosT - cz * sinT;
    out[base + 2] = height * sinT + cz * cosT;
    out[base + 3] = -Math.sin(angle) * dir;
    out[base + 4] = Math.cos(angle) * cosT * dir;
    out[base + 5] = kind;
  }
  return count;
}

/**
 * Aggregates far-range ships into <= STAR_FLEET_CLUSTER_CAP orbital armada clusters
 * at LOD 2, or assigns close flagship detail vs mid-range instanced hulls at LOD 0/1.
 * Writes cluster records into `clusterOut` (length >= STAR_FLEET_CLUSTER_CAP * 6).
 */
export function buildFleetLodBatch(
  shipData: Float32Array,
  shipCount: number,
  cameraDistance: number,
  isMobile: boolean,
  clusterOut: Float32Array,
): FleetClusterBatch {
  const { tier, label } = selectFleetLod(cameraDistance, isMobile);
  if (shipCount <= 0) {
    return { tier, label, logicalShips: 0, detailCount: 0, hullCount: 0, clusterCount: 0, clusters: clusterOut };
  }

  if (tier === 0) {
    // Close-up: render lead flagship + escort wing with high-detail multi-part meshes,
    // remaining ships with instanced low-poly hulls.
    const detailCount = Math.min(shipCount, isMobile ? 16 : 24);
    const hullCount = Math.max(0, shipCount - detailCount);
    return { tier, label, logicalShips: shipCount, detailCount, hullCount, clusterCount: 0, clusters: clusterOut };
  }

  if (tier === 1) {
    // Mid-range orbital command: 기함만 자세히, 나머지는 한 번에 그린다.
    return { tier, label, logicalShips: shipCount, detailCount: 1, hullCount: shipCount - 1, clusterCount: 0, clusters: clusterOut };
  }

  // Far star-system scale (LOD 2): cluster thousands of ships into <= 64 orbital wing nodes.
  const bucketCount = Math.min(STAR_FLEET_CLUSTER_CAP, Math.max(12, Math.ceil(shipCount / (isMobile ? 64 : 48))));
  const accumX = new Float64Array(bucketCount);
  const accumY = new Float64Array(bucketCount);
  const accumZ = new Float64Array(bucketCount);
  const accumForm = new Float64Array(bucketCount);
  const counts = new Uint32Array(bucketCount);

  for (let i = 0; i < shipCount; i += 1) {
    const base = i * 6;
    const x = shipData[base]!;
    const y = shipData[base + 1]!;
    const z = shipData[base + 2]!;
    const ang = Math.atan2(z, x); // -PI..PI
    const norm = (ang + Math.PI) / (Math.PI * 2);
    const b = Math.min(bucketCount - 1, Math.max(0, Math.floor(norm * bucketCount)));
    accumX[b] += x;
    accumY[b] += y;
    accumZ[b] += z;
    accumForm[b] += shipData[base + 5]!;
    counts[b] += 1;
  }

  let outIdx = 0;
  for (let b = 0; b < bucketCount; b += 1) {
    const n = counts[b]!;
    if (n === 0) continue;
    const o = outIdx * 6;
    clusterOut[o] = accumX[b]! / n;
    clusterOut[o + 1] = accumY[b]! / n;
    clusterOut[o + 2] = accumZ[b]! / n;
    clusterOut[o + 3] = 1.6 + Math.sqrt(n) * 0.38;
    clusterOut[o + 4] = Math.round(accumForm[b]! / n);
    clusterOut[o + 5] = Math.min(1, n / 64);
    outIdx += 1;
  }

  return {
    tier,
    label,
    logicalShips: shipCount,
    detailCount: 0,
    hullCount: 0,
    clusterCount: outIdx,
    clusters: clusterOut,
  };
}

/**
 * Generates deterministic planetary debris shards that break away from the
 * planet crust on ring closure and reorganize into an orbiting satellite belt.
 */
export interface DebrisShardSeed {
  readonly theta: number;
  readonly phi: number;
  readonly targetRadius: number;
  readonly targetInclination: number;
  readonly orbitSpeed: number;
  readonly size: number;
  readonly hotCore: boolean;
}

export function generateDebrisField(spec: StarFleetStageSpec, count: number): DebrisShardSeed[] {
  const rng = createSeededRng((spec.seed ^ 0x51a7f1e7) + spec.stage * 997);
  const shards: DebrisShardSeed[] = [];
  for (let i = 0; i < count; i += 1) {
    const u = rng();
    const v = rng();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const band = i % 3;
    const bandBase = spec.planetRadius * (1.35 + band * 0.36);
    shards.push({
      theta,
      phi,
      targetRadius: bandBase + rng() * spec.planetRadius * 0.28,
      targetInclination: (rng() - 0.5) * 0.16,
      orbitSpeed: (0.14 + rng() * 0.18) / (1 + band * 0.25),
      size: 0.28 + Math.pow(rng(), 3) * 1.45,
      hotCore: i % 5 === 0,
    });
  }
  return shards;
}

/** Computes a debris shard's 3D world position at fracture progress `f` in `[0, 1]`. */
export function evaluateDebrisPosition(
  spec: StarFleetStageSpec,
  shard: DebrisShardSeed,
  fractureProgress: number,
  timeSec: number,
): [number, number, number] {
  const f = Math.max(0, Math.min(1, fractureProgress));
  // Smooth ease-out-cubic transition from planet crust shell into flattened satellite belt.
  const ease = 1 - Math.pow(1 - f, 3);
  const r0 = spec.planetRadius * 0.96;
  const sx = r0 * Math.sin(shard.phi) * Math.cos(shard.theta);
  const sy = r0 * Math.cos(shard.phi);
  const sz = r0 * Math.sin(shard.phi) * Math.sin(shard.theta);

  const beltAngle = shard.theta + timeSec * shard.orbitSpeed * (0.25 + 0.75 * ease) + ease * 1.2;
  const bx = Math.cos(beltAngle) * shard.targetRadius;
  const bz = Math.sin(beltAngle) * shard.targetRadius;
  const by = Math.sin(beltAngle * 2 + shard.phi) * shard.targetRadius * shard.targetInclination;

  // Apply planet orbital tilt to the reorganized satellite belt.
  const cosT = Math.cos(spec.planetTiltRad);
  const sinT = Math.sin(spec.planetTiltRad);
  const ty = by * cosT - bz * sinT;
  const tz = by * sinT + bz * cosT;

  return [
    sx + (bx - sx) * ease,
    sy + (ty - sy) * ease,
    sz + (tz - sz) * ease,
  ];
}
