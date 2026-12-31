import { describe, it, expect } from "vitest";
import { BB_SHAPES } from "./blocky-blasty-config";
import {
  createBB,
  bbPlace,
  bbLegal,
  bbReplay,
  bbSeed,
  bbDay,
  bbParseMoves,
  bbBot,
  bbChallenge,
  runBBMonteCarloAudit,
} from "./blocky-blasty";
import { bbSubmit, bbReadBoard, bbBoardKey } from "./blocky-blasty-board";
import {
  onRequestPost,
  onRequestGet,
} from "../../../functions/api/blocky-blasty";

describe("Blocky Blasty rules", () => {
  it("careful placement beats a naive placement policy over fixed seeds without illegal replays", () => {
    const [novice, careful] = runBBMonteCarloAudit(16);
    expect(novice.invalid).toBe(0);
    expect(careful.invalid).toBe(0);
    expect(careful.meanScore).toBeGreaterThan(novice.meanScore);
    expect(careful.meanMoves).toBeLessThanOrEqual(60);
  });
  it("has 3 public choices and at least one opening for all 1000 seeds", () => {
    const fingerprints = new Set<string>();
    for (let seed = 1; seed <= 1000; seed++) {
      const s = createBB(seed);
      expect(s.hand).toHaveLength(3);
      expect(bbLegal(s).length).toBeGreaterThan(0);
      fingerprints.add(JSON.stringify(s.hand));
    }
    expect(fingerprints.size).toBeGreaterThan(950);
  });
  it("rejects collisions, fractional input, used slots and off-board moves without mutations", () => {
    const s = createBB(1);
    const before = JSON.stringify(s);
    expect(bbPlace(s, { slot: 0, x: 7, y: 7 })).toBeNull();
    expect(bbPlace(s, { slot: 0, x: 0.5, y: 0 })).toBeNull();
    expect(bbPlace(s, { slot: 9, x: 0, y: 0 })).toBeNull();
    const n = bbPlace(s, bbLegal(s)[0])!.state;
    expect(bbPlace(n, { slot: 0, x: 0, y: 0 })).toBeNull();
    expect(JSON.stringify(s)).toBe(before);
  });
  it("clears intersecting row and column simultaneously, counts intersection once", () => {
    const s = createBB(7);
    s.board = Array(64).fill(0);
    for (let i = 0; i < 8; i++) {
      s.board[i] = 1;
      s.board[i * 8] = 2;
    }
    s.board[0] = 0;
    s.hand = [{ shape: 0, color: 3 }, null, null];
    const r = bbPlace(s, { slot: 0, x: 0, y: 0 })!;
    expect(r.lines).toBe(2);
    expect(r.cleared).toHaveLength(15);
    expect(r.state.board.every((x) => x === 0)).toBe(true);
    expect(r.perfect).toBe(true);
    expect(r.gained).toBe(860);
  });
  it("deals the same bag independent of placement order with every template before repeats", () => {
    let a = createBB(8),
      b = createBB(8);
    a.hand = [
      { shape: 0, color: 1 },
      { shape: 0, color: 1 },
      { shape: 0, color: 1 },
    ];
    b.hand = [...a.hand];
    for (const slot of [0, 1, 2])
      a = bbPlace(a, { slot, x: slot, y: 0 })!.state;
    for (const slot of [2, 0, 1])
      b = bbPlace(b, { slot, x: slot, y: 1 })!.state;
    expect(a.hand).toEqual(b.hand);
    expect(a.rng).toEqual(b.rng);
    expect(BB_SHAPES).toHaveLength(17);
  });
  it("replays real legal actions deterministically, rejects extra actions after finish", () => {
    const bot = bbBot(42);
    expect(bot.moves.length).toBeGreaterThan(10);
    expect(bbReplay(42, "duel", bot.moves)).toEqual(bot);
    if (bot.over)
      expect(
        bbReplay(42, "duel", [...bot.moves, { slot: 0, x: 0, y: 0 }]),
      ).toBeNull();
    expect(bbReplay(0, "duel", [])).toBeNull();
    expect(bbParseMoves([{ slot: 0, x: NaN, y: 0 }])).toBeNull();
    expect(
      bbParseMoves(Array(61).fill({ slot: 0, x: 0, y: 0 }), 60),
    ).toBeNull();
  });
  it("uses KST day boundary and rejects tampered share replays", () => {
    expect(bbDay(new Date("2026-12-31T15:00:00Z"))).toBe("2027-01-01");
    expect(bbSeed("2027-01-01")).toBe(bbSeed("2027-01-01"));
    expect(
      bbChallenge({ version: 1, seed: 1, moves: [{ slot: 4, x: 0, y: 0 }] }),
    ).toBeNull();
    const g = bbBot(3);
    expect(bbChallenge({ version: 1, seed: 3, moves: g.moves })?.seed).toBe(3);
  });
});

