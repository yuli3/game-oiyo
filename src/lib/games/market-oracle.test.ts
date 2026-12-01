import { describe, expect, it } from "vitest";
import {
  GUESS_LIMIT_BP, NEAREST_BONUS, ORACLE_DAILY_WRITES, PICK_CAP, addDays, betsKey, guessPointsFor, loadSecret, oracleWritesKey, outcomeOf, parseBets,
  placeBet, previewOf, readOracle, scoreDay, seasonBoard, secretKey, sessionMarket, type Bets, type OracleKv, type Outcome,
} from "./market-oracle";
import { HISTORY } from "./long-short";

function memoryKv(): OracleKv & { data: Map<string, string>; writes: number } {
  const data = new Map<string, string>();
  const kv = {
    data,
    writes: 0,
    async get(key: string) { return data.get(key) ?? null; },
    async put(key: string, value: string) { kv.writes++; data.set(key, value); },
  };
  return kv;
}

const NOW = new Date("2026-12-02T03:00:00Z"); // Wed 12:00 KST
const TODAY = "2026-12-02";
const TOMORROW = "2026-12-03";
const pidOf = (n: number) => n.toString(16).padStart(16, "0");
const OUT: Outcome = { up: [true, false, true], moveBp: [320, -150, 40], close: [1, 1, 1] };

describe("sessions", () => {
  it("depend on the secret and the day, and nothing else", () => {
    const a = outcomeOf(sessionMarket("a".repeat(32), TODAY));
    expect(outcomeOf(sessionMarket("a".repeat(32), TODAY))).toEqual(a);
    expect(outcomeOf(sessionMarket("b".repeat(32), TODAY))).not.toEqual(a);
    expect(outcomeOf(sessionMarket("a".repeat(32), TOMORROW))).not.toEqual(a);
  });
  it("preview shows only the pre-market candles and the calendar", () => {
    const m = sessionMarket("a".repeat(32), TODAY);
    const p = previewOf(m);
    expect(p.history.chip).toHaveLength(HISTORY);
    expect(p.history.chip[HISTORY - 1].c).toBe(p.last.chip);
    expect(JSON.stringify(p)).not.toContain("jump");
    for (const n of p.notices) expect(["earnings", "rate"]).toContain(n.kind);
  });
  it("walks the calendar across a month end", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-12-01", -1)).toBe("2026-11-30");
  });
});

describe("scoring", () => {
  it("pays more for calls fewer people got right, up to the cap", () => {
    const bets: Bets = {};
    for (let i = 0; i < 10; i++) bets[pidOf(i)] = ["개미", i === 0 ? 1 : 0, 0, 1, 0, i];
    const s = scoreDay(bets, OUT);
    expect(s[pidOf(0)].pickPoints).toEqual([PICK_CAP, 100, 100]); // alone on question 1: 100*10/1 capped
    expect(s[pidOf(1)].pickPoints).toEqual([0, 100, 100]);
    expect(s[pidOf(0)].hits).toBe(3);
  });
  it("scores the close guess by distance and gives the nearest a bonus", () => {
    expect([10, 25, 26, 50, 100, 200, 201].map(guessPointsFor)).toEqual([300, 300, 200, 200, 100, 40, 0]);
    const bets: Bets = { [pidOf(1)]: ["가", 1, 0, 1, 300, 1], [pidOf(2)]: ["나", 1, 0, 1, -900, 2] };
    const s = scoreDay(bets, OUT);
    expect(s[pidOf(1)].guessErr).toBe(20);
    expect(s[pidOf(1)].guessPoints).toBe(300 + NEAREST_BONUS);
    expect(s[pidOf(2)].guessPoints).toBe(0);
  });
  it("adds days into a season and ranks by points", () => {
    const d1: Bets = { [pidOf(1)]: ["가나", 1, 0, 1, 300, 1], [pidOf(2)]: ["다라", 0, 1, 0, 0, 2] };
    const d2: Bets = { [pidOf(2)]: ["다라새", 1, 0, 1, 320, 9] };
    const board = seasonBoard([{ bets: d1, scores: scoreDay(d1, OUT) }, { bets: d2, scores: scoreDay(d2, OUT) }]);
    // beating someone who was wrong (200 a call) outscores a perfect day nobody else played (100 a call)
    expect(board.map((e) => e.pid)).toEqual([pidOf(1), pidOf(2)]);
    expect(board[0]).toMatchObject({ points: 1000, days: 1 });
    expect(board[1]).toMatchObject({ name: "다라새", points: 700, days: 2, calls: 6, hits: 3 });
  });
  it("drops tampered stored rows", () => {
    const raw = JSON.stringify({ [pidOf(1)]: ["개미", 1, 0, 1, 10, 1], bad: ["개미", 1, 0, 1, 10, 1], [pidOf(2)]: ["시발", 1, 0, 1, 10, 1], [pidOf(3)]: ["개미", 2, 0, 1, 10, 1], [pidOf(4)]: ["개미", 1, 0, 1, GUESS_LIMIT_BP + 1, 1] });
    expect(Object.keys(parseBets(raw))).toEqual([pidOf(1)]);
    expect(parseBets("nope")).toEqual({});
  });
});

