/**
 * 「라면 지키기」: 지진파 시뮬레이터 위의 맞히기 판 규칙.
 *
 * 도시마다 컵라면이 있고, 본진과 여진이 잇따라 온다. 지진 하나가 모든 컵에 거리만큼 다른 때에 닿는다.
 * 뚜껑은 김 때문에 잠깐만 버티므로 S파가 닿기 직전에 덮어야 하고, 지나가면 다시 열린다.
 * 도달 시각은 시뮬레이터와 같은 식(진원거리 ÷ 속도)이다. 화면과 봇 테스트가 같은 함수를 쓴다.
 * 시간 단위는 따로 적지 않으면 「화면 초」(실제 지진의 10배속).
 */
import { mulberry32 } from "./daily";
import { KOREA_CITIES, type CityStation, type GeoPoint } from "./korea-map-data";
import { P_WAVE_SPEED_KM_S, S_WAVE_SPEED_KM_S, haversineDistanceKm, hypocentralDistanceKm, predictContinuousMmi } from "./quake-wave";

export const CATCH_STAGE_COUNT = 12;
export const CATCH_LIVES = 3;
/** 지진 1초를 화면에서 몇 배로 돌리는지. */
export const CATCH_SPEED = 10;
export const PERFECT_SEC = 0.2;
export const GREAT_SEC = 0.45;
/** 너무 일찍 덮어 뚜껑이 들리면 이만큼은 다시 못 덮는다. 마구 누르기로는 지킬 수 없게 한다. */
export const VENT_SEC = 0.8;

/**
 * rings  P파와 S파 고리가 모두 보인다.
 * fade   S파 고리가 가다가 사라진다.
 * pOnly  P파 고리만 보인다.
 * listen 고리가 없고 P파가 닿는 순간만 알려 준다.
 */
export type CatchView = "rings" | "fade" | "pOnly" | "listen";

export interface CatchQuake {
  readonly epicenter: GeoPoint;
  readonly depthKm: number;
  readonly magnitude: number;
  readonly startSec: number;
}

export interface CatchEvent {
  readonly quake: number;
  readonly cup: number;
  readonly km: number;
  readonly pSec: number;
  readonly sSec: number;
  readonly mmi: number;
}

export interface CatchRound {
  readonly stage: number;
  readonly view: CatchView;
  readonly quakes: readonly CatchQuake[];
  readonly cups: readonly CityStation[];
  /** S파가 닿는 순서대로. */
  readonly events: readonly CatchEvent[];
  /** 뚜껑이 버티는 시간. */
  readonly holdSec: number;
  readonly endSec: number;
}

export type CatchGrade = "perfect" | "great" | "good" | "spill";

interface StageShape { readonly view: CatchView; readonly cups: number; readonly quakes: number; readonly overlap?: boolean }

/** 세 판씩 한 묶음. 첫 묶음은 배우는 순서라 그대로, 나머지는 할 때마다 섞인다. */
const CHAPTERS: readonly (readonly StageShape[])[] = [
  [{ view: "rings", cups: 1, quakes: 2 }, { view: "rings", cups: 2, quakes: 2 }, { view: "rings", cups: 2, quakes: 3 }],
  [{ view: "fade", cups: 1, quakes: 3 }, { view: "fade", cups: 2, quakes: 3 }, { view: "rings", cups: 2, quakes: 4, overlap: true }],
  [{ view: "pOnly", cups: 1, quakes: 3 }, { view: "pOnly", cups: 2, quakes: 3 }, { view: "rings", cups: 3, quakes: 3, overlap: true }],
  [{ view: "listen", cups: 1, quakes: 3 }, { view: "pOnly", cups: 3, quakes: 3 }, { view: "fade", cups: 3, quakes: 4 }],
];

/** 제주는 지도 맨 아래라 안내 글에 가린다. */
const CUP_CITIES = KOREA_CITIES.filter((city) => city.lat > 34.3);

