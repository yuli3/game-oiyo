import {
  CITY_SAVE_KEY,
  parseCitySave,
  serializeCity,
  type CityState,
} from "./isometric-city";
import { CITY_GOAL_COUNT, CITY_GOAL_SLUG } from "./isometric-city-goals";
import {
  CITY_MAX_SEED,
  CITY_STAGE_COUNT,
  buildStageSetup,
  stageDayLimitMinutes,
  type CityStageRun,
  type StageRank,
} from "./isometric-city-stages";
import { planFuss } from "./isometric-city-fuss";
import { loadClearedStages, stageKey } from "./stage-progress";

/**
 * Isometric City v2 persistence with strict v1 backwards compatibility.
 *
 * - Legacy sandbox city key (`oiyo:isometric-city:v1`) is preserved untouched in both key name and JSON schema.
 * - Legacy goal progress key (`oiyo:stages:isometric-city`) is still read and credited so existing players
 *   never lose progress when opening the new v2 release.
 * - New v2 campaign progress (stars, best score, rank, mute, onboarding completion, last seed) lives in its
 *   own validated key (`oiyo:isometric-city:campaign:v2`).
 */

export const CITY_CAMPAIGN_SAVE_KEY = "oiyo:isometric-city:campaign:v2";
/** 하던 판. 새로고침하거나 창을 닫아도 짓던 도시에서 이어 한다. */
export const CITY_RUN_SAVE_KEY = "oiyo:isometric-city:run:v1";
/** 다른 단계를 보러 갈 때 짓던 도시를 단계마다 따로 맡겨 두는 자리. */
export const shelvedRunKey = (stage: number): string => `${CITY_RUN_SAVE_KEY}:stage-${stage}`;
const VALID_RANKS: readonly StageRank[] = ["S", "A", "B", "C", "F"];
const MAX_SCORE = 500_000;

export interface CityCampaignSave {
  readonly v: 2;
  /** Stars per stage (index 0 = Stage 1, 0..3). */
  readonly stars: number[];
  /** Best score per stage. */
  readonly bestScore: number[];
  /** Best rank per stage ("F" = not yet cleared). */
  readonly bestRank: StageRank[];
  /** Last played stage number (1..CITY_STAGE_COUNT). */
  readonly lastStage: number;
  /** Last played seed for quick resume/challenge. */
  readonly lastSeed: number | null;
  /** Whether the player finished the first-1-minute mobile onboarding checklist. */
  readonly onboardingDone: boolean;
  /** Preferred mute setting. */
  readonly muted: boolean;
  /** Preferred mode: "campaign" or legacy "sandbox". */
  readonly mode: "campaign" | "sandbox";
}

export interface LegacyCitySnapshot {
  readonly sandboxCity: CityState | null;
  readonly legacyClearedGoals: number[];
}

export function emptyCampaignSave(): CityCampaignSave {
  return {
    v: 2,
    stars: Array(CITY_STAGE_COUNT).fill(0),
    bestScore: Array(CITY_STAGE_COUNT).fill(0),
    bestRank: Array(CITY_STAGE_COUNT).fill("F"),
    lastStage: 1,
    lastSeed: null,
    onboardingDone: false,
    muted: false,
    mode: "campaign",
  };
}

function intInRange(value: unknown, min: number, max: number): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max
    ? value
    : null;
}

const RANK_ORDER: Record<StageRank, number> = { F: 0, C: 1, B: 2, A: 3, S: 4 };

export function parseCampaignSave(raw: unknown): CityCampaignSave {
  const base = emptyCampaignSave();
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Record<string, unknown>;
  if (obj.v !== 2) return base;

  const stars = [...base.stars];
  const bestScore = [...base.bestScore];
  const bestRank = [...base.bestRank];

  for (let i = 0; i < CITY_STAGE_COUNT; i += 1) {
    stars[i] = Array.isArray(obj.stars) ? intInRange(obj.stars[i], 0, 3) ?? 0 : 0;
    bestScore[i] = Array.isArray(obj.bestScore) ? intInRange(obj.bestScore[i], 0, MAX_SCORE) ?? 0 : 0;
    const rankCandidate = Array.isArray(obj.bestRank) ? obj.bestRank[i] : "F";
    bestRank[i] =
      typeof rankCandidate === "string" && (VALID_RANKS as readonly string[]).includes(rankCandidate)
        ? (rankCandidate as StageRank)
        : "F";
  }

  return {
    v: 2,
    stars,
    bestScore,
    bestRank,
    lastStage: intInRange(obj.lastStage, 1, CITY_STAGE_COUNT) ?? 1,
    lastSeed: intInRange(obj.lastSeed, 1, CITY_MAX_SEED),
    onboardingDone: obj.onboardingDone === true,
    muted: obj.muted === true,
    mode: obj.mode === "sandbox" ? "sandbox" : "campaign",
  };
}