describe("server-replayed worldwide daily board", () => {
  const now = new Date("2026-12-31T00:00:00Z"),
    day = bbDay(now);
  function memory() {
    const data = new Map<string, string>();
    return {
      data,
      get: async (k: string) => data.get(k) ?? null,
      put: async (k: string, v: string) => {
        data.set(k, v);
      },
    };
  }
  function run() {
    return {
      day,
      pid: "1234567890abcdef",
      name: "Player12",
      score: 999999999,
      moves: bbBot(bbSeed(day)).moves,
    };
  }
  it("ignores client scores and only publishes a server-calculated terminal run", async () => {
    const kv = memory(),
      input = run();
    const r = await bbSubmit(kv, input, now);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.score).not.toBe(input.score);
    expect(r.rank).toBe(1);
    expect(r.entries[0]).not.toHaveProperty("pid");
    expect((await bbReadBoard(kv, day)).ok).toBe(true);
    expect(kv.data.has(bbBoardKey(day))).toBe(true);
  });
  it("rejects unfinished, illegal, stale and oversized runs; never fabricates entries when offline", async () => {
    const kv = memory();
    expect((await bbSubmit(kv, { ...run(), moves: [] }, now)).ok).toBe(false);
    expect((await bbSubmit(kv, { ...run(), day: "2025-01-01" }, now)).ok).toBe(
      false,
    );
    expect(
      (await bbSubmit(kv, { ...run(), moves: [{ slot: 2, x: 9, y: 0 }] }, now))
        .ok,
    ).toBe(false);
    expect((await bbReadBoard(undefined, day)).ok).toBe(false);
    expect((await bbReadBoard(kv, "2026-02-31")).ok).toBe(false);
  });
  it("preserves a better score and enforces the daily write budget", async () => {
    const kv = memory();
    await bbSubmit(kv, run(), now);
    const before = kv.data.get(bbBoardKey(day));
    await bbSubmit(kv, run(), now);
    expect(kv.data.get(bbBoardKey(day))).toBe(before);
    kv.data.set("bb:writes:v1:2026-12-31", "160");
    expect(
      await bbSubmit(kv, { ...run(), pid: "abcdef1234567890" }, now),
    ).toEqual({ ok: false, error: "budget" });
  });
  it("rejects cross-origin writes and actual streamed payloads larger than the limit", async () => {
    const r = await onRequestPost({
      request: new Request("https://game.oiyo.net/api/blocky-blasty", {
        method: "POST",
        headers: { origin: "https://evil.example" },
        body: "{}",
      }),
      env: {},
    });
    expect(r.status).toBe(403);
    const large = await onRequestPost({
      request: new Request("https://game.oiyo.net/api/blocky-blasty", {
        method: "POST",
        headers: { origin: "https://game.oiyo.net" },
        body: "x".repeat(12001),
      }),
      env: {},
    });
    expect(large.status).toBe(413);
    expect(
      (
        await onRequestGet({
          request: new Request("https://game.oiyo.net/api/blocky-blasty"),
          env: {},
        })
      ).status,
    ).toBe(503);
  });
});
