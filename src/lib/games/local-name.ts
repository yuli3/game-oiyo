import { GAME_NAME_TEXT, type NameLocale } from "./text/game-names";

/** Korean page → Korean field; other pages → the table entry for the English field, else English. */
export function localName(locale: string, ko: string, en: string): string {
  if (locale === "ko") return ko;
  return GAME_NAME_TEXT[en]?.[locale as NameLocale] ?? en;
}
