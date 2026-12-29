/**
 * 「라면 지키기」: 지진파 시뮬레이터 위의 맞히기 판 규칙.
 *
 * 도시마다 컵라면이 하나씩 놓여 있고, S파가 닿기 직전에 뚜껑을 덮어야 한다.
 * 도달 시각은 시뮬레이터와 같은 식(진원거리 ÷ 3.5 km/s)이라 놀다 보면 P파와 S파의 차이를 익힌다.
 * 화면과 봇 테스트가 같은 함수를 쓴다. 시간 단위는 따로 적지 않으면 「화면 초」(실제 지진의 5배속).
 */
import { mulberry32 } from "./daily";
import { KOREA_CITIES, type CityStation, type GeoPoint } from "./korea-map-data";
import {
  P_WAVE_SPEED_KM_S,
  S_WAVE_SPEED_KM_S,
  haversineDistanceKm,
  hypocentralDistanceKm,
  predictContinuousMmi,
} from "./quake-wave";

export const CATCH_STAGE_COUNT = 12;
export const CATCH_LIVES = 3;
/** 지진 1초를 화면에서 몇 배로 돌리는지. */
export const CATCH_SPEED = 5;
export const PERFECT_SEC = 0.2;
export const GREAT_SEC = 0.5;

/**
 * rings  P파와 S파 고리가 모두 보인다.
 * fade   S파 고리가 중간에 사라진다.
 * pOnly  P파 고리만 보인다.
 * listen 고리가 없고 P파가 닿는 순간만 알려 준다.
 */
export type CatchView = "rings" | "fade" | "pOnly" | "listen";

export interface CatchQuake {
  readonly epicenter: GeoPoint;
  readonly depthKm: number;
  readonly magnitude: number;
}

export interface CatchCup {
  readonly city: CityStation;
  readonly distanceKm: number;
  readonly pSec: number;
  readonly sSec: number;
  readonly mmi: number;
}

export interface CatchRound {
  readonly stage: number;
  readonly view: CatchView;
  readonly quakes: readonly CatchQuake[];
  /** S파가 닿는 순서대로. */
  readonly cups: readonly CatchCup[];
  /** 닿기 몇 초 전부터 덮어도 되는지. */
  readonly windowSec: number;
  /** fade 판에서 S파 고리가 사라지는 시각. 그 밖에는 null. */
  readonly fadeAtSec: number | null;
}

export type CatchGrade = "perfect" | "great" | "good" | "early" | "spill";

interface StageShape {
  readonly view: CatchView;
  readonly cups: number;
  readonly twin?: boolean;
}

/** 세 판씩 한 묶음. 묶음 안의 순서는 할 때마다 섞인다. */
const CHAPTERS: readonly (readonly StageShape[])[] = [
  [{ view: "rings", cups: 1 }, { view: "rings", cups: 1 }, { view: "rings", cups: 2 }],
  [{ view: "fade", cups: 1 }, { view: "fade", cups: 2 }, { view: "rings", cups: 1, twin: true }],
  [{ view: "pOnly", cups: 1 }, { view: "pOnly", cups: 2 }, { view: "fade", cups: 2, twin: true }],
  [{ view: "listen", cups: 1 }, { view: "pOnly", cups: 3 }, { view: "listen", cups: 2 }],
];

/** 서로 가까운 도시가 겹쳐 보이지 않게 두는 최소 간격. */
const MIN_CITY_GAP_KM = 45;

export function catchWindowSec(stage: number, view: CatchView): number {
  const base = 1.4 - (Math.min(Math.max(stage, 0), CATCH_STAGE_COUNT - 1) / (CATCH_STAGE_COUNT - 1)) * 0.65;
  return view === "listen" ? base + 0.35 : base;
}

export function stageShapes(seed: number): StageShape[] {
  return CHAPTERS.flatMap((chapter, c) => {
    const rng = mulberry32((seed ^ Math.imul(c + 1, 0x9e3779b1)) >>> 0);
    const order = [...chapter];
    // 첫 묶음은 배우는 순서라 섞지 않는다.
    if (c === 0) return order;
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  });
}

function arrival(quakes: readonly CatchQuake[], city: CityStation): CatchCup {
  let best: CatchCup | null = null;
  for (const q of quakes) {
    const distanceKm = haversineDistanceKm(q.epicenter, city);
    const hypo = hypocentralDistanceKm(distanceKm, q.depthKm);
    const cup: CatchCup = {
      city,
      distanceKm,
      pSec: hypo / P_WAVE_SPEED_KM_S / CATCH_SPEED,
      sSec: hypo / S_WAVE_SPEED_KM_S / CATCH_SPEED,
      mmi: predictContinuousMmi(q.magnitude, distanceKm, q.depthKm),
    };
    if (!best || cup.sSec < best.sSec) best = cup;
  }
  return best as CatchCup;
}

