/**
 * Daily leaderboard for Long Short Arena.
 *
 * ## What stops cheating
 * - The client never sends a score. It sends its action log; the server rebuilds the
 *   day's market from the date and replays the log (long-short.ts `replay`). A forged
 *   number has nothing to attach to.
 * - Only today's (or, for runs that cross midnight, yesterday's) market is accepted.
 * - Same-origin POST only (same-origin.ts), and the write budget below caps how much a
 *   scripted client can churn the board in a day.
 * What it does not stop: replaying the same day until you know the chart. That is how
 * a daily challenge works, and it is play money with no prize.
 *
 * ## Why it fits the KV budget
 * SHARE_KV is shared with sharing and vote tallies (vote-tally.ts explains the free
 * 1,000 writes/day baseline). A submission writes only when it changes the top 50, and
 * the board has its own ceiling of BOARD_DAILY_WRITES. Past the ceiling, reads keep
 * working and the player keeps their local best.
 */
import { buildMarket, dailyScenario, isDayKey, isSeed, kstDay, parseActions, randomScenario, replay } from "./long-short";

export const BOARD_SIZE = 50;
export const BOARD_DAILY_WRITES = 160;
export const BOARD_TTL_SECONDS = 45 * 24 * 60 * 60;
const COUNTER_TTL_SECONDS = 2 * 24 * 60 * 60;

/** n = trades in the run; seed = the free-mode chart, so others can try the same one. */
export type BoardEntry = { pid: string; name: string; bp: number; at: number; n?: number; seed?: number };
export type PublicEntry = { name: string; tag: string; bp: number; at: number; n?: number; seed?: number };

export type BoardKv = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
};

export const boardKey = (day: string) => `ls:board:v1:${day}`;
export const boardWritesKey = (utcDay: string) => `ls:writes:v1:${utcDay}`;
/** Free mode (a fresh random chart every run) ranks best return over a KST Monday-to-Sunday week. */
export const freeBoardKey = (week: string) => `ls:free:v1:${week}`;

