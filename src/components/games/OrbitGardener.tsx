import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, FastForward, Flower2, Layers, Minus, Play, Plus, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { Locale } from '../../lib/i18n';
import {
  GARDEN_STAGE_COUNT,
  canLaunch,
  canPlant,
  canPrune,
  emptyPlan,
  gardenDailyStage,
  gardenScore,
  gardenStage,
  gardenStars,
  isGardenPlan,
  launchGarden,
  resumeGarden,
  orbitsOverlap,
  plantFlower,
  pruneFlower,
  scorchedWorlds,
  seedsLeft,
  struckWorlds,
  worldHealth,
  type GardenFate,
  type GardenOutcome,
  type GardenPlan,
  type GardenStage,
} from '../../lib/games/orbit-gardener';
import {
  emptyGardenSave,
  gardenUnlockedStage,
  loadGardenSave,
  recordGardenDaily,
  recordGardenStage,
  storeGardenSave,
  totalGardenStars,
  type GardenSave,
} from '../../lib/games/orbit-gardener-save';
import { createOrbitGardenerSfx, type OrbitGardenerSfx } from '../../lib/games/orbit-gardener-sfx';
import { createHaptics, readHapticsEnabled, type Haptics, type HapticKind } from '../../lib/games/haptics';
import { usePrefersReducedMotion } from '../../lib/games/reduced-motion';
import { getTodayDateStr, recordDailyPuzzleClear } from '../../lib/games/daily-calendar';
import { challengeLinkLabel, shareTextLabel } from '../../lib/games/share-labels';
import { useClipboardShare } from '../../lib/games/use-clipboard-share';
import { savePrototypeResult } from '../../lib/games/prototype-result-bridge';
import { recordAchievementEvent } from '../../lib/games/records';
import OrbitGardenerCanvas, { type GardenBoardEvent, type GardenBoardEventKind } from './OrbitGardenerCanvas';

/* ────────────────────────────────────────────────────────────────────────────
 * Orbit Gardener (2026-12-14, rebuilt from the static prototype to the indie bar).
 *
 * Hook: every flower you plant drags its planet closer to the sun, so you
 * garden three worlds without letting their orbits collide. Plant every seed
 * (each planet has a need and a cap), launch, and keep the garden turning to
 * the harvest day: no planet may wither, touch another, cross the scorch line
 * or the asteroid belt. Rules: lib/games/orbit-gardener.ts (pure, seeded; 16
 * stages in 4 chapters + a daily). Save: orbit-gardener-save.ts under
 * oiyo:orbit-gardener:v1 (stars, best, the garden being planted, dailies,
 * mute). Sound: orbit-gardener-sfx.ts.
 *
 * Board: OrbitGardenerCanvas draws the greenhouse; a tap near a planet picks
 * it. Under the board, the planets are a role="grid" row of buttons (arrows
 * move, Enter picks), then Prune / Plant / Launch. Keys: 1-3 pick a planet,
 * ArrowUp or + plants, ArrowDown or - prunes, L launches, F runs fast, M
 * mutes. Every move is read out through the aria-live status line.
 * ──────────────────────────────────────────────────────────────────────────── */

const SLUG = 'orbit-gardener';
/** Days a second while a garden turns, normal and fast. */
const SPEED = { normal: 6, fast: 24 } as const;

type Mode = { kind: 'stage'; n: number } | { kind: 'daily'; day: string };
type Phase = 'planning' | 'running' | 'over';

interface Copy {
  title: string;
  hook: string;
  stage: (n: number) => string;
  chapter: (n: number) => string;
  chapterNames: readonly [string, string, string, string];
  daily: string;
  stages: string;
  dailyOf: (day: string) => string;
  goal: (seeds: number, days: number) => string;
  howTouch: string;
  howMouse: string;
  seeds: string;
  seedsLeft: (n: number) => string;
  harvestOn: (d: number) => string;
  dayOf: (d: number, total: number) => string;
  worlds: readonly [string, string, string];
  flowers: (n: number) => string;
  needMax: (need: number, cap: number) => string;
  plant: string;
  prune: string;
  launch: string;
  fast: string;
  selected: (name: string, flowers: string) => string;
  planted: (name: string, flowers: string) => string;
  pruned: (name: string, flowers: string) => string;
  warnScorch: (name: string) => string;
  warnBelt: (name: string) => string;
  warnCross: (a: string, b: string) => string;
  warnShort: (name: string) => string;
  denyFull: (name: string) => string;
  denyNoSeeds: string;
  denyNone: (name: string) => string;
  denyLaunch: (n: number) => string;
  launched: (days: number) => string;
  nearMiss: (a: string, b: string) => string;
  restored: string;
  resumed: string;
  gridLabel: string;
  stateSelected: string;
  clearTitle: string;
  failTitle: Record<Exclude<GardenFate, 'harvest'>, string>;
  failLine: (fate: Exclude<GardenFate, 'harvest'>, names: string, day: number) => string;
  harvestLine: (days: number) => string;
  dayLabel: string;
  closest: string;
  safest: string;
  score: string;
  best: string;
  newBest: string;
  next: string;
  retry: string;
  allClear: string;
  stars: (n: number) => string;
  totalStars: (n: number, max: number) => string;
  tips: Record<Exclude<GardenFate, 'harvest'>, string>;
  restart: string;
  prev: string;
  nextStage: string;
  mute: string;
  unmute: string;
  rulesTitle: string;
  rules: readonly string[];
  and: string;
  shareLine: (label: string, stars: number, pass: number) => string;
}

// Plurals: English and Spanish use the singular for 1 only; French for 0 and 1.
const en1 = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const fr1 = (n: number, one: string, many: string) => `${n} ${n <= 1 ? one : many}`;

