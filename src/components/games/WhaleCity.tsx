import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Layers, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { Locale } from '../../lib/i18n';
import {
  WHALE_ACTIONS,
  WHALE_KINDS,
  WHALE_STAGE_COUNT,
  canBraceWhalePiece,
  canMoveWhalePiece,
  canSootheWhale,
  meetWhaleWave,
  moveWhalePiece,
  braceWhalePiece,
  replayWhaleActions,
  sootheWhaleRun,
  startWhaleRun,
  undoWhaleAction,
  whaleDailyStage,
  whaleFatigueDelta,
  whaleFlood,
  whaleNextWave,
  whalePieceAt,
  whaleResidents,
  whaleRunScore,
  whaleStage,
  whaleStageResidents,
  whaleStarParts,
  whaleStars,
  whaleTiltOf,
  type WhaleKind,
  type WhaleRun,
  type WhaleStage,
  type WhaleWave,
} from '../../lib/games/whale-city';
import {
  emptyWhaleSave,
  loadWhaleSave,
  recordWhaleDaily,
  recordWhaleStage,
  storeWhaleSave,
  totalWhaleStars,
  whaleUnlockedStage,
  type WhaleSave,
} from '../../lib/games/whale-city-save';
import { createWhaleCitySfx, type WhaleCitySfx } from '../../lib/games/whale-city-sfx';
import { createHaptics, readHapticsEnabled, type Haptics, type HapticKind } from '../../lib/games/haptics';
import { usePrefersReducedMotion } from '../../lib/games/reduced-motion';
import { getTodayDateStr, recordDailyPuzzleClear } from '../../lib/games/daily-calendar';
import { challengeLinkLabel, shareTextLabel } from '../../lib/games/share-labels';
import { useClipboardShare } from '../../lib/games/use-clipboard-share';
import { savePrototypeResult } from '../../lib/games/prototype-result-bridge';
import WhaleCityCanvas, { type WhaleBoardEvent, type WhaleBoardEventKind } from './WhaleCityCanvas';

/* ────────────────────────────────────────────────────────────────────────────
 * City on a Whale (2026-12-14, rebuilt from the static prototype to the indie bar).
 *
 * A village rides on a whale's back: nine plots, houses, a garden, sometimes the
 * town hall. The sea chart shows the next three waves. Each turn you have two
 * actions (move a building, brace one, soothe the whale) before you meet the
 * wave. Keep every house above water and the whale under 100 fatigue until
 * harbour. Rules: lib/games/whale-city.ts (pure; 15 stages + a daily voyage).
 * Save: whale-city-save.ts under oiyo:whale-city:v1 (stars, best, the voyage in
 * progress as replayable actions, dailies, mute). Sound: whale-city-sfx.ts.
 *
 * Board: WhaleCityCanvas draws the sea, the whale and the chart; over the deck
 * plates sits a role="grid" of nine transparent buttons in a 3x3 CSS grid placed
 * with the same fractions as whaleBoardRect. Keyboard: arrows move between
 * plots, Enter/Space picks or moves, B braces, S soothes, U undoes, W meets the
 * wave, M mutes. Every action is read out on the aria-live line.
 * ──────────────────────────────────────────────────────────────────────────── */

const SLUG = 'whale-city';

type Mode = { kind: 'stage'; n: number } | { kind: 'daily'; day: string };

interface Copy {
  title: string;
  stage: (n: number) => string;
  chapters: readonly [string, string, string];
  daily: string;
  stages: string;
  prev: string;
  nextStage: string;
  restart: string;
  mute: string;
  unmute: string;
  waveOf: (n: number, total: number) => string;
  wave: string;
  actions: string;
  fatigue: string;
  residents: string;
  tilt: string;
  waves: Record<WhaleWave, string>;
  next: string;
  brace: string;
  soothe: string;
  undo: string;
  meet: string;
  goal: (waves: number, residents: number) => string;
  howTouch: string;
  howMouse: string;
  setSail: string;
  pieces: Record<WhaleKind, string>;
  health: (h: number) => string;
  bracedNote: string;
  floodsNext: string;
  emptyPlot: string;
  reefPlot: string;
  gridLabel: string;
  row: (n: number) => string;
  picked: (name: string) => string;
  moved: (name: string) => string;
  braced: (name: string) => string;
  soothed: (fatigue: number) => string;
  undone: string;
  waveLine: (wave: string, hit: number, saved: number) => string;
  denySelect: string;
  denyReef: string;
  denyNoActions: string;
  denyHall: string;
  denyBraced: string;
  denyCalm: string;
  denyUndo: string;
  restored: string;
  clearTitle: string;
  failTitle: string;
  reasonHouse: string;
  reasonFatigue: string;
  starParts: readonly [string, string, string];
  score: string;
  best: string;
  newBest: string;
  nextVoyage: string;
  retry: string;
  allClear: string;
  stars: (n: number) => string;
  totalStars: (n: number, max: number) => string;
  shareLine: (label: string, stars: number, residents: number, total: number, score: number) => string;
  failLine: (label: string, wave: number, total: number) => string;
  help: string;
  rules: readonly string[];
  keys: string;
}