const hardness = (stage: number): number => Math.min(Math.max(stage, 0), CATCH_STAGE_COUNT - 1) / (CATCH_STAGE_COUNT - 1);

export const catchHoldSec = (stage: number, view: CatchView): number => 1.15 - 0.45 * hardness(stage) + (view === "listen" ? 0.35 : 0);

export function stageShapes(seed: number): StageShape[] {
  return CHAPTERS.flatMap((chapter, c) => {
    const order = [...chapter];
    if (c === 0) return order;
    const rng = mulberry32((seed ^ Math.imul(c + 1, 0x9e3779b1)) >>> 0);
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  });
}

function eventsOf(q: CatchQuake, quake: number, cups: readonly CityStation[]): CatchEvent[] {
  return cups.map((city, cup) => {
    const km = haversineDistanceKm(q.epicenter, city);
    const hypo = hypocentralDistanceKm(km, q.depthKm);
    return {
      quake, cup, km,
      pSec: q.startSec + hypo / P_WAVE_SPEED_KM_S / CATCH_SPEED,
      sSec: q.startSec + hypo / S_WAVE_SPEED_KM_S / CATCH_SPEED,
      mmi: predictContinuousMmi(q.magnitude, km, q.depthKm),
    };
  });
}

/** 같은 seed와 stage면 늘 같은 판이 나온다(도전 링크용). */
export function makeCatchRound(seed: number, stage: number): CatchRound {
  const shape = stageShapes(seed)[stage];
  const rng = mulberry32((seed ^ Math.imul(stage + 11, 0x85ebca6b)) >>> 0);
  const hard = hardness(stage);
  const holdSec = catchHoldSec(stage, shape.view);
  const minKm = 60, maxKm = 150 + 70 * hard + (shape.cups > 2 ? 25 : 0);
  /** 같은 컵이 다시 맞기까지, 그리고 다른 컵이 맞기까지의 최소 간격. */
  const sameGap = holdSec + 0.25, crossGap = 0.62 - 0.2 * hard;

  for (;;) {
    const cups: CityStation[] = [];
    const pool = [...CUP_CITIES];
    while (cups.length < shape.cups && pool.length) {
      const [city] = pool.splice(Math.floor(rng() * pool.length), 1);
      if (cups.every((x) => haversineDistanceKm(x, city) > 105)) cups.push(city);
    }
    if (cups.length < shape.cups) continue;
    // 단추 차례가 지도의 왼쪽부터와 같게 한다.
    cups.sort((a, b) => a.lon - b.lon);

    // 이 컵들에게 알맞은 거리와 간격으로 닿는 진앙만 먼저 추린다. 어려운 자리면 컵부터 다시 놓는다.
    const spots: Omit<CatchQuake, "startSec">[] = [];
    for (let tries = 0; tries < 160 && spots.length < 24 && !(tries > 40 && spots.length < 2); tries += 1) {
      const spot = {
        epicenter: { lat: 34.6 + rng() * 3.4, lon: 126.3 + rng() * 3.3 },
        depthKm: Math.round(5 + rng() * (8 + 14 * hard)),
        magnitude: Math.round((4.8 + rng() * 1.8) * 10) / 10,
      };
      const e = eventsOf({ ...spot, startSec: 0 }, 0, cups);
      if (e.every((a, x) => a.km >= minKm && a.km <= maxKm && e.every((b, y) => x === y || Math.abs(a.sSec - b.sSec) >= crossGap))) spots.push(spot);
    }
    if (spots.length < 6) continue;

    const quakes: CatchQuake[] = [];
    let events: CatchEvent[] = [];
    let startSec = 0;
    for (let tries = 0; tries < 60 && quakes.length < shape.quakes; tries += 1) {
      const q: CatchQuake = { ...spots[Math.floor(rng() * spots.length)], startSec: startSec + (quakes.length ? rng() * 0.4 : 0) };
      const next = eventsOf(q, quakes.length, cups);
      const fits = next.every((e) => events.every((o) => Math.abs(o.sSec - e.sSec) >= (o.cup === e.cup ? sameGap : crossGap)));
      if (!fits || quakes.some((o) => o.epicenter === q.epicenter)) continue;
      quakes.push(q);
      events = [...events, ...next].sort((a, b) => a.sSec - b.sSec);
      // 겹치는 판은 앞 지진이 한창일 때 다음 지진이 난다. 소리만 듣는 판은 헷갈리지 않게 다 지나간 뒤에 난다.
      const lastS = events[events.length - 1].sSec;
      startSec = shape.overlap ? q.startSec + 1.2 : shape.view === "listen" ? lastS + 0.1 : Math.max(q.startSec + 1, lastS - Math.min(1.1, stage * 0.5));
    }
    if (quakes.length < shape.quakes) continue;
    return { stage, view: shape.view, quakes, cups, events, holdSec, endSec: events[events.length - 1].sSec + 0.7 };
  }
}

