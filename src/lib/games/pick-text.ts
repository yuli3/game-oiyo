/**
 * Six-language pick for short UI strings (2026-12-26).
 *
 * Many game components were written as `isKo ? '한국어' : 'English'`, so ja/zh/fr/es
 * players saw English. `pickText(locale, { ko, en, ja, zh, fr, es })` keeps the same
 * inline style; a missing language falls back to English.
 */
export type PickTextTable = { ko: string; en: string; ja?: string; zh?: string; fr?: string; es?: string };

export function pickText(locale: string, text: PickTextTable): string {
  return (text as Record<string, string | undefined>)[locale] || text.en;
}