describe("placing and reading", () => {
  it("creates the secret once and keeps it", async () => {
    const kv = memoryKv();
    const s = await loadSecret(kv);
    expect(s).toMatch(/^[a-f0-9]{32}$/);
    expect(await loadSecret(kv)).toBe(s);
    expect(kv.writes).toBe(1);
  });
  it("takes one prediction per player for tomorrow only", async () => {
    const kv = memoryKv();
    const bet = { day: TOMORROW, pid: pidOf(1), name: "예측왕", picks: [1, 0, 1], guess: 120 };
    expect(await placeBet(kv, bet, NOW)).toMatchObject({ ok: true, crowd: { bettors: 1, up: [1, 0, 1] } });
    expect(await placeBet(kv, bet, NOW)).toMatchObject({ ok: false, error: "already_bet" });
    expect(await placeBet(kv, { ...bet, pid: pidOf(2), day: TODAY }, NOW)).toMatchObject({ ok: false, error: "bad_day" });
    expect(await placeBet(kv, { ...bet, pid: pidOf(2), name: "병신" }, NOW)).toMatchObject({ ok: false, error: "bad_name" });
    expect(await placeBet(kv, { ...bet, pid: pidOf(2), picks: [1, 0] }, NOW)).toMatchObject({ ok: false, error: "invalid_payload" });
    expect(await placeBet(kv, { ...bet, pid: pidOf(2), guess: 99999 }, NOW)).toMatchObject({ ok: false, error: "invalid_payload" });
    expect(await placeBet(undefined, bet, NOW)).toMatchObject({ ok: false, error: "kv_unbound" });
    expect(Object.keys(parseBets(kv.data.get(betsKey(TOMORROW)) ?? null))).toEqual([pidOf(1)]);
  });
  it("closes betting at the write ceiling but keeps reading", async () => {
    const kv = memoryKv();
    kv.data.set(oracleWritesKey(NOW.toISOString().slice(0, 10)), String(ORACLE_DAILY_WRITES));
    expect(await placeBet(kv, { day: TOMORROW, pid: pidOf(1), name: "예측왕", picks: [1, 0, 1], guess: 0 }, NOW)).toMatchObject({ ok: false, error: "closed" });
    const state = await readOracle(kv, null, NOW);
    expect(state).toMatchObject({ ok: true, next: { open: false } });
  });
  it("hides tomorrow, reveals today, and scores yesterday's prediction at midnight", async () => {
    const kv = memoryKv();
    await placeBet(kv, { day: TOMORROW, pid: pidOf(1), name: "예측왕", picks: [1, 1, 1], guess: 0 }, NOW);
    const before = await readOracle(kv, pidOf(1), NOW);
    if (!before.ok) throw new Error("unbound");
    expect(before.next).toMatchObject({ day: TOMORROW, mine: { picks: [1, 1, 1] }, open: true });
    expect(before.next.preview.history.chip).toHaveLength(HISTORY);
    expect(JSON.stringify(before.next)).not.toContain("outcome");
    expect(before.result.day).toBe(TODAY);
    expect(before.result.mine).toBeNull();
    expect(JSON.stringify(before)).not.toContain(pidOf(1));
    expect(JSON.stringify(before)).not.toContain(kv.data.get(secretKey));

    const after = await readOracle(kv, pidOf(1), new Date(NOW.getTime() + 24 * 3600_000));
    if (!after.ok) throw new Error("unbound");
    expect(after.result.day).toBe(TOMORROW);
    expect(after.result.outcome).toEqual(outcomeOf(sessionMarket(kv.data.get(secretKey) as string, TOMORROW)));
    expect(after.result.score?.hits).toBe(after.result.outcome.up.filter(Boolean).length);
    expect(after.season).toMatchObject({ week: "2026-11-30", mine: { rank: 1, name: "예측왕", days: 1 } });
    expect(await readOracle(undefined, null, NOW)).toMatchObject({ ok: false, error: "kv_unbound" });
  });
});