const COPY: Record<Locale, Copy> = {
  ko: {
    title: '궤도 정원사',
    hook: '꽃을 심을수록 행성이 태양 쪽으로 끌려가요',
    stage: (n) => `${n}단계`,
    chapter: (n) => `${n}장`,
    chapterNames: ['새싹', '태양의 열기', '소행성대', '아슬아슬한 스침'],
    daily: '오늘의 정원',
    stages: '단계',
    dailyOf: (d) => `오늘의 정원 · ${d}`,
    goal: (s, d) => `씨앗 ${s}개를 모두 심고 출발하세요. ${d}일째에 수확해요.`,
    howTouch: '행성을 탭한 뒤 심기를 누르세요',
    howMouse: '행성을 클릭한 뒤 심기를 누르세요',
    seeds: '씨앗',
    seedsLeft: (n) => (n === 0 ? '모두 심었어요' : `${n}개 남음`),
    harvestOn: (d) => `${d}일째 수확`,
    dayOf: (d, total) => `${d}일째 / ${total}일`,
    worlds: ['이끼별', '물결별', '모래별'],
    flowers: (n) => `꽃 ${n}송이`,
    needMax: (need, cap) => `필요 ${need} · 최대 ${cap}`,
    plant: '심기',
    prune: '솎기',
    launch: '출발',
    fast: '빨리',
    selected: (name, fl) => `${name}을(를) 골랐어요. ${fl}.`,
    planted: (name, fl) => `${name}에 꽃을 심었어요. ${fl}.`,
    pruned: (name, fl) => `${name}의 꽃을 솎았어요. ${fl}.`,
    warnScorch: (name) => `${name}이(가) 태양에 너무 가까워요.`,
    warnBelt: (name) => `${name}이(가) 소행성대에 걸려요.`,
    warnCross: (a, b) => `${a}와(과) ${b}의 궤도가 겹쳐요.`,
    warnShort: (name) => `${name}은(는) 꽃이 모자라요.`,
    denyFull: (name) => `${name}에는 꽃을 더 심을 수 없어요.`,
    denyNoSeeds: '씨앗을 모두 심었어요. 다른 행성에서 솎아 옮겨 보세요.',
    denyNone: (name) => `${name}에는 솎을 꽃이 없어요.`,
    denyLaunch: (n) => `출발하려면 씨앗을 모두 심어야 해요. ${n}개 남았어요.`,
    launched: (d) => `정원이 돌기 시작했어요. ${d}일째에 수확해요.`,
    nearMiss: (a, b) => `${a}와(과) ${b}이(가) 아슬아슬하게 스쳤어요.`,
    restored: '심던 정원을 이어서 가꿔요.',
    resumed: '돌던 궤도를 이어서 돌려요.',
    gridLabel: '행성 고르기',
    stateSelected: '고른 행성',
    clearTitle: '수확했어요!',
    failTitle: { collision: '행성이 부딪혔어요', withered: '행성이 시들었어요', scorched: '태양에 그을렸어요', struck: '소행성에 맞았어요' },
    failLine: (fate, names, day) => (fate === 'collision' ? `${names}이(가) ${day}일째에 부딪혔어요.` : fate === 'withered' ? `${names}이(가) ${day}일째에 시들었어요.` : fate === 'scorched' ? `${names}이(가) 그을림 선 안쪽으로 들어갔어요.` : `${names}의 궤도가 소행성대를 지나요.`),
    harvestLine: (d) => `세 행성 모두 ${d}일을 버텼어요.`,
    dayLabel: '날짜',
    closest: '가장 가까운 스침',
    safest: '가장 안전한 정원',
    score: '점수',
    best: '최고',
    newBest: '새 최고 기록!',
    next: '다음 단계',
    retry: '다시 심기',
    allClear: '16단계를 모두 깼어요!',
    stars: (n) => `별 ${n}개`,
    totalStars: (n, max) => `별 ${n}/${max}`,
    tips: {
      collision: '궤도가 겹쳐도 두 행성이 수확 전까지 만나지 않으면 괜찮아요. 꽃 수로 속도를 바꿔 보세요.',
      withered: '행성마다 필요한 꽃 수가 있어요. 그보다 적으면 20일째에 시들어요.',
      scorched: '꽃 한 송이마다 궤도가 태양 쪽으로 6 당겨져요. 남는 씨앗은 바깥 행성에 심어 보세요.',
      struck: '소행성대 띠에 궤도가 닿으면 안 돼요. 꽃을 더하거나 빼서 띠 밖으로 옮기세요.',
    },
    restart: '처음부터',
    prev: '이전 단계',
    nextStage: '다음 단계',
    mute: '소리 끄기',
    unmute: '소리 켜기',
    rulesTitle: '정원 규칙',
    rules: ['꽃 한 송이마다 궤도가 태양 쪽으로 6 당겨지고 행성이 조금 커져요.', '행성마다 필요한 꽃 수가 있어요. 모자라면 20일째에 시들어요.', '씨앗은 모두 심어야 출발할 수 있어요.', '두 행성이 닿으면 부딪혀요. 궤도가 겹쳐도 수확 전까지 만나지 않으면 괜찮아요.', '2장부터는 그을림 선, 3장부터는 소행성대를 피해야 해요.', '가장 가까운 스침이 가장 안전한 정원만큼 넓으면 별 3개예요.'],
    and: '와(과) ',
    shareLine: (label, s, p) => `궤도 정원사 · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · 가장 가까운 스침 ${p}`,
  },
  en: {
    title: 'Orbit Gardener',
    hook: 'Every flower drags its planet closer to the sun',
    stage: (n) => `Stage ${n}`,
    chapter: (n) => `Chapter ${n}`,
    chapterNames: ['Seedlings', "The sun's heat", 'The asteroid belt', 'Close passes'],
    daily: "Today's garden",
    stages: 'Stages',
    dailyOf: (d) => `Today's garden · ${d}`,
    goal: (s, d) => `Plant ${s === 1 ? 'your seed' : `all ${s} seeds`}, then launch. Harvest on day ${d}.`,
    howTouch: 'Tap a planet, then Plant',
    howMouse: 'Click a planet, then Plant',
    seeds: 'Seeds',
    seedsLeft: (n) => (n === 0 ? 'all planted' : `${n} left`),
    harvestOn: (d) => `Harvest on day ${d}`,
    dayOf: (d, total) => `Day ${d} of ${total}`,
    worlds: ['Moss', 'Tide', 'Dune'],
    flowers: (n) => en1(n, 'flower', 'flowers'),
    needMax: (need, cap) => `needs ${need} · max ${cap}`,
    plant: 'Plant',
    prune: 'Prune',
    launch: 'Launch',
    fast: 'Fast',
    selected: (name, fl) => `${name} picked: ${fl}.`,
    planted: (name, fl) => `Planted on ${name}: ${fl}.`,
    pruned: (name, fl) => `Pruned ${name}: ${fl}.`,
    warnScorch: (name) => `${name} is too close to the sun.`,
    warnBelt: (name) => `${name} crosses the asteroid belt.`,
    warnCross: (a, b) => `The orbits of ${a} and ${b} overlap.`,
    warnShort: (name) => `${name} is short of flowers.`,
    denyFull: (name) => `${name} cannot hold more flowers.`,
    denyNoSeeds: 'Every seed is planted. Prune another planet to move one.',
    denyNone: (name) => `${name} has no flowers to prune.`,
    denyLaunch: (n) => `Plant every seed before launch: ${n} left.`,
    launched: (d) => `The garden is turning. Harvest on day ${d}.`,
    nearMiss: (a, b) => `${a} and ${b} just slipped past each other.`,
    restored: 'Picked up the garden you were planting.',
    resumed: 'Picked up the orbit where it was turning.',
    gridLabel: 'Pick a planet',
    stateSelected: 'picked',
    clearTitle: 'Harvest!',
    failTitle: { collision: 'Planets collided', withered: 'A planet withered', scorched: 'Scorched by the sun', struck: 'Hit by asteroids' },
    failLine: (fate, names, day) => (fate === 'collision' ? `${names} collided on day ${day}.` : fate === 'withered' ? `${names} withered on day ${day}.` : fate === 'scorched' ? `${names} crossed the scorch line.` : `${names} orbits through the asteroid belt.`),
    harvestLine: (d) => `All three worlds lasted ${en1(d, 'day', 'days')}.`,
    dayLabel: 'Day',
    closest: 'Closest pass',
    safest: 'Safest garden',
    score: 'Score',
    best: 'Best',
    newBest: 'New best!',
    next: 'Next stage',
    retry: 'Replant',
    allClear: 'All 16 stages cleared!',
    stars: (n) => en1(n, 'star', 'stars'),
    totalStars: (n, max) => `Stars ${n}/${max}`,
    tips: {
      collision: 'Overlapping orbits are fine if the planets never meet before the harvest. Flowers change their speed.',
      withered: 'Each planet needs a number of flowers. With fewer it withers on day 20.',
      scorched: 'Each flower pulls an orbit 6 closer to the sun. Put spare seeds on the outer planets.',
      struck: 'No orbit may touch the asteroid band. Add or prune flowers to move it clear.',
    },
    restart: 'Restart',
    prev: 'Previous stage',
    nextStage: 'Next stage',
    mute: 'Mute',
    unmute: 'Unmute',
    rulesTitle: 'Garden rules',
    rules: ['Each flower pulls its planet’s orbit 6 closer to the sun and makes the planet a little bigger.', 'Each planet needs a number of flowers. Short of it, the planet withers on day 20.', 'Every seed must be planted before launch.', 'Planets that touch collide. Overlapping orbits are fine if the two never meet before the harvest.', 'From chapter 2 keep clear of the scorch line, from chapter 3 of the asteroid belt.', 'Three stars when your closest pass is as wide as the safest garden’s.'],
    and: ' and ',
    shareLine: (label, s, p) => `Orbit Gardener · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · closest pass ${p}`,
  },
  ja: {
    title: '軌道庭師',
    hook: '花を植えるほど、惑星は太陽へ引き寄せられます',
    stage: (n) => `ステージ${n}`,
    chapter: (n) => `第${n}章`,
    chapterNames: ['芽生え', '太陽の熱', '小惑星帯', 'すれすれの交差'],
    daily: '今日の庭',
    stages: 'ステージ',
    dailyOf: (d) => `今日の庭 · ${d}`,
    goal: (s, d) => `種${s}個をすべて植えてから出発。${d}日目に収穫です。`,
    howTouch: '惑星をタップしてから「植える」',
    howMouse: '惑星をクリックしてから「植える」',
    seeds: '種',
    seedsLeft: (n) => (n === 0 ? 'すべて植えました' : `残り${n}個`),
    harvestOn: (d) => `${d}日目に収穫`,
    dayOf: (d, total) => `${d}日目 / ${total}日`,
    worlds: ['苔の星', '潮の星', '砂の星'],
    flowers: (n) => `花${n}本`,
    needMax: (need, cap) => `必要${need} · 最大${cap}`,
    plant: '植える',
    prune: '間引く',
    launch: '出発',
    fast: '早送り',
    selected: (name, fl) => `${name}を選びました。${fl}。`,
    planted: (name, fl) => `${name}に花を植えました。${fl}。`,
    pruned: (name, fl) => `${name}の花を間引きました。${fl}。`,
    warnScorch: (name) => `${name}が太陽に近すぎます。`,
    warnBelt: (name) => `${name}が小惑星帯にかかります。`,
    warnCross: (a, b) => `${a}と${b}の軌道が重なっています。`,
    warnShort: (name) => `${name}は花が足りません。`,
    denyFull: (name) => `${name}にはこれ以上植えられません。`,
    denyNoSeeds: '種はすべて植えました。ほかの惑星から間引いて移しましょう。',
    denyNone: (name) => `${name}には間引く花がありません。`,
    denyLaunch: (n) => `出発の前に種をすべて植えましょう。残り${n}個です。`,
    launched: (d) => `庭が回り始めました。${d}日目に収穫です。`,
    nearMiss: (a, b) => `${a}と${b}がすれすれですれ違いました。`,
    restored: '植えかけの庭から再開しました。',
    resumed: '回っていた軌道の続きから再開しました。',
    gridLabel: '惑星を選ぶ',
    stateSelected: '選択中',
    clearTitle: '収穫です！',
    failTitle: { collision: '惑星が衝突しました', withered: '惑星が枯れました', scorched: '太陽に焦がされました', struck: '小惑星に当たりました' },
    failLine: (fate, names, day) => (fate === 'collision' ? `${names}が${day}日目に衝突しました。` : fate === 'withered' ? `${names}が${day}日目に枯れました。` : fate === 'scorched' ? `${names}が焦げ線の内側に入りました。` : `${names}の軌道が小惑星帯を通ります。`),
    harvestLine: (d) => `三つの星すべてが${d}日間もちました。`,
    dayLabel: '日数',
    closest: '最接近',
    safest: '最も安全な庭',
    score: 'スコア',
    best: '最高',
    newBest: '最高記録！',
    next: '次のステージ',
    retry: '植え直す',
    allClear: '全16ステージクリア！',
    stars: (n) => `星${n}つ`,
    totalStars: (n, max) => `星 ${n}/${max}`,
    tips: {
      collision: '軌道が重なっても、収穫まで二つの星が出会わなければ大丈夫です。花の数で速さが変わります。',
      withered: '惑星ごとに必要な花の数があります。足りないと20日目に枯れます。',
      scorched: '花一本ごとに軌道が太陽へ6近づきます。余った種は外側の星に植えましょう。',
      struck: '軌道は小惑星帯に触れてはいけません。花を増減して帯の外へ移しましょう。',
    },
    restart: '最初から',
    prev: '前のステージ',
    nextStage: '次のステージ',
    mute: '消音',
    unmute: '消音解除',
    rulesTitle: '庭のルール',
    rules: ['花一本ごとに軌道が太陽へ6近づき、惑星が少し大きくなります。', '惑星ごとに必要な花の数があります。足りないと20日目に枯れます。', '出発の前に種をすべて植えます。', '触れ合った惑星は衝突します。軌道が重なっても、収穫まで出会わなければ大丈夫です。', '第2章からは焦げ線を、第3章からは小惑星帯を避けます。', '最接近が最も安全な庭と同じ広さなら星3つです。'],
    and: 'と',
    shareLine: (label, s, p) => `軌道庭師 · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · 最接近 ${p}`,
  },
  zh: {
    title: '轨道园丁',
    hook: '每种一朵花，行星就被拉近太阳一点',
    stage: (n) => `第${n}关`,
    chapter: (n) => `第${n}章`,
    chapterNames: ['新芽', '太阳的热', '小行星带', '擦肩而过'],
    daily: '今日花园',
    stages: '关卡',
    dailyOf: (d) => `今日花园 · ${d}`,
    goal: (s, d) => `种下全部${s}颗种子后出发，第${d}天收获。`,
    howTouch: '点按行星，再点“种花”',
    howMouse: '点击行星，再点“种花”',
    seeds: '种子',
    seedsLeft: (n) => (n === 0 ? '已全部种下' : `剩${n}颗`),
    harvestOn: (d) => `第${d}天收获`,
    dayOf: (d, total) => `第${d}天 / 共${total}天`,
    worlds: ['苔藓星', '潮汐星', '沙丘星'],
    flowers: (n) => `${n}朵花`,
    needMax: (need, cap) => `需要${need} · 最多${cap}`,
    plant: '种花',
    prune: '修剪',
    launch: '出发',
    fast: '快进',
    selected: (name, fl) => `已选择${name}：${fl}。`,
    planted: (name, fl) => `在${name}种了一朵花：${fl}。`,
    pruned: (name, fl) => `修剪了${name}：${fl}。`,
    warnScorch: (name) => `${name}离太阳太近了。`,
    warnBelt: (name) => `${name}穿过了小行星带。`,
    warnCross: (a, b) => `${a}和${b}的轨道重叠了。`,
    warnShort: (name) => `${name}的花不够。`,
    denyFull: (name) => `${name}种不下更多花了。`,
    denyNoSeeds: '种子已全部种下。可以从别的行星修剪后移过来。',
    denyNone: (name) => `${name}没有可修剪的花。`,
    denyLaunch: (n) => `出发前要种下全部种子，还剩${n}颗。`,
    launched: (d) => `花园转起来了，第${d}天收获。`,
    nearMiss: (a, b) => `${a}和${b}擦肩而过。`,
    restored: '已恢复上次种到一半的花园。',
    resumed: '已从上次运转到的地方继续轨道。',
    gridLabel: '选择行星',
    stateSelected: '已选择',
    clearTitle: '收获！',
    failTitle: { collision: '行星相撞了', withered: '行星枯萎了', scorched: '被太阳烤焦了', struck: '被小行星击中了' },
    failLine: (fate, names, day) => (fate === 'collision' ? `${names}在第${day}天相撞。` : fate === 'withered' ? `${names}在第${day}天枯萎。` : fate === 'scorched' ? `${names}进入了灼烧线以内。` : `${names}的轨道穿过小行星带。`),
    harvestLine: (d) => `三颗行星都撑过了${d}天。`,
    dayLabel: '天数',
    closest: '最近擦过',
    safest: '最安全的花园',
    score: '得分',
    best: '最佳',
    newBest: '新纪录！',
    next: '下一关',
    retry: '重新种植',
    allClear: '16关全部通过！',
    stars: (n) => `${n}颗星`,
    totalStars: (n, max) => `星 ${n}/${max}`,
    tips: {
      collision: '轨道重叠也没关系，只要两颗行星在收获前不相遇。花的数量会改变速度。',
      withered: '每颗行星都需要一定数量的花，不够就会在第20天枯萎。',
      scorched: '每朵花把轨道往太阳拉近6。多余的种子种到外侧行星上。',
      struck: '轨道不能碰到小行星带。增减花朵把它移出去。',
    },
    restart: '重新开始',
    prev: '上一关',
    nextStage: '下一关',
    mute: '静音',
    unmute: '开启声音',
    rulesTitle: '花园规则',
    rules: ['每朵花让行星轨道向太阳靠近6，行星也稍微变大。', '每颗行星都需要一定数量的花，不够会在第20天枯萎。', '出发前必须种下全部种子。', '两颗行星相碰就会相撞。轨道重叠也没关系，只要收获前不相遇。', '从第2章起要避开灼烧线，从第3章起要避开小行星带。', '最近擦过的距离达到最安全花园的水平就得3颗星。'],
    and: '和',
    shareLine: (label, s, p) => `轨道园丁 · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · 最近擦过 ${p}`,
  },
  fr: {
    title: 'Jardinier orbital',
    hook: 'Chaque fleur rapproche sa planète du soleil',
    stage: (n) => `Niveau ${n}`,
    chapter: (n) => `Chapitre ${n}`,
    chapterNames: ['Semis', 'La chaleur du soleil', 'La ceinture d’astéroïdes', 'Frôlements'],
    daily: 'Jardin du jour',
    stages: 'Niveaux',
    dailyOf: (d) => `Jardin du jour · ${d}`,
    goal: (s, d) => `Plantez ${s <= 1 ? 'votre graine' : `vos ${s} graines`}, puis lancez. Récolte au jour ${d}.`,
    howTouch: 'Touchez une planète, puis Planter',
    howMouse: 'Cliquez sur une planète, puis Planter',
    seeds: 'Graines',
    seedsLeft: (n) => (n === 0 ? 'toutes plantées' : `${fr1(n, 'restante', 'restantes')}`),
    harvestOn: (d) => `Récolte au jour ${d}`,
    dayOf: (d, total) => `Jour ${d} sur ${total}`,
    worlds: ['Mousse', 'Marée', 'Dune'],
    flowers: (n) => fr1(n, 'fleur', 'fleurs'),
    needMax: (need, cap) => `besoin ${need} · max ${cap}`,
    plant: 'Planter',
    prune: 'Tailler',
    launch: 'Lancer',
    fast: 'Accélérer',
    selected: (name, fl) => `${name} choisie : ${fl}.`,
    planted: (name, fl) => `Plantée sur ${name} : ${fl}.`,
    pruned: (name, fl) => `${name} taillée : ${fl}.`,
    warnScorch: (name) => `${name} est trop près du soleil.`,
    warnBelt: (name) => `${name} traverse la ceinture d’astéroïdes.`,
    warnCross: (a, b) => `Les orbites de ${a} et ${b} se chevauchent.`,
    warnShort: (name) => `${name} manque de fleurs.`,
    denyFull: (name) => `${name} ne peut pas porter plus de fleurs.`,
    denyNoSeeds: 'Toutes les graines sont plantées. Taillez une autre planète pour en déplacer une.',
    denyNone: (name) => `${name} n’a aucune fleur à tailler.`,
    denyLaunch: (n) => `Plantez toutes les graines avant de lancer : ${fr1(n, 'restante', 'restantes')}.`,
    launched: (d) => `Le jardin tourne. Récolte au jour ${d}.`,
    nearMiss: (a, b) => `${a} et ${b} viennent de se frôler.`,
    restored: 'Reprise du jardin en cours.',
    resumed: 'Reprise de l’orbite là où elle tournait.',
    gridLabel: 'Choisir une planète',
    stateSelected: 'choisie',
    clearTitle: 'Récolte !',
    failTitle: { collision: 'Collision de planètes', withered: 'Une planète s’est fanée', scorched: 'Brûlée par le soleil', struck: 'Touchée par les astéroïdes' },
    failLine: (fate, names, day) => (fate === 'collision' ? `${names} se sont percutées au jour ${day}.` : fate === 'withered' ? `${names} s’est fanée au jour ${day}.` : fate === 'scorched' ? `${names} a franchi la ligne de brûlure.` : `L’orbite de ${names} traverse la ceinture d’astéroïdes.`),
    harvestLine: (d) => `Les trois planètes ont tenu ${fr1(d, 'jour', 'jours')}.`,
    dayLabel: 'Jour',
    closest: 'Passage le plus serré',
    safest: 'Jardin le plus sûr',
    score: 'Score',
    best: 'Record',
    newBest: 'Nouveau record !',
    next: 'Niveau suivant',
    retry: 'Replanter',
    allClear: 'Les 16 niveaux sont terminés !',
    stars: (n) => fr1(n, 'étoile', 'étoiles'),
    totalStars: (n, max) => `Étoiles ${n}/${max}`,
    tips: {
      collision: 'Des orbites qui se chevauchent passent si les planètes ne se croisent pas avant la récolte. Les fleurs changent leur vitesse.',
      withered: 'Chaque planète a besoin d’un nombre de fleurs. Sans cela, elle se fane au jour 20.',
      scorched: 'Chaque fleur rapproche l’orbite de 6 du soleil. Mettez les graines en trop sur les planètes extérieures.',
      struck: 'Aucune orbite ne doit toucher la ceinture. Ajoutez ou taillez des fleurs pour l’en écarter.',
    },
    restart: 'Recommencer',
    prev: 'Niveau précédent',
    nextStage: 'Niveau suivant',
    mute: 'Couper le son',
    unmute: 'Activer le son',
    rulesTitle: 'Règles du jardin',
    rules: ['Chaque fleur rapproche l’orbite de sa planète de 6 du soleil et la fait grossir un peu.', 'Chaque planète a besoin d’un nombre de fleurs ; sans cela, elle se fane au jour 20.', 'Toutes les graines doivent être plantées avant le lancement.', 'Deux planètes qui se touchent entrent en collision. Des orbites qui se chevauchent passent si elles ne se croisent pas avant la récolte.', 'Dès le chapitre 2, évitez la ligne de brûlure ; dès le chapitre 3, la ceinture d’astéroïdes.', 'Trois étoiles si votre passage le plus serré est aussi large que celui du jardin le plus sûr.'],
    and: ' et ',
    shareLine: (label, s, p) => `Jardinier orbital · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · passage le plus serré ${p}`,
  },
  es: {
    title: 'Jardinero orbital',
    hook: 'Cada flor acerca su planeta al sol',
    stage: (n) => `Nivel ${n}`,
    chapter: (n) => `Capítulo ${n}`,
    chapterNames: ['Brotes', 'El calor del sol', 'El cinturón de asteroides', 'Roces'],
    daily: 'Jardín del día',
    stages: 'Niveles',
    dailyOf: (d) => `Jardín del día · ${d}`,
    goal: (s, d) => `Planta ${s === 1 ? 'tu semilla' : `tus ${s} semillas`} y lanza. Cosecha el día ${d}.`,
    howTouch: 'Toca un planeta y luego Plantar',
    howMouse: 'Haz clic en un planeta y luego Plantar',
    seeds: 'Semillas',
    seedsLeft: (n) => (n === 0 ? 'todas plantadas' : `quedan ${n}`),
    harvestOn: (d) => `Cosecha el día ${d}`,
    dayOf: (d, total) => `Día ${d} de ${total}`,
    worlds: ['Musgo', 'Marea', 'Duna'],
    flowers: (n) => en1(n, 'flor', 'flores'),
    needMax: (need, cap) => `necesita ${need} · máx. ${cap}`,
    plant: 'Plantar',
    prune: 'Podar',
    launch: 'Lanzar',
    fast: 'Rápido',
    selected: (name, fl) => `${name} elegido: ${fl}.`,
    planted: (name, fl) => `Plantada en ${name}: ${fl}.`,
    pruned: (name, fl) => `${name} podado: ${fl}.`,
    warnScorch: (name) => `${name} está demasiado cerca del sol.`,
    warnBelt: (name) => `${name} cruza el cinturón de asteroides.`,
    warnCross: (a, b) => `Las órbitas de ${a} y ${b} se superponen.`,
    warnShort: (name) => `A ${name} le faltan flores.`,
    denyFull: (name) => `${name} no admite más flores.`,
    denyNoSeeds: 'Todas las semillas están plantadas. Poda otro planeta para mover una.',
    denyNone: (name) => `${name} no tiene flores que podar.`,
    denyLaunch: (n) => `Planta todas las semillas antes de lanzar: ${n === 1 ? 'queda 1' : `quedan ${n}`}.`,
    launched: (d) => `El jardín está girando. Cosecha el día ${d}.`,
    nearMiss: (a, b) => `${a} y ${b} acaban de rozarse.`,
    restored: 'Seguimos con el jardín que estabas plantando.',
    resumed: 'Seguimos con la órbita donde iba girando.',
    gridLabel: 'Elige un planeta',
    stateSelected: 'elegido',
    clearTitle: '¡Cosecha!',
    failTitle: { collision: 'Los planetas chocaron', withered: 'Un planeta se marchitó', scorched: 'Quemado por el sol', struck: 'Golpeado por asteroides' },
    failLine: (fate, names, day) => (fate === 'collision' ? `${names} chocaron el día ${day}.` : fate === 'withered' ? `${names} se marchitó el día ${day}.` : fate === 'scorched' ? `${names} cruzó la línea de quemadura.` : `La órbita de ${names} atraviesa el cinturón de asteroides.`),
    harvestLine: (d) => `Los tres planetas aguantaron ${en1(d, 'día', 'días')}.`,
    dayLabel: 'Día',
    closest: 'Paso más cercano',
    safest: 'Jardín más seguro',
    score: 'Puntos',
    best: 'Récord',
    newBest: '¡Nuevo récord!',
    next: 'Siguiente nivel',
    retry: 'Replantar',
    allClear: '¡Superaste los 16 niveles!',
    stars: (n) => en1(n, 'estrella', 'estrellas'),
    totalStars: (n, max) => `Estrellas ${n}/${max}`,
    tips: {
      collision: 'Las órbitas superpuestas valen si los planetas no se encuentran antes de la cosecha. Las flores cambian su velocidad.',
      withered: 'Cada planeta necesita cierto número de flores. Con menos, se marchita el día 20.',
      scorched: 'Cada flor acerca la órbita 6 al sol. Pon las semillas sobrantes en los planetas exteriores.',
      struck: 'Ninguna órbita puede tocar el cinturón. Añade o poda flores para sacarla de ahí.',
    },
    restart: 'Empezar de nuevo',
    prev: 'Nivel anterior',
    nextStage: 'Nivel siguiente',
    mute: 'Silenciar',
    unmute: 'Activar sonido',
    rulesTitle: 'Reglas del jardín',
    rules: ['Cada flor acerca la órbita de su planeta 6 al sol y lo hace un poco más grande.', 'Cada planeta necesita cierto número de flores; con menos, se marchita el día 20.', 'Hay que plantar todas las semillas antes de lanzar.', 'Dos planetas que se tocan chocan. Las órbitas superpuestas valen si no se encuentran antes de la cosecha.', 'Desde el capítulo 2 evita la línea de quemadura; desde el capítulo 3, el cinturón de asteroides.', 'Tres estrellas si tu paso más cercano es tan amplio como el del jardín más seguro.'],
    and: ' y ',
    shareLine: (label, s, p) => `Jardinero orbital · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · paso más cercano ${p}`,
  },
};

