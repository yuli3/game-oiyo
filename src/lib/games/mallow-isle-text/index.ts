import type { IdleText } from "./types";

export type { IdleText } from "./types";

const LOADERS: Record<string, () => Promise<{ default: IdleText }>> = {
  ko: () => import("./ko"),
  en: () => import("./en"),
  ja: () => import("./ja"),
  zh: () => import("./zh"),
  fr: () => import("./fr"),
  es: () => import("./es"),
};

/** Only the reader's own language is downloaded. */
export const loadIdleText = async (locale: string): Promise<IdleText> => (await (LOADERS[locale] ?? LOADERS.en)()).default;
