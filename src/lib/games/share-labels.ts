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

/** The text to show on the button right now. */
export function shareCardLabel(locale: string | undefined, copied: boolean): string {
  const labels = shareCardLabels(locale);
  return copied ? labels.copied : labels.share;
}
