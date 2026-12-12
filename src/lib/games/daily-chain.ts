import type { Locale } from "../i18n";

export interface DailyPuzzleChainItem {
  slug: string;
  /** Key passed to daily-calendar.ts (`oiyo_daily_clears_<calendarSlug>`). Kept identical to existing keys to preserve user records. */
  calendarSlug: string;
  label: Record<Locale, string>;
}

/**
 * 2026-12-12: Flagship daily puzzle chain linking the Tier 1 directory-distributed
 * daily games so players arriving from Listdle / Dailydle chain into a second game.
 */
export const DAILY_PUZZLE_CHAIN: readonly DailyPuzzleChainItem[] = [
  {
    slug: "tents-and-trees",
    calendarSlug: "tents",
    label: {
      ko: "텐트와 나무",
      en: "Tents & Trees",
      ja: "テントと木",
      zh: "帐篷与树",
      fr: "Tentes et Arbres",
      es: "Tiendas y Árboles",
    },
  },
  {
    slug: "word-groups",
    calendarSlug: "word-groups",
    label: {
      ko: "네 묶음",
      en: "Four Groups",
      ja: "四つのグループ",
      zh: "四组词",
      fr: "Quatre groupes",
      es: "Cuatro grupos",
    },
  },
  {
    slug: "domino-logic",
    calendarSlug: "domino-logic",
    label: {
      ko: "도미노 칸 맞추기",
      en: "Domino Cells",
      ja: "ドミノのマス",
      zh: "多米诺填格",
      fr: "Cases de dominos",
      es: "Casillas de dominó",
    },
  },
  {
    slug: "word-waffle",
    calendarSlug: "word-waffle",
    label: {
      ko: "단어 와플",
      en: "Word Waffle",
      ja: "ワードワッフル",
      zh: "文字华夫饼",
      fr: "Word Waffle",
      es: "Word Waffle",
    },
  },
  {
    slug: "five-letter-guess",
    calendarSlug: "five-letter-guess",
    label: {
      ko: "다섯 글자 맞히기",
      en: "Five Letter Guess",
      ja: "5文字ワード当て",
      zh: "五字母猜词",
      fr: "Mot en 5 lettres",
      es: "Palabra de 5 letras",
    },
  },
] as const;

export function pickNextDailyPuzzle(
  currentSlug: string,
  completedRouteSlugs: ReadonlySet<string>,
  chain: readonly DailyPuzzleChainItem[] = DAILY_PUZZLE_CHAIN,
): DailyPuzzleChainItem | null {
  if (chain.length === 0) return null;
  const idx = chain.findIndex((item) => item.slug === currentSlug);
  const start = idx >= 0 ? idx + 1 : 0;

  for (let offset = 0; offset < chain.length; offset++) {
    const candidate = chain[(start + offset) % chain.length];
    if (candidate.slug !== currentSlug && !completedRouteSlugs.has(candidate.slug)) {
      return candidate;
    }
  }

  for (let offset = 0; offset < chain.length; offset++) {
    const candidate = chain[(start + offset) % chain.length];
    if (candidate.slug !== currentSlug) return candidate;
  }

  return chain[0];
}

export interface TentsDailyShareInput {
  title: string;
  dateKey: string;
  size: number;
  trees: number;
  streak?: number;
  url: string;
}

export function buildTentsDailyShareText(input: TentsDailyShareInput): string {
  const streakPart = input.streak && input.streak > 0 ? ` · 🔥${input.streak}` : "";
  return [
    `⛺ OIYO ${input.title} · ${input.dateKey}`,
    `🌲×${input.trees} · ${input.size}×${input.size}${streakPart}`,
    input.url,
  ].join("\n");
}

export interface WaffleShareCell {
  status: "correct" | "present" | "absent";
}

export interface WaffleShareInput {
  title: string;
  stars: number;
  swapsRemaining: number;
  grid: ReadonlyArray<ReadonlyArray<WaffleShareCell | null>>;
  url: string;
}

export function buildWaffleShareText(input: WaffleShareInput): string {
  const starCount = Math.max(0, Math.min(5, Math.floor(input.stars)));
  const starsLine = starCount > 0 ? "⭐".repeat(starCount) : "☆";
  const rows = input.grid.map((row) =>
    row
      .map((cell) => {
        if (!cell) return "⬛";
        if (cell.status === "correct") return "🟩";
        if (cell.status === "present") return "🟨";
        return "⬜";
      })
      .join(""),
  );
  return [
    `🧇 OIYO ${input.title} ${starsLine} (${input.swapsRemaining})`,
    ...rows,
    input.url,
  ].join("\n");
}
