import { describe, expect, it } from "vitest";
import { locales } from "../i18n";
import {
  CHALLENGE_LINK_LABELS,
  SHARE_CARD_LABELS,
  SHARE_TEXT_LABELS,
  challengeLinkLabel,
  shareCardLabel,
  shareCardLabels,
  shareTextLabel,
} from "./share-labels";

const HANGUL = /[가-힣]/;

describe("shareCardLabels", () => {
  it("covers every site locale", () => {
    for (const locale of locales) {
      expect(SHARE_CARD_LABELS[locale], locale).toBeDefined();
    }
  });

  it("shows Korean only in Korean", () => {
    for (const locale of locales) {
      const { share, copied } = shareCardLabels(locale);
      expect(HANGUL.test(share), `${locale} share`).toBe(locale === "ko");
      expect(HANGUL.test(copied), `${locale} copied`).toBe(locale === "ko");
    }
  });

  it("falls back to English for an unknown or missing locale", () => {
    expect(shareCardLabels("xx")).toEqual(SHARE_CARD_LABELS.en);
    expect(shareCardLabels(undefined)).toEqual(SHARE_CARD_LABELS.en);
    expect(shareCardLabels("toString")).toEqual(SHARE_CARD_LABELS.en);
  });

  it("picks the copied text only while copied", () => {
    expect(shareCardLabel("ja", false)).toBe(SHARE_CARD_LABELS.ja.share);
    expect(shareCardLabel("ja", true)).toBe(SHARE_CARD_LABELS.ja.copied);
  });
});

describe("text-share and challenge-link labels", () => {
  const tables = { text: SHARE_TEXT_LABELS, challenge: CHALLENGE_LINK_LABELS } as const;

  it("cover every site locale, Korean only in Korean, never empty", () => {
    for (const [name, table] of Object.entries(tables)) {
      for (const locale of locales) {
        const entry = (table as Record<string, { share: string; copied: string }>)[locale];
        expect(entry, `${name} ${locale}`).toBeDefined();
        for (const text of [entry.share, entry.copied]) {
          expect(text.length, `${name} ${locale}`).toBeGreaterThan(0);
          expect(HANGUL.test(text), `${name} ${locale} ${text}`).toBe(locale === "ko");
        }
      }
    }
  });

  it("pick share or copied and fall back to English", () => {
    expect(shareTextLabel("fr", false)).toBe(SHARE_TEXT_LABELS.fr.share);
    expect(shareTextLabel("xx", true)).toBe(SHARE_TEXT_LABELS.en.copied);
    expect(challengeLinkLabel("zh", true)).toBe(CHALLENGE_LINK_LABELS.zh.copied);
    expect(challengeLinkLabel(undefined, false)).toBe(CHALLENGE_LINK_LABELS.en.share);
  });
});
