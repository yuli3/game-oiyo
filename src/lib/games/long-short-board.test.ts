import { describe, expect, it } from "vitest";
import {
  BOARD_DAILY_WRITES, BOARD_SIZE, acceptedDays, boardKey, checkNickname, kstWeek, parseBoard, placeEntry, playerTag, readBoard, submitRun, type BoardEntry, type BoardKv,
} from "./long-short-board";
import { buildMarket, dailyScenario, packOpen, randomScenario, replay, type Action } from "./long-short";

function memoryKv(): BoardKv & { data: Map<string, string>; writes: number } {
  const data = new Map<string, string>();
  const kv = {
    data,
    writes: 0,
    async get(key: string) { return data.get(key) ?? null; },
    async put(key: string, value: string) { kv.writes++; data.set(key, value); },
  };
  return kv;
}

const NOW = new Date("2026-12-01T03:00:00Z"); // 12:00 KST
const DAY = "2026-12-01";
const PID = "0123456789abcdef";
const LONG: Action[] = [[0, "long", "chip", packOpen(2, 0)]];
const SHORT: Action[] = [[0, "short", "chip", packOpen(2, 0)]];

describe("nicknames", () => {
  it("accepts ordinary Korean and English names", () => {
    for (const n of ["개미투자자", "불개미_01", "ShortKing", "삼전홀더", "ab"]) expect(checkNickname(n)).toMatchObject({ ok: true });
  });
  it("rejects length, symbols and bare consonants", () => {
    expect(checkNickname("a")).toMatchObject({ ok: false, reason: "length" });
    expect(checkNickname("가".repeat(13))).toMatchObject({ ok: false, reason: "length" });
    expect(checkNickname("ㅅㅂ")).toMatchObject({ ok: false, reason: "chars" });
    expect(checkNickname("hi there")).toMatchObject({ ok: false, reason: "chars" });
    expect(checkNickname("<script>")).toMatchObject({ ok: false, reason: "chars" });
    expect(checkNickname(42)).toMatchObject({ ok: false });
  });
  it("blocks slurs, including spaced-out, full-width and look-alike spellings", () => {
    for (const n of ["씨발롬", "개새끼야", "병신123", "Fuck_you", "ＦＵＣＫ", "sh1t", "5ex", "운영자", "OIYO_admin", "니애미", "틀딱이", "f_u_c_k"]) {
      expect(checkNickname(n), n).toMatchObject({ ok: false });
    }
  });
});

describe("board", () => {
  it("only lets a better score move a player, and keeps the top 50", () => {
    const full: BoardEntry[] = Array.from({ length: BOARD_SIZE }, (_, i) => ({ pid: i.toString(16).padStart(16, "0"), name: `p${i}`, bp: 1000 - i, at: i }));
    expect(placeEntry(full, { pid: PID, name: "late", bp: 900, at: 99 })).toBeNull(); // below 50th
    const inserted = placeEntry(full, { pid: PID, name: "new", bp: 2000, at: 99 })!;
    expect(inserted).toHaveLength(BOARD_SIZE);
    expect(inserted[0].pid).toBe(PID);
    expect(placeEntry(inserted, { pid: PID, name: "new", bp: 10, at: 100 })).toBeNull();
  });
  it("drops corrupt or tampered stored rows", () => {
    expect(parseBoard("nope")).toEqual([]);
    expect(parseBoard(JSON.stringify([{ pid: PID, name: "시발", bp: 1, at: 1 }, { pid: PID, name: "ok_name", bp: 1, at: 1 }]))).toHaveLength(1);
  });
  it("tags are stable and short", () => {
    expect(playerTag(PID)).toBe(playerTag(PID));
    expect(playerTag(PID)).toMatch(/^\d{4}$/);
  });
});