export { COPY as ORBIT_GARDENER_COPY };

function stageFor(mode: Mode): GardenStage {
  return mode.kind === 'stage' ? gardenStage(mode.n) : gardenDailyStage(mode.day) ?? gardenStage(1);
}

function iconButtonClass(active = false): string {
  return active
    ? 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-greenhouse-lamp bg-greenhouse-lamp/20 text-greenhouse-lamp transition-transform active:scale-95 disabled:opacity-40'
    : 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-greenhouse-iron text-greenhouse-frost transition-transform hover:bg-greenhouse-pane active:scale-95 active:bg-greenhouse-pane disabled:opacity-40';
}

const FAIL_EVENT: Record<Exclude<GardenFate, 'harvest'>, GardenBoardEventKind> = { collision: 'collision', withered: 'withered', scorched: 'scorched', struck: 'struck' };

export default function OrbitGardener({ locale = 'en' }: { locale?: Locale }) {
  const t = COPY[locale] ?? COPY.en;
  const reducedMotion = usePrefersReducedMotion();
  const [save, setSave] = useState<GardenSave>(emptyGardenSave);
  const [mode, setMode] = useState<Mode>({ kind: 'stage', n: 1 });
  const stage = useMemo(() => stageFor(mode), [mode]);
  const [plan, setPlan] = useState<GardenPlan>(() => emptyPlan(gardenStage(1)));
  const [selected, setSelected] = useState(0);
  const [phase, setPhase] = useState<Phase>('planning');
  const [outcome, setOutcome] = useState<GardenOutcome | null>(null);
  const [day, setDay] = useState(0);
  const [fast, setFast] = useState(false);
  const [touched, setTouched] = useState(false);
  const [event, setEvent] = useState<GardenBoardEvent | null>(null);
  const [status, setStatus] = useState('');
  const [showResult, setShowResult] = useState(false);
  const [result, setResult] = useState<{ stars: number; score: number; best: number; newBest: boolean } | null>(null);
  const [touch, setTouch] = useState(true);
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState('');
  const { copied, shareText } = useClipboardShare();
  const sfxRef = useRef<OrbitGardenerSfx | null>(null);
  const hapticsRef = useRef<Haptics | null>(null);
  const serial = useRef(0);
  const timers = useRef<number[]>([]);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const dayRef = useRef(0);
  const fastRef = useRef(false);
  fastRef.current = fast;
  const saveRef = useRef(save);
  saveRef.current = save;

  // Load the save, a daily link (?daily=YYYY-MM-DD), a stage link (?stage=N, up to the unlocked one) or the
  // garden being planted, after hydration.
  useEffect(() => {
    const loaded = loadGardenSave();
    const dayStr = getTodayDateStr();
    setToday(dayStr);
    setTouch(typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches);
    hapticsRef.current = createHaptics({ enabled: readHapticsEnabled() });
    const params = new URLSearchParams(window.location.search);
    const linkedDay = params.get('daily');
    const linkedStage = Number(params.get('stage'));
    const unlocked = gardenUnlockedStage(loaded);
    let nextMode: Mode = { kind: 'stage', n: unlocked };
    if (linkedDay && gardenDailyStage(linkedDay)) nextMode = { kind: 'daily', day: linkedDay };
    else if (Number.isInteger(linkedStage) && linkedStage >= 1) nextMode = { kind: 'stage', n: Math.min(linkedStage, unlocked) };
    else if (loaded.run) nextMode = loaded.run.mode === 'stage' ? { kind: 'stage', n: Math.min(loaded.run.stage, unlocked) } : { kind: 'daily', day: loaded.run.day };
    let nextPlan: GardenPlan | null = null;
    const saved = loaded.run;
    if (saved && ((saved.mode === 'stage' && nextMode.kind === 'stage' && saved.stage === nextMode.n) || (saved.mode === 'daily' && nextMode.kind === 'daily' && saved.day === nextMode.day))) {
      const s = stageFor(nextMode);
      if (isGardenPlan(s, saved.plan) && saved.plan.some((v) => v > 0)) nextPlan = saved.plan;
    }
    setSave(loaded);
    setMode(nextMode);
    setPlan(nextPlan ?? emptyPlan(stageFor(nextMode)));
    if (nextPlan) {
      setTouched(true);
      setStatus(COPY[locale]?.restored ?? COPY.en.restored);
      // A garden that was turning resumes at the day it reached, from the same deterministic outcome.
      const s = stageFor(nextMode);
      const orbitDay = saved?.orbitDay;
      const resumed = orbitDay === undefined ? null : resumeGarden(s, nextPlan, orbitDay);
      if (resumed && orbitDay !== undefined) {
        setOutcome(resumed.outcome);
        dayRef.current = orbitDay;
        setDay(orbitDay);
        setPhase('running');
        setStatus(COPY[locale]?.resumed ?? COPY.en.resumed);
      }
    }
    setReady(true);
  }, [locale]);

  // One write for stars, dailies, mute and the garden being planted, so a refresh picks it up.
  useEffect(() => {
    if (!ready) return;
    const keep = !(phase === 'over' && outcome?.fate === 'harvest') && plan.some((v) => v > 0);
    const turning = phase === 'running' ? { orbitDay: day } : {};
    const run: GardenSave['run'] = keep ? (mode.kind === 'stage' ? { mode: 'stage', stage: mode.n, plan: [...plan], ...turning } : { mode: 'daily', day: mode.day, plan: [...plan], ...turning }) : null;
    storeGardenSave({ ...save, run });
  }, [save, plan, mode, phase, outcome, ready, day]);

  useEffect(() => () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    sfxRef.current?.close();
  }, []);

  const sfx = useCallback((): OrbitGardenerSfx => {
    if (!sfxRef.current) {
      sfxRef.current = createOrbitGardenerSfx();
      sfxRef.current.setMuted(saveRef.current.muted);
    }
    return sfxRef.current;
  }, []);

  useEffect(() => {
    sfxRef.current?.setAmbience(phase === 'running');
  }, [phase]);

  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const buzz = (kind: HapticKind) => hapticsRef.current?.fire(kind);
  const fire = (kind: GardenBoardEventKind, worlds: readonly number[]) => {
    serial.current += 1;
    setEvent({ kind, worlds, serial: serial.current });
  };

  const names = t.worlds;
  const nameList = (list: readonly number[]) => list.map((i) => names[i]!).join(t.and);

  /** What the garden looks like now, as a warning for the status line (first problem only). */
  const warning = (p: GardenPlan): string => {
    const scorched = scorchedWorlds(stage, p);
    if (scorched.length) return t.warnScorch(names[scorched[0]!]!);
    const struck = struckWorlds(stage, p);
    if (struck.length) return t.warnBelt(names[struck[0]!]!);
    for (let a = 0; a < 3; a += 1) for (let b = a + 1; b < 3; b += 1) if (orbitsOverlap(stage, p, a, b)) return t.warnCross(names[a]!, names[b]!);
    return '';
  };

  const finish = (o: GardenOutcome) => {
    const won = o.fate === 'harvest';
    const stars = gardenStars(stage, o);
    const score = gardenScore(stage, o);
    const previous = mode.kind === 'stage' ? save.best[mode.n - 1] ?? 0 : save.daily[mode.day]?.score ?? 0;
    if (won) {
      setSave((s) => (mode.kind === 'stage' ? recordGardenStage(s, mode.n, stars, score) : recordGardenDaily(s, mode.day, stars, score)));
      if (mode.kind === 'daily') recordDailyPuzzleClear(SLUG, mode.day);
    }
    setResult({ stars, score, best: Math.max(previous, score), newBest: won && score > previous });
    savePrototypeResult(won ? { slug: SLUG, outcome: 'w', score } : { slug: SLUG, outcome: 'l' });
    later(reducedMotion ? 150 : 650, () => setShowResult(true));
  };

  const end = (o: GardenOutcome) => {
    dayRef.current = o.day;
    setDay(o.day);
    setPhase('over');
    const s = sfx();
    if (o.fate === 'harvest') {
      s.clear();
      buzz('win');
      fire('harvest', [0, 1, 2]);
      setStatus(`${t.clearTitle} ${t.harvestLine(stage.days)}`);
    } else {
      if (o.fate === 'collision') s.collide();
      else if (o.fate === 'withered') s.wither();
      else if (o.fate === 'scorched') s.scorch();
      else s.collide();
      buzz('fail');
      fire(FAIL_EVENT[o.fate], o.culprits);
      setStatus(`${t.failTitle[o.fate]}. ${t.failLine(o.fate, nameList(o.culprits), Math.ceil(o.day))}`);
    }
    finish(o);
  };

  // The run clock: days advance on a frame loop and the canvas reads them live; React hears whole days only.
  useEffect(() => {
    if (phase !== 'running' || !outcome) return;
    let raf = 0;
    let last = performance.now();
    // A resumed orbit has already passed the near misses before the day it reached.
    let announced = dayRef.current > 0 ? outcome.passes.filter((p) => p.day <= dayRef.current).length : 0;
    const tick = (now: number) => {
      const dt = Math.min(64, now - last) / 1000;
      last = now;
      const next = Math.min(outcome.day, dayRef.current + dt * (fastRef.current ? SPEED.fast : SPEED.normal));
      dayRef.current = next;
      while (announced < outcome.passes.length && outcome.passes[announced]!.day <= next) {
        const p = outcome.passes[announced]!;
        sfx().pass();
        fire('pass', [p.a, p.b]);
        setStatus(t.nearMiss(names[p.a]!, names[p.b]!));
        announced += 1;
      }
      setDay(Math.floor(next));
      if (next >= outcome.day) { end(outcome); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // The loop belongs to one launch; `end` and copy are read from that render.
  }, [phase, outcome]);

  const deny = (reason: string, world: number) => {
    sfx().deny();
    buzz('tap');
    fire('deny', [world]);
    setStatus(reason);
  };

  const pick = (i: number) => {
    if (phase !== 'planning' || i < 0 || i > 2) return;
    setSelected(i);
    sfx().select();
    fire('select', [i]);
    setStatus(t.selected(names[i]!, `${t.flowers(plan[i]!)} · ${t.needMax(stage.worlds[i]!.need, stage.worlds[i]!.cap)}`));
  };

  const plant = (i = selected) => {
    if (phase !== 'planning') return;
    if (!canPlant(stage, plan, i)) {
      deny(seedsLeft(stage, plan) === 0 ? t.denyNoSeeds : t.denyFull(names[i]!), i);
      return;
    }
    const next = plantFlower(stage, plan, i);
    setPlan(next);
    setTouched(true);
    sfx().plant();
    buzz('place');
    fire('plant', [i]);
    const warn = warning(next);
    setStatus(`${t.planted(names[i]!, t.flowers(next[i]!))}${warn ? ` ${warn}` : ''}`);
  };

  const prune = (i = selected) => {
    if (phase !== 'planning') return;
    if (!canPrune(stage, plan, i)) {
      deny(t.denyNone(names[i]!), i);
      return;
    }
    const next = pruneFlower(stage, plan, i);
    setPlan(next);
    setTouched(true);
    sfx().prune();
    buzz('tap');
    fire('prune', [i]);
    const warn = warning(next) || (next[i]! < stage.worlds[i]!.need ? t.warnShort(names[i]!) : '');
    setStatus(`${t.pruned(names[i]!, t.flowers(next[i]!))}${warn ? ` ${warn}` : ''}`);
  };

  const launch = () => {
    if (phase === 'running') {
      setFast((v) => !v);
      return;
    }
    if (phase !== 'planning') return;
    if (!canLaunch(stage, plan)) {
      deny(t.denyLaunch(seedsLeft(stage, plan)), selected);
      return;
    }
    const o = launchGarden(stage, plan);
    setOutcome(o);
    setShowResult(false);
    setResult(null);
    setTouched(true);
    dayRef.current = 0;
    setDay(0);
    sfx().launch();
    buzz('place');
    fire('launch', []);
    setStatus(t.launched(stage.days));
    // Reduced motion skips the turning: the garden is shown at the end of its run straight away.
    if (reducedMotion || o.day === 0) {
      setPhase('over');
      later(o.day === 0 && !reducedMotion ? 350 : 0, () => end(o));
      return;
    }
    setPhase('running');
  };

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };

  /** Back to planting the same stage, keeping the flowers (Replant). */
  const replant = () => {
    clearTimers();
    setPhase('planning');
    setOutcome(null);
    setShowResult(false);
    setResult(null);
    dayRef.current = 0;
    setDay(0);
    setFast(false);
    setStatus('');
    sfx().select();
  };

  const begin = (nextMode: Mode) => {
    clearTimers();
    const s = stageFor(nextMode);
    setMode(nextMode);
    setPlan(emptyPlan(s));
    setSelected(0);
    setPhase('planning');
    setOutcome(null);
    setShowResult(false);
    setResult(null);
    setEvent(null);
    dayRef.current = 0;
    setDay(0);
    setFast(false);
    setTouched(false);
    setStatus('');
    sfx().launch();
  };

  const toggleMute = () => {
    const muted = !save.muted;
    setSave({ ...save, muted });
    sfx().setMuted(muted);
  };

  // Keyboard on the planet grid: left/right move between planets (roving focus), Enter/Space picks.
  const onGridKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const target = Math.max(0, Math.min(2, i + (e.key === 'ArrowLeft' ? -1 : 1)));
      pick(target);
      gridRef.current?.querySelector<HTMLButtonElement>(`[data-world="${target}"]`)?.focus();
    }
  };

  // Keys anywhere in the game: 1-3 pick, Up/+ plant, Down/- prune, L launch, F fast, M mute.
  const onRootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === '1' || e.key === '2' || e.key === '3') { e.preventDefault(); pick(Number(e.key) - 1); }
    else if (e.key === 'ArrowUp' || e.key === '+' || e.key === '=') { e.preventDefault(); plant(); }
    else if (e.key === 'ArrowDown' || e.key === '-') { e.preventDefault(); prune(); }
    else if (e.key === 'l' || e.key === 'L') launch();
    else if ((e.key === 'f' || e.key === 'F') && phase === 'running') setFast((v) => !v);
    else if (e.key === 'm' || e.key === 'M') toggleMute();
  };

  const unlocked = gardenUnlockedStage(save);
  const stageLabel = mode.kind === 'stage' ? t.stage(mode.n) : t.dailyOf(mode.day);
  const left = seedsLeft(stage, plan);
  const won = outcome?.fate === 'harvest';
  const failFate = outcome && outcome.fate !== 'harvest' ? outcome.fate : null;
  const maxStars = GARDEN_STAGE_COUNT * 3;
  const shownDay = phase === 'planning' ? 0 : day;

  const share = () => {
    if (!result || !outcome) return;
    const url = `${window.location.origin}${window.location.pathname}${mode.kind === 'daily' ? `?daily=${mode.day}` : ''}`;
    void shareText(`${t.shareLine(stageLabel, result.stars, outcome.pass)}\n${url}`);
  };


  // The first tap or key inside the game counts it as played (for the Achievements page), as the prototype shell's
  // beacon did on main before this page stopped using it.
  const playedRef = useRef(false);
  const markPlayed = () => {
    if (playedRef.current) return;
    playedRef.current = true;
    recordAchievementEvent(SLUG, 'played');
  };
  return (
    <div className="mx-auto w-full max-w-md px-2 text-greenhouse-frost sm:px-0" onKeyDown={onRootKey} onPointerDownCapture={markPlayed} onKeyDownCapture={markPlayed}>
      <div className="rounded-3xl border border-greenhouse-iron bg-greenhouse-night p-2 shadow-lg sm:p-3">
        {/* HUD: stage, mode, restart, sound. */}
        <div className="flex items-center gap-1">
          {mode.kind === 'stage' ? (
            <>
              <button type="button" className={iconButtonClass()} aria-label={t.prev} disabled={mode.n <= 1} onClick={() => begin({ kind: 'stage', n: mode.n - 1 })}>
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <div className="min-w-0 flex-1 text-center">
                <p className="truncate text-sm font-black text-greenhouse-lamp">{t.stage(mode.n)} · {t.chapterNames[stage.chapter]}</p>
                <p className="truncate text-xs text-greenhouse-frost/75">
                  {t.chapter(stage.chapter + 1)} · {'★'.repeat(save.stars[mode.n - 1] ?? 0)}{'☆'.repeat(3 - (save.stars[mode.n - 1] ?? 0))} · {t.totalStars(totalGardenStars(save), maxStars)}
                </p>
              </div>
              <button type="button" className={iconButtonClass()} aria-label={t.nextStage} disabled={mode.n >= unlocked} onClick={() => begin({ kind: 'stage', n: mode.n + 1 })}>
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <div className="min-w-0 flex-1 px-1">
              <p className="truncate text-sm font-black text-greenhouse-lamp">{t.daily}</p>
              <p className="truncate text-xs text-greenhouse-frost/75">
                {mode.day}
                {save.daily[mode.day] ? ` · ${'★'.repeat(save.daily[mode.day]!.stars)}${'☆'.repeat(3 - save.daily[mode.day]!.stars)}` : ''}
              </p>
            </div>
          )}
          <button
            type="button"
            className={iconButtonClass(mode.kind === 'daily')}
            aria-label={mode.kind === 'daily' ? t.stages : t.daily}
            title={mode.kind === 'daily' ? t.stages : t.daily}
            onClick={() => begin(mode.kind === 'daily' ? { kind: 'stage', n: unlocked } : { kind: 'daily', day: today || getTodayDateStr() })}
          >
            {mode.kind === 'daily' ? <Layers className="size-5" aria-hidden="true" /> : <CalendarDays className="size-5" aria-hidden="true" />}
          </button>
          <button type="button" className={iconButtonClass()} aria-label={t.restart} title={t.restart} onClick={() => begin(mode)}>
            <RotateCcw className="size-5" aria-hidden="true" />
          </button>
          <button type="button" className={iconButtonClass()} aria-pressed={save.muted} aria-label={save.muted ? t.unmute : t.mute} title={`${save.muted ? t.unmute : t.mute} (M)`} onClick={toggleMute}>
            {save.muted ? <VolumeX className="size-5" aria-hidden="true" /> : <Volume2 className="size-5" aria-hidden="true" />}
          </button>
        </div>

        {/* Seeds left and the calendar. */}
        <div className="mt-1 flex items-center justify-between gap-2 px-1 text-xs">
          <span className="flex min-w-0 items-center gap-1 font-bold text-greenhouse-frost/80">
            {t.seeds}
            <span className="inline-flex flex-wrap gap-0.5" aria-hidden="true">
              {Array.from({ length: stage.seeds }, (_, i) => (
                <span key={i} className={i < left ? 'inline-block size-2.5 rounded-full border border-greenhouse-leaf bg-greenhouse-leaf' : 'inline-block size-2.5 rounded-full border border-greenhouse-iron'} />
              ))}
            </span>
            <span className="truncate text-greenhouse-lamp">{t.seedsLeft(left)}</span>
          </span>
          <span className="shrink-0 font-bold text-greenhouse-frost/80">{phase === 'planning' ? t.harvestOn(stage.days) : t.dayOf(Math.min(stage.days, Math.ceil(shownDay)), stage.days)}</span>
        </div>

        <div className="mt-1">
          <OrbitGardenerCanvas
            stage={stage}
            plan={plan}
            day={shownDay}
            phase={phase}
            outcome={outcome}
            selected={selected}
            names={names}
            reducedMotion={reducedMotion}
            dayRef={dayRef}
            event={event}
            onPick={pick}
          >
            {/* Title on the board until the first move; taps go through to the planets. */}
            {ready && !touched && phase === 'planning' && (
              <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 rounded-2xl border border-greenhouse-iron bg-greenhouse-night/85 px-3 py-2 text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-greenhouse-leaf">{stageLabel}</p>
                <p className="text-lg font-black text-greenhouse-frost">{t.title}</p>
                <p className="text-xs font-bold text-greenhouse-bloom">{t.hook}</p>
                <p className="mt-1 text-xs text-greenhouse-frost/80">{t.goal(stage.seeds, stage.days)} {touch ? t.howTouch : t.howMouse}</p>
              </div>
            )}

            {/* Clear and fail look different: frosted glass with gold stars, or night with a scorch edge. */}
            {phase === 'over' && showResult && result && outcome && (
              <div
                className={
                  won
                    ? 'absolute inset-x-2 bottom-2 z-30 rounded-2xl border-2 border-greenhouse-leaf bg-greenhouse-frost p-3 text-center text-greenhouse-night shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4'
                    : 'absolute inset-x-2 bottom-2 z-30 rounded-2xl border-2 border-greenhouse-scorch bg-greenhouse-night/95 p-3 text-center text-greenhouse-frost shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95'
                }
                role="dialog"
                aria-label={won ? t.clearTitle : t.failTitle[failFate!]}
              >
                <p className={won ? 'text-xl font-black text-greenhouse-night' : 'text-xl font-black text-greenhouse-scorch'}>{won ? t.clearTitle : t.failTitle[failFate!]}</p>
                {won ? (
                  <p className="mx-auto mt-1 w-fit rounded-full bg-greenhouse-lamp px-3 text-xl font-black tracking-widest text-greenhouse-night" aria-label={t.stars(result.stars)}>
                    {'★'.repeat(result.stars)}
                    <span className="opacity-40">{'☆'.repeat(3 - result.stars)}</span>
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-greenhouse-frost/80">{t.failLine(failFate!, nameList(outcome.culprits), Math.ceil(outcome.day))}</p>
                )}
                <dl className="mt-2 grid grid-cols-3 gap-1 text-xs">
                  <div>
                    <dt className={won ? 'text-greenhouse-night/70' : 'text-greenhouse-frost/70'}>{t.dayLabel}</dt>
                    <dd className="text-base font-black">{Math.ceil(outcome.day)}/{stage.days}</dd>
                  </div>
                  <div>
                    <dt className={won ? 'text-greenhouse-night/70' : 'text-greenhouse-frost/70'}>{won ? t.closest : t.safest}</dt>
                    <dd className="text-base font-black">{won ? `${outcome.pass}/${stage.best}` : stage.best}</dd>
                  </div>
                  <div>
                    <dt className={won ? 'text-greenhouse-night/70' : 'text-greenhouse-frost/70'}>{won ? t.score : t.best}</dt>
                    <dd className="text-base font-black">{won ? result.score : result.best}</dd>
                  </div>
                </dl>
                {won && <p className="mt-1 text-xs font-bold text-greenhouse-night">{result.newBest ? t.newBest : `${t.best} ${result.best}`}</p>}
                {!won && <p className="mt-1 text-xs text-greenhouse-frost/80">{t.tips[failFate!]}</p>}
                {won && mode.kind === 'stage' && mode.n === GARDEN_STAGE_COUNT && <p className="mt-1 text-xs font-bold text-greenhouse-night">{t.allClear}</p>}
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  {won && mode.kind === 'stage' && mode.n < GARDEN_STAGE_COUNT ? (
                    <button type="button" className="min-h-11 rounded-xl bg-greenhouse-night px-4 text-sm font-black text-greenhouse-lamp transition-transform active:scale-95" onClick={() => begin({ kind: 'stage', n: mode.n + 1 })}>
                      {t.next}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={won ? 'min-h-11 rounded-xl border border-greenhouse-night/40 px-4 text-sm font-bold text-greenhouse-night transition-transform active:scale-95' : 'min-h-11 rounded-xl bg-greenhouse-scorch px-4 text-sm font-black text-greenhouse-night transition-transform active:scale-95'}
                    onClick={replant}
                  >
                    {t.retry}
                  </button>
                  <button
                    type="button"
                    className={won ? 'min-h-11 rounded-xl border border-greenhouse-iron px-4 text-sm font-bold text-greenhouse-night transition-transform active:scale-95' : 'min-h-11 rounded-xl border border-greenhouse-iron px-4 text-sm font-bold text-greenhouse-frost transition-transform active:scale-95'}
                    onClick={share}
                  >
                    {mode.kind === 'daily' ? challengeLinkLabel(locale, copied) : shareTextLabel(locale, copied)}
                  </button>
                </div>
              </div>
            )}
          </OrbitGardenerCanvas>
        </div>

        {/* The three planets: the keyboard and screen-reader grid, and the planting controls. */}
        <div ref={gridRef} role="grid" aria-label={t.gridLabel} className="mt-2">
          <div role="row" className="grid grid-cols-3 gap-1">
            {stage.worlds.map((w, i) => {
              const n = plan[i]!;
              const short = n < w.need;
              const health = phase === 'planning' ? null : worldHealth(w, n, shownDay);
              const isSel = selected === i && phase === 'planning';
              return (
                <button
                  key={i}
                  type="button"
                  role="gridcell"
                  data-world={i}
                  aria-selected={isSel}
                  tabIndex={selected === i ? 0 : -1}
                  onClick={() => pick(i)}
                  onKeyDown={(e) => onGridKey(e, i)}
                  className={
                    isSel
                      ? 'min-h-11 min-w-11 rounded-xl border-2 border-greenhouse-lamp bg-greenhouse-pane px-1 py-1 text-left transition-transform active:scale-95'
                      : 'min-h-11 min-w-11 rounded-xl border border-greenhouse-iron bg-greenhouse-night px-1 py-1 text-left transition-transform active:scale-95'
                  }
                >
                  <span className="flex items-center justify-between gap-1">
                    <span className={isSel ? 'truncate text-xs font-black text-greenhouse-lamp' : 'truncate text-xs font-black text-greenhouse-frost'}>{i + 1}. {names[i]}</span>
                    <span className={short ? 'inline-flex items-center gap-0.5 text-sm font-black text-greenhouse-scorch' : 'inline-flex items-center gap-0.5 text-sm font-black text-greenhouse-bloom'}>
                      <Flower2 className="size-3.5" aria-hidden="true" />
                      {n}
                    </span>
                  </span>
                  <span className="block truncate text-xs text-greenhouse-frost/75">{t.needMax(w.need, w.cap)}</span>
                  <span className="sr-only">{t.flowers(n)}{isSel ? `, ${t.stateSelected}` : ''}{health !== null ? `, ${health}%` : ''}</span>
                  {health !== null && (
                    <span className="mt-0.5 block h-1 overflow-hidden rounded-full bg-greenhouse-iron" aria-hidden="true">
                      <span className={short ? 'block h-full w-(--og-health) bg-greenhouse-scorch' : 'block h-full w-(--og-health) bg-greenhouse-leaf'} style={{ '--og-health': `${health}%` } as CSSProperties} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <div className="mt-1 grid grid-cols-3 gap-1">
          <button type="button" disabled={phase !== 'planning'} onClick={() => prune()} className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-greenhouse-iron bg-greenhouse-pane text-sm font-black text-greenhouse-frost transition-transform active:scale-95 active:bg-greenhouse-iron disabled:opacity-40">
            <Minus className="size-4" aria-hidden="true" />
            {t.prune}
          </button>
          <button type="button" disabled={phase !== 'planning'} onClick={() => plant()} className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl bg-greenhouse-leaf text-sm font-black text-greenhouse-night transition-transform active:scale-95 active:brightness-90 disabled:opacity-40">
            <Plus className="size-4" aria-hidden="true" />
            {t.plant}
          </button>
          <button
            type="button"
            disabled={phase === 'over'}
            aria-pressed={phase === 'running' ? fast : undefined}
            onClick={launch}
            className={
              phase === 'planning' && left === 0
                ? 'inline-flex min-h-11 items-center justify-center gap-1 rounded-xl bg-greenhouse-lamp text-sm font-black text-greenhouse-night transition-transform active:scale-95 active:brightness-90 disabled:opacity-40 motion-safe:animate-pulse'
                : 'inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-greenhouse-lamp text-sm font-black text-greenhouse-lamp transition-transform active:scale-95 active:bg-greenhouse-pane disabled:opacity-40'
            }
          >
            {phase === 'running' ? <FastForward className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
            {phase === 'running' ? t.fast : t.launch}
          </button>
        </div>

        <p className="mt-2 min-h-5 px-1 text-xs font-bold text-greenhouse-lamp" aria-live="polite">{status}</p>

        <details className="mt-1 px-1 text-xs text-greenhouse-frost/80">
          <summary className="min-h-11 cursor-pointer py-3 font-bold text-greenhouse-frost">{t.rulesTitle}</summary>
          <ul className="grid list-disc gap-1 pb-1 pl-4">
            {t.rules.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </details>
      </div>
    </div>
  );
}