export function unlockedStageNumber(save: CityCampaignSave): number {
  let n = 1;
  while (n < CITY_STAGE_COUNT && (save.stars[n - 1] ?? 0) > 0) {
    n += 1;
  }
  return n;
}

export function totalCampaignStars(save: CityCampaignSave): number {
  return save.stars.reduce((acc, v) => acc + v, 0);
}

export function recordStageClear(
  save: CityCampaignSave,
  stageNumber: number,
  stars: 1 | 2 | 3,
  score: number,
  rank: Exclude<StageRank, "F">,
): CityCampaignSave {
  const idx = stageNumber - 1;
  if (idx < 0 || idx >= CITY_STAGE_COUNT) return save;
  const nextStars = [...save.stars];
  const nextBestScore = [...save.bestScore];
  const nextBestRank = [...save.bestRank];
  nextStars[idx] = Math.max(nextStars[idx] ?? 0, stars);
  nextBestScore[idx] = Math.max(nextBestScore[idx] ?? 0, Math.min(MAX_SCORE, Math.max(0, Math.round(score))));
  const prevRank = nextBestRank[idx] ?? "F";
  nextBestRank[idx] = RANK_ORDER[rank] > RANK_ORDER[prevRank] ? rank : prevRank;

  return {
    ...save,
    stars: nextStars,
    bestScore: nextBestScore,
    bestRank: nextBestRank,
    lastStage: Math.min(CITY_STAGE_COUNT, Math.max(save.lastStage, stageNumber)),
    onboardingDone: true,
  };
}

/**
 * Reads legacy v1 saves (`oiyo:isometric-city:v1` & `oiyo:stages:isometric-city`) without mutating them.
 */
export function readLegacyCitySnapshot(
  storage: Pick<Storage, "getItem"> | null = safeStorage(),
): LegacyCitySnapshot {
  if (!storage) return { sandboxCity: null, legacyClearedGoals: [] };
  let sandboxCity: CityState | null = null;
  let legacyClearedGoals: number[] = [];
  try {
    sandboxCity = parseCitySave(storage.getItem(CITY_SAVE_KEY));
  } catch {
    sandboxCity = null;
  }
  try {
    const rawGoals = storage.getItem(stageKey(CITY_GOAL_SLUG));
    if (rawGoals) {
      const parsed: unknown = JSON.parse(rawGoals);
      if (Array.isArray(parsed)) {
        legacyClearedGoals = parsed
          .filter((n): n is number => Number.isInteger(n) && n >= 0 && n < CITY_GOAL_COUNT)
          .sort((a, b) => a - b);
      }
    }
  } catch {
    legacyClearedGoals = [];
  }
  return { sandboxCity, legacyClearedGoals };
}

/**
 * Loads v2 campaign save, automatically migrating/crediting players who already had
 * a v1 city save or cleared legacy goals (so returning players don't get stuck in onboarding
 * and keep their legacy sandbox city accessible).
 */
export function loadCampaignSave(
  storage: Pick<Storage, "getItem"> | null = safeStorage(),
): { campaign: CityCampaignSave; legacy: LegacyCitySnapshot } {
  const legacy = readLegacyCitySnapshot(storage);
  let campaign = emptyCampaignSave();
  let hadV2 = false;
  try {
    const raw = storage?.getItem(CITY_CAMPAIGN_SAVE_KEY);
    if (raw) {
      campaign = parseCampaignSave(JSON.parse(raw));
      hadV2 = true;
    }
  } catch {
    campaign = emptyCampaignSave();
  }

  // First-time upgrade from v1: preserve onboarding skip if player already built a legacy city,
  // and grant 1 star per 3 cleared legacy goals (up to Stage 6) so veterans feel recognized.
  if (!hadV2 && (legacy.sandboxCity !== null || legacy.legacyClearedGoals.length > 0)) {
    const creditedStages = Math.min(6, Math.floor(legacy.legacyClearedGoals.length / 3));
    const stars = [...campaign.stars];
    const bestRank = [...campaign.bestRank];
    for (let i = 0; i < creditedStages; i += 1) {
      stars[i] = Math.max(stars[i]!, 1);
      if (bestRank[i] === "F") bestRank[i] = "B";
    }
    campaign = {
      ...campaign,
      stars,
      bestRank,
      onboardingDone: legacy.sandboxCity !== null && legacy.sandboxCity.revision >= 2,
      // 전에 도시를 짓던 사람은 처음 열었을 때 자기 도시부터 본다.
      mode: legacy.sandboxCity !== null ? "sandbox" : "campaign",
    };
  }

  return { campaign, legacy };
}

