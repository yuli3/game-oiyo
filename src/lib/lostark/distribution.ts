// Lost Ark 1-main/3-alt (본1부3) raid "help party" distribution.
// Algorithm ported verbatim from ahoxy components/calculators/q1q3.tsx —
// initial placement (arrangeParty) + fill/balance (distributeCharacters).
// This is a separate tool from the raid bus-fee calculator.

export type RaidType = "1-1" | "1-3";
export type PartySize = "4" | "8" | "16";
type GameResult = string[][];

const DEALER_CHARS = ["ㄷ", "D", "d"];
const SUPPORTER_CHARS = ["ㅍ", "S", "s"];
const MAIN_CHAR_SUFFIX = "(M)";

// 2026-10-05: 28일 동안 분배 완료 130건에 입력 오류가 48건 났다. 디스코드·
// 카카오톡에서 붙여 넣으면 줄 끝에 \r 이나 공백이 따라오고, "ㄷ ㄷ ㄷ ㅍ" 처럼
// 띄어 쓰는 사람도 있는데, 그 한 글자 때문에 줄 전체가 잘못된 입력이 됐다.
// 줄 안의 공백류는 뜻이 없으므로 버리고 센다.
//
// 2026-10-13: 그 뒤에도 28일 동안 오류가 28건 남았다. 남은 입력 실수는 두
// 갈래로 본다. (1) "1. ㄷ,ㄷ,ㄷ,ㅍ"·"ㄷ/ㄷ/ㄷ/ㅍ" 처럼 번호·구분 기호를 붙이거나
// 전각 Ｄ·조합형 자모(ᄃ)가 섞여 들어오는 경우 — 이것도 뜻이 없으므로 지운다.
// (2) 기본값(본1부3·16명)을 그대로 둔 채 8명이나 본1부1 조합을 넣는 경우 —
// 아래 inferDistributionSettings 가 입력에 맞는 설정을 찾는다.
const IGNORED_CHARS = /[\s\d,.\/\\|\-_·•:;()[\]{}+~*#>]/g;
const CHAR_ALIASES: Record<string, string> = {
  "\u1103": "ㄷ", // 조합형 초성 ᄃ
  "\u1111": "ㅍ", // 조합형 초성 ᄑ
  "Ｄ": "D", "ｄ": "d", "Ｓ": "S", "ｓ": "s",
};

function normalizeLine(line: string): string {
  return Array.from(line.replace(IGNORED_CHARS, ""))
    .map((char) => CHAR_ALIASES[char] ?? char)
    .join("");
}

export function parsePlayerLines(playerInputs: string[]): string[] {
  return playerInputs
    .join("\n")
    .split(/\r?\n/)
    .map(normalizeLine)
    .filter((line) => line !== "");
}

export interface PartyCheck {
  /** Players written in this party box. */
  count: number;
  /** Lines that do not fit, by their position among the filled lines of this box (1-based). */
  bad: { line: number; text: string }[];
}

/** Live check of every party box: how many players it holds and which lines are wrong. */
export function checkParties(playerInputs: string[], games: number): PartyCheck[] {
  return playerInputs.map((input) => {
    const lines = parsePlayerLines([input]);
    const bad = lines.flatMap((text, index) =>
      Array.from(text).length === games && Array.from(text).every(isRoleChar) ? [] : [{ line: index + 1, text }]);
    return { count: lines.length, bad };
  });
}

const PARTY_SIZES: PartySize[] = ["4", "8", "16"];
const isRoleChar = (char: string) => DEALER_CHARS.includes(char) || SUPPORTER_CHARS.includes(char);

/**
 * When the input does not fit the chosen settings, return the settings it does fit:
 * every line the same length (2 → 본1부1, 4 → 본1부3) made only of role letters, and
 * a player count that is itself a valid party size. Returns null when nothing changes
 * or the input is ambiguous, so the caller shows the original error instead.
 */
export function inferDistributionSettings(
  playerInputs: string[],
  raidType: RaidType,
  partySize: PartySize,
): { raidType: RaidType; partySize: PartySize } | null {
  const lines = parsePlayerLines(playerInputs);
  if (lines.length === 0) return null;
  const length = Array.from(lines[0]).length;
  const uniform = lines.every((line) => Array.from(line).length === length && Array.from(line).every(isRoleChar));
  if (!uniform || (length !== 2 && length !== 4)) return null;
  const nextRaidType: RaidType = length === 2 ? "1-1" : "1-3";
  const nextPartySize = PARTY_SIZES.find((size) => parseInt(size, 10) === lines.length);
  if (!nextPartySize) return null;
  if (nextRaidType === raidType && nextPartySize === partySize) return null;
  return { raidType: nextRaidType, partySize: nextPartySize };
}

export const getGameCount = (raidType: RaidType): number =>
  raidType === "1-1" ? 2 : 4;

export const getRequiredSupporters = (partySize: PartySize, raidType: RaidType): number => {
  const players = parseInt(partySize, 10);
  const games = getGameCount(raidType);
  return (players * games) / 4;
};

interface CharacterCounts {
  mainDealer: number[];
  mainSupporter: number[];
  subDealer: number[];
  subSupporter: number[];
}

function countCharacters(result: GameResult): CharacterCounts {
  const counts: CharacterCounts = {
    mainDealer: new Array(result[0].length).fill(0),
    mainSupporter: new Array(result[0].length).fill(0),
    subDealer: new Array(result[0].length).fill(0),
    subSupporter: new Array(result[0].length).fill(0),
  };
  result.forEach((player) => {
    player.forEach((char, gameIndex) => {
      const isMain = char.includes(MAIN_CHAR_SUFFIX);
      const isDealer = DEALER_CHARS.includes(char.charAt(0));
      if (isMain) {
        if (isDealer) counts.mainDealer[gameIndex]++;
        else counts.mainSupporter[gameIndex]++;
      } else {
        if (isDealer) counts.subDealer[gameIndex]++;
        else counts.subSupporter[gameIndex]++;
      }
    });
  });
  return counts;
}

export function calculateSupporterInfo(
  playerInputs: string[],
  partySize: PartySize,
  raidType: RaidType,
) {
  let supporterCount = 0;
  const lines = parsePlayerLines(playerInputs);
  lines.forEach((line) => {
    line.split("").forEach((char) => {
      if (SUPPORTER_CHARS.includes(char)) supporterCount++;
    });
  });
  const requiredSupporters = getRequiredSupporters(partySize, raidType);
  const difference = supporterCount - requiredSupporters;
  return { supporterCount, requiredSupporters, difference, isDeficient: difference < 0 };
}

function swapCharacters(result: GameResult, player: number, game1: number, game2: number): void {
  [result[player][game1], result[player][game2]] = [result[player][game2], result[player][game1]];
}

function distributeCharacters(result: GameResult, playersData: string[][]): GameResult {
  const games = result[0].length;
  const players = result.length;

  for (let game = 0; game < games; game++) {
    for (let player = 0; player < players; player++) {
      if (result[player][game] === "") {
        const availableChar = playersData[player].find((char) => !result[player].includes(char));
        if (availableChar) result[player][game] = availableChar;
      }
    }
  }

  let iteration = 0;
  const maxIterations = 100;
  while (iteration < maxIterations) {
    iteration++;
    const counts = countCharacters(result);
    const totalSupporters = counts.mainSupporter.map((c, i) => c + counts.subSupporter[i]);
    const mainSupporters = [...counts.mainSupporter];
    const totalMains = counts.mainDealer.map((c, i) => c + counts.mainSupporter[i]);

    const maxSupGame = totalSupporters.indexOf(Math.max(...totalSupporters));
    const minSupGame = totalSupporters.indexOf(Math.min(...totalSupporters));
    const maxMainSupGame = mainSupporters.indexOf(Math.max(...mainSupporters));
    const minMainSupGame = mainSupporters.indexOf(Math.min(...mainSupporters));
    const maxMainsGame = totalMains.indexOf(Math.max(...totalMains));
    const minMainsGame = totalMains.indexOf(Math.min(...totalMains));

    if (
      Math.max(...mainSupporters) - Math.min(...mainSupporters) <= 1 &&
      Math.max(...totalSupporters) - Math.min(...totalSupporters) <= 1 &&
      Math.max(...totalMains) - Math.min(...totalMains) <= 1
    ) {
      break;
    }

    if (Math.max(...mainSupporters) - Math.min(...mainSupporters) > 1) {
      for (let player = 1; player < players; player++) {
        const maxChar = result[player][maxMainSupGame];
        if (SUPPORTER_CHARS.includes(maxChar.charAt(0)) && maxChar.includes(MAIN_CHAR_SUFFIX)) {
          swapCharacters(result, player, maxMainSupGame, minMainSupGame);
          break;
        }
      }
    } else if (Math.max(...totalSupporters) - Math.min(...totalSupporters) > 1) {
      for (let player = 1; player < players; player++) {
        const maxChar = result[player][maxSupGame];
        const minChar = result[player][minSupGame];
        if (
          SUPPORTER_CHARS.includes(maxChar.charAt(0)) &&
          !maxChar.includes(MAIN_CHAR_SUFFIX) &&
          DEALER_CHARS.includes(minChar.charAt(0))
        ) {
          swapCharacters(result, player, maxSupGame, minSupGame);
          break;
        }
      }
    } else if (Math.max(...totalMains) - Math.min(...totalMains) > 1) {
      for (let player = 1; player < players; player++) {
        const maxChar = result[player][maxMainsGame];
        const minChar = result[player][minMainsGame];
        if (
          DEALER_CHARS.includes(maxChar.charAt(0)) &&
          maxChar.includes(MAIN_CHAR_SUFFIX) &&
          DEALER_CHARS.includes(minChar.charAt(0)) &&
          !minChar.includes(MAIN_CHAR_SUFFIX)
        ) {
          swapCharacters(result, player, maxMainsGame, minMainsGame);
          break;
        }
      }
    }
  }
  return result;
}

function arrangeParty(playersData: string[][], games: number, raidType: RaidType, partySize: PartySize): GameResult {
  const result: GameResult = Array(playersData.length).fill(null).map(() => Array(games).fill(""));
  const players = playersData.length;
  for (let i = 0; i < players; i++) {
    let targetGame: number;
    if (raidType === "1-3") {
      if (partySize === "16") targetGame = Math.floor(i / 4);
      else if (partySize === "8") targetGame = Math.floor(i / 2) % games;
      else targetGame = i % games;
    } else {
      if (partySize === "16") targetGame = Math.floor(i / 8);
      else if (partySize === "8") targetGame = Math.floor(i / 4);
      else targetGame = Math.floor(i / 2);
    }
    result[i][targetGame] = playersData[i][0];
  }
  return distributeCharacters([...result], playersData);
}

export interface DistributionOutput {
  result: GameResult | null;
  error: "count" | "invalid" | null;
  errorDetail?: { expected?: number; actual?: number; lines?: string };
}

export function generateDistribution(
  playerInputs: string[],
  raidType: RaidType,
  partySize: PartySize,
): DistributionOutput {
  const games = getGameCount(raidType);
  const lines = parsePlayerLines(playerInputs);
  const expectedPlayers = parseInt(partySize, 10);

  if (lines.length !== expectedPlayers) {
    return { result: null, error: "count", errorDetail: { expected: expectedPlayers, actual: lines.length } };
  }

  const invalidLines = lines
    .map((line, idx) => {
      const chars = line.split("");
      const isValid =
        chars.length === games &&
        chars.every((char) => DEALER_CHARS.includes(char) || SUPPORTER_CHARS.includes(char));
      return isValid ? null : idx + 1;
    })
    .filter((idx): idx is number => idx !== null);

  if (invalidLines.length > 0) {
    return { result: null, error: "invalid", errorDetail: { lines: invalidLines.join(", ") } };
  }

  const playersData = lines.map((line) =>
    line.split("").map((char, index) => `${char}${index === 0 ? MAIN_CHAR_SUFFIX : `(${index})`}`),
  );
  return { result: arrangeParty(playersData, games, raidType, partySize), error: null };
}

// Strip internal tags for display: "ㄷ(M)" -> "ㄷ", "ㅍ(2)" -> "ㅍ".
export function cleanChar(text: string): string {
  return text.replaceAll(MAIN_CHAR_SUFFIX, "").replace(/\([0-9]+\)/g, "");
}

export function isMainChar(text: string): boolean {
  return text.includes(MAIN_CHAR_SUFFIX);
}

export function isDealerChar(text: string): boolean {
  return DEALER_CHARS.includes(text.charAt(0));
}

export function generateRoomCode() {
  return {
    roomCode: Math.random().toString(36).substring(2, 8).toUpperCase(),
    password: Math.floor(1000 + Math.random() * 9000).toString(),
  };
}