/** 같은 seed·stage·attempt면 늘 같은 판이 나온다(도전 링크용). */
export function makeCatchRound(seed: number, stage: number, attempt = 0): CatchRound {
  const shape = stageShapes(seed)[stage];
  const rng = mulberry32((seed ^ Math.imul(stage + 11, 0x85ebca6b) ^ Math.imul(attempt + 1, 0xc2b2ae35)) >>> 0);
  const hard = stage / (CATCH_STAGE_COUNT - 1);
  // 먼 도시일수록 오래 재야 하므로 뒤로 갈수록 바깥쪽을 연다.
  const minKm = 65;
  const maxKm = 125 + 85 * hard;
  const minGapSec = 1.1 - 0.35 * hard;

  let fallback: CatchRound | null = null;
  for (let tries = 0; tries < 600; tries += 1) {
    const quake = (): CatchQuake => ({
      epicenter: { lat: 34.7 + rng() * 3.1, lon: 126.5 + rng() * 3.1 },
      depthKm: Math.round(5 + rng() * (8 + 17 * hard)),
      magnitude: Math.round((4.8 + rng() * 1.8) * 10) / 10,
    });
    const quakes = shape.twin ? [quake(), quake()] : [quake()];
    if (shape.twin && haversineDistanceKm(quakes[0].epicenter, quakes[1].epicenter) < 130) continue;
    const pool = KOREA_CITIES.map((city) => arrival(quakes, city)).filter((c) => c.distanceKm >= minKm && c.distanceKm <= maxKm);
    const picked: CatchCup[] = [];
    while (picked.length < shape.cups && pool.length) {
      const [next] = pool.splice(Math.floor(rng() * pool.length), 1);
      const clash = picked.some(
        (p) => Math.abs(p.sSec - next.sSec) < minGapSec || haversineDistanceKm(p.city, next.city) < MIN_CITY_GAP_KM,
      );
      if (!clash) picked.push(next);
    }
    if (!picked.length) continue;
    picked.sort((a, b) => a.sSec - b.sSec);
    const round: CatchRound = {
      stage,
      view: shape.view,
      quakes,
      cups: picked,
      windowSec: catchWindowSec(stage, shape.view),
      fadeAtSec: shape.view === "fade" ? picked[0].sSec * (0.62 - 0.17 * hard) : null,
    };
    if (picked.length === shape.cups) return round;
    fallback = fallback ?? round;
  }
  return fallback as CatchRound;
}

/** leadSec = S파 도달까지 남은 시간. 0 이하면 이미 늦었다. */
export function gradeTap(leadSec: number, windowSec: number): CatchGrade {
  if (leadSec <= 0) return "spill";
  if (leadSec <= PERFECT_SEC) return "perfect";
  if (leadSec <= GREAT_SEC) return "great";
  return leadSec <= windowSec ? "good" : "early";
}

export const isSafe = (g: CatchGrade): boolean => g !== "early" && g !== "spill";

/** 연속으로 잘 맞히면 최고 2배. */
export const comboMultiplier = (combo: number): number => 1 + 0.1 * Math.min(10, Math.max(0, combo));

export function cupPoints(leadSec: number, windowSec: number, combo: number): number {
  const g = gradeTap(leadSec, windowSec);
  if (!isSafe(g)) return 0;
  const base = g === "perfect" ? 1000 : 250 + 650 * (1 - leadSec / windowSec);
  return Math.round(base * comboMultiplier(combo));
}

/** 「딱 맞음」과 「좋아요」만 연속으로 친다. */
export const nextCombo = (combo: number, g: CatchGrade): number => (g === "perfect" || g === "great" ? combo + 1 : 0);

export interface CatchRun {
  readonly stage: number;
  readonly attempt: number;
  readonly lives: number;
  readonly score: number;
  readonly combo: number;
  readonly bestCombo: number;
  readonly perfects: number;
  readonly outcome: "playing" | "won" | "lost";
}

export const startRun = (stage = 0): CatchRun => ({
  stage, attempt: 0, lives: CATCH_LIVES, score: 0, combo: 0, bestCombo: 0, perfects: 0, outcome: "playing",
});

export function applyCup(run: CatchRun, leadSec: number, windowSec: number): { run: CatchRun; grade: CatchGrade; points: number } {
  const grade = gradeTap(leadSec, windowSec);
  const points = cupPoints(leadSec, windowSec, run.combo);
  const combo = nextCombo(run.combo, grade);
  return {
    grade,
    points,
    run: { ...run, score: run.score + points, combo, bestCombo: Math.max(run.bestCombo, combo), perfects: run.perfects + (grade === "perfect" ? 1 : 0) },
  };
}

/** 한 판이 끝났을 때. 하나라도 놓치면 목숨을 하나 잃고 같은 단계를 새 지진으로 다시 한다. */
export function finishRound(run: CatchRun, grades: readonly CatchGrade[]): CatchRun {
  if (grades.every(isSafe)) {
    const last = run.stage + 1 >= CATCH_STAGE_COUNT;
    return last ? { ...run, outcome: "won" } : { ...run, stage: run.stage + 1, attempt: 0 };
  }
  const lives = run.lives - 1;
  return lives <= 0 ? { ...run, lives: 0, outcome: "lost" } : { ...run, lives, attempt: run.attempt + 1 };
}

export type CatchRank = "S" | "A" | "B" | "C" | "D";

/** 컵 수가 seed마다 거의 같아 점수 자체로 등급을 매긴다. */
export function catchRank(run: Pick<CatchRun, "score" | "outcome">): CatchRank {
  if (run.outcome === "won" && run.score >= 24000) return "S";
  if (run.score >= 16000) return "A";
  if (run.score >= 10000) return "B";
  if (run.score >= 4000) return "C";
  return "D";
}

/** 고리가 보이는지: 화면과 테스트가 함께 쓴다. */
export function visibleWaves(round: CatchRound, tSec: number): { p: boolean; s: boolean } {
  return {
    p: round.view !== "listen",
    s: round.view === "rings" || (round.view === "fade" && round.fadeAtSec !== null && tSec < round.fadeAtSec),
  };
}
