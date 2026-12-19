// WHY 2026-12-19: 오델로(리버시) AI 대전 랭킹(ELO·연승·티어)과
// 친구 대전(초대 링크 ?room=4829 · 근처 친구 QR 코드 · 4자리 방 코드) 계약을 순수 모듈로 분리해
// 클라이언트 UI와 향후 Cloudflare D1/Durable Objects 백엔드가 같은 규칙을 쓰게 해요.

import type { AiLevel } from "./ai/types";

export type ReversiOutcome = "win" | "loss" | "draw";

export type ReversiTier = "입문" | "브론즈" | "실버" | "골드" | "마스터" | "그랜드마스터";

export interface ReversiAiProfile {
  nickname: string;
  elo: number;
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  bestStreak: number;
  bestLevelCleared: AiLevel | 0;
}

const AI_RATING_BY_LEVEL: Record<AiLevel, number> = {
  1: 1000,
  2: 1250,
  3: 1550,
};

export function createInitialReversiProfile(nickname = "플레이어"): ReversiAiProfile {
  return {
    nickname: normalizeNickname(nickname),
    elo: 1200,
    wins: 0,
    losses: 0,
    draws: 0,
    streak: 0,
    bestStreak: 0,
    bestLevelCleared: 0,
  };
}

export function normalizeNickname(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ").slice(0, 16);
  return cleaned || "플레이어";
}

export function computeEloDelta(playerElo: number, aiLevel: AiLevel, outcome: ReversiOutcome): number {
  const opponentElo = AI_RATING_BY_LEVEL[aiLevel];
  const expected = 1 / (1 + Math.pow(10, (opponentElo - playerElo) / 400));
  const actual = outcome === "win" ? 1 : outcome === "draw" ? 0.5 : 0;
  const k = 32;
  return Math.round(k * (actual - expected));
}

export function tierForElo(elo: number): ReversiTier {
  if (elo >= 1700) return "그랜드마스터";
  if (elo >= 1500) return "마스터";
  if (elo >= 1350) return "골드";
  if (elo >= 1200) return "실버";
  if (elo >= 1050) return "브론즈";
  return "입문";
}

export function recordReversiAiMatch(
  profile: ReversiAiProfile,
  aiLevel: AiLevel,
  outcome: ReversiOutcome,
): { profile: ReversiAiProfile; delta: number; tier: ReversiTier } {
  const delta = computeEloDelta(profile.elo, aiLevel, outcome);
  const elo = Math.max(800, profile.elo + delta);
  const streak = outcome === "win" ? profile.streak + 1 : 0;
  const bestStreak = Math.max(profile.bestStreak, streak);
  const bestLevelCleared =
    outcome === "win" ? (Math.max(profile.bestLevelCleared, aiLevel) as AiLevel | 0) : profile.bestLevelCleared;

  const next: ReversiAiProfile = {
    ...profile,
    elo,
    wins: profile.wins + (outcome === "win" ? 1 : 0),
    losses: profile.losses + (outcome === "loss" ? 1 : 0),
    draws: profile.draws + (outcome === "draw" ? 1 : 0),
    streak,
    bestStreak,
    bestLevelCleared,
  };
  return { profile: next, delta, tier: tierForElo(elo) };
}

export function isValidRoomCode(code: string): boolean {
  return /^\d{4}$/.test(code.trim());
}

export function generateRoomCode(rand: () => number = Math.random): string {
  const n = Math.floor(1000 + Math.min(0.999999, Math.max(0, rand())) * 9000);
  return String(n);
}

export function buildRoomInviteUrl(origin: string, locale: string, roomCode: string): string {
  const cleanOrigin = origin.replace(/\/$/, "");
  const cleanCode = roomCode.trim();
  if (!isValidRoomCode(cleanCode)) throw new Error("invalid room code");
  return `${cleanOrigin}/${locale}/reversi/?room=${cleanCode}`;
}

export function parseRoomCodeFromSearch(search: string): string | null {
  const params = new URLSearchParams(search);
  const code = params.get("room")?.trim() ?? "";
  return isValidRoomCode(code) ? code : null;
}
