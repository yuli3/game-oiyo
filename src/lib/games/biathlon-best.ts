/** Stars and best time of every won Biathlon stage. Cleared stages themselves stay in stage-progress.ts, as before. */
export type BiathlonBest = Record<number, { stars: number; time: number }>;

export const BIATHLON_BEST_KEY = "oiyo:biathlon:best:v1";

export function loadBest(): BiathlonBest {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(BIATHLON_BEST_KEY) ?? "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: BiathlonBest = {};
    for (const [k, v] of Object.entries(raw)) {
      const e = v as { stars?: unknown; time?: unknown } | null, i = Number(k);
      if (!Number.isInteger(i) || i < 0 || !e || typeof e.stars !== "number" || typeof e.time !== "number" || !(e.time > 0)) continue;
      out[i] = { stars: Math.max(0, Math.min(3, Math.round(e.stars))), time: e.time };
    }
    return out;
  } catch {
    return {};
  }
}

/** Keeps the better of the old and new result, stars and time apart. Lost races change nothing. */
export function withResult(best: BiathlonBest, stage: number, stars: number, time: number, won: boolean): { best: BiathlonBest; better: boolean } {
  if (!won) return { best, better: false };
  const old = best[stage];
  const better = old !== undefined && time < old.time - 1e-6;
  const next = { ...best, [stage]: { stars: Math.max(stars, old?.stars ?? 0), time: Math.min(time, old?.time ?? Infinity) } };
  try {
    window.localStorage.setItem(BIATHLON_BEST_KEY, JSON.stringify(next));
  } catch {
    // Storage blocked: the list on screen still updates.
  }
  return { best: next, better };
}
