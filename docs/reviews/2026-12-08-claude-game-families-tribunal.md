# Tribunal: claude/game-families, 2026-12-08

> The tribunal runs in three stages: haters accuse, judges defend, and the verdict keeps what the judges could not defend.
> It reviewed 4 changed files plus one cross-file pass.
> There were 24 accusations, and 12 were confirmed weak: 4 by an integration hater and a GameGuide hater, 5 by the families data hater and 7 by the test hater.

## ⚖️ Verdict: genuinely weak spots

The data and the page wiring work. The main fault was a design collision between two parts of the change:
- GameGuide gained a family block that lists every sibling.
- getGameRecommendations, rendered right under that block, was changed to put the same siblings first.

As a result, every family page linked each sibling twice. Across 66 member pages, 118 of the recommendation slots went to siblings already listed. Two angles also described their games wrongly. The tests checked the data module but not the view the page renders.

- **[major] game-recommendations.ts step 0 → GameGuide.astro family block** (c1, g1, i1): siblings appeared twice on every family page. For word-puzzles, 5 of the 6 recommendation tiles repeated the family list.
  _Fix (done):_
  - Removed the sibling-first step.
  - `getGameRecommendations` takes an `exclude` list, and GameGuide passes the sibling slugs from the family block, so the grid only shows games the page doesn't already link.
  - A test checks that every member page gets 6 recommendations with no sibling repeated.
- **[major] game-families.ts ice-races** (f1): the ice-road angle said "car" and the family blurb said "frozen river" in all six locales. The game is a heavy truck on a frozen lake, and the truck's weight is the mechanic. ice-sledge is on a stream.
  _Fix (done):_
  - The angle now says a heavy truck on a frozen lake, and names the wave under the ice.
  - The blurb now says frozen water (a lake or a stream), in all six locales.
- **[minor] game-families.ts word-waffle / letter-swap** (f2): each angle claimed a fact that is true of both games (15 swaps, stars from the swaps left).
  _Fix (done):_ each angle now states the real difference.
  - word-waffle: fixed boards that can be replayed any time.
  - letter-swap: one board a day, set by the date, and a 3×3 grid in Korean.
- **[minor] game-families.ts English/zh copy** (f4):
  - "Wave defence" sat next to the id `wave-defense`, and "Tower defence" was used on a page titled Tower Defense.
  - The zh name "3D 切切" is not natural Chinese.
  _Fix (done):_
  - The file now uses American spelling (defense, color, neighbor, memorize, story).
  - The zh name is now "3D 切割".
- **[minor] GameGuide.astro heading ko "같은 가족 게임"** (g2): "가족" reads as human kin.
  _Fix (done):_ the heading is now "같은 계열 게임".
- **[minor] game-families.test.ts, no test of the rendered family view** (t1).
  _Fix (done):_
  - The view logic moved into `getFamilyView(slug, locale)` in game-families.ts, and GameGuide only renders it.
  - Tests check, for every member in every locale: the same members in family order, exactly one current entry, the exact hrefs, names, angles and sibling list.
  - Tests check that the view is null for games outside every family.
- **[minor] page check `/locales\.map\(/` was weak** (t2).
  _Fix (done):_ the check now requires `return locales.map(` and a `<GameGuide` render in every member page.
- **[minor] count/truncation path untested** (t4).
  _Fix (done):_
  - The sibling-first step is gone.
  - New tests cover `exclude` inside the curated cluster with count 3 (order kept), and full six-slot fills for every member.
- **[minor] locale checks only caught Hangul leaks** (t6).
  _Fix (done):_
  - ko must contain Hangul.
  - zh must contain Han characters and no kana.
  - ja must contain kana or kanji.
  - fr and es blurbs may not copy English or each other.
- **[minor] sibling order contract unchecked** (t7).
  _Fix (done):_ for every member, the siblings must equal the family order minus the game itself, and `getGameFamily(slug).id` must be the owning family.

## 📜 Full transcript (hate + defense per file)

### src/lib/games/game-recommendations.ts
- **[major] c1, step 0 vs the GameGuide family block**
  - 🔥 Hater: siblings already listed in the family block fill the top of the grid again.
  - ⚖️ Judge (❌ not defended): GameGuide is the only caller and always renders the block, so the duplication has no use.
- **[major] c2, siblings uncapped ahead of the curated picks**
  - 🔥 Hater: the curated picks get pushed out.
  - ⚖️ Judge (✅ defended): the only caller asks for 6, and the largest family leaves 1 outside slot. The real harm is the duplication in c1.
- **[minor] c3, different eligibility filters**
  - 🔥 Hater: the two places use different filters.
  - ⚖️ Judge (✅ defended): the tests guarantee every member is in the catalog and has every angle, so the filters cannot diverge.
- **[minor] c4, redundant self-exclusion**
  - ⚖️ Judge (✅ defended): harmless, and it mirrors the curated loop.
- **[major] i1, cross-file: recommendations → GameGuide**
  - 🔥 Hater: same as c1, measured at 118 duplicate slots and 14 pages losing 3 or more of 6.
  - ⚖️ Judge (❌ not defended): checked at both ends.

### src/components/GameGuide.astro
- **[major] g1, siblings shown twice**
  - ⚖️ Judge gave no answer; treated as confirmed. It is the same finding as c1.
- **[minor] g2, ko "같은 가족 게임"**
  - ⚖️ Judge (❌ not defended): reads as translated; the repo's own copy uses "계열".
- **[minor] g3, `family!` non-null assertions**
  - ⚖️ Judge (✅ defended): guarded by `showFamily`.
  - Removed anyway by the `getFamilyView` refactor.

### src/lib/games/game-families.ts
- **[major] f1, ice-road car/river**
  - ⚖️ Judge (❌ not defended): a factual error against `ice-road.ts`, the page and the component.
- **[major] f2, waffle/letter-swap angles**
  - ⚖️ Judge (✅ defended, but agreed weak): nothing in them is false, but they don't say how the games differ.
- **[minor] f3, word-groups "up to three mistakes" vs "before the fourth"**
  - ⚖️ Judge (✅ defended): both say the same thing. Left as is.
- **[minor] f4, British spelling and the zh name**
  - ⚖️ Judge (❌ not defended): "defence" has no precedent on the site and clashes with the nearby text; "切切" is unnatural.
- **[minor] f5, positional `t()` helper**
  - ⚖️ Judge (✅ defended): a deliberate trade-off for brevity, and no swap was found. Left as is, though the new script test now catches ja/zh swaps.

### src/lib/games/game-families.test.ts
- **t1, no view test**
  - ⚖️ Judge (✅ defended, but agreed weak): the repo doesn't render .astro in tests, but the logic could be a tested helper.
- **t2, weak page regex**
  - ⚖️ Judge (✅ defended, but agreed weak).
- **t3, "unchanged" without a baseline**
  - ⚖️ Judge (✅ defended). Strengthened anyway: the full before and after lists must be equal.
- **t4, truncation untested**
  - ⚖️ Judge (✅ defended, but agreed weak).
- **t5, `toContain` without order**
  - ⚖️ Judge (✅ defended). The test was replaced by an exact-order check.
- **t6, script checks**
  - ⚖️ Judge (✅ defended, but agreed weak).
- **t7, sibling order contract**
  - ⚖️ Judge (✅ defended, but agreed weak).