const COPY: Record<Locale, Copy> = {
  ko: {
    title: '고래 위의 도시',
    stage: (n) => `${n}단계`,
    chapters: ['잔잔한 만', '먼바다', '깊은 해구'],
    daily: '오늘의 항해',
    stages: '단계',
    prev: '이전 단계',
    nextStage: '다음 단계',
    restart: '처음부터',
    mute: '소리 끄기',
    unmute: '소리 켜기',
    waveOf: (n, t) => `파도 ${n}/${t}`,
    wave: '파도',
    actions: '행동',
    fatigue: '피로',
    residents: '주민',
    tilt: '기울기',
    waves: { breath: '숨쉬기', left: '왼쪽 구르기', right: '오른쪽 구르기', dive: '잠수', deep: '깊은 잠수', spout: '물뿜기' },
    next: '다음',
    brace: '고정',
    soothe: '달래기',
    undo: '되돌리기',
    meet: '파도 맞기',
    goal: (w, r) => `파도 ${w}번을 넘어 주민 ${r}명을 항구까지 데려가요`,
    howTouch: '건물을 탭한 뒤 빈 칸을 탭하면 옮겨요. 파란 칸은 다음 파도에 잠겨요.',
    howMouse: '건물을 클릭한 뒤 빈 칸을 클릭하면 옮겨요. 파란 칸은 다음 파도에 잠겨요.',
    setSail: '출항하기',
    pieces: { house: '집', garden: '정원', hall: '마을회관' },
    health: (h) => `튼튼함 ${h}/3`,
    bracedNote: '고정됨',
    floodsNext: '다음 파도에 잠겨요',
    emptyPlot: '빈 칸',
    reefPlot: '따개비 암초, 옮길 수 없어요',
    gridLabel: '고래 등 위의 마을',
    row: (n) => `${n}번째 줄`,
    picked: (n) => `${n}을(를) 골랐어요. 옮길 빈 칸을 고르거나 고정하세요.`,
    moved: (n) => `${n}을(를) 옮겼어요.`,
    braced: (n) => `${n}을(를) 고정했어요. 이번 파도는 견뎌요.`,
    soothed: (f) => `고래를 달랬어요. 피로 ${f}.`,
    undone: '방금 한 행동을 되돌렸어요.',
    waveLine: (w, hit, saved) => `${w}: ${hit === 0 ? '피해 없음' : `건물 ${hit}채가 부서졌어요`}${saved ? `, 고정한 건물 ${saved}채가 버텼어요` : ''}.`,
    denySelect: '먼저 건물을 고르세요.',
    denyReef: '따개비 암초에는 건물을 옮길 수 없어요.',
    denyNoActions: '이번 턴 행동을 다 썼어요. 파도를 맞으세요.',
    denyHall: '마을회관은 무거워서 행동 2번이 들어요.',
    denyBraced: '이미 고정했어요.',
    denyCalm: '고래가 이미 편안해요.',
    denyUndo: '되돌릴 행동이 없어요.',
    restored: '하던 항해를 이어서 해요.',
    clearTitle: '항구에 도착했어요!',
    failTitle: '마을을 잃었어요',
    reasonHouse: '건물 하나가 물에 잠겼어요',
    reasonFatigue: '고래가 너무 지쳐 깊이 잠수했어요',
    starParts: ['도착', '피해 없음', '피로 40 이하'],
    score: '점수',
    best: '최고',
    newBest: '새 최고 기록!',
    nextVoyage: '다음 항해',
    retry: '다시 하기',
    allClear: '15단계를 모두 마쳤어요!',
    stars: (n) => `별 ${n}개`,
    totalStars: (n, m) => `별 ${n}/${m}`,
    shareLine: (l, s, r, t, sc) => `고래 위의 도시 · ${l} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · 주민 ${r}/${t} · ${sc}점`,
    failLine: (l, w, t) => `고래 위의 도시 · ${l} · 파도 ${w}/${t}에서 멈췄어요. 넘을 수 있나요?`,
    help: '항해 안내',
    rules: [
      '한 턴에 행동은 2번이에요. 옮기기·고정·달래기에 하나씩 들어요(마을회관 옮기기는 2번).',
      '파도가 잠기게 하는 칸의 건물은 튼튼함 1을 잃어요. 고정한 건물은 그 파도만 견뎌요.',
      '집이나 마을회관이 0이 되면 항해가 끝나요. 정원은 잃어도 되지만 살아 있으면 매 파도 피로를 2 줄여요.',
      '파도마다 피로가 3 + 바다 세기 + 기울기×2만큼 쌓여요. 숨쉬기는 8을 덜어 주고, 피로 100이면 실패해요.',
      '구르기는 왼쪽·오른쪽 줄, 물뿜기는 가운데 세로줄, 잠수는 위·아래 줄, 깊은 잠수는 가운데 한 칸 빼고 모두 잠겨요.',
    ],
    keys: '키: 화살표로 칸 이동, Enter 고르기·옮기기, B 고정, S 달래기, U 되돌리기, W 파도 맞기, M 소리',
  },
  en: {
    title: 'City on a Whale',
    stage: (n) => `Stage ${n}`,
    chapters: ['Calm Bay', 'Open Sea', 'Deep Trench'],
    daily: "Today's voyage",
    stages: 'Stages',
    prev: 'Previous stage',
    nextStage: 'Next stage',
    restart: 'Restart',
    mute: 'Mute',
    unmute: 'Unmute',
    waveOf: (n, t) => `Wave ${n}/${t}`,
    wave: 'Wave',
    actions: 'Actions',
    fatigue: 'Fatigue',
    residents: 'Residents',
    tilt: 'Tilt',
    waves: { breath: 'Breath', left: 'Roll left', right: 'Roll right', dive: 'Dive', deep: 'Deep dive', spout: 'Spout' },
    next: 'Next',
    brace: 'Brace',
    soothe: 'Soothe',
    undo: 'Undo',
    meet: 'Meet the wave',
    goal: (w, r) => `Bring all ${r} residents through ${w} waves to harbour`,
    howTouch: 'Tap a building, then an empty plot to move it. Blue plots flood on the next wave.',
    howMouse: 'Click a building, then an empty plot to move it. Blue plots flood on the next wave.',
    setSail: 'Set sail',
    pieces: { house: 'House', garden: 'Garden', hall: 'Town hall' },
    health: (h) => `health ${h} of 3`,
    bracedNote: 'braced',
    floodsNext: 'floods on the next wave',
    emptyPlot: 'Empty plot',
    reefPlot: 'Barnacle reef, nothing can go here',
    gridLabel: 'The village on the whale',
    row: (n) => `Row ${n}`,
    picked: (n) => `${n} picked. Choose an empty plot to move it, or brace it.`,
    moved: (n) => `${n} moved.`,
    braced: (n) => `${n} braced. It holds through this wave.`,
    soothed: (f) => `The whale is soothed. Fatigue ${f}.`,
    undone: 'Last action undone.',
    waveLine: (w, hit, saved) => `${w}: ${hit === 0 ? 'no damage' : `${hit} building${hit === 1 ? '' : 's'} damaged`}${saved ? `, ${saved} braced building${saved === 1 ? '' : 's'} held` : ''}.`,
    denySelect: 'Pick a building first.',
    denyReef: 'Nothing can be moved onto a barnacle reef.',
    denyNoActions: 'No actions left this turn. Meet the wave.',
    denyHall: 'The town hall is heavy: moving it takes both actions.',
    denyBraced: 'Already braced.',
    denyCalm: 'The whale is already calm.',
    denyUndo: 'Nothing to undo.',
    restored: 'Picked up your voyage where you left it.',
    clearTitle: 'Harbour reached!',
    failTitle: 'The village was lost',
    reasonHouse: 'A building went under',
    reasonFatigue: 'The whale grew too tired and sounded',
    starParts: ['arrive', 'no damage', 'fatigue 40 or less'],
    score: 'Score',
    best: 'Best',
    newBest: 'New best!',
    nextVoyage: 'Next voyage',
    retry: 'Try again',
    allClear: 'All 15 voyages complete!',
    stars: (n) => `${n} star${n === 1 ? '' : 's'}`,
    totalStars: (n, m) => `Stars ${n}/${m}`,
    shareLine: (l, s, r, t, sc) => `City on a Whale · ${l} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${r}/${t} residents · ${sc} points`,
    failLine: (l, w, t) => `City on a Whale · ${l} · I sank at wave ${w}/${t}. Can you get through?`,
    help: 'How to sail',
    rules: [
      'Two actions a turn. Moving, bracing and soothing cost one each (moving the town hall costs two).',
      'Buildings on plots the wave floods lose 1 health. A braced building holds through that one wave.',
      'If a house or the town hall reaches 0, the voyage ends. The garden may be lost, but while it lives it takes 2 fatigue off every wave.',
      'Every wave adds 3 + sea strain + 2 × tilt fatigue. A breath takes 8 off. At 100 fatigue the voyage fails.',
      'Rolls flood the left or right column, a spout the middle column, a dive the top and bottom rows, a deep dive everything but the centre.',
    ],
    keys: 'Keys: arrows move between plots, Enter picks or moves, B brace, S soothe, U undo, W meet the wave, M sound',
  },
  ja: {
    title: 'クジラの上の街',
    stage: (n) => `ステージ${n}`,
    chapters: ['静かな湾', '外洋', '深い海溝'],
    daily: '今日の航海',
    stages: 'ステージ',
    prev: '前のステージ',
    nextStage: '次のステージ',
    restart: '最初から',
    mute: '消音',
    unmute: '消音解除',
    waveOf: (n, t) => `波 ${n}/${t}`,
    wave: '波',
    actions: '行動',
    fatigue: '疲労',
    residents: '住民',
    tilt: '傾き',
    waves: { breath: '息つぎ', left: '左に傾く', right: '右に傾く', dive: '潜水', deep: '深い潜水', spout: '潮吹き' },
    next: '次',
    brace: '固定',
    soothe: 'なだめる',
    undo: '戻す',
    meet: '波を受ける',
    goal: (w, r) => `${w}回の波を越えて住民${r}人を港へ運びましょう`,
    howTouch: '建物をタップしてから空きマスをタップすると移せます。青いマスは次の波で沈みます。',
    howMouse: '建物をクリックしてから空きマスをクリックすると移せます。青いマスは次の波で沈みます。',
    setSail: '出航する',
    pieces: { house: '家', garden: '庭', hall: '町役場' },
    health: (h) => `耐久 ${h}/3`,
    bracedNote: '固定済み',
    floodsNext: '次の波で沈みます',
    emptyPlot: '空きマス',
    reefPlot: 'フジツボの岩礁、置けません',
    gridLabel: 'クジラの背の村',
    row: (n) => `${n}列目`,
    picked: (n) => `${n}を選びました。移す空きマスを選ぶか、固定しましょう。`,
    moved: (n) => `${n}を移しました。`,
    braced: (n) => `${n}を固定しました。この波は耐えます。`,
    soothed: (f) => `クジラをなだめました。疲労 ${f}。`,
    undone: '直前の行動を戻しました。',
    waveLine: (w, hit, saved) => `${w}：${hit === 0 ? '被害なし' : `建物${hit}棟が傷みました`}${saved ? `、固定した${saved}棟は耐えました` : ''}。`,
    denySelect: 'まず建物を選びましょう。',
    denyReef: 'フジツボの岩礁には移せません。',
    denyNoActions: 'このターンの行動は使い切りました。波を受けましょう。',
    denyHall: '町役場は重く、移すには行動が2回いります。',
    denyBraced: 'もう固定しています。',
    denyCalm: 'クジラはもう落ち着いています。',
    denyUndo: '戻せる行動がありません。',
    restored: '途中の航海から再開しました。',
    clearTitle: '港に着きました！',
    failTitle: '村を失いました',
    reasonHouse: '建物が一つ沈みました',
    reasonFatigue: 'クジラが疲れ切って深く潜りました',
    starParts: ['到着', '被害なし', '疲労40以下'],
    score: 'スコア',
    best: '最高',
    newBest: '最高記録！',
    nextVoyage: '次の航海',
    retry: 'もう一度',
    allClear: '全15ステージの航海を終えました！',
    stars: (n) => `星${n}つ`,
    totalStars: (n, m) => `星 ${n}/${m}`,
    shareLine: (l, s, r, t, sc) => `クジラの上の街 · ${l} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · 住民 ${r}/${t} · ${sc}点`,
    failLine: (l, w, t) => `クジラの上の街 · ${l} · 波 ${w}/${t}で沈みました。越えられますか？`,
    help: '航海の手引き',
    rules: [
      '1ターンの行動は2回。移す・固定・なだめるで1回ずつ使います（町役場を移すのは2回）。',
      '波が沈めるマスの建物は耐久を1失います。固定した建物はその波だけ耐えます。',
      '家か町役場が0になると航海は終わりです。庭は失ってもかまいませんが、残っていれば波ごとに疲労を2減らします。',
      '波ごとに疲労が3＋海の荒さ＋傾き×2たまります。息つぎで8減り、疲労100で失敗です。',
      '傾きは左右の列、潮吹きは真ん中の列、潜水は上下の行、深い潜水は中央以外すべてを沈めます。',
    ],
    keys: 'キー：矢印でマス移動、Enterで選ぶ・移す、B 固定、S なだめる、U 戻す、W 波を受ける、M 音',
  },
  zh: {
    title: '鲸背之城',
    stage: (n) => `第${n}关`,
    chapters: ['平静海湾', '开阔海域', '深海海沟'],
    daily: '今日航行',
    stages: '关卡',
    prev: '上一关',
    nextStage: '下一关',
    restart: '重新开始',
    mute: '静音',
    unmute: '开启声音',
    waveOf: (n, t) => `海浪 ${n}/${t}`,
    wave: '海浪',
    actions: '行动',
    fatigue: '疲劳',
    residents: '居民',
    tilt: '倾斜',
    waves: { breath: '换气', left: '向左翻', right: '向右翻', dive: '下潜', deep: '深潜', spout: '喷水' },
    next: '下一波',
    brace: '加固',
    soothe: '安抚',
    undo: '撤销',
    meet: '迎接海浪',
    goal: (w, r) => `熬过${w}波海浪，把${r}位居民送到港口`,
    howTouch: '先点按建筑，再点按空地即可移动。蓝色格子会在下一波被淹。',
    howMouse: '先点击建筑，再点击空地即可移动。蓝色格子会在下一波被淹。',
    setSail: '起航',
    pieces: { house: '房屋', garden: '花园', hall: '镇公所' },
    health: (h) => `耐久 ${h}/3`,
    bracedNote: '已加固',
    floodsNext: '下一波会被淹',
    emptyPlot: '空地',
    reefPlot: '藤壶礁，不能放建筑',
    gridLabel: '鲸背上的村庄',
    row: (n) => `第${n}行`,
    picked: (n) => `已选中${n}。选择空地移动它，或加固它。`,
    moved: (n) => `已移动${n}。`,
    braced: (n) => `已加固${n}，能挡住这一波。`,
    soothed: (f) => `已安抚鲸鱼。疲劳 ${f}。`,
    undone: '已撤销上一步。',
    waveLine: (w, hit, saved) => `${w}：${hit === 0 ? '没有损伤' : `${hit}座建筑受损`}${saved ? `，${saved}座加固的建筑挺住了` : ''}。`,
    denySelect: '请先选择一座建筑。',
    denyReef: '藤壶礁上不能放建筑。',
    denyNoActions: '本回合的行动已用完，请迎接海浪。',
    denyHall: '镇公所很重，移动它要用掉两次行动。',
    denyBraced: '已经加固了。',
    denyCalm: '鲸鱼已经很平静了。',
    denyUndo: '没有可以撤销的行动。',
    restored: '已恢复上次的航行。',
    clearTitle: '抵达港口！',
    failTitle: '村庄失守了',
    reasonHouse: '有一座建筑沉没了',
    reasonFatigue: '鲸鱼太累，潜入了深海',
    starParts: ['抵达', '无损伤', '疲劳不超过40'],
    score: '得分',
    best: '最佳',
    newBest: '新纪录！',
    nextVoyage: '下一次航行',
    retry: '再试一次',
    allClear: '15次航行全部完成！',
    stars: (n) => `${n}颗星`,
    totalStars: (n, m) => `星 ${n}/${m}`,
    shareLine: (l, s, r, t, sc) => `鲸背之城 · ${l} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · 居民 ${r}/${t} · ${sc}分`,
    failLine: (l, w, t) => `鲸背之城 · ${l} · 我在第${w}/${t}波沉没了。你能挺过去吗？`,
    help: '航行说明',
    rules: [
      '每回合有2次行动。移动、加固、安抚各用1次（移动镇公所要用2次）。',
      '海浪淹没的格子上的建筑会失去1点耐久。加固过的建筑只能挡住那一波。',
      '房屋或镇公所耐久降到0，航行就结束。花园可以失去，但只要还在，每波会减少2点疲劳。',
      '每一波增加 3＋海况＋倾斜×2 的疲劳。换气减少8点，疲劳到100即失败。',
      '翻身淹没左列或右列，喷水淹没中间一列，下潜淹没上下两行，深潜淹没除中心外的所有格子。',
    ],
    keys: '按键：方向键移动格子，Enter 选择或移动，B 加固，S 安抚，U 撤销，W 迎接海浪，M 声音',
  },
  fr: {
    title: 'La ville sur la baleine',
    stage: (n) => `Niveau ${n}`,
    chapters: ['Baie calme', 'Haute mer', 'Fosse profonde'],
    daily: 'Voyage du jour',
    stages: 'Niveaux',
    prev: 'Niveau précédent',
    nextStage: 'Niveau suivant',
    restart: 'Recommencer',
    mute: 'Couper le son',
    unmute: 'Activer le son',
    waveOf: (n, t) => `Vague ${n}/${t}`,
    wave: 'Vague',
    actions: 'Actions',
    fatigue: 'Fatigue',
    residents: 'Habitants',
    tilt: 'Gîte',
    waves: { breath: 'Souffle', left: 'Roulis gauche', right: 'Roulis droit', dive: 'Plongée', deep: 'Grande plongée', spout: 'Jet' },
    next: 'Suivante',
    brace: 'Arrimer',
    soothe: 'Apaiser',
    undo: 'Annuler',
    meet: 'Affronter la vague',
    goal: (w, r) => `Menez les ${r} habitants au port à travers ${w} vagues`,
    howTouch: 'Touchez un bâtiment, puis une case vide pour le déplacer. Les cases bleues seront inondées à la prochaine vague.',
    howMouse: 'Cliquez sur un bâtiment, puis sur une case vide pour le déplacer. Les cases bleues seront inondées à la prochaine vague.',
    setSail: 'Lever l’ancre',
    pieces: { house: 'Maison', garden: 'Jardin', hall: 'Mairie' },
    health: (h) => `solidité ${h} sur 3`,
    bracedNote: 'arrimé',
    floodsNext: 'inondée à la prochaine vague',
    emptyPlot: 'Case vide',
    reefPlot: 'Récif de balanes, rien ne peut y aller',
    gridLabel: 'Le village sur la baleine',
    row: (n) => `Rangée ${n}`,
    picked: (n) => `${n} choisi(e). Choisissez une case vide pour le déplacer, ou arrimez-le.`,
    moved: (n) => `${n} déplacé(e).`,
    braced: (n) => `${n} arrimé(e) : tient pendant cette vague.`,
    soothed: (f) => `La baleine est apaisée. Fatigue ${f}.`,
    undone: 'Dernière action annulée.',
    waveLine: (w, hit, saved) => `${w} : ${hit === 0 ? 'aucun dégât' : `${hit} bâtiment${hit > 1 ? 's' : ''} touché${hit > 1 ? 's' : ''}`}${saved ? `, ${saved} bâtiment${saved > 1 ? 's' : ''} arrimé${saved > 1 ? 's ont' : ' a'} tenu` : ''}.`,
    denySelect: 'Choisissez d’abord un bâtiment.',
    denyReef: 'Rien ne peut aller sur un récif de balanes.',
    denyNoActions: 'Plus d’action ce tour-ci. Affrontez la vague.',
    denyHall: 'La mairie est lourde : la déplacer prend les deux actions.',
    denyBraced: 'Déjà arrimé.',
    denyCalm: 'La baleine est déjà calme.',
    denyUndo: 'Rien à annuler.',
    restored: 'Voyage repris là où vous l’aviez laissé.',
    clearTitle: 'Port atteint !',
    failTitle: 'Le village est perdu',
    reasonHouse: 'Un bâtiment a sombré',
    reasonFatigue: 'La baleine, épuisée, a sondé',
    starParts: ['arrivée', 'aucun dégât', 'fatigue 40 ou moins'],
    score: 'Score',
    best: 'Record',
    newBest: 'Nouveau record !',
    nextVoyage: 'Voyage suivant',
    retry: 'Réessayer',
    allClear: 'Les 15 voyages sont terminés !',
    stars: (n) => `${n} étoile${n > 1 ? 's' : ''}`,
    totalStars: (n, m) => `Étoiles ${n}/${m}`,
    shareLine: (l, s, r, t, sc) => `La ville sur la baleine · ${l} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${r}/${t} habitants · ${sc} points`,
    failLine: (l, w, t) => `La ville sur la baleine · ${l} · J’ai sombré à la vague ${w}/${t}. Ferez-vous mieux ?`,
    help: 'Comment naviguer',
    rules: [
      'Deux actions par tour. Déplacer, arrimer et apaiser en coûtent une (déplacer la mairie en coûte deux).',
      'Un bâtiment sur une case inondée perd 1 de solidité. Un bâtiment arrimé tient pendant cette seule vague.',
      'Si une maison ou la mairie tombe à 0, le voyage s’arrête. Le jardin peut être perdu, mais tant qu’il vit il retire 2 de fatigue à chaque vague.',
      'Chaque vague ajoute 3 + force de la mer + 2 × gîte de fatigue. Un souffle en retire 8. À 100, le voyage échoue.',
      'Le roulis inonde la colonne de gauche ou de droite, le jet celle du milieu, la plongée les rangées du haut et du bas, la grande plongée tout sauf le centre.',
    ],
    keys: 'Touches : flèches pour changer de case, Entrée pour choisir ou déplacer, B arrimer, S apaiser, U annuler, W affronter la vague, M son',
  },
  es: {
    title: 'La ciudad sobre la ballena',
    stage: (n) => `Nivel ${n}`,
    chapters: ['Bahía tranquila', 'Mar abierto', 'Fosa profunda'],
    daily: 'Travesía del día',
    stages: 'Niveles',
    prev: 'Nivel anterior',
    nextStage: 'Nivel siguiente',
    restart: 'Empezar de nuevo',
    mute: 'Silenciar',
    unmute: 'Activar sonido',
    waveOf: (n, t) => `Ola ${n}/${t}`,
    wave: 'Ola',
    actions: 'Acciones',
    fatigue: 'Cansancio',
    residents: 'Habitantes',
    tilt: 'Escora',
    waves: { breath: 'Respiro', left: 'Giro izquierda', right: 'Giro derecha', dive: 'Inmersión', deep: 'Gran inmersión', spout: 'Chorro' },
    next: 'Próxima',
    brace: 'Amarrar',
    soothe: 'Calmar',
    undo: 'Deshacer',
    meet: 'Recibir la ola',
    goal: (w, r) => `Lleva a los ${r} habitantes al puerto a través de ${w} olas`,
    howTouch: 'Toca un edificio y luego una casilla vacía para moverlo. Las casillas azules se inundan con la próxima ola.',
    howMouse: 'Haz clic en un edificio y luego en una casilla vacía para moverlo. Las casillas azules se inundan con la próxima ola.',
    setSail: 'Zarpar',
    pieces: { house: 'Casa', garden: 'Jardín', hall: 'Ayuntamiento' },
    health: (h) => `solidez ${h} de 3`,
    bracedNote: 'amarrado',
    floodsNext: 'se inunda con la próxima ola',
    emptyPlot: 'Casilla vacía',
    reefPlot: 'Arrecife de percebes, aquí no cabe nada',
    gridLabel: 'El pueblo sobre la ballena',
    row: (n) => `Fila ${n}`,
    picked: (n) => `${n} elegido. Elige una casilla vacía para moverlo, o amárralo.`,
    moved: (n) => `${n} movido.`,
    braced: (n) => `${n} amarrado: aguanta esta ola.`,
    soothed: (f) => `La ballena se calma. Cansancio ${f}.`,
    undone: 'Última acción deshecha.',
    waveLine: (w, hit, saved) => `${w}: ${hit === 0 ? 'sin daños' : `${hit} edificio${hit === 1 ? '' : 's'} dañado${hit === 1 ? '' : 's'}`}${saved ? `, ${saved} edificio${saved === 1 ? ' amarrado aguantó' : 's amarrados aguantaron'}` : ''}.`,
    denySelect: 'Primero elige un edificio.',
    denyReef: 'No se puede mover nada a un arrecife de percebes.',
    denyNoActions: 'No quedan acciones en este turno. Recibe la ola.',
    denyHall: 'El ayuntamiento pesa: moverlo cuesta las dos acciones.',
    denyBraced: 'Ya está amarrado.',
    denyCalm: 'La ballena ya está tranquila.',
    denyUndo: 'No hay nada que deshacer.',
    restored: 'Seguimos la travesía donde la dejaste.',
    clearTitle: '¡Llegaste al puerto!',
    failTitle: 'El pueblo se perdió',
    reasonHouse: 'Un edificio se hundió',
    reasonFatigue: 'La ballena, agotada, se sumergió',
    starParts: ['llegada', 'sin daños', 'cansancio 40 o menos'],
    score: 'Puntos',
    best: 'Récord',
    newBest: '¡Nuevo récord!',
    nextVoyage: 'Siguiente travesía',
    retry: 'Reintentar',
    allClear: '¡Completaste las 15 travesías!',
    stars: (n) => `${n} estrella${n === 1 ? '' : 's'}`,
    totalStars: (n, m) => `Estrellas ${n}/${m}`,
    shareLine: (l, s, r, t, sc) => `La ciudad sobre la ballena · ${l} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${r}/${t} habitantes · ${sc} puntos`,
    failLine: (l, w, t) => `La ciudad sobre la ballena · ${l} · Me hundí en la ola ${w}/${t}. ¿Puedes pasarla?`,
    help: 'Cómo navegar',
    rules: [
      'Dos acciones por turno. Mover, amarrar y calmar cuestan una (mover el ayuntamiento cuesta dos).',
      'Un edificio en una casilla inundada pierde 1 de solidez. Un edificio amarrado aguanta solo esa ola.',
      'Si una casa o el ayuntamiento llega a 0, la travesía termina. El jardín se puede perder, pero mientras viva quita 2 de cansancio en cada ola.',
      'Cada ola suma 3 + fuerza del mar + 2 × escora de cansancio. Un respiro quita 8. Con 100 de cansancio, fracasas.',
      'El giro inunda la columna izquierda o derecha, el chorro la del centro, la inmersión las filas de arriba y abajo, la gran inmersión todo menos el centro.',
    ],
    keys: 'Teclas: flechas para cambiar de casilla, Intro para elegir o mover, B amarrar, S calmar, U deshacer, W recibir la ola, M sonido',
  },
};

