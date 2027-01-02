import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Layers, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { Locale } from '../../lib/i18n';
import {
  SHIP_BEAT_MS,
  SHIP_STAGE_COUNT,
  SYSTEMS,
  canCrewTake,
  canTakeStation,
  crewTakeStation,
  launchShip,
  replayShip,
  shipAlarms,
  shipCrewAsleep,
  shipChaosEvents,
  shipDailyStage,
  shipHiddenSystems,
  shipMods,
  shipScore,
  shipStage,
  shipStars,
  shipStorm,
  startShipRun,
  stepShipBeat,
  takeStation,
  type ShipCause,
  type ShipCrewMode,
  type ShipRun,
  type ShipStage,
  type ShipViewRole,
  type System,
} from '../../lib/games/one-room-spaceship';
import { SHIP_AUGMENTS, SHIP_PACKS, type ShipAugmentId, type ShipChaosType, type ShipLoadout, type ShipPackId } from '../../lib/games/one-room-spaceship-config';
import { oneRoomShipAnalyticsPayload, type OneRoomShipAnalyticsEvent, type OneRoomShipAnalyticsMode } from '../../lib/games/one-room-spaceship-analytics';
import {
  emptyShipSave,
  loadShipSave,
  recordShipDaily,
  recordShipStage,
  shipUnlockedStage,
  storeShipSave,
  totalShipStars,
  type ShipSave,
} from '../../lib/games/one-room-spaceship-save';
import { createShipSfx, type ShipSfx } from '../../lib/games/one-room-spaceship-sfx';
import { createHaptics, readHapticsEnabled, type Haptics, type HapticKind } from '../../lib/games/haptics';
import { usePrefersReducedMotion } from '../../lib/games/reduced-motion';
import { getTodayDateStr, recordDailyPuzzleClear } from '../../lib/games/daily-calendar';
import { challengeLinkLabel, shareTextLabel } from '../../lib/games/share-labels';
import { useClipboardShare } from '../../lib/games/use-clipboard-share';
import { savePrototypeResult } from '../../lib/games/prototype-result-bridge';
import { recordAchievementEvent } from '../../lib/games/records';
import OneRoomSpaceshipCanvas, { SHIP_CONSOLE_ORDER, type ShipBoardEvent, type ShipBoardEventKind } from './OneRoomSpaceshipCanvas';

/* ────────────────────────────────────────────────────────────────────────────
 * One-Room Spaceship (2026-12-14, rebuilt from the static prototype to the indie bar).
 *
 * One cramped cabin, four systems — oxygen, cooling, power, engine — and two
 * people. The captain stands at one console and the crew at another; every
 * system nobody tends drifts toward failure, and an alarm is answered only by
 * the captain standing at its console when its countdown ends. Get home before
 * the voyage clock runs out. Rules: lib/games/one-room-spaceship.ts (pure,
 * seeded; 12 stages in three chapters + a daily). Save: one-room-spaceship-
 * save.ts under oiyo:one-room-spaceship:v1 (stars, best, the flight in progress
 * as moves + beat, dailies, crew choice, mute). Sound: one-room-spaceship-sfx.ts.
 *
 * Board: OneRoomSpaceshipCanvas draws the cabin; over its four consoles sits a
 * role="grid" of transparent buttons (two rows of two, the canvas geometry).
 * Keyboard: arrows move between consoles, Enter/Space stands the captain there,
 * keys 1-4 do the same directly, Q/W/E/R send a partner crew, P pauses, M
 * mutes. Alarms, fixes and losses are read out by the aria-live status line.
 * The frame keeps its size from the server render (CSS aspect ratio), so the
 * page does not shift while the game loads.
 * ──────────────────────────────────────────────────────────────────────────── */

const SLUG = 'one-room-spaceship';
const CREW_KEYS = ['q', 'w', 'e', 'r'] as const;
const PACK_IDS = Object.keys(SHIP_PACKS) as ShipPackId[];

type Mode = { kind: 'stage'; n: number } | { kind: 'daily'; day: string };

interface Copy {
  title: string;
  stage: (n: number) => string;
  chapter: (n: number) => string;
  chapterName: readonly [string, string, string];
  chapterHint: readonly [string, string, string];
  daily: string;
  stages: string;
  dailyOf: (day: string) => string;
  goal: (target: number, beats: number) => string;
  howTouch: string;
  howMouse: string;
  launch: string;
  resume: string;
  restoredTitle: string;
  restored: string;
  paused: string;
  pause: string;
  systems: Record<System, string>;
  words: { captain: string; crew: string; asleep: string; route: string };
  beatsLeft: (n: number) => string;
  storm: string;
  nightShift: string;
  duo: string;
  /** Duo's split view: each player sees only their own gauges (the prototype's role gauge view). */
  splitView: string;
  captainView: string;
  crewView: string;
  /** Read out in place of a hidden reading. */
  hiddenReading: string;
  crewTo: (system: string) => string;
  crewIs: (system: string | null) => string;
  computerCrew: string;
  gridLabel: string;
  row: (n: number) => string;
  consoleState: (system: string, value: string, who: string, alarm: number | null) => string;
  here: { captain: string; crew: string; empty: string };
  took: (system: string) => string;
  crewTook: (system: string) => string;
  alarm: (system: string, beats: number) => string;
  fixed: (system: string) => string;
  missed: (system: string) => string;
  red: (system: string) => string;
  asleep: string;
  denyHere: string;
  denyCrew: string;
  denyCaptain: string;
  denyCrewHere: string;
  denyPaused: string;
  denyComputer: string;
  denyAsleep: string;
  clearTitle: string;
  failTitle: string;
  cause: Record<ShipCause, string>;
  beatsUsed: string;
  alarmsFixed: string;
  route: string;
  score: string;
  best: string;
  newBest: string;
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
  guide: string;
  guideLines: readonly string[];
  shareLine: (label: string, stars: number, beats: number, fixed: number) => string;
  packs: Record<ShipPackId, { name: string; blurb: string }>;
  loadoutTitle: string;
  loadoutHint: string;
  packCounts: (silver: number, gold: number, prism: number) => string;
  chaos: Record<ShipChaosType, { name: string; blurb: string }>;
  chaosBanner: (name: string, beats: number) => string;
  chaosFixed: (name: string) => string;
  chaosMissed: (name: string) => string;
  chaosCounts: (fixed: number, missed: number) => string;
  chaosNone: string;
}

