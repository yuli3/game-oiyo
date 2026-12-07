/**
 * Labels for the result-card share button and its "copied" state, in every site locale.
 *
 * Many games hard-coded the Korean "공유 카드" / "복사됨!" pair, so English, Japanese,
 * French, Spanish and Chinese players saw Korean on the result screen. Games call
 * `shareCardLabels(locale)` instead of writing their own pair.
 */
export interface ShareCardLabels {
  /** Button text before the card is copied. */
  share: string;
  /** Button text for a moment after the card is copied. */
  copied: string;
}

export const SHARE_CARD_LABELS = {
  ko: { share: "결과 카드 공유", copied: "복사했어요!" },
  en: { share: "Share result card", copied: "Copied!" },
  ja: { share: "結果カードを共有", copied: "コピーしました！" },
  fr: { share: "Partager la carte", copied: "Copié !" },
  es: { share: "Compartir tarjeta", copied: "¡Copiado!" },
  zh: { share: "分享结果卡", copied: "已复制！" },
} as const satisfies Record<string, ShareCardLabels>;

type KnownLocale = keyof typeof SHARE_CARD_LABELS;

function isKnownLocale(locale: string): locale is KnownLocale {
  return Object.prototype.hasOwnProperty.call(SHARE_CARD_LABELS, locale);
}

/** The share/copied pair for `locale`; unknown locales get English. */
export function shareCardLabels(locale: string | undefined): ShareCardLabels {
  return locale && isKnownLocale(locale) ? SHARE_CARD_LABELS[locale] : SHARE_CARD_LABELS.en;
}

/**
 * Button text for a moment after the card was saved as an image file because the
 * clipboard refused it. The button must not say "copied" then.
 */
export const SHARE_CARD_SAVED_LABELS = {
  ko: "이미지로 저장했어요",
  en: "Saved as image",
  ja: "画像として保存しました",
  fr: "Image enregistrée",
  es: "Imagen guardada",
  zh: "已保存为图片",
} as const satisfies Record<KnownLocale, string>;

/** The "saved as image" text for `locale`; unknown locales get English. */
export function shareCardSavedLabel(locale: string | undefined): string {
  return locale && isKnownLocale(locale) ? SHARE_CARD_SAVED_LABELS[locale] : SHARE_CARD_SAVED_LABELS.en;
}

/**
 * The text to show on the button right now. `state` is `true`/`"copied"` after a clipboard
 * copy, `"downloaded"` after the PNG fallback, and `false`/`null` otherwise.
 */
export function shareCardLabel(
  locale: string | undefined,
  state: boolean | "copied" | "downloaded" | null
): string {
  if (state === "downloaded") return shareCardSavedLabel(locale);
  const labels = shareCardLabels(locale);
  return state ? labels.copied : labels.share;
}

/** Labels for a button that copies the result as plain text (no card image). */
export const SHARE_TEXT_LABELS = {
  ko: { share: "기록 공유", copied: "복사했어요!" },
  en: { share: "Share result", copied: "Copied!" },
  ja: { share: "記録を共有", copied: "コピーしました！" },
  fr: { share: "Partager le résultat", copied: "Copié !" },
  es: { share: "Compartir resultado", copied: "¡Copiado!" },
  zh: { share: "分享成绩", copied: "已复制！" },
} as const satisfies Record<string, ShareCardLabels>;

/** Labels for a button that copies a challenge link for a friend to play the same board. */
export const CHALLENGE_LINK_LABELS = {
  ko: { share: "챌린지 공유", copied: "링크를 복사했어요!" },
  en: { share: "Share challenge", copied: "Link copied!" },
  ja: { share: "チャレンジを共有", copied: "リンクをコピーしました！" },
  fr: { share: "Partager le défi", copied: "Lien copié !" },
  es: { share: "Compartir reto", copied: "¡Enlace copiado!" },
  zh: { share: "分享挑战", copied: "链接已复制！" },
} as const satisfies Record<string, ShareCardLabels>;

function pick(table: Record<KnownLocale, ShareCardLabels>, locale: string | undefined, copied: boolean): string {
  const labels = locale && isKnownLocale(locale) ? table[locale] : table.en;
  return copied ? labels.copied : labels.share;
}

/** Text for a plain-text result share button right now. */
export function shareTextLabel(locale: string | undefined, copied: boolean): string {
  return pick(SHARE_TEXT_LABELS, locale, copied);
}

/** Text for a challenge-link button right now. */
export function challengeLinkLabel(locale: string | undefined, copied: boolean): string {
  return pick(CHALLENGE_LINK_LABELS, locale, copied);
}