function stageFor(mode: Mode): WhaleStage {
  return mode.kind === 'stage' ? whaleStage(mode.n) : whaleDailyStage(mode.day) ?? whaleStage(1);
}

const ICON_BUTTON = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-whale-glass/40 text-whale-foam transition-transform duration-75 hover:bg-whale-hide active:scale-90 active:bg-whale-hide disabled:opacity-40';
const ACTION_BUTTON = 'min-h-11 min-w-11 rounded-xl leading-tight border border-whale-glass/50 bg-whale-deep px-2 text-sm font-bold text-whale-foam transition-transform duration-75 active:scale-95 active:bg-whale-hide disabled:opacity-40';
const MEET_BUTTON = 'min-h-11 min-w-11 flex-1 rounded-xl leading-tight bg-whale-amber px-3 text-sm font-black text-whale-night transition-transform duration-75 active:scale-95 active:bg-whale-coral disabled:opacity-40';

export default function WhaleCity({ locale = 'en' }: { locale?: Locale }) {
  const t = COPY[locale] ?? COPY.en;
  const reducedMotion = usePrefersReducedMotion();
  const [save, setSave] = useState<WhaleSave>(emptyWhaleSave);
  const [mode, setMode] = useState<Mode>({ kind: 'stage', n: 1 });
  const stage = useMemo(() => stageFor(mode), [mode]);
  const [run, setRun] = useState<WhaleRun>(() => startWhaleRun(whaleStage(1)));
  const [selected, setSelected] = useState<number | null>(null);
  const [event, setEvent] = useState<WhaleBoardEvent | null>(null);
  const [focusSlot, setFocusSlot] = useState(4);
  const [pressedSlot, setPressedSlot] = useState<number | null>(null);
  // The focus ring is drawn only for keyboard play; a tap shows the press instead.
  const [keyboard, setKeyboard] = useState(false);
  const [status, setStatus] = useState('');
  const [sailed, setSailed] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [result, setResult] = useState<{ stars: number; score: number; best: number; newBest: boolean } | null>(null);
  const [touch, setTouch] = useState(true);
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState('');
  const { copied, shareText } = useClipboardShare();
  const sfxRef = useRef<WhaleCitySfx | null>(null);
  const hapticsRef = useRef<Haptics | null>(null);
  const serial = useRef(0);
  const timers = useRef<number[]>([]);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;

  // Load the save, a link (?stage=n or ?voyage=YYYY-MM-DD) or the voyage in progress, after hydration.
  useEffect(() => {
    const loaded = loadWhaleSave();
    setToday(getTodayDateStr());
    setTouch(typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches);
    hapticsRef.current = createHaptics({ enabled: readHapticsEnabled() });
    const params = new URLSearchParams(window.location.search);
    const voyage = params.get('voyage');
    const stageParam = Number(params.get('stage'));
    let nextMode: Mode = { kind: 'stage', n: whaleUnlockedStage(loaded) };
    let nextRun: WhaleRun | null = null;
    if (voyage && whaleDailyStage(voyage)) {
      nextMode = { kind: 'daily', day: voyage };
    } else if (Number.isInteger(stageParam) && stageParam >= 1 && stageParam <= WHALE_STAGE_COUNT) {
      nextMode = { kind: 'stage', n: stageParam };
    } else if (loaded.run) {
      nextMode = loaded.run.mode === 'stage' ? { kind: 'stage', n: loaded.run.stage } : { kind: 'daily', day: loaded.run.day };
    }
    // The voyage in progress comes back when the page opens on its own stage or day, link or not (a refresh
    // keeps a ?stage= or ?voyage= link in the address bar).
    const saved = loaded.run;
    if (saved && ((saved.mode === 'stage' && nextMode.kind === 'stage' && saved.stage === nextMode.n) || (saved.mode === 'daily' && nextMode.kind === 'daily' && saved.day === nextMode.day))) {
      const replayed = replayWhaleActions(stageFor(nextMode), saved.actions);
      if (replayed && replayed.phase === 'sailing' && replayed.log.length > 0) nextRun = replayed;
    }
    if (!nextRun && loaded.run && !voyage && !(Number.isInteger(stageParam) && stageParam >= 1 && stageParam <= WHALE_STAGE_COUNT)) nextMode = { kind: 'stage', n: whaleUnlockedStage(loaded) };
    setSave(loaded);
    setMode(nextMode);
    setRun(nextRun ?? startWhaleRun(stageFor(nextMode)));
    if (nextRun) {
      setSailed(true);
      setStatus(COPY[locale]?.restored ?? COPY.en.restored);
    }
    setReady(true);
  }, [locale]);

  // One write for stars, dailies, mute and the voyage in progress, so a refresh picks the voyage up.
  useEffect(() => {
    if (!ready) return;
    const keep = run.phase === 'sailing' && run.log.length > 0;
    const nextRun: WhaleSave['run'] = keep ? (mode.kind === 'stage' ? { mode: 'stage', stage: mode.n, actions: [...run.log] } : { mode: 'daily', day: mode.day, actions: [...run.log] }) : null;
    storeWhaleSave({ ...save, run: nextRun });
  }, [save, run, mode, ready]);

  useEffect(() => () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    sfxRef.current?.close();
  }, []);

  const sfx = useCallback((): WhaleCitySfx => {
    if (!sfxRef.current) {
      sfxRef.current = createWhaleCitySfx();
      sfxRef.current.setMuted(saveRef.current.muted);
    }
    return sfxRef.current;
  }, []);

  useEffect(() => {
    sfxRef.current?.setAmbience(sailed && run.phase === 'sailing');
  }, [sailed, run.phase]);

  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const buzz = (kind: HapticKind) => hapticsRef.current?.fire(kind);
  const fire = (kind: WhaleBoardEventKind, slot: number, from?: number) => {
    serial.current += 1;
    setEvent({ kind, slot, from, serial: serial.current });
  };

  const sailing = run.phase === 'sailing';
  const label = mode.kind === 'stage' ? t.stage(mode.n) : `${t.daily} · ${mode.day}`;
  const totalResidents = whaleStageResidents(stage);
  const nameOf = (id: number) => t.pieces[run.pieces[id]!.kind];

  const ensureSailing = () => {
    if (sailed) return;
    setSailed(true);
    sfx().start();
  };

  const deny = (reason: string, slot: number) => {
    sfx().deny();
    buzz('tap');
    fire('deny', slot);
    setStatus(reason);
  };

  const finish = (next: WhaleRun) => {
    const won = next.phase === 'arrived';
    const stars = whaleStars(next);
    const score = whaleRunScore(next);
    const previous = mode.kind === 'stage' ? save.best[mode.n - 1] ?? 0 : save.daily[mode.day]?.score ?? 0;
    if (won) {
      const updated = mode.kind === 'stage' ? recordWhaleStage(save, mode.n, stars, score) : recordWhaleDaily(save, mode.day, stars, score);
      setSave({ ...updated, run: null });
      if (mode.kind === 'daily') recordDailyPuzzleClear(SLUG, mode.day);
    }
    setResult({ stars, score, best: Math.max(previous, score), newBest: won && score > previous });
    savePrototypeResult(won ? { slug: SLUG, outcome: 'w', score } : { slug: SLUG, outcome: 'l' });
    later(reducedMotion ? 150 : 900, () => setShowResult(true));
  };

  const tapSlot = (slot: number) => {
    if (!sailing) return;
    ensureSailing();
    const piece = whalePieceAt(run, slot);
    if (piece) {
      if (selected === piece.id) {
        setSelected(null);
        setStatus('');
        return;
      }
      setSelected(piece.id);
      sfx().select();
      buzz('tap');
      fire('select', slot);
      setStatus(t.picked(t.pieces[piece.kind]));
      return;
    }
    if (stage.reefs.includes(slot)) return deny(t.denyReef, slot);
    if (selected === null) return deny(t.denySelect, slot);
    if (!canMoveWhalePiece(stage, run, selected, slot)) {
      const cost = WHALE_KINDS[run.pieces[selected]!.kind].cost;
      return deny(run.actions === 0 ? t.denyNoActions : cost > run.actions ? t.denyHall : t.denySelect, slot);
    }
    const from = run.pieces[selected]!.slot;
    const next = moveWhalePiece(stage, run, selected, slot);
    sfx().move();
    buzz('place');
    fire('move', slot, from);
    setStatus(t.moved(nameOf(selected)));
    setSelected(null);
    setRun(next);
  };

  const brace = () => {
    if (!sailing) return;
    ensureSailing();
    if (selected === null) return deny(t.denySelect, focusSlot);
    const slot = run.pieces[selected]!.slot;
    if (!canBraceWhalePiece(stage, run, selected)) return deny(run.pieces[selected]!.braced ? t.denyBraced : t.denyNoActions, slot);
    sfx().brace();
    buzz('place');
    fire('brace', slot);
    setStatus(t.braced(nameOf(selected)));
    setRun(braceWhalePiece(stage, run, selected));
  };

  const soothe = () => {
    if (!sailing) return;
    ensureSailing();
    if (!canSootheWhale(stage, run)) return deny(run.actions === 0 ? t.denyNoActions : t.denyCalm, 4);
    const next = sootheWhaleRun(stage, run);
    sfx().soothe();
    buzz('success');
    fire('soothe', 4);
    setStatus(t.soothed(next.fatigue));
    setRun(next);
  };

  const undo = () => {
    if (!sailing) return;
    const next = undoWhaleAction(stage, run);
    if (next === run) return deny(t.denyUndo, focusSlot);
    sfx().undo();
    fire('undo', focusSlot);
    setStatus(t.undone);
    setSelected(null);
    setRun(next);
  };

  const meet = () => {
    if (!sailing) return;
    ensureSailing();
    const next = meetWhaleWave(stage, run);
    if (next === run || !next.last) return;
    const s = sfx();
    const report = next.last;
    s.wave();
    if (report.wave === 'breath') later(reducedMotion ? 0 : 120, () => s.breath());
    if (report.hit.length) later(reducedMotion ? 0 : 260, () => s.crash());
    fire('wave', 4);
    if (next.phase === 'lost') {
      later(reducedMotion ? 0 : 420, () => s.fail());
      buzz('fail');
    } else if (next.phase === 'arrived') {
      later(reducedMotion ? 0 : 420, () => s.clear());
      buzz('win');
    } else if (report.hit.length) {
      buzz('fail');
    }
    setStatus(`${t.waveLine(t.waves[report.wave], report.hit.length, report.saved.length)} ${t.fatigue} ${next.fatigue}.`);
    setSelected(null);
    setRun(next);
    if (next.phase !== 'sailing') finish(next);
  };

  const begin = (nextMode: Mode) => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    setMode(nextMode);
    setRun(startWhaleRun(stageFor(nextMode)));
    setSelected(null);
    setShowResult(false);
    setResult(null);
    setEvent(null);
    setStatus('');
    setSailed(false);
  };

  const toggleMute = () => {
    const muted = !save.muted;
    setSave({ ...save, muted });
    sfx().setMuted(muted);
  };

  // Keyboard on the grid: arrows move between plots, Enter/Space picks or moves.
  const onGridKey = (e: KeyboardEvent<HTMLButtonElement>, slot: number) => {
    if (!keyboard) setKeyboard(true);
    const col = slot % 3;
    const row = Math.floor(slot / 3);
    let target: number | null = null;
    if (e.key === 'ArrowLeft') target = row * 3 + Math.max(0, col - 1);
    if (e.key === 'ArrowRight') target = row * 3 + Math.min(2, col + 1);
    if (e.key === 'ArrowUp') target = Math.max(0, row - 1) * 3 + col;
    if (e.key === 'ArrowDown') target = Math.min(2, row + 1) * 3 + col;
    if (target !== null) {
      e.preventDefault();
      setFocusSlot(target);
      gridRef.current?.querySelector<HTMLButtonElement>(`[data-slot="${target}"]`)?.focus();
    }
  };

  // B / S / U / W / M anywhere in the game (not while typing elsewhere).
  const onRootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const map: Record<string, () => void> = { b: brace, s: soothe, u: undo, w: meet, m: toggleMute };
    if (map[k]) {
      e.preventDefault();
      map[k]();
    }
  };

  const unlocked = whaleUnlockedStage(save);
  const next = whaleNextWave(stage, run);
  const flooded = next ? whaleFlood(next) : [];
  const tilt = whaleTiltOf(run.pieces);
  const delta = whaleFatigueDelta(stage, run);
  const maxStars = WHALE_STAGE_COUNT * 3;
  const won = run.phase === 'arrived';
  const parts = whaleStarParts(run);

  const plotLabel = (slot: number): string => {
    const piece = whalePieceAt(run, slot);
    const wet = flooded.includes(slot) ? `, ${t.floodsNext}` : '';
    if (piece) return `${t.pieces[piece.kind]}, ${t.health(piece.health)}${piece.braced ? `, ${t.bracedNote}` : ''}${wet}`;
    if (stage.reefs.includes(slot)) return t.reefPlot;
    return `${t.emptyPlot}${wet}`;
  };

  const share = () => {
    if (!result) return;
    const query = mode.kind === 'daily' ? `?voyage=${mode.day}` : `?stage=${mode.n}`;
    const url = `${window.location.origin}${window.location.pathname}${query}`;
    const line = won ? t.shareLine(label, result.stars, whaleResidents(run), totalResidents, result.score) : t.failLine(label, run.turn, stage.waves.length);
    void shareText(`${line}\n${url}`);
  };

  return (
    <div className="mx-auto w-full max-w-md px-2 text-whale-foam sm:px-0" onKeyDown={onRootKey}>
      <div className="rounded-3xl border border-whale-glass/30 bg-whale-night p-2 shadow-lg sm:p-3">
        {/* HUD: stage, mode, restart, sound. */}
        <div className="flex items-center gap-1">
          {mode.kind === 'stage' ? (
            <>
              <button type="button" className={ICON_BUTTON} aria-label={t.prev} disabled={mode.n <= 1} onClick={() => begin({ kind: 'stage', n: mode.n - 1 })}>
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <div className="min-w-0 flex-1 text-center">
                <p className="truncate text-sm font-black text-whale-amber">{t.stage(mode.n)} · {t.chapters[stage.chapter]}</p>
                <p className="truncate text-xs text-whale-foam/80">
                  {'★'.repeat(save.stars[mode.n - 1] ?? 0)}{'☆'.repeat(3 - (save.stars[mode.n - 1] ?? 0))} · {t.totalStars(totalWhaleStars(save), maxStars)}
                </p>
              </div>
              <button type="button" className={ICON_BUTTON} aria-label={t.nextStage} disabled={mode.n >= Math.max(unlocked, 1) || mode.n >= WHALE_STAGE_COUNT} onClick={() => begin({ kind: 'stage', n: mode.n + 1 })}>
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <div className="min-w-0 flex-1 px-1">
              <p className="truncate text-sm font-black text-whale-amber">{t.daily}</p>
              <p className="truncate text-xs text-whale-foam/80">
                {mode.day}
                {save.daily[mode.day] ? ` · ${'★'.repeat(save.daily[mode.day]!.stars)}${'☆'.repeat(3 - save.daily[mode.day]!.stars)}` : ''}
              </p>
            </div>
          )}
          <button
            type="button"
            className={ICON_BUTTON}
            aria-label={mode.kind === 'daily' ? t.stages : t.daily}
            title={mode.kind === 'daily' ? t.stages : t.daily}
            onClick={() => begin(mode.kind === 'daily' ? { kind: 'stage', n: unlocked } : { kind: 'daily', day: today || getTodayDateStr() })}
          >
            {mode.kind === 'daily' ? <Layers className="size-5" aria-hidden="true" /> : <CalendarDays className="size-5" aria-hidden="true" />}
          </button>
          <button type="button" className={ICON_BUTTON} aria-label={t.restart} title={t.restart} onClick={() => begin(mode)}>
            <RotateCcw className="size-5" aria-hidden="true" />
          </button>
          <button type="button" className={ICON_BUTTON} aria-pressed={save.muted} aria-label={save.muted ? t.unmute : t.mute} title={`${save.muted ? t.unmute : t.mute} (M)`} onClick={toggleMute}>
            {save.muted ? <VolumeX className="size-5" aria-hidden="true" /> : <Volume2 className="size-5" aria-hidden="true" />}
          </button>
        </div>

        {/* Voyage numbers: five fixed columns (label over value), so the board never moves as numbers change. */}
        <dl className="mt-1 grid grid-cols-5 gap-1 px-1 text-center text-xs leading-4 tabular-nums">
          <div className="min-w-0">
            <dt className="truncate text-whale-foam/80">{t.wave}</dt>
            <dd className="font-bold text-whale-glass">{Math.min(run.turn + (sailing ? 1 : 0), stage.waves.length)}/{stage.waves.length}</dd>
          </div>
          <div className="min-w-0">
            <dt className="truncate text-whale-foam/80">{t.actions}</dt>
            <dd className="flex h-4 items-center justify-center gap-1">
              {Array.from({ length: WHALE_ACTIONS }, (_, i) => (
                <span key={i} aria-hidden="true" className={i < (sailing ? run.actions : 0) ? 'inline-block size-2.5 rounded-full bg-whale-amber' : 'inline-block size-2.5 rounded-full border border-whale-amber'} />
              ))}
              <span className="sr-only">{sailing ? run.actions : 0}/{WHALE_ACTIONS}</span>
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="truncate text-whale-foam/80">{t.fatigue}</dt>
            <dd className={run.fatigue >= 70 ? 'font-bold text-whale-coral' : 'font-bold'}>
              {run.fatigue}{sailing ? <span className="font-normal text-whale-foam/80"> {delta >= 0 ? '+' : ''}{delta}</span> : null}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="truncate text-whale-foam/80">{t.residents}</dt>
            <dd className="font-bold">{whaleResidents(run)}/{totalResidents}</dd>
          </div>
          <div className="min-w-0">
            <dt className="truncate text-whale-foam/80">{t.tilt}</dt>
            <dd className="font-bold">{tilt === 0 ? '0' : tilt < 0 ? `←${-tilt}` : `${tilt}→`}</dd>
          </div>
        </dl>

        <div className="mt-1">
          <WhaleCityCanvas
            stage={stage}
            run={run}
            waveNames={t.waves}
            nextLabel={t.next}
            selected={selected}
            focusSlot={keyboard ? focusSlot : null}
            pressedSlot={pressedSlot}
            reducedMotion={reducedMotion}
            event={event}
          >
            <div ref={gridRef} role="grid" aria-label={t.gridLabel} className="absolute left-1/8 right-1/8 top-5/16 bottom-1/16 z-10 grid grid-rows-3">
              {[0, 1, 2].map((row) => (
                <div key={row} role="row" aria-label={t.row(row + 1)} className="grid min-h-0 grid-cols-3">
                  {[0, 1, 2].map((col) => {
                    const slot = row * 3 + col;
                    return (
                      <button
                        key={slot}
                        type="button"
                        role="gridcell"
                        data-slot={slot}
                        tabIndex={focusSlot === slot ? 0 : -1}
                        aria-label={plotLabel(slot)}
                        aria-selected={selected !== null && run.pieces[selected]?.slot === slot}
                        onFocus={(e) => { setFocusSlot(slot); if (e.currentTarget.matches(':focus-visible')) setKeyboard(true); }}
                        onClick={() => tapSlot(slot)}
                        onKeyDown={(e) => onGridKey(e, slot)}
                        onPointerDown={() => { setPressedSlot(slot); setKeyboard(false); }}
                        onPointerUp={() => setPressedSlot(null)}
                        onPointerLeave={() => setPressedSlot(null)}
                        onPointerCancel={() => setPressedSlot(null)}
                        className="min-h-11 min-w-11 cursor-pointer bg-transparent focus-visible:outline-none"
                      />
                    );
                  })}
                </div>
              ))}
            </div>

            {/* Title on the board: what this voyage is and how to start; one tap sets sail. */}
            {ready && !sailed && sailing && run.log.length === 0 && (
              <div className="absolute inset-x-3 bottom-3 z-20 rounded-2xl border border-whale-glass/50 bg-whale-night/90 px-3 py-2 text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-whale-glass">{label} · {t.chapters[stage.chapter]}</p>
                <p className="text-lg font-black text-whale-foam">{t.title}</p>
                <p className="text-xs text-whale-foam">{t.goal(stage.waves.length, totalResidents)}</p>
                <p className="mt-1 text-xs text-whale-foam/80">{touch ? t.howTouch : t.howMouse}</p>
                <button type="button" className="mt-2 min-h-11 min-w-11 rounded-xl bg-whale-amber px-5 text-sm font-black text-whale-night transition-transform duration-75 active:scale-95 active:bg-whale-coral" onClick={ensureSailing}>
                  {t.setSail}
                </button>
              </div>
            )}

            {/* Clear and fail look different: a plaster card under a sunset harbour, or a night card with a coral edge. */}
            {!sailing && showResult && result && (
              <div
                className={
                  won
                    ? 'absolute inset-x-2 bottom-2 z-30 rounded-2xl border-2 border-whale-amber bg-whale-plaster p-2 text-center text-whale-night shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4'
                    : 'absolute inset-x-2 bottom-2 z-30 rounded-2xl border-2 border-whale-coral bg-whale-night/95 p-2 text-center text-whale-foam shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95'
                }
                role="dialog"
                aria-label={won ? t.clearTitle : t.failTitle}
              >
                <p className={won ? 'text-lg font-black text-whale-night' : 'text-lg font-black text-whale-coral'}>{won ? t.clearTitle : t.failTitle}</p>
                {won ? (
                  <p className="text-xs font-bold text-whale-night">
                    <span className="text-xl tracking-widest text-whale-roof" aria-hidden="true">{'★'.repeat(result.stars)}{'☆'.repeat(3 - result.stars)}</span>
                    <span className="sr-only">{t.stars(result.stars)}</span>
                    <span className="block">{t.starParts.map((p, i) => `${parts[i] ? '★' : '☆'} ${p}`).join('  ')}</span>
                  </p>
                ) : (
                  <p className="text-xs text-whale-foam">{run.reason === 'fatigue' ? t.reasonFatigue : t.reasonHouse}</p>
                )}
                <dl className="mt-1 grid grid-cols-3 gap-1 text-xs">
                  <div>
                    <dt className={won ? 'text-whale-night' : 'text-whale-foam/80'}>{won ? t.score : t.wave}</dt>
                    <dd className="text-base font-black">{won ? result.score : `${run.turn}/${stage.waves.length}`}</dd>
                  </div>
                  <div>
                    <dt className={won ? 'text-whale-night' : 'text-whale-foam/80'}>{t.residents}</dt>
                    <dd className="text-base font-black">{whaleResidents(run)}/{totalResidents}</dd>
                  </div>
                  <div>
                    <dt className={won ? 'text-whale-night' : 'text-whale-foam/80'}>{won ? t.best : t.fatigue}</dt>
                    <dd className="text-base font-black">{won ? result.best : run.fatigue}</dd>
                  </div>
                </dl>
                {won && result.newBest && <p className="text-xs font-bold text-whale-night">{t.newBest}</p>}
                {won && mode.kind === 'stage' && mode.n === WHALE_STAGE_COUNT && <p className="text-xs font-bold text-whale-night">{t.allClear}</p>}
                <div className="mt-1 grid grid-cols-2 gap-1">
                  {won && mode.kind === 'stage' && mode.n < WHALE_STAGE_COUNT ? (
                    <button type="button" className="min-h-11 min-w-11 rounded-xl bg-whale-night px-3 text-sm font-black text-whale-amber transition-transform duration-75 active:scale-95 active:bg-whale-deep" onClick={() => begin({ kind: 'stage', n: mode.n + 1 })}>
                      {t.nextVoyage}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={won ? 'min-h-11 min-w-11 rounded-xl border-2 border-whale-night px-3 text-sm font-bold text-whale-night transition-transform duration-75 active:scale-95 active:bg-whale-amber' : 'min-h-11 min-w-11 rounded-xl bg-whale-coral px-3 text-sm font-black text-whale-night transition-transform duration-75 active:scale-95 active:bg-whale-amber'}
                    onClick={() => begin(mode)}
                  >
                    {t.retry}
                  </button>
                  <button
                    type="button"
                    className={won ? 'col-span-2 min-h-11 min-w-11 rounded-xl border-2 border-whale-roof px-3 text-sm font-bold text-whale-night transition-transform duration-75 active:scale-95 active:bg-whale-amber' : 'min-h-11 min-w-11 rounded-xl border-2 border-whale-glass px-3 text-sm font-bold text-whale-foam transition-transform duration-75 active:scale-95 active:bg-whale-hide'}
                    onClick={share}
                  >
                    {won ? shareTextLabel(locale, copied) : challengeLinkLabel(locale, copied)}
                  </button>
                </div>
              </div>
            )}
          </WhaleCityCanvas>
        </div>

        <p className="mt-1 line-clamp-2 h-8 px-1 text-xs font-bold leading-4 text-whale-amber" aria-live="polite">{status}</p>

        {/* Actions for this turn. */}
        <div className="mt-1 flex gap-1">
          <button type="button" className={ACTION_BUTTON} aria-keyshortcuts="B" disabled={!sailing} onClick={brace}>{t.brace}</button>
          <button type="button" className={ACTION_BUTTON} aria-keyshortcuts="S" disabled={!sailing} onClick={soothe}>{t.soothe}</button>
          <button type="button" className={ACTION_BUTTON} aria-keyshortcuts="U" disabled={!sailing} onClick={undo}>{t.undo}</button>
          <button type="button" className={MEET_BUTTON} aria-keyshortcuts="W" disabled={!sailing} onClick={meet}>{t.meet}</button>
        </div>

        <details className="mt-2 px-1 text-xs text-whale-foam">
          <summary className="min-h-11 cursor-pointer py-3 font-bold text-whale-foam">{t.help}</summary>
          <ul className="grid list-disc gap-1 pb-1 pl-4">
            {t.rules.map((r) => <li key={r}>{r}</li>)}
          </ul>
          <p className="pt-1 text-whale-foam/80">{t.keys}</p>
        </details>
      </div>
    </div>
  );
}