const COPY: Record<Locale, Copy> = {
  ko: {
    title: '한 칸짜리 우주선',
    stage: (n) => `${n}단계`,
    chapter: (n) => `${n}장`,
    chapterName: ['시험 비행', '이온 폭풍', '야간 당직'],
    chapterHint: ['경보가 울리면 숫자가 0이 될 때 선장이 그 자리에 있어야 해요.', '이온 폭풍이 오면 선실이 더 빨리 뜨거워져요.', '야간 당직에는 승무원이 잠들어서 선장 혼자 일해요.'],
    daily: '오늘의 항해',
    stages: '단계',
    dailyOf: (d) => `오늘의 항해 · ${d}`,
    goal: (target, beats) => `${beats}박자 안에 항로 ${target}을 가면 집이에요`,
    howTouch: '콘솔을 탭하면 선장이 그 자리로 가요',
    howMouse: '콘솔을 클릭하면 선장이 그 자리로 가요',
    launch: '출항',
    resume: '이어서 비행',
    restoredTitle: '비행 중이던 배가 있어요',
    restored: '하던 비행을 이어서 해요. 멈춰 둔 상태예요.',
    paused: '잠시 멈췄어요',
    pause: '일시정지',
    systems: { oxygen: '산소', cooling: '냉각', power: '전력', thrust: '엔진' },
    words: { captain: '선장', crew: '승무원', asleep: '잠듦', route: '항로' },
    beatsLeft: (n) => `남은 박자 ${n}`,
    storm: '이온 폭풍',
    nightShift: '야간 당직',
    duo: '2인',
    splitView: '나눠 보기',
    captainView: '선장 화면',
    crewView: '승무원 화면',
    hiddenReading: '가려짐',
    crewTo: (s) => `승무원을 ${s}(으)로`,
    crewIs: (s) => (s ? `승무원: ${s}` : '승무원: 잠듦'),
    computerCrew: '컴퓨터 승무원',
    gridLabel: '우주선 선실',
    row: (n) => `${n}번째 줄`,
    consoleState: (s, v, who, a) => `${s} ${v}. ${who}.${a !== null ? ` 경보, ${a}박자 남음.` : ''}`,
    here: { captain: '선장이 있어요', crew: '승무원이 있어요', empty: '비어 있어요' },
    took: (s) => `선장이 ${s}을(를) 맡았어요.`,
    crewTook: (s) => `승무원이 ${s}을(를) 맡았어요.`,
    alarm: (s, b) => `경보: ${s}! ${b}박자 안에 선장이 가야 해요.`,
    fixed: (s) => `${s} 경보를 막았어요!`,
    missed: (s) => `${s} 경보를 놓쳤어요. 큰 손상을 입었어요.`,
    red: (s) => `${s}이(가) 위험해요!`,
    asleep: '승무원이 잠들었어요. 선장 혼자예요.',
    denyHere: '선장이 이미 여기 있어요.',
    denyCrew: '승무원이 있는 자리예요. 승무원을 먼저 옮기세요.',
    denyCaptain: '선장이 있는 자리예요. 승무원은 다른 콘솔로 보내세요.',
    denyCrewHere: '승무원이 이미 여기 있어요.',
    denyPaused: '멈춘 상태예요. 이어서 비행을 누르세요.',
    denyComputer: '컴퓨터가 승무원을 맡고 있어요. 2인을 켜면 직접 보낼 수 있어요.',
    denyAsleep: '승무원이 자고 있어요.',
    clearTitle: '집에 왔어요!',
    failTitle: '배를 잃었어요',
    cause: { oxygen: '산소가 바닥났어요', heat: '선실이 과열됐어요', power: '전력이 꺼졌어요', time: '집에 닿기 전에 시간이 끝났어요' },
    beatsUsed: '박자',
    alarmsFixed: '막은 경보',
    route: '항로',
    score: '점수',
    best: '최고',
    newBest: '새 최고 기록!',
    next: '다음 단계',
    retry: '다시 하기',
    allClear: '12단계를 모두 깼어요!',
    stars: (n) => `별 ${n}개`,
    totalStars: (n, max) => `별 ${n}/${max}`,
    tip: ['선장이 맡으면 승무원보다 훨씬 빨리 회복돼요.', '엔진을 돌리면 선실이 데워지고 전력이 줄어요.', '경보는 숫자가 0이 되는 순간에만 막을 수 있어요. 미리 가서 기다려도 돼요.', '야간 당직 전에 게이지를 넉넉히 채워 두세요.'],
    restart: '처음부터',
    prev: '이전 단계',
    nextStage: '다음 단계',
    mute: '소리 끄기',
    unmute: '소리 켜기',
    guide: '조작과 규칙',
    guideLines: ['콘솔을 탭하거나 1–4를 누르면 선장이 그 자리로 가요. 선장과 승무원이 있는 계통만 버티고 나머지는 점점 나빠져요.', '경보가 뜬 콘솔은 붉게 깜빡이고 숫자가 줄어요. 0이 될 때 선장이 그 자리에 있으면 막아요.', '2인을 켜면 다른 사람이 Q·W·E·R이나 아래 버튼으로 승무원을 움직여요.', '별: 도착, 놓친 경보 없음, 위험선(빨간 선) 한 번도 안 넘음.'],
    shareLine: (label, s, b, f) => `한 칸짜리 우주선 · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${b}박자 · 경보 ${f}개 막음`,
    packs: {
      galaxy: { name: '은하 하네스', blurb: '회복과 안정을 함께 잡은 균형형.' },
      abyss: { name: '심연 하네스', blurb: '발열과 소모를 줄여 오래 버티는 생존형.' },
      prism: { name: '프리즘 하네스', blurb: '추진과 예고가 빠른 공격형.' },
    },
    loadoutTitle: '증강 선택',
    loadoutHint: '판 시작 전에 3장 중 1장을 고릅니다. 일일 항해에는 없어요.',
    packCounts: (s, g, p) => `은 ${s} · 금 ${g} · 프리즘 ${p}`,
    chaos: {
      coolantLeak: { name: '냉각 누출', blurb: '선실이 뜨거워져요. 냉각 계기에 있으면 식혀요.' },
      powerSurge: { name: '전력 서지', blurb: '전력이 튀어요. 전력 계기에 있으면 받아내요.' },
      ionBurst: { name: '이온 폭발', blurb: '열과 산소가 함께 흔들려요. 냉각 계기에 있으면 버텨요.' },
      distressBeacon: { name: '구조 신호', blurb: '어느 계기에 있든 구조 신호가 도착해요. 계기들이 올라가요.' },
    },
    chaosBanner: (name, beats) => `${name} · ${beats}박자 안에 대응`,
    chaosFixed: (name) => `${name} 처리!`,
    chaosMissed: (name) => `${name} 놓쳤어요.`,
    chaosCounts: (fixed, missed) => `혼돈 ${fixed} 처리 · ${missed} 놓침`,
    chaosNone: '오늘의 항해에는 증강과 혼돈이 없어요.',
  },
  en: {
    title: 'One-Room Spaceship',
    stage: (n) => `Stage ${n}`,
    chapter: (n) => `Chapter ${n}`,
    chapterName: ['Shakedown', 'Ion storms', 'Night shift'],
    chapterHint: ['When an alarm sounds, the captain must be at that console as its count hits 0.', 'Ion storms heat the cabin faster.', 'On a night shift the crew sleeps and the captain works alone.'],
    daily: "Today's voyage",
    stages: 'Stages',
    dailyOf: (d) => `Today's voyage · ${d}`,
    goal: (target, beats) => `Cover ${target} route in ${beats} beats to get home`,
    howTouch: 'Tap a console to send the captain there',
    howMouse: 'Click a console to send the captain there',
    launch: 'Launch',
    resume: 'Resume flight',
    restoredTitle: 'A flight is waiting',
    restored: 'Picked up your flight where you left it, paused.',
    paused: 'Paused',
    pause: 'Pause',
    systems: { oxygen: 'Oxygen', cooling: 'Cooling', power: 'Power', thrust: 'Engine' },
    words: { captain: 'Captain', crew: 'Crew', asleep: 'Asleep', route: 'Route' },
    beatsLeft: (n) => `${n} beat${n === 1 ? '' : 's'} left`,
    storm: 'Ion storm',
    nightShift: 'Night shift',
    duo: 'Duo',
    splitView: 'Split view',
    captainView: 'Captain view',
    crewView: 'Crew view',
    hiddenReading: 'hidden',
    crewTo: (s) => `Send the crew to ${s}`,
    crewIs: (s) => (s ? `Crew: ${s}` : 'Crew: asleep'),
    computerCrew: 'Computer crew',
    gridLabel: 'Spaceship cabin',
    row: (n) => `Row ${n}`,
    consoleState: (s, v, who, a) => `${s} ${v}. ${who}.${a !== null ? ` Alarm, ${a} beat${a === 1 ? '' : 's'} left.` : ''}`,
    here: { captain: 'the captain is here', crew: 'the crew is here', empty: 'nobody is here' },
    took: (s) => `The captain took ${s}.`,
    crewTook: (s) => `The crew took ${s}.`,
    alarm: (s, b) => `Alarm: ${s}! The captain must be there within ${b} beat${b === 1 ? '' : 's'}.`,
    fixed: (s) => `${s} alarm handled!`,
    missed: (s) => `Missed the ${s.toLowerCase()} alarm. Heavy damage.`,
    red: (s) => `${s} is in the red!`,
    asleep: 'The crew fell asleep. The captain is alone.',
    denyHere: 'The captain is already here.',
    denyCrew: 'The crew has this console. Move the crew first.',
    denyCaptain: 'The captain has this console. Send the crew elsewhere.',
    denyCrewHere: 'The crew is already here.',
    denyPaused: 'Paused. Press Resume flight.',
    denyComputer: 'The computer runs the crew. Turn on Duo to send it yourself.',
    denyAsleep: 'The crew is asleep.',
    clearTitle: 'Home!',
    failTitle: 'Ship lost',
    cause: { oxygen: 'The air ran out', heat: 'The cabin overheated', power: 'The power died', time: 'The clock ran out before home' },
    beatsUsed: 'Beats',
    alarmsFixed: 'Alarms',
    route: 'Route',
    score: 'Score',
    best: 'Best',
    newBest: 'New best!',
    next: 'Next stage',
    retry: 'Try again',
    allClear: 'All 12 stages cleared!',
    stars: (n) => `${n} star${n === 1 ? '' : 's'}`,
    totalStars: (n, max) => `Stars ${n}/${max}`,
    tip: ['The captain restores a system much faster than the crew.', 'A running engine heats the cabin and drains power.', 'An alarm is handled only at the moment its count hits 0. You may get there early and wait.', 'Fill the gauges up before a night shift.'],
    restart: 'Restart',
    prev: 'Previous stage',
    nextStage: 'Next stage',
    mute: 'Mute',
    unmute: 'Unmute',
    guide: 'Controls and rules',
    guideLines: ['Tap a console or press 1–4 to send the captain there. Only the systems the captain and the crew tend hold up; the rest slowly fail.', 'A console with an alarm flashes red and counts down. Be there with the captain when it reaches 0.', 'With Duo on, a second player moves the crew with Q, W, E, R or the buttons below.', 'Stars: home, no missed alarm, never past a red line.'],
    shareLine: (label, s, b, f) => `One-Room Spaceship · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${b} beats · ${f} alarm${f === 1 ? '' : 's'} handled`,
    packs: {
      galaxy: { name: 'Galaxy Rig', blurb: 'A balanced rig with recovery and stability.' },
      abyss: { name: 'Abyss Rig', blurb: 'A survival rig that resists heat and drain.' },
      prism: { name: 'Prism Rig', blurb: 'An aggressive rig with thrust and early warnings.' },
    },
    loadoutTitle: 'Augment selection',
    loadoutHint: 'Choose one of three packs before launch. The daily has none.',
    packCounts: (s, g, p) => `Silver ${s} · Gold ${g} · Prism ${p}`,
    chaos: {
      coolantLeak: { name: 'Coolant leak', blurb: 'The cabin heats up. Hold cooling to vent it.' },
      powerSurge: { name: 'Power surge', blurb: 'Power spikes. Hold power to absorb it.' },
      ionBurst: { name: 'Ion burst', blurb: 'Heat and oxygen wobble together. Hold cooling to weather it.' },
      distressBeacon: { name: 'Distress beacon', blurb: 'A beacon reaches you on any console. Your gauges rise.' },
    },
    chaosBanner: (name, beats) => `${name} · respond within ${beats} beat${beats === 1 ? '' : 's'}`,
    chaosFixed: (name) => `${name} handled!`,
    chaosMissed: (name) => `Missed ${name}.`,
    chaosCounts: (fixed, missed) => `Chaos ${fixed} handled · ${missed} missed`,
    chaosNone: 'The daily voyage has no augments or chaos.',
  },
  ja: {
    title: 'ワンルーム宇宙船',
    stage: (n) => `ステージ${n}`,
    chapter: (n) => `第${n}章`,
    chapterName: ['試験飛行', 'イオン嵐', '夜間当直'],
    chapterHint: ['警報が鳴ったら、数字が0になる瞬間に船長がその席にいる必要があります。', 'イオン嵐の間は船室が早く熱くなります。', '夜間当直では乗組員が眠り、船長が一人で働きます。'],
    daily: '今日の航海',
    stages: 'ステージ',
    dailyOf: (d) => `今日の航海 · ${d}`,
    goal: (target, beats) => `${beats}拍以内に航路${target}進めば帰還です`,
    howTouch: 'コンソールをタップすると船長がその席へ移ります',
    howMouse: 'コンソールをクリックすると船長がその席へ移ります',
    launch: '出航',
    resume: '飛行を再開',
    restoredTitle: '飛行中の船があります',
    restored: '途中の飛行を一時停止の状態で再開しました。',
    paused: '一時停止中',
    pause: '一時停止',
    systems: { oxygen: '酸素', cooling: '冷却', power: '電力', thrust: 'エンジン' },
    words: { captain: '船長', crew: '乗組員', asleep: '睡眠中', route: '航路' },
    beatsLeft: (n) => `残り${n}拍`,
    storm: 'イオン嵐',
    nightShift: '夜間当直',
    duo: '二人',
    splitView: '分けて表示',
    captainView: '船長の画面',
    crewView: '乗組員の画面',
    hiddenReading: '非表示',
    crewTo: (s) => `乗組員を${s}へ`,
    crewIs: (s) => (s ? `乗組員：${s}` : '乗組員：睡眠中'),
    computerCrew: 'コンピューター乗組員',
    gridLabel: '宇宙船の船室',
    row: (n) => `${n}列目`,
    consoleState: (s, v, who, a) => `${s} ${v}。${who}。${a !== null ? `警報、残り${a}拍。` : ''}`,
    here: { captain: '船長がいます', crew: '乗組員がいます', empty: '誰もいません' },
    took: (s) => `船長が${s}を担当しました。`,
    crewTook: (s) => `乗組員が${s}を担当しました。`,
    alarm: (s, b) => `警報：${s}！${b}拍以内に船長が向かう必要があります。`,
    fixed: (s) => `${s}の警報を防ぎました！`,
    missed: (s) => `${s}の警報を逃しました。大きな損傷です。`,
    red: (s) => `${s}が危険域です！`,
    asleep: '乗組員が眠りました。船長一人です。',
    denyHere: '船長はもうここにいます。',
    denyCrew: '乗組員がいる席です。先に乗組員を動かしましょう。',
    denyCaptain: '船長がいる席です。乗組員は別のコンソールへ送りましょう。',
    denyCrewHere: '乗組員はもうここにいます。',
    denyPaused: '一時停止中です。飛行を再開を押してください。',
    denyComputer: '乗組員はコンピューターが動かしています。二人をオンにすると自分で動かせます。',
    denyAsleep: '乗組員は眠っています。',
    clearTitle: '帰還しました！',
    failTitle: '船を失いました',
    cause: { oxygen: '酸素が尽きました', heat: '船室が過熱しました', power: '電力が落ちました', time: '帰り着く前に時間切れです' },
    beatsUsed: '拍',
    alarmsFixed: '防いだ警報',
    route: '航路',
    score: 'スコア',
    best: '最高',
    newBest: '最高記録！',
    next: '次のステージ',
    retry: 'もう一度',
    allClear: '全12ステージクリア！',
    stars: (n) => `星${n}つ`,
    totalStars: (n, max) => `星 ${n}/${max}`,
    tip: ['船長が担当すると乗組員よりずっと早く回復します。', 'エンジンを動かすと船室が熱くなり電力が減ります。', '警報は数字が0になる瞬間にしか防げません。早めに行って待っても大丈夫です。', '夜間当直の前にゲージを満たしておきましょう。'],
    restart: '最初から',
    prev: '前のステージ',
    nextStage: '次のステージ',
    mute: '消音',
    unmute: '消音解除',
    guide: '操作とルール',
    guideLines: ['コンソールをタップするか1–4を押すと船長がその席へ移ります。船長と乗組員がいる系統だけが持ちこたえ、残りは少しずつ悪くなります。', '警報のコンソールは赤く点滅し、数字が減ります。0になるとき船長がそこにいれば防げます。', '二人をオンにすると、もう一人がQ・W・E・Rか下のボタンで乗組員を動かします。', '星：帰還、警報の見逃しなし、赤い線を一度も越えない。'],
    shareLine: (label, s, b, f) => `ワンルーム宇宙船 · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${b}拍 · 警報${f}件を防止`,
    packs: {
      galaxy: { name: '銀河ハーネス', blurb: '回復と安定を合わせたバランス型。' },
      abyss: { name: '深海ハーネス', blurb: '発熱と消耗を抑えて長く耐える生存型。' },
      prism: { name: 'プリズムハーネス', blurb: '推力と予告が速い攻撃型。' },
    },
    loadoutTitle: '強化選択',
    loadoutHint: '出航前に3つのパックから1つ選びます。デイリーにはありません。',
    packCounts: (s, g, p) => `銀 ${s} · 金 ${g} · プリズム ${p}`,
    chaos: {
      coolantLeak: { name: '冷却漏れ', blurb: '船室が熱くなります。冷却コンソールで抑えます。' },
      powerSurge: { name: '電力サージ', blurb: '電力が乱れます。電力コンソールで受け止めます。' },
      ionBurst: { name: 'イオン爆発', blurb: '熱と酸素が同時に揺れます。冷却コンソールで耐えます。' },
      distressBeacon: { name: '救難信号', blurb: 'どのコンソールでも信号が届きます。計器が上がります。' },
    },
    chaosBanner: (name, beats) => `${name} · ${beats}拍以内に対応`,
    chaosFixed: (name) => `${name}を処理！`,
    chaosMissed: (name) => `${name}を逃しました。`,
    chaosCounts: (fixed, missed) => `混沌 ${fixed} 処理 · ${missed} 回避`,
    chaosNone: 'デイリー航海には強化も混沌もありません。',
  },
  zh: {
    title: '单舱飞船',
    stage: (n) => `第${n}关`,
    chapter: (n) => `第${n}章`,
    chapterName: ['试航', '离子风暴', '夜班'],
    chapterHint: ['警报响起后，倒数归零那一刻船长必须在该控制台。', '离子风暴期间舱内升温更快。', '夜班时船员睡着了，只有船长一个人工作。'],
    daily: '今日航行',
    stages: '关卡',
    dailyOf: (d) => `今日航行 · ${d}`,
    goal: (target, beats) => `在${beats}拍内航行${target}即可回家`,
    howTouch: '点按控制台，船长就会去那里',
    howMouse: '点击控制台，船长就会去那里',
    launch: '起航',
    resume: '继续飞行',
    restoredTitle: '有一艘飞船正在航行',
    restored: '已恢复上次的飞行，目前处于暂停状态。',
    paused: '已暂停',
    pause: '暂停',
    systems: { oxygen: '氧气', cooling: '冷却', power: '电力', thrust: '引擎' },
    words: { captain: '船长', crew: '船员', asleep: '睡着', route: '航程' },
    beatsLeft: (n) => `剩余${n}拍`,
    storm: '离子风暴',
    nightShift: '夜班',
    duo: '双人',
    splitView: '分屏查看',
    captainView: '船长画面',
    crewView: '船员画面',
    hiddenReading: '已隐藏',
    crewTo: (s) => `派船员去${s}`,
    crewIs: (s) => (s ? `船员：${s}` : '船员：睡着'),
    computerCrew: '电脑船员',
    gridLabel: '飞船舱室',
    row: (n) => `第${n}行`,
    consoleState: (s, v, who, a) => `${s} ${v}。${who}。${a !== null ? `警报，剩余${a}拍。` : ''}`,
    here: { captain: '船长在这里', crew: '船员在这里', empty: '没有人' },
    took: (s) => `船长接管了${s}。`,
    crewTook: (s) => `船员接管了${s}。`,
    alarm: (s, b) => `警报：${s}！船长必须在${b}拍内赶到。`,
    fixed: (s) => `${s}警报已排除！`,
    missed: (s) => `错过了${s}警报，飞船严重受损。`,
    red: (s) => `${s}进入危险区！`,
    asleep: '船员睡着了，只剩船长一人。',
    denyHere: '船长已经在这里。',
    denyCrew: '船员在这个位置，请先调走船员。',
    denyCaptain: '船长在这个位置，请把船员派到别的控制台。',
    denyCrewHere: '船员已经在这里。',
    denyPaused: '已暂停，请按继续飞行。',
    denyComputer: '船员由电脑控制。开启双人后可以亲自指挥。',
    denyAsleep: '船员正在睡觉。',
    clearTitle: '回家了！',
    failTitle: '飞船失事',
    cause: { oxygen: '氧气耗尽', heat: '舱内过热', power: '电力中断', time: '到家之前时间用完了' },
    beatsUsed: '拍数',
    alarmsFixed: '排除警报',
    route: '航程',
    score: '得分',
    best: '最佳',
    newBest: '新纪录！',
    next: '下一关',
    retry: '再试一次',
    allClear: '12关全部通过！',
    stars: (n) => `${n}颗星`,
    totalStars: (n, max) => `星 ${n}/${max}`,
    tip: ['船长恢复系统比船员快得多。', '引擎运转会让舱内升温并消耗电力。', '警报只能在倒数归零那一刻排除，可以提前过去等着。', '夜班之前先把各项读数补足。'],
    restart: '重新开始',
    prev: '上一关',
    nextStage: '下一关',
    mute: '静音',
    unmute: '开启声音',
    guide: '操作与规则',
    guideLines: ['点按控制台或按1–4，船长就会去那里。只有船长和船员照看的系统能撑住，其余会慢慢变差。', '有警报的控制台会闪红并倒数，归零时船长在那里即可排除。', '开启双人后，另一位玩家用Q、W、E、R或下方按钮指挥船员。', '星星：回家、没有错过警报、从未越过红线。'],
    shareLine: (label, s, b, f) => `单舱飞船 · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${b}拍 · 排除警报${f}个`,
    packs: {
      galaxy: { name: '银河硬件', blurb: '兼顾恢复与稳定的平衡套件。' },
      abyss: { name: '深海硬件', blurb: '降低发热与消耗、长期生存的套件。' },
      prism: { name: '棱镜硬件', blurb: '推进与预警更快的进攻套件。' },
    },
    loadoutTitle: '增强选择',
    loadoutHint: '出航前从三个套件中选择一个。每日航行没有。',
    packCounts: (s, g, p) => `银 ${s} · 金 ${g} · 棱镜 ${p}`,
    chaos: {
      coolantLeak: { name: '冷却泄漏', blurb: '机舱发热。停留在冷却系统可散热。' },
      powerSurge: { name: '电力冲击', blurb: '电力波动。停留在电力系统可吸收。' },
      ionBurst: { name: '离子爆炸', blurb: '热量与氧气同时波动。停留在冷却系统可承受。' },
      distressBeacon: { name: '救援信标', blurb: '任何系统都能收到信标，仪表上升。' },
    },
    chaosBanner: (name, beats) => `${name} · ${beats}拍内应对`,
    chaosFixed: (name) => `已处理${name}！`,
    chaosMissed: (name) => `错过${name}。`,
    chaosCounts: (fixed, missed) => `混沌 ${fixed} 处理 · ${missed} 错过`,
    chaosNone: '每日航行没有增强或混沌。',
  },
  fr: {
    title: 'Vaisseau une pièce',
    stage: (n) => `Niveau ${n}`,
    chapter: (n) => `Chapitre ${n}`,
    chapterName: ['Vol d’essai', 'Tempêtes ioniques', 'Quart de nuit'],
    chapterHint: ['Quand une alarme sonne, le capitaine doit être à cette console quand le compte atteint 0.', 'Les tempêtes ioniques chauffent la cabine plus vite.', 'Pendant le quart de nuit, l’équipier dort et le capitaine travaille seul.'],
    daily: 'Voyage du jour',
    stages: 'Niveaux',
    dailyOf: (d) => `Voyage du jour · ${d}`,
    goal: (target, beats) => `Parcourez ${target} de route en ${beats} temps pour rentrer`,
    howTouch: 'Touchez une console pour y envoyer le capitaine',
    howMouse: 'Cliquez sur une console pour y envoyer le capitaine',
    launch: 'Décoller',
    resume: 'Reprendre le vol',
    restoredTitle: 'Un vol vous attend',
    restored: 'Vol repris là où vous l’aviez laissé, en pause.',
    paused: 'En pause',
    pause: 'Pause',
    systems: { oxygen: 'Oxygène', cooling: 'Refroid.', power: 'Énergie', thrust: 'Moteur' },
    words: { captain: 'Capitaine', crew: 'Équipier', asleep: 'Endormi', route: 'Route' },
    beatsLeft: (n) => `${n} temps restant${n > 1 ? 's' : ''}`,
    storm: 'Tempête ionique',
    nightShift: 'Quart de nuit',
    duo: 'Duo',
    splitView: 'Vue partagée',
    captainView: 'Vue capitaine',
    crewView: 'Vue équipier',
    hiddenReading: 'masqué',
    crewTo: (s) => `Envoyer l’équipier : ${s}`,
    crewIs: (s) => (s ? `Équipier : ${s}` : 'Équipier : endormi'),
    computerCrew: 'Équipier ordinateur',
    gridLabel: 'Cabine du vaisseau',
    row: (n) => `Rangée ${n}`,
    consoleState: (s, v, who, a) => `${s} ${v}. ${who}.${a !== null ? ` Alarme, ${a} temps restant${a > 1 ? 's' : ''}.` : ''}`,
    here: { captain: 'le capitaine est ici', crew: 'l’équipier est ici', empty: 'personne ici' },
    took: (s) => `Le capitaine prend : ${s}.`,
    crewTook: (s) => `L’équipier prend : ${s}.`,
    alarm: (s, b) => `Alarme : ${s} ! Le capitaine doit y être d’ici ${b} temps.`,
    fixed: (s) => `Alarme ${s.toLowerCase()} maîtrisée !`,
    missed: (s) => `Alarme ${s.toLowerCase()} manquée. Gros dégâts.`,
    red: (s) => `${s} dans le rouge !`,
    asleep: 'L’équipier s’est endormi. Le capitaine est seul.',
    denyHere: 'Le capitaine est déjà ici.',
    denyCrew: 'L’équipier occupe cette console. Déplacez-le d’abord.',
    denyCaptain: 'Le capitaine occupe cette console. Envoyez l’équipier ailleurs.',
    denyCrewHere: 'L’équipier est déjà ici.',
    denyPaused: 'En pause. Touchez Reprendre le vol.',
    denyComputer: 'L’ordinateur dirige l’équipier. Activez Duo pour le diriger vous-même.',
    denyAsleep: 'L’équipier dort.',
    clearTitle: 'De retour !',
    failTitle: 'Vaisseau perdu',
    cause: { oxygen: 'Plus d’air', heat: 'La cabine a surchauffé', power: 'Plus d’énergie', time: 'Le temps est écoulé avant l’arrivée' },
    beatsUsed: 'Temps',
    alarmsFixed: 'Alarmes',
    route: 'Route',
    score: 'Score',
    best: 'Record',
    newBest: 'Nouveau record !',
    next: 'Niveau suivant',
    retry: 'Réessayer',
    allClear: 'Les 12 niveaux sont réussis !',
    stars: (n) => `${n} étoile${n > 1 ? 's' : ''}`,
    totalStars: (n, max) => `Étoiles ${n}/${max}`,
    tip: ['Le capitaine rétablit un système bien plus vite que l’équipier.', 'Un moteur allumé chauffe la cabine et consomme de l’énergie.', 'Une alarme ne se règle qu’au moment où son compte atteint 0. Vous pouvez arriver tôt et attendre.', 'Remplissez les jauges avant un quart de nuit.'],
    restart: 'Recommencer',
    prev: 'Niveau précédent',
    nextStage: 'Niveau suivant',
    mute: 'Couper le son',
    unmute: 'Activer le son',
    guide: 'Commandes et règles',
    guideLines: ['Touchez une console ou appuyez sur 1–4 pour y envoyer le capitaine. Seuls les systèmes tenus par le capitaine et l’équipier résistent ; les autres faiblissent.', 'Une console en alarme clignote en rouge avec un compte à rebours. Soyez-y avec le capitaine quand il atteint 0.', 'Avec Duo, un second joueur déplace l’équipier avec Q, W, E, R ou les boutons du bas.', 'Étoiles : arrivée, aucune alarme manquée, jamais au-delà d’une ligne rouge.'],
    shareLine: (label, s, b, f) => `Vaisseau une pièce · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${b} temps · ${f} alarme${f > 1 ? 's' : ''} maîtrisée${f > 1 ? 's' : ''}`,
    packs: {
      galaxy: { name: 'Rig Galactique', blurb: 'Un équilibre récupération/stabilité.' },
      abyss: { name: 'Rig Abyssal', blurb: 'Un rig survie qui résiste à la chaleur et à la dérive.' },
      prism: { name: 'Rig Prismatique', blurb: 'Un rig agressif, poussée et avertissements rapides.' },
    },
    loadoutTitle: 'Choix d’améliorations',
    loadoutHint: 'Choisissez un des trois coffrets avant le départ. Le quotidien n’en a pas.',
    packCounts: (s, g, p) => `Argent ${s} · Or ${g} · Prisme ${p}`,
    chaos: {
      coolantLeak: { name: 'Fuite de refroidissement', blurb: 'La cabine chauffe. Tenez le refroidissement pour évacuer.' },
      powerSurge: { name: 'Surtension', blurb: 'L’énergie déraille. Tenez la puissance pour l’absorber.' },
      ionBurst: { name: 'Explosion ionique', blurb: 'La chaleur et l’oxygène tremblent. Tenez le refroidissement pour résister.' },
      distressBeacon: { name: 'Signal de détresse', blurb: 'Un signal arrive sur n’importe quelle console. Les compteurs montent.' },
    },
    chaosBanner: (name, beats) => `${name} · répondez dans ${beats} temps${beats > 1 ? 's' : ''}`,
    chaosFixed: (name) => `${name} traité !`,
    chaosMissed: (name) => `${name} manqué.`,
    chaosCounts: (fixed, missed) => `Chaos ${fixed} traités · ${missed} manqués`,
    chaosNone: 'Le voyage du jour n’a ni améliorations ni chaos.',
  },
  es: {
    title: 'Nave de una habitación',
    stage: (n) => `Nivel ${n}`,
    chapter: (n) => `Capítulo ${n}`,
    chapterName: ['Vuelo de prueba', 'Tormentas iónicas', 'Turno de noche'],
    chapterHint: ['Cuando suena una alarma, el capitán debe estar en esa consola cuando la cuenta llega a 0.', 'Las tormentas iónicas calientan la cabina más rápido.', 'En el turno de noche el tripulante duerme y el capitán trabaja solo.'],
    daily: 'Viaje del día',
    stages: 'Niveles',
    dailyOf: (d) => `Viaje del día · ${d}`,
    goal: (target, beats) => `Recorre ${target} de ruta en ${beats} tiempos para volver a casa`,
    howTouch: 'Toca una consola para enviar allí al capitán',
    howMouse: 'Haz clic en una consola para enviar allí al capitán',
    launch: 'Despegar',
    resume: 'Seguir el vuelo',
    restoredTitle: 'Hay un vuelo esperando',
    restored: 'Seguimos tu vuelo donde lo dejaste, en pausa.',
    paused: 'En pausa',
    pause: 'Pausa',
    systems: { oxygen: 'Oxígeno', cooling: 'Refriger.', power: 'Energía', thrust: 'Motor' },
    words: { captain: 'Capitán', crew: 'Tripulante', asleep: 'Dormido', route: 'Ruta' },
    beatsLeft: (n) => `Quedan ${n} tiempo${n === 1 ? '' : 's'}`,
    storm: 'Tormenta iónica',
    nightShift: 'Turno de noche',
    duo: 'Dúo',
    splitView: 'Vista dividida',
    captainView: 'Vista del capitán',
    crewView: 'Vista del tripulante',
    hiddenReading: 'oculto',
    crewTo: (s) => `Enviar al tripulante: ${s}`,
    crewIs: (s) => (s ? `Tripulante: ${s}` : 'Tripulante: dormido'),
    computerCrew: 'Tripulante ordenador',
    gridLabel: 'Cabina de la nave',
    row: (n) => `Fila ${n}`,
    consoleState: (s, v, who, a) => `${s} ${v}. ${who}.${a !== null ? ` Alarma, queda${a === 1 ? '' : 'n'} ${a} tiempo${a === 1 ? '' : 's'}.` : ''}`,
    here: { captain: 'el capitán está aquí', crew: 'el tripulante está aquí', empty: 'no hay nadie' },
    took: (s) => `El capitán toma: ${s}.`,
    crewTook: (s) => `El tripulante toma: ${s}.`,
    alarm: (s, b) => `¡Alarma: ${s}! El capitán debe llegar en ${b} tiempo${b === 1 ? '' : 's'}.`,
    fixed: (s) => `¡Alarma de ${s.toLowerCase()} controlada!`,
    missed: (s) => `Alarma de ${s.toLowerCase()} perdida. Daños graves.`,
    red: (s) => `¡${s} en rojo!`,
    asleep: 'El tripulante se durmió. El capitán está solo.',
    denyHere: 'El capitán ya está aquí.',
    denyCrew: 'El tripulante ocupa esta consola. Muévelo primero.',
    denyCaptain: 'El capitán ocupa esta consola. Envía al tripulante a otra.',
    denyCrewHere: 'El tripulante ya está aquí.',
    denyPaused: 'En pausa. Pulsa Seguir el vuelo.',
    denyComputer: 'El ordenador dirige al tripulante. Activa Dúo para dirigirlo tú.',
    denyAsleep: 'El tripulante está dormido.',
    clearTitle: '¡En casa!',
    failTitle: 'Nave perdida',
    cause: { oxygen: 'Se acabó el aire', heat: 'La cabina se sobrecalentó', power: 'Se cortó la energía', time: 'Se acabó el tiempo antes de llegar' },
    beatsUsed: 'Tiempos',
    alarmsFixed: 'Alarmas',
    route: 'Ruta',
    score: 'Puntos',
    best: 'Récord',
    newBest: '¡Nuevo récord!',
    next: 'Siguiente nivel',
    retry: 'Reintentar',
    allClear: '¡Superaste los 12 niveles!',
    stars: (n) => `${n} estrella${n === 1 ? '' : 's'}`,
    totalStars: (n, max) => `Estrellas ${n}/${max}`,
    tip: ['El capitán recupera un sistema mucho más rápido que el tripulante.', 'Un motor encendido calienta la cabina y gasta energía.', 'Una alarma solo se controla cuando su cuenta llega a 0. Puedes llegar antes y esperar.', 'Llena los indicadores antes de un turno de noche.'],
    restart: 'Empezar de nuevo',
    prev: 'Nivel anterior',
    nextStage: 'Nivel siguiente',
    mute: 'Silenciar',
    unmute: 'Activar sonido',
    guide: 'Controles y reglas',
    guideLines: ['Toca una consola o pulsa 1–4 para enviar allí al capitán. Solo aguantan los sistemas que atienden el capitán y el tripulante; los demás se van degradando.', 'Una consola con alarma parpadea en rojo y cuenta atrás. Ten allí al capitán cuando llegue a 0.', 'Con Dúo, otra persona mueve al tripulante con Q, W, E, R o los botones de abajo.', 'Estrellas: llegar, ninguna alarma perdida, nunca pasar una línea roja.'],
    shareLine: (label, s, b, f) => `Nave de una habitación · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${b} tiempos · ${f} alarma${f === 1 ? '' : 's'} controlada${f === 1 ? '' : 's'}`,
    packs: {
      galaxy: { name: 'Rig Galáctico', blurb: 'Equilibrio de recuperación y estabilidad.' },
      abyss: { name: 'Rig Abisal', blurb: 'Supervivencia: menos calor y desgaste.' },
      prism: { name: 'Rig Prismático', blurb: 'Ofensivo: empuje y alertas rápidas.' },
    },
    loadoutTitle: 'Selección de mejoras',
    loadoutHint: 'Elige uno de tres paquetes antes de lanzar. El diario no tiene.',
    packCounts: (s, g, p) => `Plata ${s} · Oro ${g} · Prisma ${p}`,
    chaos: {
      coolantLeak: { name: 'Fuga de refrigerante', blurb: 'La cabina se calienta. Mantén refrigeración para ventilar.' },
      powerSurge: { name: 'Sobretensión', blurb: 'La energía se dispara. Mantén potencia para absorberla.' },
      ionBurst: { name: 'Explosión iónica', blurb: 'Calor y oxígeno oscilan juntos. Mantén refrigeración para aguantar.' },
      distressBeacon: { name: 'Señal de auxilio', blurb: 'Llega a cualquier consola; los instrumentos suben.' },
    },
    chaosBanner: (name, beats) => `${name} · responde en ${beats} tiempo${beats === 1 ? '' : 's'}`,
    chaosFixed: (name) => `¡${name} gestionado!`,
    chaosMissed: (name) => `¡Perdiste ${name}!`,
    chaosCounts: (fixed, missed) => `Caos ${fixed} gestionados · ${missed} perdidos`,
    chaosNone: 'La travesía diaria no tiene mejoras ni caos.',
  },
};