describe("submitRun", () => {
  it("scores by replaying, not by anything the client claims", async () => {
    const kv = memoryKv();
    const r = await submitRun(kv, { day: DAY, name: "개미", pid: PID, actions: LONG, bp: 999999 }, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.bp).toBe(replay(buildMarket(dailyScenario(DAY)), LONG).bp);
    expect(r.rank).toBe(1);
    expect(r.entries[0]).toMatchObject({ name: "개미", bp: r.bp });
    expect(JSON.stringify(r.entries)).not.toContain(PID);
  });

  it("writes only when the board changes", async () => {
    const kv = memoryKv();
    await submitRun(kv, { day: DAY, name: "개미", pid: PID, actions: LONG }, NOW);
    const after = kv.writes;
    const long = replay(buildMarket(dailyScenario(DAY)), LONG).bp;
    const short = replay(buildMarket(dailyScenario(DAY)), SHORT).bp;
    const worse = long >= short ? SHORT : LONG;
    if (long !== short) {
      const again = await submitRun(kv, { day: DAY, name: "개미", pid: PID, actions: long >= short ? LONG : SHORT }, NOW);
      await submitRun(kv, { day: DAY, name: "개미", pid: PID, actions: worse }, NOW);
      expect(again.ok).toBe(true);
    }
    expect(kv.writes).toBeLessThanOrEqual(after + 2);
  });

  it("refuses other days, bad names, bad ids and malformed logs", async () => {
    const kv = memoryKv();
    expect(await submitRun(kv, { day: "2026-11-01", name: "개미", pid: PID, actions: LONG }, NOW)).toMatchObject({ ok: false, error: "bad_day" });
    expect(await submitRun(kv, { day: DAY, name: "병신", pid: PID, actions: LONG }, NOW)).toMatchObject({ ok: false, error: "bad_name" });
    expect(await submitRun(kv, { day: DAY, name: "개미", pid: "x", actions: LONG }, NOW)).toMatchObject({ ok: false, error: "invalid_payload" });
    expect(await submitRun(kv, { day: DAY, name: "개미", pid: PID, actions: [[0, "long", "chip", "all"]] }, NOW)).toMatchObject({ ok: false, error: "invalid_payload" });
    expect(await submitRun(undefined, { day: DAY, name: "개미", pid: PID, actions: LONG }, NOW)).toMatchObject({ ok: false, error: "kv_unbound" });
    expect(kv.writes).toBe(0);
  });

  it("accepts yesterday's market for a run that crossed midnight", () => {
    expect(acceptedDays(new Date("2026-12-01T15:05:00Z"))).toEqual(["2026-12-02", "2026-12-01"]);
  });

  it("stops writing at the daily ceiling but keeps reading", async () => {
    const kv = memoryKv();
    kv.data.set(`ls:writes:v1:${NOW.toISOString().slice(0, 10)}`, String(BOARD_DAILY_WRITES));
    expect(await submitRun(kv, { day: DAY, name: "개미", pid: PID, actions: LONG }, NOW)).toMatchObject({ ok: false, error: "budget_exhausted" });
    kv.data.set(boardKey(DAY), JSON.stringify([{ pid: PID, name: "개미", bp: 5, at: 1 }]));
    expect(await readBoard(kv, DAY)).toMatchObject({ ok: true, entries: [{ name: "개미", bp: 5 }] });
    expect(await readBoard(kv, "../etc")).toMatchObject({ ok: false, error: "bad_day" });
  });
});

describe("free mode weekly board", () => {
  const WEEK = "2026-11-30"; // Monday of NOW's KST week
  const SEED = 123456789;
  it("counts weeks from Monday in Korea", () => {
    expect(kstWeek(NOW)).toBe(WEEK);
    expect(kstWeek(new Date("2026-11-29T16:00:00Z"))).toBe(WEEK); // Mon 01:00 KST
    expect(kstWeek(new Date("2026-11-29T14:00:00Z"))).toBe("2026-11-23"); // Sun 23:00 KST
  });
  it("replays the run on the chart the seed builds, and keeps the seed so others can try it", async () => {
    const kv = memoryKv();
    const r = await submitRun(kv, { mode: "free", week: WEEK, seed: SEED, name: "랜덤왕", pid: PID, actions: LONG, bp: 99999 }, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.bp).toBe(replay(buildMarket(randomScenario(SEED)), LONG).bp);
    expect(r.entries[0]).toMatchObject({ name: "랜덤왕", seed: SEED, n: 2 });
    expect(await readBoard(kv, WEEK, true)).toMatchObject({ ok: true, entries: [{ seed: SEED }] });
    expect(await readBoard(kv, DAY)).toMatchObject({ ok: true, entries: [] });
  });
  it("refuses other weeks and bad seeds", async () => {
    const kv = memoryKv();
    expect(await submitRun(kv, { mode: "free", week: "2026-11-23", seed: SEED, name: "개미", pid: PID, actions: LONG }, NOW)).toMatchObject({ ok: false, error: "bad_day" });
    for (const seed of [-1, 1.5, 2 ** 32, "7", null]) {
      expect(await submitRun(kv, { mode: "free", week: WEEK, seed, name: "개미", pid: PID, actions: LONG }, NOW)).toMatchObject({ ok: false, error: "bad_seed" });
    }
    expect(kv.writes).toBe(0);
  });
});
