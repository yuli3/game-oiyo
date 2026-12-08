import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { copyOrDownloadShareCard } from "./share-card";
import { SHARE_CARD_SAVED_LABELS, shareCardLabel, shareCardSavedLabel, SHARE_CARD_LABELS } from "./share-labels";
import { locales } from "../i18n";

function fakeCanvas() {
  return {
    toBlob: vi.fn((cb: (b: Blob | null) => void) => cb(new Blob(["png"], { type: "image/png" }))),
    toDataURL: vi.fn(() => "data:image/png;base64,AAAA"),
  } as unknown as HTMLCanvasElement & { toDataURL: ReturnType<typeof vi.fn> };
}

function fakeDocument() {
  const anchor = { href: "", download: "", click: vi.fn() };
  const doc = {
    createElement: vi.fn(() => anchor),
    body: { appendChild: vi.fn(), removeChild: vi.fn() },
  };
  vi.stubGlobal("document", doc);
  return { doc, anchor };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("copyOrDownloadShareCard", () => {
  it("returns copied and downloads nothing when the clipboard accepts the image", async () => {
    const write = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { write } });
    vi.stubGlobal("ClipboardItem", class { constructor(public items: unknown) {} });
    const { anchor } = fakeDocument();
    const canvas = fakeCanvas();

    await expect(copyOrDownloadShareCard(canvas, "card.png")).resolves.toBe("copied");
    expect(write).toHaveBeenCalledTimes(1);
    expect(anchor.click).not.toHaveBeenCalled();
    expect(canvas.toDataURL).not.toHaveBeenCalled();
  });

  it("returns downloaded and saves the PNG when the clipboard refuses", async () => {
    vi.stubGlobal("navigator", { clipboard: { write: vi.fn(async () => { throw new Error("denied"); }) } });
    vi.stubGlobal("ClipboardItem", class { constructor(public items: unknown) {} });
    const { anchor } = fakeDocument();

    await expect(copyOrDownloadShareCard(fakeCanvas(), "card.png")).resolves.toBe("downloaded");
    expect(anchor.click).toHaveBeenCalledTimes(1);
    expect(anchor.download).toBe("card.png");
  });

  it("returns downloaded when the browser has no image clipboard at all", async () => {
    vi.stubGlobal("navigator", {});
    const { anchor } = fakeDocument();

    await expect(copyOrDownloadShareCard(fakeCanvas())).resolves.toBe("downloaded");
    expect(anchor.click).toHaveBeenCalledTimes(1);
    expect(anchor.download).toBe("oiyo-arcade-result.png");
  });
});

describe("saved-as-image label", () => {
  const HANGUL = /[가-힣]/;

  it("covers every site locale, Korean only in Korean, and never says copied", () => {
    for (const locale of locales) {
      const text = SHARE_CARD_SAVED_LABELS[locale];
      expect(text, locale).toBeTruthy();
      expect(HANGUL.test(text), locale).toBe(locale === "ko");
      expect(text).not.toBe(SHARE_CARD_LABELS[locale].copied);
    }
    expect(shareCardSavedLabel("ko")).toBe("이미지로 저장했어요");
    expect(shareCardSavedLabel("xx")).toBe(SHARE_CARD_SAVED_LABELS.en);
  });

  it("shareCardLabel says copied only after a copy", () => {
    expect(shareCardLabel("en", "copied")).toBe(SHARE_CARD_LABELS.en.copied);
    expect(shareCardLabel("en", "downloaded")).toBe(SHARE_CARD_SAVED_LABELS.en);
    expect(shareCardLabel("en", null)).toBe(SHARE_CARD_LABELS.en.share);
  });
});

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(tsx?|jsx?)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

describe("share-card download fallback (regression)", () => {
  it("no component sets a copied flag right after downloading the card instead", () => {
    const offenders: string[] = [];
    // A setter whose name says "copied" (setShareCardCopied, setCopied, setCardCopied...) set to true,
    // or any status setter set to "copied".
    const copiedTrue = /\bset\w*Copied\w*\(\s*true\s*\)|\bset\w*\(\s*["']copied["']\s*\)/;
    for (const file of sourceFiles("src/components")) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, i) => {
        if (!line.includes("downloadShareCard(") || /^\s*import\b/.test(line)) return;
        const after = lines.slice(i, i + 6).join("\n");
        if (copiedTrue.test(after)) offenders.push(`${file}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