/** The KST Monday that starts the week holding this moment, as YYYY-MM-DD. */
export function kstWeek(now: Date = new Date()): string {
  const day = kstDay(now);
  const d = new Date(`${day}T00:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - back * 24 * 3600_000).toISOString().slice(0, 10);
}

// ---------- nicknames ----------

export const NAME_MIN = 2;
export const NAME_MAX = 12;
const NAME_PATTERN = /^[가-힣a-zA-Z0-9_]+$/;

// Stems, matched after folding case, spacing, symbols and look-alike digits. Kept short and
// broad on purpose: a false positive costs a player one retype, a miss sits on a public board.
const BLOCKED = [
  // Korean
  "시발", "씨발", "씨빨", "시빨", "씨바", "시바", "쓰발", "씨팔", "시팔", "ㅅㅂ", "ㅆㅂ", "병신", "븅신", "빙신", "ㅂㅅ", "좆", "존나", "졸라", "개새", "개색", "개세", "새끼", "섀끼",
  "미친", "미췬", "지랄", "ㅈㄹ", "염병", "엿먹", "꺼져", "닥쳐", "느금", "느개비", "니애미", "니미", "애미", "애비", "에미", "섹스", "섹1스", "보지", "자지", "딸딸", "야동",
  "강간", "창녀", "걸레", "일베", "한남", "한녀", "김치녀", "된장녀", "틀딱", "급식충", "맘충", "짱깨", "쪽바리", "흑형", "장애", "애자", "찐따", "등신", "멍청", "꼴통",
  "자살", "살인", "죽어", "뒤져", "뒤질", "나치", "히틀러", "마약", "도박", "토토", "카지노", "바카라", "운영자", "관리자", "오이요",
  // English
  "fuck", "fuk", "fck", "shit", "bitch", "btch", "cunt", "dick", "cock", "pussy", "porn", "sex", "rape", "nigg", "niga", "fag", "slut", "whore", "bastard", "asshole",
  "retard", "nazi", "hitler", "suicide", "drug", "casino", "admin", "oiyo", "official", "moderator",
];

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s" };

export function foldName(name: string): string {
  return name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[0-9@$]/g, (ch) => LEET[ch] ?? ch)
    .replace(/[^가-힣ㄱ-ㅎㅏ-ㅣa-z]/g, "");
}

export type NameCheck = { ok: true; name: string } | { ok: false; reason: "length" | "chars" | "blocked" };

export function checkNickname(input: unknown): NameCheck {
  if (typeof input !== "string") return { ok: false, reason: "chars" };
  const name = input.normalize("NFKC").trim();
  if ([...name].length < NAME_MIN || [...name].length > NAME_MAX) return { ok: false, reason: "length" };
  // Hangul syllables only: bare consonants (ㅅㅂ…) and symbols are where most slurs hide.
  if (!NAME_PATTERN.test(name)) return { ok: false, reason: "chars" };
  const folded = foldName(name);
  const plain = name.toLowerCase().replace(/[^가-힣a-z0-9]/g, "");
  if (BLOCKED.some((w) => folded.includes(w) || plain.includes(w))) return { ok: false, reason: "blocked" };
  return { ok: true, name };
}

// ---------- players ----------

export const PID_PATTERN = /^[a-f0-9]{16}$/;

/** A short public tag so two people both called 개미 can be told apart. */
export function playerTag(pid: string): string {
  let h = 0;
  for (const ch of pid) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  return (h % 10000).toString().padStart(4, "0");
}

// ---------- board ----------

export function parseBoard(raw: string | null): BoardEntry[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list
      .filter((e): e is BoardEntry => !!e && typeof e === "object"
        && typeof (e as BoardEntry).pid === "string" && PID_PATTERN.test((e as BoardEntry).pid)
        && typeof (e as BoardEntry).name === "string" && checkNickname((e as BoardEntry).name).ok
        && Number.isInteger((e as BoardEntry).bp) && Number.isFinite((e as BoardEntry).at)
        && ((e as BoardEntry).n === undefined || Number.isInteger((e as BoardEntry).n))
        && ((e as BoardEntry).seed === undefined || isSeed((e as BoardEntry).seed)))
      .slice(0, BOARD_SIZE);
  } catch {
    return [];
  }
}

export function sortBoard(list: BoardEntry[]): BoardEntry[] {
  return [...list].sort((a, b) => b.bp - a.bp || a.at - b.at);
}

export function toPublic(list: BoardEntry[]): PublicEntry[] {
  return list.map((e) => ({ name: e.name, tag: playerTag(e.pid), bp: e.bp, at: e.at, ...(e.n !== undefined ? { n: e.n } : {}), ...(e.seed !== undefined ? { seed: e.seed } : {}) }));
}

/** Inserts or improves one player's entry. Returns null when the board would not change. */
export function placeEntry(list: BoardEntry[], entry: BoardEntry): BoardEntry[] | null {
  const mine = list.find((e) => e.pid === entry.pid);
  if (mine && mine.bp >= entry.bp && mine.name === entry.name) return null;
  if (mine && mine.bp >= entry.bp) {
    // a better score is the only thing that moves you, but a new name may replace the old one
    return sortBoard(list.map((e) => (e.pid === entry.pid ? { ...e, name: entry.name } : e)));
  }
  const rest = list.filter((e) => e.pid !== entry.pid);
  const next = sortBoard([...rest, entry]).slice(0, BOARD_SIZE);
  if (!next.some((e) => e.pid === entry.pid)) return null;
  return next;
}

export type SubmitError = "kv_unbound" | "invalid_payload" | "bad_name" | "bad_day" | "bad_seed" | "budget_exhausted" | "budget_unavailable";
export type SubmitResult =
  | { ok: true; bp: number; rank: number | null; changed: boolean; entries: PublicEntry[] }
  | { ok: false; error: SubmitError; detail?: string };

export function acceptedDays(now: Date): string[] {
  return [kstDay(now), kstDay(new Date(now.getTime() - 24 * 3600_000))];
}

/** A run that started before the week turned over still counts for the week it was played in. */
export function acceptedWeeks(now: Date): string[] {
  return [...new Set([kstWeek(now), kstWeek(new Date(now.getTime() - 30 * 60_000))])];
}

export async function submitRun(kv: BoardKv | undefined, input: unknown, now: Date = new Date()): Promise<SubmitResult> {
  if (!kv) return { ok: false, error: "kv_unbound" };
  if (!input || typeof input !== "object") return { ok: false, error: "invalid_payload" };
  const { mode, day, week, seed, name, pid, actions } = input as Record<string, unknown>;
  const free = mode === "free";
  if (free) {
    if (typeof week !== "string" || !isDayKey(week) || !acceptedWeeks(now).includes(week)) return { ok: false, error: "bad_day" };
    if (!isSeed(seed)) return { ok: false, error: "bad_seed" };
  } else if (typeof day !== "string" || !isDayKey(day) || !acceptedDays(now).includes(day)) return { ok: false, error: "bad_day" };
  if (typeof pid !== "string" || !PID_PATTERN.test(pid)) return { ok: false, error: "invalid_payload", detail: "pid" };
  const named = checkNickname(name);
  if (!named.ok) return { ok: false, error: "bad_name", detail: named.reason };
  const parsed = parseActions(actions);
  if (!parsed) return { ok: false, error: "invalid_payload", detail: "actions" };

  const scenario = free ? randomScenario(seed as number) : dailyScenario(day as string);
  const { bp, trades } = replay(buildMarket(scenario), parsed);
  const key = free ? freeBoardKey(week as string) : boardKey(day as string);
  const list = sortBoard(parseBoard(await kv.get(key)));
  const next = placeEntry(list, { pid, name: named.name, bp, at: now.getTime(), n: trades, ...(free ? { seed: seed as number } : {}) });
  if (!next) {
    const idx = list.findIndex((e) => e.pid === pid);
    return { ok: true, bp, rank: idx >= 0 ? idx + 1 : null, changed: false, entries: toPublic(list) };
  }

  const counterKey = boardWritesKey(now.toISOString().slice(0, 10));
  let used: number;
  try {
    used = Number.parseInt((await kv.get(counterKey)) ?? "0", 10);
    if (!Number.isFinite(used) || used < 0) used = 0;
  } catch {
    return { ok: false, error: "budget_unavailable" };
  }
  if (used + 2 > BOARD_DAILY_WRITES) return { ok: false, error: "budget_exhausted" };
  try {
    // counter first, so a failing counter can never let unbounded board writes through
    await kv.put(counterKey, String(used + 2), { expirationTtl: COUNTER_TTL_SECONDS });
    await kv.put(key, JSON.stringify(next), { expirationTtl: BOARD_TTL_SECONDS });
  } catch {
    return { ok: false, error: "budget_unavailable" };
  }
  const idx = next.findIndex((e) => e.pid === pid);
  return { ok: true, bp, rank: idx >= 0 ? idx + 1 : null, changed: true, entries: toPublic(next) };
}

export async function readBoard(kv: BoardKv | undefined, day: string, free = false): Promise<{ ok: true; entries: PublicEntry[] } | { ok: false; error: "kv_unbound" | "bad_day" }> {
  if (!kv) return { ok: false, error: "kv_unbound" };
  if (!isDayKey(day)) return { ok: false, error: "bad_day" };
  return { ok: true, entries: toPublic(sortBoard(parseBoard(await kv.get(free ? freeBoardKey(day) : boardKey(day))))) };
}