/** 한 단계가 도는 동안의 뚜껑 상태. */
export interface Shift {
  readonly round: CatchRound;
  /** 덮은 시각. 열려 있으면 null. */
  readonly lids: (number | null)[];
  /** 이 시각 전에는 다시 덮을 수 없다. */
  readonly ventUntil: number[];
  nextS: number;
  readonly rattled: boolean[];
}

export type Happening =
  | { readonly kind: "p"; readonly at: number; readonly cup: number; readonly event: CatchEvent }
  | { readonly kind: "hit"; readonly at: number; readonly cup: number; readonly event: CatchEvent; readonly grade: CatchGrade; readonly leadSec: number }
  | { readonly kind: "soggy"; readonly at: number; readonly cup: number };

export const startShift = (round: CatchRound): Shift => ({
  round, lids: round.cups.map(() => null), ventUntil: round.cups.map(() => -Infinity), nextS: 0, rattled: round.events.map(() => false),
});

export function closeLid(shift: Shift, cup: number, at: number): boolean {
  if (shift.lids[cup] !== null || at < shift.ventUntil[cup]) return false;
  shift.lids[cup] = at;
  return true;
}

export const gradeLead = (leadSec: number): CatchGrade => (leadSec <= PERFECT_SEC ? "perfect" : leadSec <= GREAT_SEC ? "great" : "good");

/** 시각 to까지 일어난 일을 차례대로 돌려준다. */
export function advanceShift(shift: Shift, to: number): Happening[] {
  const out: Happening[] = [];
  const { round, lids } = shift;
  const popUntil = (t: number) => lids.forEach((closed, cup) => {
    if (closed !== null && closed + round.holdSec < t) {
      lids[cup] = null;
      shift.ventUntil[cup] = closed + round.holdSec + VENT_SEC;
      out.push({ kind: "soggy", at: closed + round.holdSec, cup });
    }
  });
  round.events.forEach((event, i) => {
    if (!shift.rattled[i] && event.pSec <= to) {
      shift.rattled[i] = true;
      out.push({ kind: "p", at: event.pSec, cup: event.cup, event });
    }
  });
  while (shift.nextS < round.events.length && round.events[shift.nextS].sSec <= to) {
    const event = round.events[shift.nextS];
    popUntil(event.sSec);
    const closed = lids[event.cup];
    const leadSec = closed === null ? 0 : event.sSec - closed;
    const safe = closed !== null && leadSec > 0;
    out.push({ kind: "hit", at: event.sSec, cup: event.cup, event, grade: safe ? gradeLead(leadSec) : "spill", leadSec });
    if (safe) lids[event.cup] = null;
    shift.nextS += 1;
  }
  popUntil(to);
  return out.sort((a, b) => a.at - b.at);
}

export interface CatchRun {
  readonly stage: number;
  readonly lives: number;
  readonly score: number;
  readonly combo: number;
  readonly bestCombo: number;
  readonly perfects: number;
  /** 이번 단계를 「딱」이나 「좋아요」만으로 지키고 있는지. */
  readonly clean: boolean;
  readonly outcome: "playing" | "won" | "lost";
}

