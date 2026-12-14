import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Ear, Flame, Hourglass, Layers, Megaphone, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { Locale } from '../../lib/i18n';
import {
  LIVING_DIRS,
  LIVING_H,
  LIVING_OFFER,
  LIVING_STAGE_COUNT,
  LIVING_STRESS_MAX,
  LIVING_W,
  adjacentGates,
  applyLivingAction,
  canObserve,
  canOffer,
  canStep,
  gateIndexAt,
  gateOpen,
  livingDailyStage,
  livingScore,
  livingStage,
  livingStars,
  livingTile,
  replayLivingActions,
  startLivingRun,
  tideOpen,
  type LivingAction,
  type LivingDir,
  type LivingKind,
  type LivingRun,
  type LivingStage,
} from '../../lib/games/living-maze';
import {
  emptyLivingSave,
  livingUnlockedStage,
  livingWallSeen,
  loadLivingSave,
  recordLivingDaily,
  recordLivingStage,
  rememberLivingWalls,
  storeLivingSave,
  totalLivingStars,
  type LivingSave,
} from '../../lib/games/living-maze-save';
import { createLivingMazeSfx, type LivingMazeSfx } from '../../lib/games/living-maze-sfx';
import { createHaptics, readHapticsEnabled, type Haptics, type HapticKind } from '../../lib/games/haptics';
import { usePrefersReducedMotion } from '../../lib/games/reduced-motion';
import { getTodayDateStr, recordDailyPuzzleClear } from '../../lib/games/daily-calendar';
import { challengeLinkLabel, shareTextLabel } from '../../lib/games/share-labels';
import { useClipboardShare } from '../../lib/games/use-clipboard-share';
import { savePrototypeResult } from '../../lib/games/prototype-result-bridge';
import { recordAchievementEvent } from '../../lib/games/records';
import LivingMazeCanvas, { type LivingBoardEvent, type LivingBoardEventKind } from './LivingMazeCanvas';

/* ────────────────────────────────────────────────────────────────────────────
 * Living Maze (2026-12-14, rebuilt from the static prototype to the indie bar).
 *
 * The maze is alive. You do not break its walls, you bargain with them: step
 * beside a living wall, listen to it (free), then offer it light, wait out its
 * mood, or shout and risk the other walls slamming shut. Rules: lib/games/
 * living-maze.ts (pure, seeded; 12 stages in 3 chapters + a daily). Save:
 * living-maze-save.ts under oiyo:living-maze:v1 (stars, best, the run in
 * progress as replayable actions, dailies, the walls you have listened to,
 * mute). Sound: living-maze-sfx.ts.
 *
 * Board: LivingMazeCanvas draws the catacomb; over it sits a role="grid" of
 * 7×7 transparent buttons, one per tile. Tap a tile next to you to step, tap a
 * living wall beside you to listen. Keyboard: arrows step, 1 listen, 2 offer
 * light, 3 wait, 4 shout, M mutes. Every turn is read out through the
 * aria-live status line under the board.
 * ──────────────────────────────────────────────────────────────────────────── */

const SLUG = 'living-maze';

type Mode = { kind: 'stage'; n: number } | { kind: 'daily'; day: string };

interface Copy {
  title: string;
  stage: (n: number) => string;
  chapter: (n: number) => string;
  chapterName: readonly [string, string, string];
  daily: string;
  stages: string;
  dailyOf: (day: string) => string;
  goal: (turns: number) => string;
  howTouch: string;
  howMouse: string;
  light: string;
  tension: string;
  turns: string;
  kind: Record<LivingKind, readonly [string, string]>;
  unknown: readonly [string, string];
  listen: string;
  offer: string;
  wait: string;
  shout: string;
  moved: string;
  mossPicked: string;
  denyRock: string;
  denyFar: string;
  denyShut: string;
  noWall: string;
  noLight: string;
  listened: (name: string, wants: string) => string;
  opened: (name: string) => string;
  refused: (name: string) => string;
  hush: string;
  waited: string;
  shoutOpen: string;
  shoutEcho: string;
  slammed: (n: number) => string;
  tideNow: (open: boolean, n: number) => string;
  tense: string;
  turnsLeft: (n: number) => string;
  restored: string;
  gridLabel: string;
  row: (n: number) => string;
  cellYou: string;
  cellFloor: string;
  cellRock: string;
  cellExit: string;
  cellMoss: string;
  cellOpen: string;
  cellShut: string;
  clearTitle: string;
  failStress: string;
  failTime: string;
  whyStress: string;
  whyTime: string;
  score: string;
  best: string;
  newBest: string;
  turnsUsed: string;
  lightLeft: string;
  refusals: string;
  next: string;
  retry: string;
  allClear: string;
  stars: (n: number) => string;
  totalStars: (n: number, max: number) => string;
  tip: readonly string[];
  restart: string;
  prev: string;
  nextStage: string;
  mute: string;
  unmute: string;
  legend: string;
  legendMoss: string;
  legendRules: string;
  legendKeys: string;
  shareLine: (label: string, stars: number, turns: number) => string;
}

