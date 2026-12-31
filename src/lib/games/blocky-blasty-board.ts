import {
  checkNickname,
  playerTag,
  PID_PATTERN,
  type BoardKv,
} from "./long-short-board";
import {
  bbDay,
  bbSeed,
  bbReplay,
  bbParseMoves,
  type BBMove,
} from "./blocky-blasty";
import { BB } from "./blocky-blasty-config";

export type BBEntry = {
  pid: string;
  name: string;
  score: number;
  at: number;
  moves: BBMove[];
};
export type BBPublicEntry = Omit<BBEntry, "pid"> & { tag: string };
export const bbBoardKey = (day: string) => `bb:daily:v1:${day}`;
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
export function bbValidDay(day: unknown): day is string {
  return (
    typeof day === "string" &&
    dayPattern.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day
  );
}
export function bbEntries(raw: string | null, day: string): BBEntry[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(list)) return [];
    return list
      .slice(0, 20)
      .flatMap((e) => {
        if (
          !e ||
          typeof e !== "object" ||
          !PID_PATTERN.test(e.pid) ||
          !checkNickname(e.name).ok ||
          !Number.isFinite(e.at)
        )
          return [];
        const state = bbReplay(bbSeed(day), "daily", e.moves);
        return state?.over && state.score === e.score
          ? [
              {
                pid: e.pid,
                name: e.name,
                at: e.at,
                score: state.score,
                moves: state.moves,
              },
            ]
          : [];
      })
      .sort(
        (a, b) =>
          b.score - a.score || a.moves.length - b.moves.length || a.at - b.at,
      );
  } catch {
    return [];
  }
}
export function bbPublic(entries: BBEntry[]): BBPublicEntry[] {
  return entries.map(({ pid, ...e }) => ({ ...e, tag: playerTag(pid) }));
}
export async function bbReadBoard(kv: BoardKv | undefined, day: string) {
  if (!kv) return { ok: false as const, error: "unavailable" };
  if (!bbValidDay(day)) return { ok: false as const, error: "day" };
  try {
    return {
      ok: true as const,
      day,
      entries: bbPublic(bbEntries(await kv.get(bbBoardKey(day)), day)),
    };
  } catch {
    return { ok: false as const, error: "unavailable" };
  }
}
export async function bbSubmit(
  kv: BoardKv | undefined,
  input: unknown,
  now: Date,
) {
  if (!kv) return { ok: false as const, error: "unavailable" };
  if (!input || typeof input !== "object")
    return { ok: false as const, error: "payload" };
  const { day, name, pid, moves } = input as Record<string, unknown>;
  const accepted = [bbDay(now), bbDay(new Date(now.getTime() - 86400_000))];
  if (!bbValidDay(day) || !accepted.includes(day))
    return { ok: false as const, error: "day" };
  const nickname = checkNickname(name);
  if (!nickname.ok || typeof pid !== "string" || !PID_PATTERN.test(pid))
    return { ok: false as const, error: "name" };
  const actions = bbParseMoves(moves, BB.duelMoves);
  const state = actions && bbReplay(bbSeed(day), "daily", actions);
  if (!state?.over || !state.moves.length)
    return { ok: false as const, error: "replay" };
  try {
    const list = bbEntries(await kv.get(bbBoardKey(day)), day);
    const old = list.find((e) => e.pid === pid);
    if (old && old.score >= state.score)
      return {
        ok: true as const,
        score: state.score,
        rank: list.indexOf(old) + 1,
        entries: bbPublic(list),
      };
    const entry: BBEntry = {
      pid,
      name: nickname.name,
      score: state.score,
      at: now.getTime(),
      moves: state.moves,
    };
    const next = [...list.filter((e) => e.pid !== pid), entry]
      .sort(
        (a, b) =>
          b.score - a.score || a.moves.length - b.moves.length || a.at - b.at,
      )
      .slice(0, 20);
    const rank = next.findIndex((e) => e.pid === pid) + 1;
    if (!rank)
      return {
        ok: true as const,
        score: state.score,
        rank: null,
        entries: bbPublic(list),
      };
    // Same bounded best-effort KV model as market-board. The board is casual,
    // eventually consistent, without prizes; concurrent writes can briefly race.
    const key = `bb:writes:v1:${now.toISOString().slice(0, 10)}`;
    const raw = await kv.get(key);
    const used = raw === null ? 0 : Number(raw);
    if (!Number.isInteger(used) || used < 0)
      return { ok: false as const, error: "unavailable" };
    if (used + 2 > 160) return { ok: false as const, error: "budget" };
    await kv.put(key, String(used + 2), { expirationTtl: 172800 });
    await kv.put(bbBoardKey(day), JSON.stringify(next), {
      expirationTtl: 45 * 86400,
    });
    return {
      ok: true as const,
      score: state.score,
      rank,
      entries: bbPublic(next),
    };
  } catch {
    return { ok: false as const, error: "unavailable" };
  }
}