export const startRun = (stage = 0): CatchRun => ({ stage, lives: CATCH_LIVES, score: 0, combo: 0, bestCombo: 0, perfects: 0, clean: true, outcome: "playing" });

/** 연속으로 지키면 최고 3배. */
export const comboMultiplier = (combo: number): number => 1 + Math.min(20, Math.max(0, combo)) * 0.1;

export const gradePoints = (grade: CatchGrade, combo: number): number =>
  Math.round({ perfect: 100, great: 60, good: 30, spill: 0 }[grade] * comboMultiplier(combo));

export function applyHappening(run: CatchRun, h: Happening): { run: CatchRun; points: number } {
  if (h.kind === "p" || run.outcome !== "playing") return { run, points: 0 };
  if (h.kind === "soggy") return { run: { ...run, combo: 0, clean: false }, points: 0 };
  const points = gradePoints(h.grade, run.combo);
  if (h.grade === "spill") {
    // 첫 단계는 익히는 곳이라 쏟아도 라면이 줄지 않는다.
    const lives = run.stage === 0 ? run.lives : run.lives - 1;
    return { points, run: { ...run, lives, combo: 0, clean: false, outcome: lives <= 0 ? "lost" : "playing" } };
  }
  const combo = run.combo + 1;
  return {
    points,
    run: { ...run, score: run.score + points, combo, bestCombo: Math.max(run.bestCombo, combo), perfects: run.perfects + (h.grade === "perfect" ? 1 : 0), clean: run.clean && h.grade !== "good" },
  };
}

/** 단계가 끝났을 때. 깔끔하게 지켰으면 잃은 라면을 하나 돌려받는다. */
export function finishStage(run: CatchRun): CatchRun {
  if (run.outcome !== "playing") return run;
  const lives = run.clean ? Math.min(CATCH_LIVES, run.lives + 1) : run.lives;
  return run.stage + 1 >= CATCH_STAGE_COUNT ? { ...run, lives, outcome: "won" } : { ...run, lives, stage: run.stage + 1, clean: true };
}

export type CatchRank = "S" | "A" | "B" | "C" | "D";

export function catchRank(run: Pick<CatchRun, "score" | "outcome">): CatchRank {
  if (run.outcome === "won" && run.score >= 13000) return "S";
  if (run.score >= 8000) return "A";
  if (run.score >= 4000) return "B";
  if (run.score >= 1200) return "C";
  return "D";
}

/** S파 고리를 얼마나 진하게 그릴지(0~1). sinceSec는 그 지진이 난 뒤 지난 시간. */
export function sRingAlpha(round: CatchRound, quake: number, sinceSec: number): number {
  if (round.view === "rings") return 1;
  if (round.view !== "fade") return 0;
  const first = Math.min(...round.events.filter((e) => e.quake === quake).map((e) => e.sSec)) - round.quakes[quake].startSec;
  return Math.max(0, Math.min(1, 1 - (sinceSec - first * 0.45) / (first * 0.2)));
}

const isRun = (r: unknown): r is CatchRun => {
  const x = r as CatchRun | null;
  return !!x && [x.stage, x.lives, x.score, x.combo, x.bestCombo, x.perfects].every(Number.isInteger)
    && x.stage > 0 && x.stage < CATCH_STAGE_COUNT && x.lives > 0 && x.lives <= CATCH_LIVES && x.outcome === "playing";
};

/** 하던 판 저장 글을 읽는다. 망가졌으면 null. */
export function parseSavedRun(raw: string | null): { seed: number; run: CatchRun } | null {
  try {
    const v = JSON.parse(raw ?? "null") as { seed?: unknown; run?: unknown } | null;
    return v && Number.isInteger(v.seed) && isRun(v.run) ? { seed: v.seed as number, run: { ...v.run, clean: true } } : null;
  } catch {
    return null;
  }
}
