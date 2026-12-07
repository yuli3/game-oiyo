// FreeCell progress kept in this browser: which numbered deals you have won, and your
// best (fewest moves, then fastest) on each. The daily streak lives in records.ts.
export const FREECELL_PROGRESS_KEY = "oiyo:freecell-deals:v1";
const MAX_DEALS = 2000;

export type FreeCellDealBest = { moves: number; seconds: number };
export type FreeCellProgress = { won: Record<string, FreeCellDealBest> };

type StorageLike = Pick<Storage, "getItem" | "setItem">;

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < 1e7;

export function parseFreeCellProgress(raw: string | null): FreeCellProgress {
  const empty: FreeCellProgress = { won: {} };
  if (!raw) return empty;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return empty;
    const won = (value as { won?: unknown }).won;
    if (!won || typeof won !== "object" || Array.isArray(won)) return empty;
    const out: Record<string, FreeCellDealBest> = {};
    for (const [deal, best] of Object.entries(won as Record<string, unknown>)) {
      const n = Number(deal);
      if (!Number.isInteger(n) || n < 1 || n > 1_000_000 || String(n) !== deal) continue;
      if (!best || typeof best !== "object") continue;
      const { moves, seconds } = best as { moves?: unknown; seconds?: unknown };
      if (isCount(moves) && isCount(seconds)) out[deal] = { moves, seconds };
    }
    return { won: out };
  } catch {
    return empty;
  }
}

/** Records a win; keeps the better of the old and new result (fewer moves, then less time). */
export function recordFreeCellWin(progress: FreeCellProgress, deal: number, result: FreeCellDealBest): { progress: FreeCellProgress; improved: boolean; first: boolean } {
  const key = String(deal);
  const prev = progress.won[key];
  const better = !prev || result.moves < prev.moves || (result.moves === prev.moves && result.seconds < prev.seconds);
  const won = { ...progress.won, [key]: better ? result : prev };
  const keys = Object.keys(won);
  if (keys.length > MAX_DEALS) for (const k of keys.slice(0, keys.length - MAX_DEALS)) delete won[k];
  return { progress: { won }, improved: better && !!prev, first: !prev };
}

export function loadFreeCellProgress(storage: StorageLike | undefined = typeof localStorage === "undefined" ? undefined : localStorage): FreeCellProgress {
  try { return parseFreeCellProgress(storage?.getItem(FREECELL_PROGRESS_KEY) ?? null); } catch { return { won: {} }; }
}

export function storeFreeCellProgress(progress: FreeCellProgress, storage: StorageLike | undefined = typeof localStorage === "undefined" ? undefined : localStorage): void {
  try { storage?.setItem(FREECELL_PROGRESS_KEY, JSON.stringify(progress)); } catch { /* private mode */ }
}
