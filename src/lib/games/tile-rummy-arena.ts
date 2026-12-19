// WHY 2026-12-19: 루미큐브(숫자 타일, tile-rummy) AI 대전 ELO 랭킹·티어·연승과
// 2~4인 친구 초대 방 코드(?room=4829) 계약을 순수 모듈로 분리해
// Reversi와 동일한 아레나 경험을 제공하고 향후 Durable Objects/D1 백엔드와 1:1 연결해요.

export type TileRummyOutcome = "win" | "loss";
export type TileRummyTier = "입문" | "브론즈" | "실버" | "골드" | "마스터" | "그랜드마스터";

export interface TileRummyAiProfile {
  nickname: string;
  elo: number;
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
}

export function createInitialTileRummyProfile(nickname = "플레이어"): TileRummyAiProfile {
  return {
    nickname: nickname.trim().slice(0, 16) || "플레이어",
    elo: 1200,
    wins: 0,
    losses: 0,
    streak: 0,
    bestStreak: 0,
  };
}

export function computeTileRummyEloDelta(playerElo: number, opponentElo: number, outcome: TileRummyOutcome): number {
  const expected = 1 / (1 + Math.pow(10, (opponentElo - playerElo) / 400));
  const actual = outcome === "win" ? 1 : 0;
  return Math.round(32 * (actual - expected));
}

export function tierForTileRummyElo(elo: number): TileRummyTier {
  if (elo >= 1700) return "그랜드마스터";
  if (elo >= 1500) return "마스터";
  if (elo >= 1350) return "골드";
  if (elo >= 1200) return "실버";
  if (elo >= 1050) return "브론즈";
  return "입문";
}

export function recordTileRummyAiMatch(
  profile: TileRummyAiProfile,
  opponentElo: number,
  outcome: TileRummyOutcome,
): { profile: TileRummyAiProfile; delta: number; tier: TileRummyTier } {
  const delta = computeTileRummyEloDelta(profile.elo, opponentElo, outcome);
  const elo = Math.max(800, profile.elo + delta);
  const streak = outcome === "win" ? profile.streak + 1 : 0;
  const next: TileRummyAiProfile = {
    ...profile,
    elo,
    wins: profile.wins + (outcome === "win" ? 1 : 0),
    losses: profile.losses + (outcome === "loss" ? 1 : 0),
    streak,
    bestStreak: Math.max(profile.bestStreak, streak),
  };
  return { profile: next, delta, tier: tierForTileRummyElo(elo) };
}

export function isValidTileRummyRoomCode(code: string): boolean {
  return /^\d{4}$/.test(code.trim());
}

export function generateTileRummyRoomCode(rand: () => number = Math.random): string {
  return String(Math.floor(1000 + Math.min(0.999999, Math.max(0, rand())) * 9000));
}

export function buildTileRummyInviteUrl(origin: string, locale: string, roomCode: string): string {
  const cleanOrigin = origin.replace(/\/$/, "");
  const cleanCode = roomCode.trim();
  if (!isValidTileRummyRoomCode(cleanCode)) throw new Error("invalid room code");
  return `${cleanOrigin}/${locale}/tile-rummy/?room=${cleanCode}`;
}

export function parseTileRummyRoomCode(search: string): string | null {
  const code = new URLSearchParams(search).get("room")?.trim() ?? "";
  return isValidTileRummyRoomCode(code) ? code : null;
}
