import { explainPlaceDecoration, type Decoration, type DecorationType, type MallowIsleSave } from "./mallow-isle";
import { mixSeed } from "./stage-variety";

/**
 * Neighbour wishes (2026-12-28): one small request at a time, so there is always something to do from the first
 * second. The fox, the bear and the cat take turns asking for flowers, a tree or a bench at a marked spot. Wishes
 * never expire and nothing is lost by ignoring them.
 */

export type Neighbour = "fox" | "bear" | "cat";
export const NEIGHBOUR_HOME: Record<Neighbour, readonly [number, number]> = {
  fox: [-1.5, 1.3],
  bear: [4.7, 2.8],
  cat: [2.8, -5.6],
};
const ORDER: readonly Neighbour[] = ["fox", "bear", "cat"];
const FIRST_WANTS: readonly DecorationType[] = ["flowers", "tree", "bench"];

export interface IsleWish {
  readonly number: number;
  readonly who: Neighbour;
  readonly want: DecorationType;
  readonly x: number;
  readonly z: number;
}

export const COTTAGE_SPOT = { x: 2.8, z: -1.2, radius: 2.35 } as const;
/** How close to the mark still counts. */
export const WISH_REACH = 1.9;
/** Marks stay this far from the middle of a growing bed. */
const BED_ROOM = 1.8;
export const WISH_STORE_KEY = "oiyo:mallow-isle:wishes:v1";

/** The path from the beach to the cottage door, as x for a given z. The ground shader draws the same line. */
export function islePathX(z: number): number {
  const t = Math.min(1, Math.max(0, (5.4 - z) / 5.4));
  return 1.65 * t * t * (3 - 2 * t) + Math.sin(z * 1.1) * 0.16;
}

function onPathOrHouse(x: number, z: number): boolean {
  if (Math.hypot(x - COTTAGE_SPOT.x, z - COTTAGE_SPOT.z) < COTTAGE_SPOT.radius) return true;
  return z > -0.3 && Math.abs(x - islePathX(z)) < 0.95;
}

/** The next request for this island, or null when there is no room left for it. */
export function makeIsleWish(decorations: Decoration[], number: number, beds: readonly (readonly [number, number])[] = []): IsleWish | null {
  const seed = mixSeed(6_113, number + 1);
  const who = ORDER[number % ORDER.length];
  const want = number < 3 ? FIRST_WANTS[number] : FIRST_WANTS[seed % 3];
  const [homeX, homeZ] = NEIGHBOUR_HOME[who];
  // Start on the side that faces the path, so the mark is on screen, then look around.
  const facing = Math.atan2(3.4 - homeZ, -homeX);
  const turn = number < 3 ? 0 : (seed % 628) / 100;
  for (let ring = 0; ring < 9; ring += 1) {
    for (let step = 0; step < 14; step += 1) {
      const side = step % 2 ? 1 : -1;
      const angle = facing + turn + side * Math.ceil(step / 2) * 0.45;
      const reach = 1.7 + ring * 0.75;
      const x = Number((homeX + Math.cos(angle) * reach).toFixed(2));
      const z = Number((homeZ + Math.sin(angle) * reach).toFixed(2));
      if (beds.some(([bx, bz]) => Math.hypot(bx - x, bz - z) < BED_ROOM) || onPathOrHouse(x, z) || explainPlaceDecoration(decorations, want, x, z)) continue;
      return { number, who, want, x, z };
    }
  }
  return null;
}

/** True when the newest decoration is what was asked for, near the mark. */
export function isleWishGranted(wish: IsleWish, save: Pick<MallowIsleSave, "decorations">): boolean {
  const last = save.decorations[save.decorations.length - 1];
  return Boolean(last) && last.type === wish.want && Math.hypot(last.x - wish.x, last.z - wish.z) <= WISH_REACH;
}

export function loadWishCount(): number {
  try {
    const value = Number(window.localStorage.getItem(WISH_STORE_KEY));
    return Number.isInteger(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function storeWishCount(count: number): void {
  try {
    window.localStorage.setItem(WISH_STORE_KEY, String(count));
  } catch {
    // Storage blocked: the count lasts for this visit.
  }
}

interface WishWords {
  names: Record<Neighbour, string>;
  ask: Record<DecorationType, string>;
  /** On the card: press it to turn toward the mark. */
  show: string;
  thanks: (name: string) => string;
  /** How comfort goes up, under a comfort goal. */
  raise: string;
}

const WORDS: Record<string, WishWords> = {
  ko: {
    names: { fox: "여우", bear: "곰", cat: "고양이" },
    ask: { flowers: "반짝이는 자리에 꽃을 심어 줄래?", tree: "반짝이는 자리에 나무를 심어 줄래?", bench: "반짝이는 자리에 벤치를 놓아 줄래?" },
    show: "자리 보기", thanks: (name) => `${name}: 정말 고마워!`, raise: "꽃 +4 · 나무 +8 · 벤치 +12",
  },
  en: {
    names: { fox: "Fox", bear: "Bear", cat: "Cat" },
    ask: { flowers: "Could you plant flowers on the glowing spot?", tree: "Could you plant a tree on the glowing spot?", bench: "Could you put a bench on the glowing spot?" },
    show: "Show me", thanks: (name) => `${name}: Thank you so much!`, raise: "Flowers +4 · Tree +8 · Bench +12",
  },
  ja: {
    names: { fox: "キツネ", bear: "クマ", cat: "ネコ" },
    ask: { flowers: "光っている場所に花を植えてくれる?", tree: "光っている場所に木を植えてくれる?", bench: "光っている場所にベンチを置いてくれる?" },
    show: "場所を見る", thanks: (name) => `${name}: ありがとう!`, raise: "花 +4 · 木 +8 · ベンチ +12",
  },
  zh: {
    names: { fox: "狐狸", bear: "小熊", cat: "小猫" },
    ask: { flowers: "能在发光的地方种些花吗？", tree: "能在发光的地方种棵树吗？", bench: "能在发光的地方放一张长椅吗？" },
    show: "看看位置", thanks: (name) => `${name}：太谢谢你了！`, raise: "花 +4 · 树 +8 · 长椅 +12",
  },
  fr: {
    names: { fox: "Renard", bear: "Ours", cat: "Chat" },
    ask: { flowers: "Tu veux bien planter des fleurs là où ça brille ?", tree: "Tu veux bien planter un arbre là où ça brille ?", bench: "Tu veux bien poser un banc là où ça brille ?" },
    show: "Voir l'endroit", thanks: (name) => `${name} : merci beaucoup !`, raise: "Fleurs +4 · Arbre +8 · Banc +12",
  },
  es: {
    names: { fox: "Zorro", bear: "Oso", cat: "Gato" },
    ask: { flowers: "¿Plantas unas flores donde brilla?", tree: "¿Plantas un árbol donde brilla?", bench: "¿Pones un banco donde brilla?" },
    show: "Ver el sitio", thanks: (name) => `${name}: ¡muchas gracias!`, raise: "Flores +4 · Árbol +8 · Banco +12",
  },
};

export function isleWishText(locale: string): WishWords {
  return WORDS[locale] ?? WORDS.en;
}