function stageFor(mode: Mode): ShipStage {
  return mode.kind === 'stage' ? shipStage(mode.n) : shipDailyStage(mode.day) ?? shipStage(1);
}

function iconButtonClass(active = false): string {
  return active
    ? 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-ship-brass bg-ship-brass/20 text-ship-lamp transition-transform active:scale-95 active:bg-ship-brass/40 disabled:opacity-40'
    : 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-ship-brass/40 text-ship-cream transition-transform hover:bg-ship-enamel active:scale-95 active:bg-ship-enamel disabled:opacity-40';
}

function gaugeValue(run: ShipRun, system: System, target: number): string {
  if (system === 'oxygen') return `${Math.round(run.oxygen)}%`;
  if (system === 'cooling') return `${Math.round(run.heat)}%`;
  if (system === 'power') return `${Math.round(run.power)}%`;
  return `${Math.floor(run.distance)}/${target}`;
}

export default function OneRoomSpaceship({ locale = 'en' }: { locale?: Locale }) {
  const t = COPY[locale] ?? COPY.en;
  const reducedMotion = usePrefersReducedMotion();
  const [save, setSave] = useState<ShipSave>(emptyShipSave);
  const [mode, setMode] = useState<Mode>({ kind: 'stage', n: 1 });
  const stage = useMemo(() => stageFor(mode), [mode]);
  const [run, setRun] = useState<ShipRun>(() => startShipRun(shipStage(1)));
  const [paused, setPaused] = useState(false);
  const [restored, setRestored] = useState(false);
  const [resetKey, setResetKey] = useState('s1');
  const [event, setEvent] = useState<ShipBoardEvent | null>(null);
  const [focus, setFocus] = useState<System>('thrust');
  const [pressed, setPressed] = useState<System | null>(null);
  const [split, setSplit] = useState(false);
  const [viewRole, setViewRole] = useState<ShipViewRole>('captain');
  // The focus ring is drawn only for keyboard play; a tap shows the press instead.
  const [keyboard, setKeyboard] = useState(false);
  const [status, setStatus] = useState('');
  const [showResult, setShowResult] = useState(false);
  const [result, setResult] = useState<{ stars: number; score: number; best: number; newBest: boolean } | null>(null);
  const [touch, setTouch] = useState(true);
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState('');
  const { copied, shareText } = useClipboardShare();
  const [loadout, setLoadout] = useState<ShipLoadout | null>(null);
  const emit = useCallback((event: OneRoomShipAnalyticsEvent, fields: { mode?: OneRoomShipAnalyticsMode; result?: 'w' | 'l'; duration?: number; id?: string; tier?: string } = {}) => {
    const analytics = window as Window & { gtag?: (...args: unknown[]) => void };
    analytics.gtag?.('event', event, oneRoomShipAnalyticsPayload(event, fields));
  }, []);
  const sfxRef = useRef<ShipSfx | null>(null);
  const hapticsRef = useRef<Haptics | null>(null);
  const serial = useRef(0);
  const timers = useRef<number[]>([]);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;
  const runRef = useRef(run);
  runRef.current = run;

  // Load the save, a link (?day=YYYY-MM-DD or ?stage=N) or the flight in progress, after hydration.
  useEffect(() => {
    const loaded = loadShipSave();
    setToday(getTodayDateStr());
    setTouch(typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches);
    hapticsRef.current = createHaptics({ enabled: readHapticsEnabled() });
    const params = new URLSearchParams(window.location.search);
    const linkedDay = params.get('day');
    const linkedStage = Number(params.get('stage'));
    let nextMode: Mode = { kind: 'stage', n: shipUnlockedStage(loaded) };
    let nextRun: ShipRun | null = null;
    const savedMode: Mode | null = loaded.run ? (loaded.run.mode === 'stage' ? { kind: 'stage', n: loaded.run.stage } : { kind: 'daily', day: loaded.run.day }) : null;
    if (linkedDay && shipDailyStage(linkedDay)) nextMode = { kind: 'daily', day: linkedDay };
    else if (Number.isInteger(linkedStage) && linkedStage >= 1 && linkedStage <= SHIP_STAGE_COUNT) nextMode = { kind: 'stage', n: linkedStage };
    else if (savedMode) nextMode = savedMode;
    // A saved flight comes back only on the voyage it belongs to.
    if (loaded.run && savedMode && JSON.stringify(savedMode) === JSON.stringify(nextMode)) {
      const replayed = replayShip(stageFor(nextMode), loaded.run.crewMode, loaded.run.actions, loaded.run.beat, loaded.run.loadout);
      if (replayed && replayed.phase === 'flying') nextRun = replayed;
    }
    const s = stageFor(nextMode);
    const initialLoadout = nextMode.kind === 'daily' ? null : (nextRun?.loadout ?? { packId: 'galaxy' });
    setSave(loaded);
    setMode(nextMode);
    setLoadout(initialLoadout);
    setRun(nextRun ?? startShipRun(s, loaded.crewMode, initialLoadout));
    setResetKey(`${s.key}|load`);
    if (nextRun) {
      setPaused(true);
      setRestored(true);
      setStatus(COPY[locale]?.restored ?? COPY.en.restored);
    }
    setReady(true);
    emit('game_enter');
  }, [locale, emit]);

  // One write for stars, dailies, mute, crew and the flight in progress, so a refresh picks the flight up.
  useEffect(() => {
    if (!ready) return;
    const keep = run.phase === 'flying';
    const base = { crewMode: run.crewMode, beat: run.beat, actions: [...run.actions], loadout: run.loadout };
    const nextRun: ShipSave['run'] = keep ? (mode.kind === 'stage' ? { mode: 'stage', stage: mode.n, ...base } : { mode: 'daily', day: mode.day, ...base }) : null;
    storeShipSave({ ...save, run: nextRun });
  }, [save, run, mode, ready]);

  useEffect(() => () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    sfxRef.current?.close();
  }, []);

  const sfx = useCallback((): ShipSfx => {
    if (!sfxRef.current) {
      sfxRef.current = createShipSfx();
      sfxRef.current.setMuted(saveRef.current.muted);
    }
    return sfxRef.current;
  }, []);

  const flying = run.phase === 'flying';
  useEffect(() => {
    sfxRef.current?.setAmbience(flying && !paused);
  }, [flying, paused]);

  // A hidden tab pauses the flight (it never runs on without the player).
  useEffect(() => {
    const onHide = () => { if (document.hidden && runRef.current.phase === 'flying') setPaused(true); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
    };
  }, []);

  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const buzz = (kind: HapticKind) => hapticsRef.current?.fire(kind);
  const fire = (kind: ShipBoardEventKind, system: System | null) => {
    serial.current += 1;
    setEvent({ kind, system, serial: serial.current });
  };
  const name = (s: System) => t.systems[s];

  const finish = (next: ShipRun) => {
    const won = next.phase === 'won';
    const stars = shipStars(next);
    const score = shipScore(stage, next);
    const previous = mode.kind === 'stage' ? saveRef.current.best[mode.n - 1] ?? 0 : saveRef.current.daily[mode.day]?.score ?? 0;
    if (won) {
      const updated = mode.kind === 'stage' ? recordShipStage(saveRef.current, mode.n, stars, score) : recordShipDaily(saveRef.current, mode.day, stars, score);
      setSave(updated);
      if (mode.kind === 'daily') recordDailyPuzzleClear(SLUG, mode.day);
    }
    setResult({ stars, score, best: Math.max(previous, score), newBest: won && score > previous });
    savePrototypeResult(won ? { slug: SLUG, outcome: 'w', score } : { slug: SLUG, outcome: 'l' });
    emit('game_end', { mode: mode.kind === 'daily' ? 'daily' : 'stage', result: won ? 'w' : 'l', duration: Math.round((next.beat * SHIP_BEAT_MS) / 1000) });
    later(reducedMotion ? 150 : 800, () => setShowResult(true));
  };

  // The voyage clock: one beat every SHIP_BEAT_MS while flying and not paused. Nothing ticks otherwise.
  useEffect(() => {
    if (!flying || paused) return;
    const id = window.setInterval(() => {
      const before = runRef.current;
      if (before.phase !== 'flying') return;
      const { run: next, report } = stepShipBeat(stage, before);
      runRef.current = next;
      setRun(next);
      const s = sfx();
      const lines: string[] = [];
      for (const sys of report.missed) { s.miss(); buzz('fail'); fire('miss', sys); lines.push(t.missed(name(sys))); }
      for (const sys of report.fixed) { s.fix(); buzz('success'); fire('fix', sys); lines.push(t.fixed(name(sys))); }
      for (const sys of report.warned) {
        const inc = stage.incidents.find((i) => i.system === sys && i.warn === next.beat);
        s.alarm(); buzz('tap'); fire('alarm', sys);
        lines.push(t.alarm(name(sys), inc ? inc.due - next.beat : 0));
      }
      for (const type of report.chaosWarned) {
        s.alarm(); buzz('tap'); fire('alarm', null);
        emit('chaos_seen', { id: type });
        lines.push(`${t.chaos[type].name} · ${t.chaos[type].blurb}`);
      }
      for (const type of report.chaosFixed) { s.fix(); buzz('success'); fire('fix', null); lines.push(t.chaosFixed(t.chaos[type].name)); }
      for (const type of report.chaosMissed) { s.miss(); buzz('fail'); fire('miss', null); lines.push(t.chaosMissed(t.chaos[type].name)); }
      const fresh = report.red.filter((sys) => !(sys === 'oxygen' ? before.oxygen < 15 : sys === 'cooling' ? before.heat > 85 : before.power < 15));
      for (const sys of fresh) lines.push(t.red(name(sys)));
      if (before.crew !== null && next.crew === null && next.phase === 'flying') lines.push(t.asleep);
      if (next.phase === 'flying' && shipAlarms(stage, next.beat).some((a) => a.due - next.beat <= 3) && report.warned.length === 0) s.tick();
      if (next.phase === 'won') { s.clear(); buzz('win'); fire('clear', 'thrust'); }
      if (next.phase === 'lost') { s.fail(); buzz('fail'); fire('fail', next.cause === 'heat' ? 'cooling' : next.cause === 'oxygen' ? 'oxygen' : next.cause === 'power' ? 'power' : null); }
      if (next.phase === 'won') lines.push(`${t.clearTitle} ${t.stars(shipStars(next))}.`);
      if (next.phase === 'lost') lines.push(`${t.failTitle}: ${t.cause[next.cause ?? 'time']}.`);
      if (lines.length) setStatus(lines.join(' '));
      if (next.phase !== 'flying') finish(next);
    }, SHIP_BEAT_MS);
    return () => window.clearInterval(id);
    // The clock restarts only when the flight starts, stops, pauses or changes voyage.
  }, [flying, paused, stage]);

  const deny = (reason: string, system: System | null) => {
    sfx().deny();
    buzz('tap');
    fire('deny', system);
    setStatus(reason);
  };

  const tapConsole = (system: System) => {
    const r = runRef.current;
    if (r.phase !== 'flying') return;
    if (paused) return deny(t.denyPaused, system);
    if (!canTakeStation(r, system)) return deny(r.captain === system ? t.denyHere : t.denyCrew, system);
    const next = takeStation(stage, r, system);
    runRef.current = next;
    setRun(next);
    sfx().station();
    buzz('place');
    fire('station', system);
    setStatus(t.took(name(system)));
  };

  const tapCrew = (system: System) => {
    const r = runRef.current;
    if (r.phase !== 'flying') return;
    if (r.crewMode !== 'partner') return deny(t.denyComputer, system);
    if (paused) return deny(t.denyPaused, system);
    if (shipCrewAsleep(stage, r.beat)) return deny(t.denyAsleep, system);
    if (!canCrewTake(stage, r, system)) return deny(r.captain === system ? t.denyCaptain : t.denyCrewHere, system);
    const next = crewTakeStation(stage, r, system);
    runRef.current = next;
    setRun(next);
    sfx().station();
    buzz('place');
    fire('station', system);
    setStatus(t.crewTook(name(system)));
  };

  const begin = (nextMode: Mode, crewMode: ShipCrewMode = run.crewMode, loadoutOverride?: ShipLoadout | null) => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    const s = stageFor(nextMode);
    const nextLoadout = nextMode.kind === 'daily' ? null : (loadoutOverride ?? run.loadout ?? { packId: 'galaxy' });
    const fresh = startShipRun(s, crewMode, nextLoadout);
    runRef.current = fresh;
    setMode(nextMode);
    setLoadout(nextLoadout);
    setRun(fresh);
    setPaused(false);
    setRestored(false);
    setShowResult(false);
    setResult(null);
    setEvent(null);
    setStatus('');
    setResetKey(`${s.key}|${Date.now()}`);
  };

  const selectPack = (packId: ShipPackId) => {
    if (run.phase !== 'ready' || mode.kind !== 'stage') return;
    const next = { packId };
    setLoadout(next);
    begin(mode, run.crewMode, next);
    for (const id of SHIP_PACKS[packId].augments) emit('augment_pick', { id: id as ShipAugmentId, tier: SHIP_AUGMENTS[id as ShipAugmentId]!.tier });
  };

  const launch = () => {
    const next = launchShip(stage, runRef.current);
    if (next === runRef.current) return;
    runRef.current = next;
    setRun(next);
    emit('game_start', { mode: mode.kind === 'daily' ? 'daily' : 'stage' });
    sfx().launch();
    buzz('place');
    fire('launch', null);
    setStatus(t.goal(stage.target, stage.beats));
  };

  const resume = () => {
    setPaused(false);
    setRestored(false);
    setStatus('');
    sfx().station();
  };

  const togglePause = () => {
    if (!flying) return;
    if (paused) resume();
    else { setPaused(true); setStatus(t.paused); }
  };

  const toggleMute = () => {
    const muted = !save.muted;
    setSave({ ...save, muted });
    sfx().setMuted(muted);
  };

  const toggleDuo = () => {
    const crewMode: ShipCrewMode = run.crewMode === 'partner' ? 'computer' : 'partner';
    setSave({ ...save, crewMode });
    begin(mode, crewMode);
  };

  const hidden = shipHiddenSystems(run.crewMode, split, viewRole, run.phase);

  const unlocked = shipUnlockedStage(save);
  const stageLabel = mode.kind === 'stage' ? t.stage(mode.n) : t.dailyOf(mode.day);
  const alarms = flying ? shipAlarms(stage, run.beat) : [];

  // Keyboard on the grid: arrows move between consoles (Enter/Space press the focused button).
  const onGridKey = (e: KeyboardEvent<HTMLButtonElement>, system: System) => {
    if (!keyboard) setKeyboard(true);
    const row = SHIP_CONSOLE_ORDER.findIndex((r) => r.includes(system));
    const col = SHIP_CONSOLE_ORDER[row]!.indexOf(system);
    let target: System | null = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') target = SHIP_CONSOLE_ORDER[row]![e.key === 'ArrowLeft' ? 0 : 1]!;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') target = SHIP_CONSOLE_ORDER[e.key === 'ArrowUp' ? 0 : 1]![col]!;
    if (target) {
      e.preventDefault();
      setFocus(target);
      gridRef.current?.querySelector<HTMLButtonElement>(`[data-system="${target}"]`)?.focus();
    }
  };

  // Keys 1-4 move the captain, Q/W/E/R the partner crew, P pauses, M mutes (not while typing elsewhere).
  const onRootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const n = Number(e.key);
    if (Number.isInteger(n) && n >= 1 && n <= 4) {
      e.preventDefault();
      setKeyboard(true);
      tapConsole(SYSTEMS[n - 1]!);
    } else if ((CREW_KEYS as readonly string[]).includes(k)) {
      e.preventDefault();
      tapCrew(SYSTEMS[CREW_KEYS.indexOf(k as (typeof CREW_KEYS)[number])]!);
    } else if (k === 'p') {
      togglePause();
    } else if (k === 'm') {
      toggleMute();
    }
  };

  const share = () => {
    if (!result) return;
    emit('share_click');
    const query = mode.kind === 'daily' ? `?day=${mode.day}` : `?stage=${mode.n}`;
    void shareText(`${t.shareLine(stageLabel, result.stars, run.beat, run.fixed)}\n${window.location.origin}${window.location.pathname}${query}`);
  };

  const won = run.phase === 'won';
  const ended = run.phase === 'won' || run.phase === 'lost';
  const tip = t.tip[(stage.key.length + run.beat) % t.tip.length]!;
  const maxStars = SHIP_STAGE_COUNT * 3;
  const storm = flying && shipStorm(stage, run.beat);
  const asleep = flying && shipCrewAsleep(stage, run.beat);
  const due = stage.incidents.filter((i) => i.due <= run.beat).length;
  const consoleWho = (s: System) => (run.captain === s ? t.here.captain : run.crew === s ? t.here.crew : t.here.empty);
  const chaos = shipChaosEvents(stage, run.loadout, mode.kind === 'daily');
  const activeChaos = chaos.find((e) => e.at <= run.beat && e.due > run.beat && !(run.chaosCleared ?? []).includes(e.type));
  const pack = run.loadout ? t.packs[run.loadout.packId] : null;


  // The first tap or key inside the game counts it as played (for the Achievements page), as the prototype shell's
  // beacon did on main before this page stopped using it.
  const playedRef = useRef(false);
  const markPlayed = () => {
    if (playedRef.current) return;
    playedRef.current = true;
    recordAchievementEvent(SLUG, 'played');
  };
  return (
    <div className="mx-auto w-full max-w-md px-2 text-ship-cream sm:px-0" onKeyDown={onRootKey} onPointerDownCapture={markPlayed} onKeyDownCapture={markPlayed}>
      <div className="rounded-3xl border border-ship-brass/30 bg-ship-void p-2 shadow-lg sm:p-3">
        {/* HUD: stage, mode, restart, sound. */}
        <div className="flex items-center gap-1">
          {mode.kind === 'stage' ? (
            <>
              <button type="button" className={iconButtonClass()} aria-label={t.prev} disabled={mode.n <= 1} onClick={() => begin({ kind: 'stage', n: mode.n - 1 })}>
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <div className="min-w-0 flex-1 text-center">
                <p className="truncate text-sm font-black text-ship-lamp">{t.stage(mode.n)} · {t.chapterName[stage.chapter]}</p>
                <p className="truncate text-xs text-ship-cream/80">
                  {'★'.repeat(save.stars[mode.n - 1] ?? 0)}{'☆'.repeat(3 - (save.stars[mode.n - 1] ?? 0))} · {t.totalStars(totalShipStars(save), maxStars)}
                </p>
              </div>
              <button type="button" className={iconButtonClass()} aria-label={t.nextStage} disabled={mode.n >= unlocked} onClick={() => begin({ kind: 'stage', n: mode.n + 1 })}>
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <div className="min-w-0 flex-1 px-1">
              <p className="truncate text-sm font-black text-ship-lamp">{t.daily}</p>
              <p className="truncate text-xs text-ship-cream/80">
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

        {/* The voyage clock and what this stretch of space brings. One fixed-height line. */}
        <div className="mt-1 flex h-5 items-center justify-between gap-2 px-1 text-xs">
          <span className="font-bold tabular-nums text-ship-cream/90">{t.beatsLeft(stage.beats - run.beat)}</span>
          <span className="truncate font-bold text-ship-flare">{[storm ? t.storm : '', asleep ? t.nightShift : ''].filter(Boolean).join(' · ')}</span>
        </div>

        <div className="mt-1">
          <OneRoomSpaceshipCanvas
            stage={stage}
            run={run}
            labels={t.systems}
            words={t.words}
            paused={paused}
            focus={keyboard ? focus : null}
            pressed={pressed}
            reducedMotion={reducedMotion}
            hidden={hidden}
            event={event}
            resetKey={resetKey}
          >
            <div ref={gridRef} role="grid" aria-label={t.gridLabel} className="absolute inset-x-0 bottom-0 top-3/10 z-10 flex flex-col">
              {SHIP_CONSOLE_ORDER.map((row, r) => (
                <div key={r} role="row" aria-label={t.row(r + 1)} className="flex min-h-0 flex-1">
                  {row.map((system) => {
                    const alarm = alarms.find((a) => a.system === system);
                    return (
                      <button
                        key={system}
                        type="button"
                        role="gridcell"
                        data-system={system}
                        tabIndex={focus === system ? 0 : -1}
                        aria-label={`${SYSTEMS.indexOf(system) + 1}. ${t.consoleState(t.systems[system], hidden.includes(system) ? t.hiddenReading : gaugeValue(run, system, stage.target), consoleWho(system), alarm ? alarm.due - run.beat : null)}`}
                        onFocus={(e) => { setFocus(system); if (e.currentTarget.matches(':focus-visible')) setKeyboard(true); }}
                        onClick={() => tapConsole(system)}
                        onKeyDown={(e) => onGridKey(e, system)}
                        onPointerDown={() => { setPressed(system); setKeyboard(false); }}
                        onPointerUp={() => setPressed(null)}
                        onPointerLeave={() => setPressed(null)}
                        onPointerCancel={() => setPressed(null)}
                        className="min-h-11 min-w-11 flex-1 cursor-pointer rounded-xl bg-transparent transition-colors focus-visible:outline-none active:bg-ship-lamp/10"
                      />
                    );
                  })}
                </div>
              ))}
            </div>

            {/* Title on the board: what this voyage is and one button to start. Server-rendered, so it holds the
                frame from the first paint. */}
            {activeChaos && (
              <div className="pointer-events-none absolute inset-x-2 top-2 z-20 rounded-xl border-2 border-ship-alarm bg-ship-void/95 px-3 py-2 text-center" role="status" aria-live="polite">
                <p className="text-xs font-black text-ship-flare">{t.chaos[activeChaos.type].name}</p>
                <p className="text-xs font-bold text-ship-cream">{t.chaosBanner(t.chaos[activeChaos.type].name, activeChaos.due - run.beat)}</p>
                <p className="text-xs leading-4 text-ship-cream/85">{t.chaos[activeChaos.type].blurb}</p>
              </div>
            )}
            {run.phase === 'ready' && (
              <div className="absolute inset-x-3 bottom-3 z-20 rounded-2xl border border-ship-brass/60 bg-ship-void/90 px-3 py-3 text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-ship-brass">{stageLabel} · {t.chapterName[stage.chapter]}</p>
                <p className="text-lg font-black text-ship-cream">{t.title}</p>
                <p className="mt-1 text-sm font-bold text-ship-lamp">{t.goal(stage.target, stage.beats)}</p>
                <p className="mt-1 text-xs text-ship-cream/85">{touch ? t.howTouch : t.howMouse}. {t.chapterHint[stage.chapter]}</p>
                <button type="button" className="mt-2 min-h-11 min-w-32 rounded-xl bg-ship-lamp px-6 text-base font-black text-ship-void shadow transition-transform active:scale-95 active:bg-ship-brass" onClick={launch}>
                  {t.launch}
                </button>
              </div>
            )}

            {/* A restored or paused flight waits here; the clock does not run underneath. */}
            {flying && paused && (
              <div className="absolute inset-x-3 bottom-3 z-20 rounded-2xl border border-ship-brass/60 bg-ship-void/90 px-3 py-3 text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-ship-brass">{stageLabel}</p>
                <p className="text-lg font-black text-ship-cream">{restored ? t.restoredTitle : t.paused}</p>
                <p className="mt-1 text-sm font-bold text-ship-lamp">{t.beatsLeft(stage.beats - run.beat)} · {t.route} {hidden.includes('thrust') ? '—' : `${Math.floor(run.distance)}/${stage.target}`}</p>
                <button type="button" className="mt-2 min-h-11 min-w-32 rounded-xl bg-ship-lamp px-6 text-base font-black text-ship-void shadow transition-transform active:scale-95 active:bg-ship-brass" onClick={resume}>
                  {t.resume}
                </button>
              </div>
            )}

            {/* Clear and fail look different: warm lamp-lit brass with stars, or a dark cabin with an alarm-red edge. */}
            {ended && showResult && result && (
              <div
                className={
                  won
                    ? 'absolute inset-x-2 bottom-2 z-30 rounded-2xl border-2 border-ship-brass bg-ship-cream p-3 text-center text-ship-void shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4'
                    : 'absolute inset-x-2 bottom-2 z-30 rounded-2xl border-2 border-ship-alarm bg-ship-void/95 p-3 text-center text-ship-cream shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95'
                }
                role="dialog"
                aria-label={won ? t.clearTitle : t.failTitle}
              >
                <p className={won ? 'text-xl font-black text-ship-void' : 'text-xl font-black text-ship-flare'}>{won ? t.clearTitle : t.failTitle}</p>
                {won ? (
                  <p className="text-2xl font-black tracking-widest text-ship-enamel" aria-label={t.stars(result.stars)}>
                    {'★'.repeat(result.stars)}
                    <span className="text-ship-enamel/40">{'☆'.repeat(3 - result.stars)}</span>
                  </p>
                ) : (
                  <p className="mt-1 text-sm font-bold text-ship-flare">{t.cause[run.cause ?? 'time']}</p>
                )}
                <dl className="mt-2 grid grid-cols-3 gap-1 text-xs">
                  <div>
                    <dt className={won ? 'text-ship-void/75' : 'text-ship-cream/75'}>{won ? t.beatsUsed : t.route}</dt>
                    <dd className="text-base font-black">{won ? `${run.beat}/${stage.beats}` : `${Math.floor(run.distance)}/${stage.target}`}</dd>
                  </div>
                  <div>
                    <dt className={won ? 'text-ship-void/75' : 'text-ship-cream/75'}>{t.alarmsFixed}</dt>
                    <dd className="text-base font-black">{run.fixed}/{due}</dd>
                  </div>
                  <div>
                    <dt className={won ? 'text-ship-void/75' : 'text-ship-cream/75'}>{won ? t.score : t.best}</dt>
                    <dd className="text-base font-black">{won ? result.score : result.best}</dd>
                  </div>
                </dl>
                {pack && <p className={`mt-1 text-xs font-bold ${won ? 'text-ship-void/80' : 'text-ship-cream/80'}`}>{pack.name} · {t.packCounts(4, 3, 1)}</p>}
                {(run.chaosCleared?.length ?? 0) + (run.chaosMissed?.length ?? 0) > 0 && (
                  <p className={`mt-1 text-xs font-bold ${won ? 'text-ship-void/80' : 'text-ship-cream/80'}`}>
                    {t.chaosCounts(run.chaosCleared?.length ?? 0, run.chaosMissed?.length ?? 0)}
                  </p>
                )}
                {won && <p className="mt-1 text-xs font-bold text-ship-enamel">{result.newBest ? t.newBest : `${t.best} ${result.best}`}</p>}
                {!won && <p className="mt-1 text-xs text-ship-cream/85">{tip}</p>}
                {won && mode.kind === 'stage' && mode.n === SHIP_STAGE_COUNT && <p className="mt-1 text-xs font-bold text-ship-void">{t.allClear}</p>}
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  {won && mode.kind === 'stage' && mode.n < SHIP_STAGE_COUNT ? (
                    <button type="button" className="min-h-11 rounded-xl bg-ship-void px-4 text-sm font-black text-ship-lamp transition-transform active:scale-95 active:bg-ship-hull" onClick={() => begin({ kind: 'stage', n: mode.n + 1 })}>
                      {t.next}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={won ? 'min-h-11 rounded-xl border border-ship-void/40 px-4 text-sm font-bold text-ship-void transition-transform active:scale-95 active:bg-ship-void/10' : 'min-h-11 rounded-xl bg-ship-alarm px-4 text-sm font-black text-ship-void transition-transform active:scale-95 active:bg-ship-flare'}
                    onClick={() => { emit('retry_click'); begin(mode); }}
                  >
                    {t.retry}
                  </button>
                  <button
                    type="button"
                    className={won ? 'min-h-11 rounded-xl border border-ship-enamel px-4 text-sm font-bold text-ship-void transition-transform active:scale-95 active:bg-ship-void/10' : 'min-h-11 rounded-xl border border-ship-brass/60 px-4 text-sm font-bold text-ship-cream transition-transform active:scale-95 active:bg-ship-enamel'}
                    onClick={share}
                  >
                    {mode.kind === 'daily' ? challengeLinkLabel(locale, copied) : shareTextLabel(locale, copied)}
                  </button>
                </div>
              </div>
            )}
          </OneRoomSpaceshipCanvas>
        </div>

        {/* Pack choice while the ship is still in the dock. */}
        {run.phase === 'ready' && mode.kind === 'stage' && (
          <div className="mt-2 rounded-2xl border border-ship-brass/30 bg-ship-hull/60 p-2">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-xs font-black text-ship-lamp">{t.loadoutTitle}</p>
              <p className="text-xs text-ship-cream/70">{t.packCounts(4, 3, 1)}</p>
            </div>
            <p className="mt-1 text-xs leading-4 text-ship-cream/80">{t.loadoutHint}</p>
            <div className="mt-1 grid grid-cols-3 gap-1">
              {PACK_IDS.map((id) => {
                const selected = loadout?.packId === id;
                return (
                  <button key={id} type="button" aria-pressed={selected} onClick={() => selectPack(id)}
                    className={`min-h-11 rounded-xl border p-1.5 text-left transition-colors ${selected ? 'border-ship-lamp bg-ship-lamp/15' : 'border-ship-brass/30 bg-ship-void/40 active:bg-ship-enamel'}`}>
                    <span className="block text-xs font-black text-ship-cream">{t.packs[id].name}</span>
                    <span className="mt-0.5 block text-xs font-bold text-ship-brass">{t.packCounts(4, 3, 1)}</span>
                    <span className="mt-0.5 block text-xs leading-3 text-ship-cream/75">{t.packs[id].blurb}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {run.phase === 'ready' && mode.kind === 'daily' && (
          <p className="mt-2 text-xs text-ship-cream/80">{t.chaosNone}</p>
        )}

        {/* Pause, the crew (a partner moves it with these or Q/W/E/R; the computer crew is shown lit), Duo. */}
        <div className="mt-2 flex h-11 items-center gap-1">
          <button type="button" className={iconButtonClass(paused)} aria-label={paused ? t.resume : t.pause} title={`${paused ? t.resume : t.pause} (P)`} disabled={!flying} onClick={togglePause}>
            {paused ? <Play className="size-5" aria-hidden="true" /> : <Pause className="size-5" aria-hidden="true" />}
          </button>
          <div className="grid flex-1 grid-cols-4 gap-1" aria-label={run.crewMode === 'partner' ? t.crewIs(run.crew ? t.systems[run.crew] : null) : t.computerCrew} role="group">
            {SYSTEMS.map((system, i) => {
              const here = run.crew === system;
              return (
                <button
                  key={system}
                  type="button"
                  aria-pressed={here}
                  aria-label={`${CREW_KEYS[i]!.toUpperCase()} · ${t.crewTo(t.systems[system])}`}
                  aria-disabled={run.crewMode !== 'partner' || !flying}
                  onClick={() => tapCrew(system)}
                  className={
                    here
                      ? 'flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl border border-ship-coolant bg-ship-coolant/25 text-xs font-black text-ship-cream transition-transform active:scale-95 active:bg-ship-coolant/40'
                      : 'flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl border border-ship-brass/30 bg-ship-hull text-xs font-bold text-ship-cream/80 transition-transform active:scale-95 active:bg-ship-enamel'
                  }
                >
                  <span aria-hidden="true" className={here ? 'inline-block size-2 rounded-full bg-ship-coolant' : 'inline-block size-2 rounded-full border border-ship-brass/60'} />
                  {CREW_KEYS[i]!.toUpperCase()}
                </button>
              );
            })}
          </div>
          <button type="button" aria-pressed={run.crewMode === 'partner'} className={`${iconButtonClass(run.crewMode === 'partner')} px-2 text-xs font-black`} title={t.computerCrew} onClick={toggleDuo}>
            {t.duo}
          </button>
        </div>

        {/* Duo only: split view hides the other player's gauges until the flight ends; the two say them out loud. */}
        {run.crewMode === 'partner' && (
          <div className="mt-1 flex h-11 items-center gap-1">
            <button type="button" aria-pressed={split} className={`${iconButtonClass(split)} flex-1 px-2 text-xs font-black`} disabled={run.phase === 'flying'} onClick={() => setSplit(!split)}>
              {t.splitView}
            </button>
            {split && (['captain', 'crew'] as const).map((role) => (
              <button key={role} type="button" aria-pressed={viewRole === role} className={`${iconButtonClass(viewRole === role)} flex-1 px-2 text-xs font-black`} onClick={() => setViewRole(role)}>
                {role === 'captain' ? t.captainView : t.crewView}
              </button>
            ))}
          </div>
        )}

        <p className="mt-2 h-10 overflow-hidden px-1 text-xs font-bold leading-5 text-ship-lamp" aria-live="polite">{status}</p>

        <details className="mt-1 px-1 text-xs text-ship-cream/85">
          <summary className="min-h-11 cursor-pointer py-3 font-bold text-ship-cream">{t.guide}</summary>
          <ul className="grid list-disc gap-1 pb-2 pl-4">
            {t.guideLines.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </details>
      </div>
    </div>
  );
}