const COPY: Record<Locale, Copy> = {
  ko: {
    title: '살아 있는 미로',
    stage: (n) => `${n}단계`,
    chapter: (n) => `${n}장`,
    chapterName: ['귀 기울이는 회랑', '메아리 금고', '밀물 회랑'],
    daily: '오늘의 미로',
    stages: '단계',
    dailyOf: (d) => `오늘의 미로 · ${d}`,
    goal: (n) => `${n}턴 안에 햇빛 드는 출구로 나가세요`,
    howTouch: '옆 칸을 탭해서 한 걸음씩 움직여요',
    howMouse: '옆 칸을 클릭해서 한 걸음씩 움직여요',
    light: '빛',
    tension: '긴장',
    turns: '턴',
    kind: {
      moth: ['나방 벽', '빛 2를 원해요'],
      sleeper: ['잠꾸러기 벽', '두 번 연달아 조용히 기다려 주길 원해요'],
      echo: ['메아리 벽', '외침에만 열려요'],
      tide: ['밀물 벽', '스스로 두 턴 열리고 두 턴 닫혀요'],
    },
    unknown: ['살아 있는 벽', '귀 기울이면 원하는 것을 알 수 있어요'],
    listen: '귀 기울이기',
    offer: '빛 2 건네기',
    wait: '기다리기',
    shout: '외치기',
    moved: '한 걸음 옮겼어요.',
    mossPicked: '빛이끼를 주웠어요. 빛이 2 늘었어요.',
    denyRock: '단단한 바위예요. 그쪽으로는 갈 수 없어요.',
    denyFar: '한 번에 한 칸씩 움직여요. 바로 옆 칸을 고르세요.',
    denyShut: '벽이 닫혀 있어요. 옆에서 먼저 협상하세요.',
    noWall: '바로 옆에 닫힌 살아 있는 벽이 없어요.',
    noLight: '빛이 모자라요. 빛 2가 있어야 건넬 수 있어요.',
    listened: (name, wants) => `${name}: ${wants}.`,
    opened: (name) => `${name}이 물러났어요. 길이 열렸어요.`,
    refused: (name) => `${name}이 빛을 거절했어요. 긴장이 2 올랐어요.`,
    hush: '잠꾸러기 벽이 뒤척여요. 한 번 더 기다리세요.',
    waited: '조용히 숨을 골랐어요. 긴장이 1 내려갔어요.',
    shoutOpen: '외침에 메아리 벽이 열렸어요. 긴장이 3 올랐어요.',
    shoutEcho: '외침이 어둠 속에 울렸어요. 긴장이 3 올랐어요.',
    slammed: (n) => `벽 ${n}개가 쾅 닫혔어요.`,
    tideNow: (open, n) => (open ? `밀물 벽은 ${n}턴 더 열려 있어요.` : `밀물 벽은 ${n}턴 뒤에 열려요.`),
    tense: '긴장이 높아요. 기다리면 진정돼요.',
    turnsLeft: (n) => `남은 턴은 ${n}턴이에요.`,
    restored: '하던 탐험을 이어서 해요.',
    gridLabel: '살아 있는 미로 판',
    row: (n) => `${n}번째 줄`,
    cellYou: '나',
    cellFloor: '길',
    cellRock: '바위',
    cellExit: '출구',
    cellMoss: '빛이끼',
    cellOpen: '열림',
    cellShut: '닫힘',
    clearTitle: '햇빛을 찾았어요!',
    failStress: '미로가 조여 왔어요',
    failTime: '등불이 다 탔어요',
    whyStress: '긴장이 6에 닿았어요.',
    whyTime: '턴을 모두 썼어요.',
    score: '점수',
    best: '최고',
    newBest: '새 최고 기록!',
    turnsUsed: '턴',
    lightLeft: '남은 빛',
    refusals: '거절',
    next: '다음 단계',
    retry: '다시 하기',
    allClear: '12단계를 모두 빠져나왔어요!',
    stars: (n) => `별 ${n}개`,
    totalStars: (n, max) => `별 ${n}/${max}`,
    tip: ['귀 기울이기는 턴을 쓰지 않아요. 건네기 전에 먼저 들어 보세요.', '외치면 이미 연 다른 벽이 닫혀요. 메아리 벽을 먼저 여세요.', '잠꾸러기 벽 옆에서 기다리면 긴장도 함께 내려가요.', '밀물 벽 아래 점이 숨결이에요. 밝은 칸일 때 지나가세요.'],
    restart: '처음부터',
    prev: '이전 단계',
    nextStage: '다음 단계',
    mute: '소리 끄기',
    unmute: '소리 켜기',
    legend: '살아 있는 벽들',
    legendMoss: '빛이끼: 밟으면 빛이 2 늘어요',
    legendRules: '빛을 건네면 2가 들어요. 거절당하면 긴장 +2, 외치면 긴장 +3, 기다리면 긴장 -1이에요. 긴장이 6이 되거나 턴을 다 쓰면 탐험이 끝나요.',
    legendKeys: '키보드: 방향키 이동 · 1 귀 기울이기 · 2 빛 건네기 · 3 기다리기 · 4 외치기 · M 소리',
    shareLine: (label, s, n) => `살아 있는 미로 · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${n}턴에 탈출`,
  },
  en: {
    title: 'Living Maze',
    stage: (n) => `Stage ${n}`,
    chapter: (n) => `Chapter ${n}`,
    chapterName: ['The Listening Halls', 'The Echo Vaults', 'The Tide Galleries'],
    daily: "Today's maze",
    stages: 'Stages',
    dailyOf: (d) => `Today's maze · ${d}`,
    goal: (n) => `Reach the daylight arch within ${n} turns`,
    howTouch: 'Tap a tile next to you to take a step',
    howMouse: 'Click a tile next to you to take a step',
    light: 'Light',
    tension: 'Tension',
    turns: 'Turns',
    kind: {
      moth: ['Moth wall', 'wants 2 light'],
      sleeper: ['Sleeper wall', 'wants two quiet waits in a row'],
      echo: ['Echo wall', 'opens only to a shout'],
      tide: ['Tide wall', 'breathes on its own: 2 turns open, 2 shut'],
    },
    unknown: ['Living wall', 'listen to learn what it wants'],
    listen: 'Listen',
    offer: 'Offer 2 light',
    wait: 'Wait',
    shout: 'Shout',
    moved: 'You take a step.',
    mossPicked: 'You picked glow-moss: 2 more light.',
    denyRock: 'Solid rock. That way is closed.',
    denyFar: 'One tile at a time: pick a tile right next to you.',
    denyShut: 'This wall is shut. Bargain with it from beside it first.',
    noWall: 'No shut living wall beside you.',
    noLight: 'Not enough light: an offering costs 2.',
    listened: (name, wants) => `${name}: ${wants}.`,
    opened: (name) => `The ${name.toLowerCase()} drew back. The way is open.`,
    refused: (name) => `The ${name.toLowerCase()} turned the light away. Tension rose by 2.`,
    hush: 'The Sleeper stirs. Wait once more.',
    waited: 'A quiet breath. Tension fell by 1.',
    shoutOpen: 'Your shout opened the Echo wall. Tension rose by 3.',
    shoutEcho: 'Your shout rings through the dark. Tension rose by 3.',
    slammed: (n) => `${n} wall${n === 1 ? '' : 's'} slammed shut.`,
    tideNow: (open, n) => (open ? `The Tide wall stays open for ${n} more turn${n === 1 ? '' : 's'}.` : `The Tide wall opens in ${n} turn${n === 1 ? '' : 's'}.`),
    tense: 'Tension is high: wait to calm down.',
    turnsLeft: (n) => `${n} turn${n === 1 ? '' : 's'} left.`,
    restored: 'Picked up where you left off.',
    gridLabel: 'Living Maze board',
    row: (n) => `Row ${n}`,
    cellYou: 'you',
    cellFloor: 'floor',
    cellRock: 'rock',
    cellExit: 'exit',
    cellMoss: 'glow-moss',
    cellOpen: 'open',
    cellShut: 'shut',
    clearTitle: 'You found the daylight!',
    failStress: 'The maze closed in',
    failTime: 'Your lantern burned out',
    whyStress: 'Tension reached 6.',
    whyTime: 'You ran out of turns.',
    score: 'Score',
    best: 'Best',
    newBest: 'New best!',
    turnsUsed: 'Turns',
    lightLeft: 'Light left',
    refusals: 'Refused',
    next: 'Next stage',
    retry: 'Try again',
    allClear: 'All 12 stages escaped!',
    stars: (n) => `${n} star${n === 1 ? '' : 's'}`,
    totalStars: (n, max) => `Stars ${n}/${max}`,
    tip: ['Listening costs no turn. Listen before you offer.', 'A shout slams the other open walls. Open Echo walls first.', 'Waiting beside a Sleeper also calms you down.', 'The dots under a Tide wall are its breath. Cross while they glow.'],
    restart: 'Restart',
    prev: 'Previous stage',
    nextStage: 'Next stage',
    mute: 'Mute',
    unmute: 'Unmute',
    legend: 'The living walls',
    legendMoss: 'Glow-moss: step on it for 2 more light',
    legendRules: 'An offering costs 2 light. A refusal adds 2 tension, a shout adds 3, a wait takes 1 away. At 6 tension, or out of turns, the expedition ends.',
    legendKeys: 'Keyboard: arrows step · 1 listen · 2 offer light · 3 wait · 4 shout · M sound',
    shareLine: (label, s, n) => `Living Maze · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · out in ${n} turn${n === 1 ? '' : 's'}`,
  },
  ja: {
    title: '生きている迷路',
    stage: (n) => `ステージ${n}`,
    chapter: (n) => `第${n}章`,
    chapterName: ['耳をすます回廊', 'こだまの宝物庫', '潮の回廊'],
    daily: '今日の迷路',
    stages: 'ステージ',
    dailyOf: (d) => `今日の迷路 · ${d}`,
    goal: (n) => `${n}ターン以内に日の差す出口へ`,
    howTouch: '隣のマスをタップして一歩ずつ進みます',
    howMouse: '隣のマスをクリックして一歩ずつ進みます',
    light: '光',
    tension: '緊張',
    turns: 'ターン',
    kind: {
      moth: ['蛾の壁', '光2を望みます'],
      sleeper: ['眠りの壁', '2回続けて静かに待つのを望みます'],
      echo: ['こだまの壁', '叫び声でだけ開きます'],
      tide: ['潮の壁', '自分で2ターン開き、2ターン閉じます'],
    },
    unknown: ['生きている壁', '耳をすますと望みがわかります'],
    listen: '耳をすます',
    offer: '光2を渡す',
    wait: '待つ',
    shout: '叫ぶ',
    moved: '一歩進みました。',
    mossPicked: '光苔を拾いました。光が2増えました。',
    denyRock: '固い岩です。そちらには進めません。',
    denyFar: '一度に1マスずつ進みます。すぐ隣のマスを選びましょう。',
    denyShut: '壁は閉じています。まず隣で交渉しましょう。',
    noWall: 'すぐ隣に閉じた生きている壁はありません。',
    noLight: '光が足りません。渡すには光2が必要です。',
    listened: (name, wants) => `${name}：${wants}。`,
    opened: (name) => `${name}が退きました。道が開きました。`,
    refused: (name) => `${name}が光を拒みました。緊張が2上がりました。`,
    hush: '眠りの壁が身じろぎしました。もう一度待ちましょう。',
    waited: '静かに息を整えました。緊張が1下がりました。',
    shoutOpen: '叫び声でこだまの壁が開きました。緊張が3上がりました。',
    shoutEcho: '叫び声が闇に響きました。緊張が3上がりました。',
    slammed: (n) => `壁が${n}つ音を立てて閉じました。`,
    tideNow: (open, n) => (open ? `潮の壁はあと${n}ターン開いています。` : `潮の壁は${n}ターン後に開きます。`),
    tense: '緊張が高まっています。待つと落ち着きます。',
    turnsLeft: (n) => `残り${n}ターンです。`,
    restored: '途中から再開しました。',
    gridLabel: '生きている迷路の盤面',
    row: (n) => `${n}行目`,
    cellYou: '自分',
    cellFloor: '道',
    cellRock: '岩',
    cellExit: '出口',
    cellMoss: '光苔',
    cellOpen: '開いている',
    cellShut: '閉じている',
    clearTitle: '日の光を見つけました！',
    failStress: '迷路が迫ってきました',
    failTime: 'ランタンが燃え尽きました',
    whyStress: '緊張が6に達しました。',
    whyTime: 'ターンを使い切りました。',
    score: 'スコア',
    best: '最高',
    newBest: '最高記録！',
    turnsUsed: 'ターン',
    lightLeft: '残りの光',
    refusals: '拒否',
    next: '次のステージ',
    retry: 'もう一度',
    allClear: '全12ステージを脱出しました！',
    stars: (n) => `星${n}つ`,
    totalStars: (n, max) => `星 ${n}/${max}`,
    tip: ['耳をすますのにターンは使いません。渡す前に聞いてみましょう。', '叫ぶと開けた他の壁が閉じます。こだまの壁を先に開けましょう。', '眠りの壁の隣で待つと緊張も下がります。', '潮の壁の下の点が息づかいです。明るいうちに通りましょう。'],
    restart: '最初から',
    prev: '前のステージ',
    nextStage: '次のステージ',
    mute: '消音',
    unmute: '消音解除',
    legend: '生きている壁たち',
    legendMoss: '光苔：踏むと光が2増えます',
    legendRules: '光を渡すと2減ります。拒まれると緊張+2、叫ぶと緊張+3、待つと緊張-1。緊張が6になるか、ターンを使い切ると探検は終わります。',
    legendKeys: 'キーボード：矢印で移動 · 1 耳をすます · 2 光を渡す · 3 待つ · 4 叫ぶ · M 音',
    shareLine: (label, s, n) => `生きている迷路 · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${n}ターンで脱出`,
  },
  zh: {
    title: '活体迷宫',
    stage: (n) => `第${n}关`,
    chapter: (n) => `第${n}章`,
    chapterName: ['倾听回廊', '回声宝库', '潮汐长廊'],
    daily: '今日迷宫',
    stages: '关卡',
    dailyOf: (d) => `今日迷宫 · ${d}`,
    goal: (n) => `在${n}回合内走到洒满阳光的出口`,
    howTouch: '点按身旁的格子，一次走一步',
    howMouse: '点击身旁的格子，一次走一步',
    light: '光',
    tension: '紧张',
    turns: '回合',
    kind: {
      moth: ['飞蛾墙', '想要2点光'],
      sleeper: ['沉睡墙', '想要你连续安静等待两次'],
      echo: ['回声墙', '只为呼喊打开'],
      tide: ['潮汐墙', '自己呼吸：开2回合，关2回合'],
    },
    unknown: ['活墙', '倾听它就能知道它想要什么'],
    listen: '倾听',
    offer: '献上2点光',
    wait: '等待',
    shout: '呼喊',
    moved: '你走了一步。',
    mossPicked: '你捡到了荧光苔，光增加了2点。',
    denyRock: '坚硬的岩石，那边走不通。',
    denyFar: '一次只能走一格，请选紧挨着你的格子。',
    denyShut: '这面墙关着。先在它旁边和它协商。',
    noWall: '你身旁没有关闭的活墙。',
    noLight: '光不够：献上需要2点光。',
    listened: (name, wants) => `${name}：${wants}。`,
    opened: (name) => `${name}退开了，路打开了。`,
    refused: (name) => `${name}拒绝了光，紧张增加了2。`,
    hush: '沉睡墙动了动。再等一次。',
    waited: '你安静地喘了口气，紧张减少了1。',
    shoutOpen: '呼喊打开了回声墙，紧张增加了3。',
    shoutEcho: '呼喊在黑暗中回荡，紧张增加了3。',
    slammed: (n) => `有${n}面墙砰地关上了。`,
    tideNow: (open, n) => (open ? `潮汐墙还会再开${n}回合。` : `潮汐墙${n}回合后打开。`),
    tense: '紧张很高，等待可以让你平静。',
    turnsLeft: (n) => `还剩${n}回合。`,
    restored: '已恢复上次的进度。',
    gridLabel: '活体迷宫棋盘',
    row: (n) => `第${n}行`,
    cellYou: '你',
    cellFloor: '通道',
    cellRock: '岩石',
    cellExit: '出口',
    cellMoss: '荧光苔',
    cellOpen: '已打开',
    cellShut: '关闭',
    clearTitle: '你找到了阳光！',
    failStress: '迷宫向你压了过来',
    failTime: '灯笼燃尽了',
    whyStress: '紧张达到了6。',
    whyTime: '回合用完了。',
    score: '得分',
    best: '最佳',
    newBest: '新纪录！',
    turnsUsed: '回合',
    lightLeft: '剩余光',
    refusals: '被拒',
    next: '下一关',
    retry: '再试一次',
    allClear: '12关全部逃出！',
    stars: (n) => `${n}颗星`,
    totalStars: (n, max) => `星 ${n}/${max}`,
    tip: ['倾听不消耗回合。献光之前先听一听。', '呼喊会让其他已打开的墙关上。先开回声墙。', '在沉睡墙旁等待，紧张也会一起下降。', '潮汐墙下的圆点是它的呼吸。亮着时通过。'],
    restart: '重新开始',
    prev: '上一关',
    nextStage: '下一关',
    mute: '静音',
    unmute: '开启声音',
    legend: '活着的墙',
    legendMoss: '荧光苔：踩上去光增加2点',
    legendRules: '献光消耗2点光。被拒绝紧张+2，呼喊紧张+3，等待紧张-1。紧张到6或回合用完，探险就结束。',
    legendKeys: '键盘：方向键移动 · 1 倾听 · 2 献光 · 3 等待 · 4 呼喊 · M 声音',
    shareLine: (label, s, n) => `活体迷宫 · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${n}回合逃出`,
  },
  fr: {
    title: 'Labyrinthe vivant',
    stage: (n) => `Niveau ${n}`,
    chapter: (n) => `Chapitre ${n}`,
    chapterName: ['Les salles qui écoutent', 'Les caveaux de l’écho', 'Les galeries des marées'],
    daily: 'Labyrinthe du jour',
    stages: 'Niveaux',
    dailyOf: (d) => `Labyrinthe du jour · ${d}`,
    goal: (n) => `Atteignez l’arche de lumière en ${n} tours au plus`,
    howTouch: 'Touchez une case voisine pour avancer d’un pas',
    howMouse: 'Cliquez sur une case voisine pour avancer d’un pas',
    light: 'Lumière',
    tension: 'Tension',
    turns: 'Tours',
    kind: {
      moth: ['Mur-phalène', 'veut 2 de lumière'],
      sleeper: ['Mur dormeur', 'veut deux attentes calmes de suite'],
      echo: ['Mur-écho', 'ne s’ouvre qu’à un cri'],
      tide: ['Mur-marée', 'respire seul : 2 tours ouvert, 2 fermé'],
    },
    unknown: ['Mur vivant', 'écoutez-le pour savoir ce qu’il veut'],
    listen: 'Écouter',
    offer: 'Offrir 2 de lumière',
    wait: 'Attendre',
    shout: 'Crier',
    moved: 'Vous avancez d’un pas.',
    mossPicked: 'Mousse lumineuse ramassée : 2 de lumière en plus.',
    denyRock: 'De la roche pleine. Ce chemin est fermé.',
    denyFar: 'Une case à la fois : choisissez une case juste à côté de vous.',
    denyShut: 'Ce mur est fermé. Négociez d’abord avec lui, à côté de lui.',
    noWall: 'Aucun mur vivant fermé à côté de vous.',
    noLight: 'Pas assez de lumière : une offrande coûte 2.',
    listened: (name, wants) => `${name} : ${wants}.`,
    opened: (name) => `Le ${name.toLowerCase()} s’est retiré. Le passage est ouvert.`,
    refused: (name) => `Le ${name.toLowerCase()} a refusé la lumière. La tension monte de 2.`,
    hush: 'Le mur dormeur remue. Attendez encore une fois.',
    waited: 'Une respiration calme. La tension baisse de 1.',
    shoutOpen: 'Votre cri a ouvert le mur-écho. La tension monte de 3.',
    shoutEcho: 'Votre cri résonne dans le noir. La tension monte de 3.',
    slammed: (n) => (n === 1 ? '1 mur s’est refermé avec fracas.' : `${n} murs se sont refermés avec fracas.`),
    tideNow: (open, n) => (open ? `Le mur-marée reste ouvert encore ${n} tour${n > 1 ? 's' : ''}.` : `Le mur-marée s’ouvre dans ${n} tour${n > 1 ? 's' : ''}.`),
    tense: 'La tension est forte : attendez pour vous calmer.',
    turnsLeft: (n) => (n === 1 ? 'Il reste 1 tour.' : `Il reste ${n} tours.`),
    restored: 'Reprise là où vous en étiez.',
    gridLabel: 'Plateau du labyrinthe vivant',
    row: (n) => `Rangée ${n}`,
    cellYou: 'vous',
    cellFloor: 'sol',
    cellRock: 'roche',
    cellExit: 'sortie',
    cellMoss: 'mousse lumineuse',
    cellOpen: 'ouvert',
    cellShut: 'fermé',
    clearTitle: 'Vous avez trouvé la lumière du jour !',
    failStress: 'Le labyrinthe s’est refermé',
    failTime: 'Votre lanterne s’est éteinte',
    whyStress: 'La tension a atteint 6.',
    whyTime: 'Vous n’avez plus de tours.',
    score: 'Score',
    best: 'Record',
    newBest: 'Nouveau record !',
    turnsUsed: 'Tours',
    lightLeft: 'Lumière restante',
    refusals: 'Refus',
    next: 'Niveau suivant',
    retry: 'Réessayer',
    allClear: 'Vous êtes sorti des 12 niveaux !',
    stars: (n) => `${n} étoile${n > 1 ? 's' : ''}`,
    totalStars: (n, max) => `Étoiles ${n}/${max}`,
    tip: ['Écouter ne coûte aucun tour. Écoutez avant d’offrir.', 'Un cri referme les autres murs ouverts. Ouvrez d’abord les murs-échos.', 'Attendre près d’un mur dormeur vous calme aussi.', 'Les points sous un mur-marée sont son souffle. Passez quand ils brillent.'],
    restart: 'Recommencer',
    prev: 'Niveau précédent',
    nextStage: 'Niveau suivant',
    mute: 'Couper le son',
    unmute: 'Rétablir le son',
    legend: 'Les murs vivants',
    legendMoss: 'Mousse lumineuse : marchez dessus pour 2 de lumière en plus',
    legendRules: 'Une offrande coûte 2 de lumière. Un refus ajoute 2 de tension, un cri 3, une attente en retire 1. À 6 de tension, ou sans tours, l’expédition s’arrête.',
    legendKeys: 'Clavier : flèches pour avancer · 1 écouter · 2 offrir · 3 attendre · 4 crier · M son',
    shareLine: (label, s, n) => `Labyrinthe vivant · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · sorti en ${n} tour${n > 1 ? 's' : ''}`,
  },
  es: {
    title: 'Laberinto vivo',
    stage: (n) => `Nivel ${n}`,
    chapter: (n) => `Capítulo ${n}`,
    chapterName: ['Las salas que escuchan', 'Las bóvedas del eco', 'Las galerías de la marea'],
    daily: 'Laberinto del día',
    stages: 'Niveles',
    dailyOf: (d) => `Laberinto del día · ${d}`,
    goal: (n) => `Llega al arco de luz en ${n} turnos como máximo`,
    howTouch: 'Toca una casilla a tu lado para dar un paso',
    howMouse: 'Haz clic en una casilla a tu lado para dar un paso',
    light: 'Luz',
    tension: 'Tensión',
    turns: 'Turnos',
    kind: {
      moth: ['Muro polilla', 'quiere 2 de luz'],
      sleeper: ['Muro dormido', 'quiere dos esperas en silencio seguidas'],
      echo: ['Muro eco', 'solo se abre con un grito'],
      tide: ['Muro marea', 'respira solo: 2 turnos abierto, 2 cerrado'],
    },
    unknown: ['Muro vivo', 'escúchalo para saber qué quiere'],
    listen: 'Escuchar',
    offer: 'Ofrecer 2 de luz',
    wait: 'Esperar',
    shout: 'Gritar',
    moved: 'Das un paso.',
    mossPicked: 'Recogiste musgo luminoso: 2 de luz más.',
    denyRock: 'Roca maciza. Por ahí no se pasa.',
    denyFar: 'Una casilla cada vez: elige una justo a tu lado.',
    denyShut: 'Este muro está cerrado. Negocia primero con él desde su lado.',
    noWall: 'No hay un muro vivo cerrado a tu lado.',
    noLight: 'Falta luz: una ofrenda cuesta 2.',
    listened: (name, wants) => `${name}: ${wants}.`,
    opened: (name) => `El ${name.toLowerCase()} se apartó. El paso está abierto.`,
    refused: (name) => `El ${name.toLowerCase()} rechazó la luz. La tensión sube 2.`,
    hush: 'El muro dormido se mueve. Espera una vez más.',
    waited: 'Una respiración tranquila. La tensión baja 1.',
    shoutOpen: 'Tu grito abrió el muro eco. La tensión sube 3.',
    shoutEcho: 'Tu grito resuena en la oscuridad. La tensión sube 3.',
    slammed: (n) => (n === 1 ? '1 muro se cerró de golpe.' : `${n} muros se cerraron de golpe.`),
    tideNow: (open, n) => (open ? `El muro marea sigue abierto ${n} turno${n === 1 ? '' : 's'} más.` : `El muro marea se abre en ${n} turno${n === 1 ? '' : 's'}.`),
    tense: 'La tensión es alta: espera para calmarte.',
    turnsLeft: (n) => (n === 1 ? 'Queda 1 turno.' : `Quedan ${n} turnos.`),
    restored: 'Seguimos donde lo dejaste.',
    gridLabel: 'Tablero del laberinto vivo',
    row: (n) => `Fila ${n}`,
    cellYou: 'tú',
    cellFloor: 'suelo',
    cellRock: 'roca',
    cellExit: 'salida',
    cellMoss: 'musgo luminoso',
    cellOpen: 'abierto',
    cellShut: 'cerrado',
    clearTitle: '¡Encontraste la luz del día!',
    failStress: 'El laberinto se cerró sobre ti',
    failTime: 'Tu farol se apagó',
    whyStress: 'La tensión llegó a 6.',
    whyTime: 'Te quedaste sin turnos.',
    score: 'Puntos',
    best: 'Récord',
    newBest: '¡Nuevo récord!',
    turnsUsed: 'Turnos',
    lightLeft: 'Luz restante',
    refusals: 'Rechazos',
    next: 'Siguiente nivel',
    retry: 'Reintentar',
    allClear: '¡Escapaste de los 12 niveles!',
    stars: (n) => `${n} estrella${n === 1 ? '' : 's'}`,
    totalStars: (n, max) => `Estrellas ${n}/${max}`,
    tip: ['Escuchar no gasta turnos. Escucha antes de ofrecer.', 'Un grito cierra los otros muros abiertos. Abre primero los muros eco.', 'Esperar junto a un muro dormido también te calma.', 'Los puntos bajo un muro marea son su respiración. Cruza cuando brillen.'],
    restart: 'Empezar de nuevo',
    prev: 'Nivel anterior',
    nextStage: 'Nivel siguiente',
    mute: 'Silenciar',
    unmute: 'Activar sonido',
    legend: 'Los muros vivos',
    legendMoss: 'Musgo luminoso: písalo para tener 2 de luz más',
    legendRules: 'Una ofrenda cuesta 2 de luz. Un rechazo suma 2 de tensión, un grito 3 y esperar resta 1. Con 6 de tensión, o sin turnos, la expedición termina.',
    legendKeys: 'Teclado: flechas para moverte · 1 escuchar · 2 ofrecer · 3 esperar · 4 gritar · M sonido',
    shareLine: (label, s, n) => `Laberinto vivo · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · fuera en ${n} turno${n === 1 ? '' : 's'}`,
  },
};

