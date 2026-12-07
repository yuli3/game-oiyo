# Tribunal: claude/share-card-i18n, 2026-12-07

> Three accusers looked at the change: one on the helper and its test, and two integration accusers who split the 79 component and page files between them. One judge then ruled on every accusation. In total there were 15 accusations, and 6 were confirmed as weak. The 79 files exceed the skill's 40-file limit, so the components were reviewed in these two integration halves instead of one accuser per file.

## Verdict: the spots that were genuinely weak

The helper is sound. All six findings come from applying the mechanical swap too broadly or not broadly enough.

- **[major] DarkestTorch.tsx:589.** `handleShare` copies plain text, not a card image, but the button was relabelled "Share result card".
  _Fixed:_ the button now uses the new `shareTextLabel` ("Share result" / "기록 공유"), localized in 6 languages.
- **[major] FrostpunkRing.tsx:691.** Same problem: a plain-text share was labelled as a result card.
  _Fixed:_ it now uses `shareTextLabel`.
- **[major] viking-longship.astro:52.** The page rendered `<VikingLongship />` without a locale, and the component defaults to `"ko"`, so every locale still saw Korean.
  _Fixed:_ the page now passes `locale={locale}`.
- **[minor] Kurodoko.tsx:589 and WaterSort.tsx:754.** The challenge-link button next to the card button still hard-coded "링크 복사됨!" / "챌린지 공유" in every locale.
  _Fixed:_ it now uses the new `challengeLinkLabel`.
- **[major, follow-up] ConnectFour.tsx:415-422 and the same pattern elsewhere.** When the clipboard copy fails, the code downloads the card instead but still sets `copied`, so the button says "Copied!" after a download. This predates the change. Fixing it means changing behaviour in many games, which is outside the scope of a label-localization PR.
  _Follow-up:_ add a "saved" state to the share flow.

## Full transcript, condensed

- **c2: type the table as `Record<Locale>`.** Defended. A test loops over every locale, and callers pass mixed locale types.
- **c3: no-break space in French.** Defended. The repo uses a plain space in about 113 French strings.
- **c4: "Partager la carte" is ambiguous.** Defended. The repo already uses that wording, and the result screen gives context.
- **c5: the returned object is mutable.** Defended. It is readonly only at the type level, and no caller mutates it.
- **c6: weak tests.** Defended. The tests cover the goal. Since then, non-empty checks were added for the two new tables.
- **a4: "✓" dropped from three labels.** Defended. The label text itself changes, so success is still signalled.
- **b3: ShadowArchitect has two labels for one action.** Defended. This predates the change, and the second button was already localized.
- **b5: the MallowIsle toolbar may crowd.** Defended. The label shows only at 640 px and wider, where it fits.