export function storeCampaignSave(
  save: CityCampaignSave,
  storage: Pick<Storage, "setItem"> | null = safeStorage(),
): void {
  try {
    storage?.setItem(CITY_CAMPAIGN_SAVE_KEY, JSON.stringify(save));
  } catch {
    // Private browsing or quota full.
  }
}

export function storeStageRun(
  run: CityStageRun,
  storage: Pick<Storage, "setItem"> | null = safeStorage(),
  key: string = CITY_RUN_SAVE_KEY,
): void {
  try {
    storage?.setItem(
      key,
      JSON.stringify({
        v: 1,
        stage: run.spec.stage,
        seed: run.spec.seed,
        elapsed: run.elapsedMinutes,
        actions: run.actions,
        built: run.builtCount,
        upgraded: run.upgradedCount,
        fuss: run.fuss.state,
        fussBase: run.fuss.base,
        combo: run.combo,
        city: serializeCity(run.city),
      }),
    );
  } catch {
    // Private browsing or quota full.
  }
}

export function clearStageRun(
  storage: Pick<Storage, "removeItem"> | null = safeStorage(),
  key: string = CITY_RUN_SAVE_KEY,
): void {
  try {
    storage?.removeItem(key);
  } catch {
    // Private browsing.
  }
}

/** 하던 도시를 그 단계 자리에 맡긴다. 링크로 잠깐 해 본 판이 먼저 맡겨 둔 내 도시를 밀어내지 않는다. */
export function shelveStageRun(
  run: CityStageRun,
  storage: Pick<Storage, "getItem" | "setItem"> | null = safeStorage(),
): void {
  const key = shelvedRunKey(run.spec.stage);
  const kept = loadStageRun(storage, key);
  if (kept && kept.spec.seed !== run.spec.seed) return;
  storeStageRun(run, storage, key);
}

/** 끝냈거나 새로 시작한 도시와 같은 판이 맡겨져 있으면 치운다. 다른 도시는 그대로 둔다. */
export function dropShelvedRun(
  run: CityStageRun,
  storage: Pick<Storage, "getItem" | "removeItem"> | null = safeStorage(),
): void {
  const key = shelvedRunKey(run.spec.stage);
  if (loadStageRun(storage, key)?.spec.seed === run.spec.seed) clearStageRun(storage, key);
}

export function loadStageRun(
  storage: Pick<Storage, "getItem"> | null = safeStorage(),
  key: string = CITY_RUN_SAVE_KEY,
): CityStageRun | null {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return null;
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (!obj || typeof obj !== "object" || obj.v !== 1) return null;
    const stage = intInRange(obj.stage, 1, CITY_STAGE_COUNT);
    const seed = intInRange(obj.seed, 1, CITY_MAX_SEED);
    const actions = intInRange(obj.actions, 0, 100_000);
    const built = intInRange(obj.built, 0, 100_000);
    const upgraded = intInRange(obj.upgraded, 0, 100_000);
    const city = typeof obj.city === "string" ? parseCitySave(obj.city) : null;
    if (stage === null || seed === null || actions === null || built === null || upgraded === null || !city) return null;
    const { spec, city: starter } = buildStageSetup(stage, seed);
    // 손님이 생기기 전에 저장한 판은 처음부터 기다리는 것으로 본다.
    const plan = planFuss(stage, seed, starter);
    const fussState = obj.fuss === "active" || obj.fuss === "done" ? obj.fuss : "waiting";
    const elapsed = obj.elapsed;
    if (typeof elapsed !== "number" || !(elapsed >= 0) || elapsed >= stageDayLimitMinutes(spec)) return null;
    return {
      spec,
      city,
      phase: "playing",
      elapsedMinutes: elapsed,
      actions,
      builtCount: built,
      upgradedCount: upgraded,
      fuss: { ...plan, state: fussState, base: intInRange(obj.fussBase, 0, 400) ?? 0 },
      combo: intInRange(obj.combo, 0, 400) ?? 0,
      score: 0,
      stars: 0,
      rank: "F",
      failReason: null,
    };
  } catch {
    return null;
  }
}

export function loadLegacySandboxCity(
  storage: Pick<Storage, "getItem"> | null = safeStorage(),
): CityState | null {
  try {
    return parseCitySave(storage?.getItem(CITY_SAVE_KEY) ?? null);
  } catch {
    return null;
  }
}

export function storeLegacySandboxCity(
  city: CityState,
  storage: Pick<Storage, "setItem"> | null = safeStorage(),
): void {
  try {
    storage?.setItem(CITY_SAVE_KEY, serializeCity(city));
  } catch {
    // Private browsing or quota full.
  }
}

export function loadLegacyGoalCount(): number {
  return loadClearedStages(CITY_GOAL_SLUG, CITY_GOAL_COUNT).length;
}

function safeStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
