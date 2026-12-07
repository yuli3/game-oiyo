import { describe, expect, it } from "vitest";
import { locales } from "../i18n";
import { SHARE_CARD_LABELS, shareCardLabel, shareCardLabels } from "./share-labels";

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