export { COPY as LIVING_MAZE_COPY };

function stageFor(mode: Mode): LivingStage {
  return mode.kind === 'stage' ? livingStage(mode.n) : livingDailyStage(mode.day) ?? livingStage(1);
}

function iconButtonClass(active = false): string {
  return active
    ? 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-maze-glow bg-maze-glow/20 text-maze-glow transition-transform active:scale-95 disabled:opacity-40'
    : 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-maze-stone text-maze-bone transition-transform hover:bg-maze-slate active:scale-95 active:bg-maze-slate disabled:opacity-40';
}

const KIND_DOT: Record<LivingKind, string> = { moth: 'bg-maze-glow', sleeper: 'bg-maze-lilac', echo: 'bg-maze-copper', tide: 'bg-maze-tide' };

export default function LivingMaze({ locale = 'en' }: { locale?: Locale }) {
  const t = COPY[locale] ?? COPY.en;
  const reducedMotion = usePrefersReducedMotion();
  const [save, setSave] = useState<LivingSave>(emptyLivingSave);
  const [mode, setMode] = useState<Mode>({ kind: 'stage', n: 1 });
  const stage = useMemo(() => stageFor(mode), [mode]);
  const [run, setRun] = useState<LivingRun>(() => startLivingRun(livingStage(1)));
  const [event, setEvent] = useState<LivingBoardEvent | null>(null);
  const [focusCell, setFocusCell] = useState<{ x: number; y: number } | null>(null);
  const [pressed, setPressed] = useState<{ x: number; y: number } | null>(null);
  const [target, setTarget] = useState(-1);
  // The focus ring is drawn only for keyboard play; a tap shows the press instead.
  const [keyboard, setKeyboard] = useState(false);
  const [status, setStatus] = useState('');
  const [showResult, setShowResult] = useState(false);
  const [result, setResult] = useState<{ stars: number; score: number; best: number; newBest: boolean } | null>(null);
  const [touch, setTouch] = useState(true);
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState('');
  const { copied, shareText } = useClipboardShare();
  const sfxRef = useRef<LivingMazeSfx | null>(null);
  const hapticsRef = useRef<Haptics | null>(null);
  const serial = useRef(0);
  const timers = useRef<number[]>([]);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;

  // Load the save, a link (?day=YYYY-MM-DD or ?stage=N) or the run in progress, after hydration.
  useEffect(() => {
    const loaded = loadLivingSave();
    const day = getTodayDateStr();
    setToday(day);
    setTouch(typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches);
    hapticsRef.current = createHaptics({ enabled: readHapticsEnabled() });
    const params = new URLSearchParams(window.location.search);
    const linkedDay = params.get('day');
    const linkedStage = Number(params.get('stage'));
    const unlocked = livingUnlockedStage(loaded);
    let nextMode: Mode = { kind: 'stage', n: unlocked };
    let nextRun: LivingRun | null = null;
    const savedMode: Mode | null = loaded.run ? (loaded.run.mode === 'stage' ? { kind: 'stage', n: Math.min(loaded.run.stage, unlocked) } : { kind: 'daily', day: loaded.run.day }) : null;
    if (linkedDay && livingDailyStage(linkedDay)) nextMode = { kind: 'daily', day: linkedDay };
    else if (Number.isInteger(linkedStage) && linkedStage >= 1) nextMode = { kind: 'stage', n: Math.min(linkedStage, unlocked) };
    else if (savedMode) nextMode = savedMode;
    // The run in progress comes back when it belongs to the maze being opened.
    if (loaded.run && savedMode && JSON.stringify(savedMode) === JSON.stringify(nextMode)) {
      const replayed = replayLivingActions(stageFor(nextMode), loaded.run.actions);
      if (replayed && replayed.phase === 'playing' && replayed.actions.length > 0) nextRun = replayed;
    }
    setSave(loaded);
    setMode(nextMode);
    setRun(nextRun ?? startLivingRun(stageFor(nextMode)));
    if (nextRun) setStatus(COPY[locale]?.restored ?? COPY.en.restored);
    setReady(true);
  }, [locale]);

  // One write for stars, dailies, memory, mute and the run in progress, so a refresh picks the run up.
  useEffect(() => {
    if (!ready) return;
    const keep = run.phase === 'playing' && run.actions.length > 0;
    const nextRun: LivingSave['run'] = keep ? (mode.kind === 'stage' ? { mode: 'stage', stage: mode.n, actions: [...run.actions] } : { mode: 'daily', day: mode.day, actions: [...run.actions] }) : null;
    storeLivingSave({ ...save, run: nextRun });
  }, [save, run, mode, ready]);

  useEffect(() => () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    sfxRef.current?.close();
  }, []);

  const sfx = useCallback((): LivingMazeSfx => {
    if (!sfxRef.current) {
      sfxRef.current = createLivingMazeSfx();
      sfxRef.current.setMuted(saveRef.current.muted);
    }
    return sfxRef.current;
  }, []);

  const started = run.actions.length > 0;
  useEffect(() => {
    sfxRef.current?.setAmbience(started && run.phase === 'playing');
  }, [started, run.phase]);

  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const buzz = (kind: HapticKind) => hapticsRef.current?.fire(kind);

  const known = useMemo(() => stage.gates.map((_, g) => run.known[g] === true || livingWallSeen(save, stage.key, g)), [stage, run.known, save]);
  const nameOf = (g: number) => (known[g] ? t.kind[stage.gates[g]!.kind][0] : t.unknown[0]);
  const wantsOf = (g: number) => (known[g] ? t.kind[stage.gates[g]!.kind][1] : t.unknown[1]);

  const fire = (kind: LivingBoardEventKind, from: LivingRun, to: LivingRun, gate = -1) => {
    serial.current += 1;
    setEvent({ kind, from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, opened: to.event.opened, slammed: to.event.slammed, gate, serial: serial.current });
  };

  const finish = (next: LivingRun) => {
    const won = next.phase === 'won';
    const stars = livingStars(stage, next);
    const score = livingScore(stage, next);
    const previous = mode.kind === 'stage' ? save.best[mode.n - 1] ?? 0 : save.daily[mode.day]?.score ?? 0;
    setResult({ stars, score, best: Math.max(previous, score), newBest: won && score > previous });
    savePrototypeResult(won ? { slug: SLUG, outcome: 'w', score } : { slug: SLUG, outcome: 'l' });
    later(reducedMotion ? 150 : 750, () => setShowResult(true));
    return won ? (mode.kind === 'stage' ? (s: LivingSave) => recordLivingStage(s, mode.n, stars, score) : (s: LivingSave) => recordLivingDaily(s, mode.day, stars, score)) : null;
  };

  const deny = (reason: string, at: { x: number; y: number }) => {
    sfx().deny();
    buzz('tap');
    serial.current += 1;
    setEvent({ kind: 'deny', from: at, to: at, opened: [], slammed: [], gate: -1, serial: serial.current });
    setStatus(reason);
  };

  /** Tide walls beside the player: when they open or shut next. */
  const tideLine = (r: LivingRun) => {
    const g = adjacentGates(stage, r).find((i) => stage.gates[i]!.kind === 'tide' && known[i]);
    if (g === undefined) return '';
    const gate = stage.gates[g]!;
    const open = tideOpen(gate, r.turns);
    let n = 1;
    while (n < 4 && tideOpen(gate, r.turns + n) === open) n += 1;
    return t.tideNow(open, n);
  };

  const act = (action: LivingAction) => {
    if (run.phase !== 'playing') return;
    const next = applyLivingAction(stage, run, action);
    if (next === run) return;
    const s = sfx();
    const e = next.event;
    const gateName = (g: number) => (g >= 0 ? t.kind[stage.gates[g]!.kind][0] : '');
    const parts: string[] = [];
    let kind: LivingBoardEventKind = 'move';
    if (action.t === 'o') {
      kind = 'observe';
      s.observe();
      buzz('tap');
      parts.push(t.listened(gateName(action.g), t.kind[stage.gates[action.g]!.kind][1]));
    } else if (action.t === 'm') {
      kind = e.kind === 'moss' ? 'moss' : 'move';
      s.step();
      buzz('place');
      if (e.kind === 'moss') { later(reducedMotion ? 0 : 90, () => s.moss()); parts.push(t.mossPicked); }
      else if (next.phase === 'playing') parts.push(t.moved);
    } else if (action.t === 'l') {
      s.offer();
      if (e.opened.length) {
        kind = 'open';
        later(reducedMotion ? 0 : 160, () => s.open());
        buzz('success');
        parts.push(t.opened(gateName(action.g)));
      } else {
        kind = 'refuse';
        later(reducedMotion ? 0 : 160, () => s.refuse());
        buzz('fail');
        parts.push(t.refused(gateName(action.g)));
      }
    } else if (action.t === 'w') {
      s.hush();
      kind = e.opened.length ? 'open' : e.kind === 'hush' ? 'hush' : 'wait';
      if (e.opened.length) {
        later(reducedMotion ? 0 : 200, () => s.open());
        buzz('success');
        parts.push(t.opened(gateName(e.opened[0]!)));
      } else parts.push(e.kind === 'hush' ? t.hush : t.waited);
    } else {
      kind = 'shout';
      s.shout();
      buzz(e.slammed.length ? 'fail' : 'place');
      if (e.opened.length) later(reducedMotion ? 0 : 220, () => s.open());
      parts.push(e.opened.length ? t.shoutOpen : t.shoutEcho);
      if (e.slammed.length) parts.push(t.slammed(e.slammed.length));
    }
    let record: ((s: LivingSave) => LivingSave) | null = null;
    if (next.phase === 'won') {
      kind = 'clear';
      later(reducedMotion ? 0 : 200, () => { s.clear(); buzz('win'); });
      parts.length = 0;
      parts.push(t.clearTitle);
    } else if (next.phase === 'lost') {
      kind = 'fail';
      later(reducedMotion ? 0 : 200, () => { s.fail(); buzz('fail'); });
      parts.push(next.event.kind === 'stress' ? t.whyStress : t.whyTime);
    } else {
      const tide = tideLine(next);
      if (tide) parts.push(tide);
      if (next.stress >= LIVING_STRESS_MAX - 2 && next.stress > run.stress) parts.push(t.tense);
      const left = stage.limit - next.turns;
      if (left <= 3 && next.turns !== run.turns) parts.push(t.turnsLeft(left));
    }
    fire(kind, run, next, action.t === 'o' || action.t === 'l' ? action.g : -1);
    setStatus(parts.join(' '));
    setRun(next);
    if (next.phase !== 'playing') record = finish(next);
    // The maze remembers every wall you have listened to (or offered to), and the cleared stage.
    const remembered = rememberLivingWalls(save, stage.key, next.known);
    const updated = record ? record(remembered) : remembered;
    if (updated !== save) setSave(updated);
    if (next.phase === 'won' && mode.kind === 'daily') recordDailyPuzzleClear(SLUG, mode.day);
    if (keyboard && action.t === 'm') window.requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-cell="${next.x},${next.y}"]`)?.focus());
  };

  const aim = (preferKnownMoth: boolean): number => {
    const near = adjacentGates(stage, run).filter((g) => !gateOpen(stage, run, g));
    if (near.includes(target)) return target;
    if (preferKnownMoth) {
      const moth = near.find((g) => known[g] && stage.gates[g]!.kind === 'moth');
      if (moth !== undefined) return moth;
    }
    return near[0] ?? -1;
  };

  const step = (d: LivingDir) => {
    if (run.phase !== 'playing') return;
    const [dx, dy] = LIVING_DIRS[d]!;
    const at = { x: run.x + dx!, y: run.y + dy! };
    if (canStep(stage, run, d)) { setTarget(-1); act({ t: 'm', d }); return; }
    const g = gateIndexAt(stage, at.x, at.y);
    if (g >= 0) { setTarget(g); deny(`${t.denyShut} ${t.listened(nameOf(g), wantsOf(g))}`, at); }
    else deny(t.denyRock, at);
  };

  const listen = () => {
    if (run.phase !== 'playing') return;
    const near = adjacentGates(stage, run);
    const g = near.includes(target) ? target : near.find((i) => !known[i]) ?? near[0];
    if (g === undefined) { deny(t.noWall, run); return; }
    setTarget(g);
    if (canObserve(stage, run, g) && !known[g]) act({ t: 'o', g });
    else { sfx().observe(); setStatus(`${t.listened(nameOf(g), wantsOf(g))}${tideLine(run) ? ` ${tideLine(run)}` : ''}`); }
  };

  const offer = () => {
    if (run.phase !== 'playing') return;
    const g = aim(true);
    if (g < 0) { deny(t.noWall, run); return; }
    setTarget(g);
    if (run.light < LIVING_OFFER) { deny(t.noLight, run); return; }
    if (canOffer(stage, run, g)) act({ t: 'l', g });
  };

  const tapCell = (x: number, y: number) => {
    if (run.phase !== 'playing') return;
    const dist = Math.abs(x - run.x) + Math.abs(y - run.y);
    const g = gateIndexAt(stage, x, y);
    if (dist === 1) {
      const d = LIVING_DIRS.findIndex(([dx, dy]) => run.x + dx! === x && run.y + dy! === y) as LivingDir;
      if (g >= 0 && !gateOpen(stage, run, g)) {
        setTarget(g);
        if (!known[g]) act({ t: 'o', g });
        else { sfx().observe(); setStatus(`${t.listened(nameOf(g), wantsOf(g))}${tideLine(run) ? ` ${tideLine(run)}` : ''}`); }
        return;
      }
      step(d);
      return;
    }
    if (dist === 0) return;
    if (g >= 0 && known[g]) { setTarget(g); setStatus(t.listened(nameOf(g), wantsOf(g))); return; }
    deny(t.denyFar, { x, y });
  };

  const begin = (nextMode: Mode) => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    const s = stageFor(nextMode);
    setMode(nextMode);
    setRun(startLivingRun(s));
    setShowResult(false);
    setResult(null);
    setEvent(null);
    setTarget(-1);
    setFocusCell(null);
    setStatus('');
    sfx().unfurl();
  };

  const toggleMute = () => {
    const muted = !save.muted;
    setSave({ ...save, muted });
    sfx().setMuted(muted);
  };

  // Arrows step, 1-4 act, M mutes (anywhere in the game, not while typing elsewhere).
  const onRootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const dir = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 } as Record<string, LivingDir>)[e.key];
    if (dir !== undefined) {
      if (e.target instanceof HTMLElement && e.target.closest('summary')) return;
      e.preventDefault();
      setKeyboard(true);
      step(dir);
    } else if (e.key === '1') { e.preventDefault(); listen(); }
    else if (e.key === '2') { e.preventDefault(); offer(); }
    else if (e.key === '3') { e.preventDefault(); act({ t: 'w' }); }
    else if (e.key === '4') { e.preventDefault(); act({ t: 's' }); }
    else if (e.key === 'm' || e.key === 'M') toggleMute();
  };

  const unlocked = livingUnlockedStage(save);
  const stageLabel = mode.kind === 'stage' ? t.stage(mode.n) : t.dailyOf(mode.day);
  const playing = run.phase === 'playing';
  const nearShut = playing ? adjacentGates(stage, run).filter((g) => !gateOpen(stage, run, g)) : [];
  const canOfferNow = nearShut.length > 0 && run.light >= LIVING_OFFER;

  const cellLabel = (x: number, y: number): string => {
    const where = `${x + 1}, ${y + 1}`;
    if (run.x === x && run.y === y) return `${where}: ${t.cellYou}`;
    const tile = livingTile(stage, x, y);
    if (tile === 'gate') {
      const g = gateIndexAt(stage, x, y);
      return `${where}: ${nameOf(g)}, ${gateOpen(stage, run, g) ? t.cellOpen : t.cellShut}. ${wantsOf(g)}`;
    }
    if (tile === 'moss') {
      const m = stage.moss.findIndex((p) => p.x === x && p.y === y);
      return `${where}: ${run.taken[m] ? t.cellFloor : t.cellMoss}`;
    }
    return `${where}: ${tile === 'rock' ? t.cellRock : tile === 'exit' ? t.cellExit : t.cellFloor}`;
  };

  const present = useMemo(() => {
    const seen: LivingKind[] = [];
    for (const g of stage.gates) if (!seen.includes(g.kind)) seen.push(g.kind);
    return seen;
  }, [stage]);

  const share = () => {
    if (!result) return;
    const url = `${window.location.origin}${window.location.pathname}${mode.kind === 'daily' ? `?day=${mode.day}` : `?stage=${mode.n}`}`;
    void shareText(`${t.shareLine(stageLabel, result.stars, run.turns)}\n${url}`);
  };

  const won = run.phase === 'won';
  const ended = run.phase !== 'playing';
  const tip = t.tip[(stage.key.length + run.turns) % t.tip.length]!;
  const maxStars = LIVING_STAGE_COUNT * 3;
  const tenseClass = run.stress >= LIVING_STRESS_MAX - 2 ? 'text-maze-rose' : 'text-maze-bone';
  const turnsLeft = stage.limit - run.turns;
  const actionClass = (enabled: boolean) =>
    `flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-xs font-bold leading-tight transition-transform active:scale-95 ${
      enabled ? 'border-maze-stone bg-maze-slate text-maze-bone active:bg-maze-stone' : 'border-maze-stone/50 bg-maze-night text-maze-bone/60'
    }`;


  // The first tap or key inside the game counts it as played (for the Achievements page), as the prototype shell's
  // beacon did on main before this page stopped using it.
  const playedRef = useRef(false);
  const markPlayed = () => {
    if (playedRef.current) return;
    playedRef.current = true;
    recordAchievementEvent(SLUG, 'played');
  };
  return (
    <div className="mx-auto w-full max-w-md px-2 text-maze-bone sm:px-0" onKeyDown={onRootKey} onPointerDownCapture={markPlayed} onKeyDownCapture={markPlayed}>
      <div className="rounded-3xl border border-maze-stone bg-maze-night p-2 shadow-lg sm:p-3">
        {/* HUD: stage, mode, restart, sound. */}
        <div className="flex items-center gap-1">
          {mode.kind === 'stage' ? (
            <>
              <button type="button" className={iconButtonClass()} aria-label={t.prev} disabled={mode.n <= 1} onClick={() => begin({ kind: 'stage', n: mode.n - 1 })}>
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <div className="min-w-0 flex-1 text-center">
                <p className="truncate text-sm font-black text-maze-glow">{t.stage(mode.n)} · {t.chapterName[stage.chapter]}</p>
                <p className="truncate text-xs text-maze-bone/80">
                  {'★'.repeat(save.stars[mode.n - 1] ?? 0)}{'☆'.repeat(3 - (save.stars[mode.n - 1] ?? 0))} · {t.totalStars(totalLivingStars(save), maxStars)}
                </p>
              </div>
              <button type="button" className={iconButtonClass()} aria-label={t.nextStage} disabled={mode.n >= unlocked} onClick={() => begin({ kind: 'stage', n: mode.n + 1 })}>
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <div className="min-w-0 flex-1 px-1">
              <p className="truncate text-sm font-black text-maze-glow">{t.daily}</p>
              <p className="truncate text-xs text-maze-bone/80">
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

        {/* Light, tension and turns. */}
        <div className="mt-1 flex items-center justify-between gap-2 px-1 text-xs font-bold">
          <span className="text-maze-glow">
            {t.light} <span className="text-sm font-black">{run.light}</span>
          </span>
          <span className={`flex items-center gap-1 ${tenseClass}`}>
            {t.tension}
            <span className="inline-flex gap-0.5" aria-hidden="true">
              {Array.from({ length: LIVING_STRESS_MAX }, (_, i) => (
                <span key={i} className={i < run.stress ? 'inline-block h-3 w-2 rounded-sm bg-maze-rose' : 'inline-block h-3 w-2 rounded-sm border border-maze-stone'} />
              ))}
            </span>
            <span>{run.stress}/{LIVING_STRESS_MAX}</span>
          </span>
          <span className={turnsLeft <= 3 && playing ? 'text-maze-rose' : 'text-maze-bone'}>
            {t.turns} {run.turns}/{stage.limit}
          </span>
        </div>

        <div className="mt-1">
          <LivingMazeCanvas stage={stage} run={run} known={known} focus={keyboard ? focusCell : null} pressed={pressed} target={target} reducedMotion={reducedMotion} event={event}>
            <div ref={gridRef} role="grid" aria-label={t.gridLabel} className="absolute inset-0 z-10 grid grid-rows-7">
              {Array.from({ length: LIVING_H }, (_, y) => (
                <div key={y} role="row" aria-label={t.row(y + 1)} className="grid grid-cols-7">
                  {Array.from({ length: LIVING_W }, (_, x) => (
                    <button
                      key={x}
                      type="button"
                      role="gridcell"
                      data-cell={`${x},${y}`}
                      tabIndex={run.x === x && run.y === y ? 0 : -1}
                      aria-label={cellLabel(x, y)}
                      onFocus={(e) => { setFocusCell({ x, y }); if (e.currentTarget.matches(':focus-visible')) setKeyboard(true); }}
                      onClick={() => tapCell(x, y)}
                      onPointerDown={() => { setPressed({ x, y }); setKeyboard(false); }}
                      onPointerUp={() => setPressed(null)}
                      onPointerLeave={() => setPressed(null)}
                      onPointerCancel={() => setPressed(null)}
                      className="min-h-0 min-w-0 cursor-pointer bg-transparent focus-visible:outline-none"
                    />
                  ))}
                </div>
              ))}
            </div>

            {/* Title on the board until the first move; taps go through to the tiles. */}
            {ready && !started && playing && (
              <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 rounded-2xl border border-maze-stone bg-maze-night/85 px-3 py-2 text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-maze-moss">{stageLabel} · {t.chapter(stage.chapter + 1)}</p>
                <p className="text-lg font-black text-maze-bone">{t.title}</p>
                <p className="text-sm font-bold text-maze-glow">{t.goal(stage.limit)}</p>
                <p className="mt-1 text-xs text-maze-bone/85">{touch ? t.howTouch : t.howMouse}</p>
              </div>
            )}

            {/* Clear and fail look different: daylight paper with gold stars, or a dark crypt with a rose edge. */}
            {ended && showResult && result && (
              <div
                className={
                  won
                    ? 'absolute inset-x-2 bottom-2 z-30 rounded-2xl border-2 border-maze-glow bg-maze-bone p-3 text-center text-maze-night shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4'
                    : 'absolute inset-x-2 bottom-2 z-30 rounded-2xl border-2 border-maze-rose bg-maze-night/95 p-3 text-center text-maze-bone shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95'
                }
                role="dialog"
                aria-label={won ? t.clearTitle : run.event.kind === 'stress' ? t.failStress : t.failTime}
              >
                <p className={won ? 'text-xl font-black text-maze-night' : 'text-xl font-black text-maze-rose'}>{won ? t.clearTitle : run.event.kind === 'stress' ? t.failStress : t.failTime}</p>
                {won ? (
                  <p className="text-2xl font-black tracking-widest text-maze-night" aria-label={t.stars(result.stars)}>
                    {'★'.repeat(result.stars)}
                    <span className="text-maze-stone">{'☆'.repeat(3 - result.stars)}</span>
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-maze-bone/85">{run.event.kind === 'stress' ? t.whyStress : t.whyTime}</p>
                )}
                <dl className="mt-2 grid grid-cols-3 gap-1 text-xs">
                  <div>
                    <dt className={won ? 'text-maze-night/75' : 'text-maze-bone/75'}>{t.turnsUsed}</dt>
                    <dd className="text-base font-black">{run.turns}/{stage.limit}</dd>
                  </div>
                  <div>
                    <dt className={won ? 'text-maze-night/75' : 'text-maze-bone/75'}>{won ? t.lightLeft : t.refusals}</dt>
                    <dd className="text-base font-black">{won ? run.light : run.refusals}</dd>
                  </div>
                  <div>
                    <dt className={won ? 'text-maze-night/75' : 'text-maze-bone/75'}>{won ? t.score : t.best}</dt>
                    <dd className="text-base font-black">{won ? result.score : result.best}</dd>
                  </div>
                </dl>
                {won && <p className="mt-1 text-xs font-bold text-maze-night">{result.newBest ? t.newBest : `${t.best} ${result.best}`}</p>}
                {!won && <p className="mt-1 text-xs text-maze-bone/85">{tip}</p>}
                {won && mode.kind === 'stage' && mode.n === LIVING_STAGE_COUNT && <p className="mt-1 text-xs font-bold text-maze-night">{t.allClear}</p>}
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  {won && mode.kind === 'stage' && mode.n < LIVING_STAGE_COUNT ? (
                    <button type="button" className="min-h-11 rounded-xl bg-maze-night px-4 text-sm font-black text-maze-glow transition-transform active:scale-95" onClick={() => begin({ kind: 'stage', n: mode.n + 1 })}>
                      {t.next}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={won ? 'min-h-11 rounded-xl border border-maze-night/50 px-4 text-sm font-bold text-maze-night transition-transform active:scale-95' : 'min-h-11 rounded-xl bg-maze-rose px-4 text-sm font-black text-maze-night transition-transform active:scale-95'}
                    onClick={() => begin(mode)}
                  >
                    {t.retry}
                  </button>
                  <button
                    type="button"
                    className={won ? 'min-h-11 rounded-xl border border-maze-night/50 px-4 text-sm font-bold text-maze-night transition-transform active:scale-95' : 'min-h-11 rounded-xl border border-maze-stone px-4 text-sm font-bold text-maze-bone transition-transform active:scale-95'}
                    onClick={share}
                  >
                    {mode.kind === 'daily' ? challengeLinkLabel(locale, copied) : shareTextLabel(locale, copied)}
                  </button>
                </div>
              </div>
            )}
          </LivingMazeCanvas>
        </div>

        {/* The four ways to bargain. */}
        <div className="mt-2 grid grid-cols-4 gap-1">
          <button type="button" className={actionClass(playing && nearShut.some((g) => !known[g]))} aria-disabled={!playing} onClick={listen}>
            <Ear className="size-4" aria-hidden="true" />
            <span>{t.listen}</span>
          </button>
          <button type="button" className={actionClass(playing && canOfferNow)} aria-disabled={!playing || !canOfferNow} onClick={offer}>
            <Flame className="size-4 text-maze-glow" aria-hidden="true" />
            <span>{t.offer}</span>
          </button>
          <button type="button" className={actionClass(playing)} aria-disabled={!playing} onClick={() => act({ t: 'w' })}>
            <Hourglass className="size-4 text-maze-lilac" aria-hidden="true" />
            <span>{t.wait}</span>
          </button>
          <button type="button" className={actionClass(playing)} aria-disabled={!playing} onClick={() => act({ t: 's' })}>
            <Megaphone className="size-4 text-maze-copper" aria-hidden="true" />
            <span>{t.shout}</span>
          </button>
        </div>

        <p className="mt-2 min-h-8 px-1 text-xs font-bold text-maze-glow" aria-live="polite">{status}</p>

        <details className="mt-1 px-1 text-xs text-maze-bone/85">
          <summary className="min-h-11 cursor-pointer py-3 font-bold text-maze-bone">{t.legend}</summary>
          <ul className="grid gap-1 pb-1">
            {present.map((k) => (
              <li key={k} className="flex items-baseline gap-2">
                <span aria-hidden="true" className={`inline-block size-2.5 shrink-0 rounded-sm ${KIND_DOT[k]}`} />
                <span>
                  <b className="text-maze-bone">{t.kind[k][0]}</b> — {t.kind[k][1]}
                </span>
              </li>
            ))}
            {stage.moss.length > 0 && (
              <li className="flex items-baseline gap-2">
                <span aria-hidden="true" className="inline-block size-2.5 shrink-0 rounded-full bg-maze-moss" />
                <span>{t.legendMoss}</span>
              </li>
            )}
          </ul>
          <p className="pb-1">{t.legendRules}</p>
          <p className="pb-2">{t.legendKeys}</p>
        </details>
      </div>
    </div>
  );
}
