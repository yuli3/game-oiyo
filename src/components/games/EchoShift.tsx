import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Hourglass, Layers, Radio, RotateCcw, Volume2, VolumeX, Waves } from 'lucide-react';
import type { Locale } from '../../lib/i18n';
import {
  ECHO_STAGE_COUNT,
  TILE_GLASS,
  TILE_WALL,
  advanceEcho,
  echoDailyStage,
  echoDistance,
  echoMoveToward,
  echoSees,
  echoStage,
  echoStars,
  echoXY,
  replayEcho,
  startEchoRun,
  type EchoFloor,
  type EchoMove,
  type EchoRun,
} from '../../lib/games/echo-shift';
import {
  echoUnlockedStage,
  emptyEchoSave,
  loadEchoSave,
  recordEchoDaily,
  recordEchoStage,
  storeEchoSave,
  totalEchoStars,
  type EchoSave,
} from '../../lib/games/echo-shift-save';
import { createEchoShiftSfx, type EchoShiftSfx } from '../../lib/games/echo-shift-sfx';
import { createHaptics, readHapticsEnabled, type Haptics, type HapticKind } from '../../lib/games/haptics';
import { usePrefersReducedMotion } from '../../lib/games/reduced-motion';
import { getTodayDateStr, recordDailyPuzzleClear } from '../../lib/games/daily-calendar';
import { challengeLinkLabel, shareTextLabel } from '../../lib/games/share-labels';
import { useClipboardShare } from '../../lib/games/use-clipboard-share';
import { savePrototypeResult } from '../../lib/games/prototype-result-bridge';
import { recordAchievementEvent } from '../../lib/games/records';
import EchoShiftCanvas, { type EchoBoardEvent, type EchoBoardEventKind } from './EchoShiftCanvas';

/* ────────────────────────────────────────────────────────────────────────────
 * Echo Shift (2026-12-14, rebuilt from the static prototype to the indie bar).
 *
 * You are blind in the dark; every sonar ping that shows you the floor also
 * tells the hunters where you are. Take the relic, reach the exit, inside the
 * turn limit. Rules: lib/games/echo-shift.ts (pure, seeded; 15 floors in three
 * chapters + a daily floor). Save: echo-shift-save.ts under oiyo:echo-shift:v1
 * (stars, fewest turns, the run in progress as replayable moves, dailies,
 * mute). Sound: echo-shift-sfx.ts.
 *
 * Board: EchoShiftCanvas draws the vault and pans to follow you on phones
 * (tiles never under 44 px on touch). Tap a tile to step one tile toward it.
 * Keyboard: a visually hidden role="grid" holds the floor as you know it;
 * arrows/WASD step, Q soft pulse, E loud pulse, Space waits, M mutes. Every
 * move is read out through the aria-live status line under the board.
 * ──────────────────────────────────────────────────────────────────────────── */

const SLUG = 'echo-shift';

type Mode = { kind: 'stage'; n: number } | { kind: 'daily'; day: string };

interface Copy {
  title: string;
  hook: string;
  stage: (n: number) => string;
  chapter: (n: number) => string;
  chapterNames: readonly [string, string, string];
  daily: string;
  stages: string;
  dailyOf: (day: string) => string;
  goal: string;
  howTouch: string;
  howKeys: string;
  soft: string;
  loud: string;
  wait: string;
  turns: string;
  relic: string;
  relicHave: string;
  relicMissing: string;
  echo: string;
  echoNone: string;
  dirs: readonly [string, string, string, string, string, string, string, string];
  stepped: string;
  bump: string;
  softSent: (dist: number, dir: string) => string;
  loudSent: (dist: number, dir: string) => string;
  glass: string;
  heard: (n: number) => string;
  unheard: string;
  relicTaken: string;
  near: string;
  restored: string;
  gridLabel: string;
  row: (n: number) => string;
  cell: { you: string; wall: string; floor: string; glass: string; dark: string; relic: string; exit: string; hunter: string };
  clearTitle: string;
  caughtTitle: string;
  expiredTitle: string;
  turnsUsed: string;
  pulses: string;
  heardCount: string;
  best: string;
  newBest: string;
  next: string;
  retry: string;
  allClear: string;
  stars: (n: number) => string;
  totalStars: (n: number, max: number) => string;
  starRules: (par: number) => readonly [string, string, string];
  tip: readonly string[];
  restart: string;
  prev: string;
  nextStage: string;
  mute: string;
  unmute: string;
  shareLine: (label: string, stars: number, turns: number, heard: number) => string;
}

const COPY: Record<Locale, Copy> = {
  ko: {
    title: '에코 시프트',
    hook: '음파는 바닥을 보여 주지만, 추적자에게 내 위치도 알려요.',
    stage: (n) => `${n}층`,
    chapter: (n) => `${n}장`,
    chapterNames: ['추적자 하나', '순찰', '유리 바닥'],
    daily: '오늘의 층',
    stages: '층 목록',
    dailyOf: (d) => `오늘의 층 · ${d}`,
    goal: '유물을 챙긴 뒤 출구로 나가세요',
    howTouch: '칸을 탭하면 그쪽으로 한 칸 움직여요',
    howKeys: '방향키·WASD 이동 · Q 약한 음파 · E 강한 음파 · 스페이스 기다리기',
    soft: '약한 음파',
    loud: '강한 음파',
    wait: '기다리기',
    turns: '남은 턴',
    relic: '유물',
    relicHave: '챙겼어요',
    relicMissing: '아직',
    echo: '반향',
    echoNone: '음파를 보내면 가장 가까운 추적자의 방향을 알려 줘요',
    dirs: ['오른쪽', '오른쪽 아래', '아래', '왼쪽 아래', '왼쪽', '왼쪽 위', '위', '오른쪽 위'],
    stepped: '한 칸 움직였어요.',
    bump: '벽이에요. 턴만 지났어요.',
    softSent: (d, dir) => `약한 음파: 가장 가까운 추적자는 ${dir}, ${d}칸 거리예요.`,
    loudSent: (d, dir) => `강한 음파: 층 전체가 보여요. 가장 가까운 추적자는 ${dir}, ${d}칸 거리예요.`,
    glass: '유리가 깨지는 소리가 났어요.',
    heard: (n) => (n === 1 ? '추적자가 소리를 들었어요! 소리 난 곳으로 와요.' : `추적자 ${n}명이 소리를 들었어요! 소리 난 곳으로 와요.`),
    unheard: '아무도 듣지 못했어요.',
    relicTaken: '유물을 챙겼어요. 이제 출구로 가세요.',
    near: '바로 옆에 추적자가 있어요!',
    restored: '하던 판을 이어서 해요.',
    gridLabel: '에코 시프트 바닥',
    row: (n) => `${n}번째 줄`,
    cell: { you: '나', wall: '벽', floor: '바닥', glass: '유리 바닥', dark: '보이지 않음', relic: '유물', exit: '출구', hunter: '추적자' },
    clearTitle: '탈출했어요!',
    caughtTitle: '추적자에게 잡혔어요',
    expiredTitle: '시간이 다 됐어요',
    turnsUsed: '턴',
    pulses: '음파',
    heardCount: '들킨 횟수',
    best: '최소 턴',
    newBest: '새 최소 턴 기록!',
    next: '다음 층',
    retry: '다시 하기',
    allClear: '15층을 모두 빠져나왔어요!',
    stars: (n) => `별 ${n}개`,
    totalStars: (n, max) => `별 ${n}/${max}`,
    starRules: (par) => ['탈출', `${par}턴 이내`, '한 번도 안 들킴'],
    tip: ['약한 음파는 세 칸 안의 추적자에게만 들려요. 멀리 있을 때 쓰세요.', '추적자는 눈이 멀었어요. 소리를 내지 않으면 순찰만 돌아요.', '유리 바닥은 밟으면 네 칸 안에 들려요. 돌아가는 길이 더 안전할 때가 많아요.', '희미하게 남은 잔상은 몇 턴 전의 바닥이에요. 추적자는 그사이 움직였어요.'],
    restart: '처음부터',
    prev: '이전 층',
    nextStage: '다음 층',
    mute: '소리 끄기',
    unmute: '소리 켜기',
    shareLine: (label, s, t, h) => `에코 시프트 · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${t}턴 · ${h === 0 ? '한 번도 안 들킴' : `${h}번 들킴`}`,
  },
  en: {
    title: 'Echo Shift',
    hook: 'Every ping shows you the floor, and tells the hunters where you are.',
    stage: (n) => `Floor ${n}`,
    chapter: (n) => `Chapter ${n}`,
    chapterNames: ['One hunter', 'Patrols', 'Glass floor'],
    daily: "Today's floor",
    stages: 'Floors',
    dailyOf: (d) => `Today's floor · ${d}`,
    goal: 'Take the relic, then reach the exit',
    howTouch: 'Tap a tile to step one tile toward it',
    howKeys: 'Arrows/WASD step · Q soft pulse · E loud pulse · Space wait',
    soft: 'Soft pulse',
    loud: 'Loud pulse',
    wait: 'Wait',
    turns: 'Turns left',
    relic: 'Relic',
    relicHave: 'taken',
    relicMissing: 'not yet',
    echo: 'Echo',
    echoNone: 'Send a pulse to hear where the nearest hunter is',
    dirs: ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right'],
    stepped: 'One step.',
    bump: 'A wall. The turn passes.',
    softSent: (d, dir) => `Soft pulse: the nearest hunter is ${dir}, ${d} tile${d === 1 ? '' : 's'} away.`,
    loudSent: (d, dir) => `Loud pulse: the whole floor shows. The nearest hunter is ${dir}, ${d} tile${d === 1 ? '' : 's'} away.`,
    glass: 'Glass cracked under your foot.',
    heard: (n) => (n === 1 ? 'A hunter heard you! It is coming to the sound.' : `${n} hunters heard you! They are coming to the sound.`),
    unheard: 'Nobody heard it.',
    relicTaken: 'You have the relic. Now reach the exit.',
    near: 'A hunter is right beside you!',
    restored: 'Picked up where you left off.',
    gridLabel: 'Echo Shift floor',
    row: (n) => `Row ${n}`,
    cell: { you: 'you', wall: 'wall', floor: 'floor', glass: 'glass floor', dark: 'dark', relic: 'relic', exit: 'exit', hunter: 'hunter' },
    clearTitle: 'Escaped!',
    caughtTitle: 'Caught by a hunter',
    expiredTitle: 'Out of time',
    turnsUsed: 'Turns',
    pulses: 'Pulses',
    heardCount: 'Heard',
    best: 'Fewest turns',
    newBest: 'New fewest turns!',
    next: 'Next floor',
    retry: 'Try again',
    allClear: 'All 15 floors escaped!',
    stars: (n) => `${n} star${n === 1 ? '' : 's'}`,
    totalStars: (n, max) => `Stars ${n}/${max}`,
    starRules: (par) => ['Escape', `Within ${par} turns`, 'Never heard'],
    tip: ['A soft pulse only reaches hunters within three tiles. Use it when they are far.', 'Hunters are blind. While you stay quiet they only walk their patrol.', 'Glass is heard within four tiles. The long way round is often safer.', 'Faint afterimages show the floor as it was a few turns ago. The hunters have moved since.'],
    restart: 'Restart',
    prev: 'Previous floor',
    nextStage: 'Next floor',
    mute: 'Mute',
    unmute: 'Unmute',
    shareLine: (label, s, t, h) => `Echo Shift · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${t} turns · ${h === 0 ? 'never heard' : `heard ${h} time${h === 1 ? '' : 's'}`}`,
  },
  ja: {
    title: 'エコーシフト',
    hook: '音波は床を見せてくれるが、追跡者に居場所も教えてしまう。',
    stage: (n) => `${n}階`,
    chapter: (n) => `第${n}章`,
    chapterNames: ['追跡者ひとり', '巡回', 'ガラスの床'],
    daily: '今日の階',
    stages: '階の一覧',
    dailyOf: (d) => `今日の階 · ${d}`,
    goal: '秘宝を取ってから出口へ',
    howTouch: 'マスをタップすると、その方向へ1マス進みます',
    howKeys: '矢印・WASDで移動 · Q 弱い音波 · E 強い音波 · スペースで待機',
    soft: '弱い音波',
    loud: '強い音波',
    wait: '待機',
    turns: '残りターン',
    relic: '秘宝',
    relicHave: '取得済み',
    relicMissing: 'まだ',
    echo: '反響',
    echoNone: '音波を出すと、いちばん近い追跡者の方向がわかります',
    dirs: ['右', '右下', '下', '左下', '左', '左上', '上', '右上'],
    stepped: '1マス進みました。',
    bump: '壁です。ターンだけ過ぎました。',
    softSent: (d, dir) => `弱い音波：いちばん近い追跡者は${dir}、${d}マス先です。`,
    loudSent: (d, dir) => `強い音波：階全体が見えます。いちばん近い追跡者は${dir}、${d}マス先です。`,
    glass: '足元でガラスが割れました。',
    heard: (n) => (n === 1 ? '追跡者に聞かれました！音の場所へ向かってきます。' : `追跡者${n}人に聞かれました！音の場所へ向かってきます。`),
    unheard: '誰にも聞かれませんでした。',
    relicTaken: '秘宝を手に入れました。出口へ向かいましょう。',
    near: 'すぐ隣に追跡者がいます！',
    restored: '途中から再開しました。',
    gridLabel: 'エコーシフトの床',
    row: (n) => `${n}行目`,
    cell: { you: '自分', wall: '壁', floor: '床', glass: 'ガラスの床', dark: '見えない', relic: '秘宝', exit: '出口', hunter: '追跡者' },
    clearTitle: '脱出成功！',
    caughtTitle: '追跡者に捕まりました',
    expiredTitle: '時間切れです',
    turnsUsed: 'ターン',
    pulses: '音波',
    heardCount: '聞かれた回数',
    best: '最少ターン',
    newBest: '最少ターン更新！',
    next: '次の階',
    retry: 'もう一度',
    allClear: '全15階から脱出しました！',
    stars: (n) => `星${n}つ`,
    totalStars: (n, max) => `星 ${n}/${max}`,
    starRules: (par) => ['脱出', `${par}ターン以内`, '一度も聞かれない'],
    tip: ['弱い音波は3マス以内の追跡者にしか届きません。遠いときに使いましょう。', '追跡者は目が見えません。静かにしていれば巡回するだけです。', 'ガラスの床は4マス以内に聞こえます。遠回りのほうが安全なことも多いです。', '薄い残像は数ターン前の床です。追跡者はその間に動いています。'],
    restart: '最初から',
    prev: '前の階',
    nextStage: '次の階',
    mute: '消音',
    unmute: '消音解除',
    shareLine: (label, s, t, h) => `エコーシフト · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${t}ターン · ${h === 0 ? '一度も聞かれず' : `${h}回聞かれた`}`,
  },
  zh: {
    title: '回声移位',
    hook: '每一次声波都让你看见地面，也让追踪者知道你在哪里。',
    stage: (n) => `第${n}层`,
    chapter: (n) => `第${n}章`,
    chapterNames: ['一名追踪者', '巡逻', '玻璃地面'],
    daily: '今日之层',
    stages: '楼层列表',
    dailyOf: (d) => `今日之层 · ${d}`,
    goal: '先拿到遗物，再走到出口',
    howTouch: '点按一格，向那个方向走一步',
    howKeys: '方向键/WASD 移动 · Q 弱声波 · E 强声波 · 空格 等待',
    soft: '弱声波',
    loud: '强声波',
    wait: '等待',
    turns: '剩余回合',
    relic: '遗物',
    relicHave: '已拿到',
    relicMissing: '未拿到',
    echo: '回声',
    echoNone: '发出声波，就能听出最近的追踪者在哪个方向',
    dirs: ['右', '右下', '下', '左下', '左', '左上', '上', '右上'],
    stepped: '走了一步。',
    bump: '是墙。这一回合过去了。',
    softSent: (d, dir) => `弱声波：最近的追踪者在${dir}方，距离${d}格。`,
    loudSent: (d, dir) => `强声波：整层都显现了。最近的追踪者在${dir}方，距离${d}格。`,
    glass: '脚下的玻璃裂开了。',
    heard: (n) => (n === 1 ? '追踪者听到了！它正朝声音的位置走来。' : `${n}名追踪者听到了！它们正朝声音的位置走来。`),
    unheard: '没有人听到。',
    relicTaken: '拿到遗物了，快去出口。',
    near: '追踪者就在你身边！',
    restored: '已恢复上次的进度。',
    gridLabel: '回声移位地面',
    row: (n) => `第${n}行`,
    cell: { you: '你', wall: '墙', floor: '地面', glass: '玻璃地面', dark: '看不见', relic: '遗物', exit: '出口', hunter: '追踪者' },
    clearTitle: '成功逃脱！',
    caughtTitle: '被追踪者抓住了',
    expiredTitle: '时间到了',
    turnsUsed: '回合',
    pulses: '声波',
    heardCount: '被听到',
    best: '最少回合',
    newBest: '最少回合新纪录！',
    next: '下一层',
    retry: '再试一次',
    allClear: '15层全部逃脱！',
    stars: (n) => `${n}颗星`,
    totalStars: (n, max) => `星 ${n}/${max}`,
    starRules: (par) => ['逃脱', `${par}回合内`, '从未被听到'],
    tip: ['弱声波只会被三格内的追踪者听到，离得远时再用。', '追踪者是盲的。你保持安静，它们就只会巡逻。', '踩玻璃会被四格内听到，绕远路往往更安全。', '淡淡的残影是几回合前的地面，追踪者已经移动了。'],
    restart: '重新开始',
    prev: '上一层',
    nextStage: '下一层',
    mute: '静音',
    unmute: '开启声音',
    shareLine: (label, s, t, h) => `回声移位 · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${t}回合 · ${h === 0 ? '从未被听到' : `被听到${h}次`}`,
  },
  fr: {
    title: 'Décalage d’écho',
    hook: 'Chaque impulsion vous montre le sol et dit aux chasseurs où vous êtes.',
    stage: (n) => `Étage ${n}`,
    chapter: (n) => `Chapitre ${n}`,
    chapterNames: ['Un chasseur', 'Rondes', 'Sol de verre'],
    daily: 'Étage du jour',
    stages: 'Étages',
    dailyOf: (d) => `Étage du jour · ${d}`,
    goal: 'Prenez la relique, puis gagnez la sortie',
    howTouch: 'Touchez une case pour avancer d’une case vers elle',
    howKeys: 'Flèches/WASD pour bouger · Q impulsion faible · E impulsion forte · Espace attendre',
    soft: 'Impulsion faible',
    loud: 'Impulsion forte',
    wait: 'Attendre',
    turns: 'Tours restants',
    relic: 'Relique',
    relicHave: 'prise',
    relicMissing: 'pas encore',
    echo: 'Écho',
    echoNone: 'Une impulsion vous dit où est le chasseur le plus proche',
    dirs: ['à droite', 'en bas à droite', 'en bas', 'en bas à gauche', 'à gauche', 'en haut à gauche', 'en haut', 'en haut à droite'],
    stepped: 'Un pas.',
    bump: 'Un mur. Le tour passe.',
    softSent: (d, dir) => `Impulsion faible : le chasseur le plus proche est ${dir}, à ${d} case${d > 1 ? 's' : ''}.`,
    loudSent: (d, dir) => `Impulsion forte : tout l’étage apparaît. Le chasseur le plus proche est ${dir}, à ${d} case${d > 1 ? 's' : ''}.`,
    glass: 'Le verre a craqué sous votre pied.',
    heard: (n) => (n === 1 ? 'Un chasseur vous a entendu ! Il vient vers le bruit.' : `${n} chasseurs vous ont entendu ! Ils viennent vers le bruit.`),
    unheard: 'Personne n’a entendu.',
    relicTaken: 'Vous avez la relique. Gagnez la sortie.',
    near: 'Un chasseur est juste à côté de vous !',
    restored: 'Partie reprise là où vous l’aviez laissée.',
    gridLabel: 'Sol de Décalage d’écho',
    row: (n) => `Rangée ${n}`,
    cell: { you: 'vous', wall: 'mur', floor: 'sol', glass: 'sol de verre', dark: 'dans le noir', relic: 'relique', exit: 'sortie', hunter: 'chasseur' },
    clearTitle: 'Évadé !',
    caughtTitle: 'Attrapé par un chasseur',
    expiredTitle: 'Temps écoulé',
    turnsUsed: 'Tours',
    pulses: 'Impulsions',
    heardCount: 'Entendu',
    best: 'Moins de tours',
    newBest: 'Nouveau record de tours !',
    next: 'Étage suivant',
    retry: 'Réessayer',
    allClear: 'Évadé des 15 étages !',
    stars: (n) => `${n} étoile${n > 1 ? 's' : ''}`,
    totalStars: (n, max) => `Étoiles ${n}/${max}`,
    starRules: (par) => ['S’évader', `En ${par} tours au plus`, 'Jamais entendu'],
    tip: ['Une impulsion faible n’atteint que les chasseurs à trois cases. Utilisez-la quand ils sont loin.', 'Les chasseurs sont aveugles. Tant que vous restez silencieux, ils font leur ronde.', 'Le verre s’entend à quatre cases. Le détour est souvent plus sûr.', 'Les images rémanentes montrent le sol d’il y a quelques tours. Les chasseurs ont bougé depuis.'],
    restart: 'Recommencer',
    prev: 'Étage précédent',
    nextStage: 'Étage suivant',
    mute: 'Couper le son',
    unmute: 'Activer le son',
    shareLine: (label, s, t, h) => `Décalage d’écho · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${t} tours · ${h === 0 ? 'jamais entendu' : `entendu ${h} fois`}`,
  },
  es: {
    title: 'Cambio de eco',
    hook: 'Cada pulso te muestra el suelo y les dice a los cazadores dónde estás.',
    stage: (n) => `Piso ${n}`,
    chapter: (n) => `Capítulo ${n}`,
    chapterNames: ['Un cazador', 'Rondas', 'Suelo de cristal'],
    daily: 'Piso del día',
    stages: 'Pisos',
    dailyOf: (d) => `Piso del día · ${d}`,
    goal: 'Toma la reliquia y llega a la salida',
    howTouch: 'Toca una casilla para avanzar una casilla hacia ella',
    howKeys: 'Flechas/WASD mover · Q pulso suave · E pulso fuerte · Espacio esperar',
    soft: 'Pulso suave',
    loud: 'Pulso fuerte',
    wait: 'Esperar',
    turns: 'Turnos',
    relic: 'Reliquia',
    relicHave: 'tomada',
    relicMissing: 'todavía no',
    echo: 'Eco',
    echoNone: 'Envía un pulso para oír dónde está el cazador más cercano',
    dirs: ['a la derecha', 'abajo a la derecha', 'abajo', 'abajo a la izquierda', 'a la izquierda', 'arriba a la izquierda', 'arriba', 'arriba a la derecha'],
    stepped: 'Un paso.',
    bump: 'Una pared. El turno pasa.',
    softSent: (d, dir) => `Pulso suave: el cazador más cercano está ${dir}, a ${d} casilla${d === 1 ? '' : 's'}.`,
    loudSent: (d, dir) => `Pulso fuerte: se ve todo el piso. El cazador más cercano está ${dir}, a ${d} casilla${d === 1 ? '' : 's'}.`,
    glass: 'El cristal crujió bajo tu pie.',
    heard: (n) => (n === 1 ? '¡Un cazador te oyó! Viene hacia el sonido.' : `¡${n} cazadores te oyeron! Vienen hacia el sonido.`),
    unheard: 'Nadie lo oyó.',
    relicTaken: 'Tienes la reliquia. Ahora llega a la salida.',
    near: '¡Hay un cazador justo a tu lado!',
    restored: 'Seguimos donde lo dejaste.',
    gridLabel: 'Suelo de Cambio de eco',
    row: (n) => `Fila ${n}`,
    cell: { you: 'tú', wall: 'pared', floor: 'suelo', glass: 'suelo de cristal', dark: 'a oscuras', relic: 'reliquia', exit: 'salida', hunter: 'cazador' },
    clearTitle: '¡Escapaste!',
    caughtTitle: 'Te atrapó un cazador',
    expiredTitle: 'Se acabó el tiempo',
    turnsUsed: 'Turnos',
    pulses: 'Pulsos',
    heardCount: 'Oído',
    best: 'Menos turnos',
    newBest: '¡Nuevo récord de turnos!',
    next: 'Siguiente piso',
    retry: 'Reintentar',
    allClear: '¡Escapaste de los 15 pisos!',
    stars: (n) => `${n} estrella${n === 1 ? '' : 's'}`,
    totalStars: (n, max) => `Estrellas ${n}/${max}`,
    starRules: (par) => ['Escapar', `En ${par} turnos o menos`, 'Sin ser oído'],
    tip: ['Un pulso suave solo llega a cazadores a tres casillas. Úsalo cuando estén lejos.', 'Los cazadores son ciegos. Si guardas silencio, solo hacen su ronda.', 'El cristal se oye a cuatro casillas. El rodeo suele ser más seguro.', 'Las imágenes tenues muestran el suelo de hace unos turnos. Los cazadores ya se movieron.'],
    restart: 'Empezar de nuevo',
    prev: 'Piso anterior',
    nextStage: 'Piso siguiente',
    mute: 'Silenciar',
    unmute: 'Activar sonido',
    shareLine: (label, s, t, h) => `Cambio de eco · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${t} turnos · ${h === 0 ? 'sin ser oído' : `oído ${h} ${h === 1 ? 'vez' : 'veces'}`}`,
  },
};

const ARROWS = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'] as const;
const KEY_MOVES: Record<string, EchoMove> = {
  ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r', w: 'u', s: 'd', a: 'l', d: 'r', W: 'u', S: 'd', A: 'l', D: 'r',
  q: 's', Q: 's', e: 'L', E: 'L', ' ': 'w',
};

function floorFor(mode: Mode): EchoFloor {
  return mode.kind === 'stage' ? echoStage(mode.n) : echoDailyStage(mode.day) ?? echoStage(1);
}

/** Compass sector (0 = right, clockwise in screen terms) of a vector. */
function sector(dx: number, dy: number): number {
  return ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
}

function iconButtonClass(active = false): string {
  return active
    ? 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-sonar-phosphor bg-sonar-phosphor/15 text-sonar-phosphor transition-transform active:scale-90 active:bg-sonar-phosphor/30 disabled:opacity-40'
    : 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-sonar-wet/50 text-sonar-mist transition-transform hover:bg-sonar-slate active:scale-90 active:bg-sonar-slate disabled:opacity-40';
}

export default function EchoShift({ locale = 'en' }: { locale?: Locale }) {
  const t = COPY[locale] ?? COPY.en;
  const reducedMotion = usePrefersReducedMotion();
  const [save, setSave] = useState<EchoSave>(emptyEchoSave);
  const [mode, setMode] = useState<Mode>({ kind: 'stage', n: 1 });
  const floor = useMemo(() => floorFor(mode), [mode]);
  const [run, setRun] = useState<EchoRun>(() => startEchoRun(echoStage(1)));
  const [event, setEvent] = useState<EchoBoardEvent | null>(null);
  const [status, setStatus] = useState('');
  const [showResult, setShowResult] = useState(false);
  const [result, setResult] = useState<{ stars: number; best: number; newBest: boolean } | null>(null);
  const [touch, setTouch] = useState(true);
  const [focus, setFocus] = useState(false);
  const [pressed, setPressed] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState('');
  const { copied, shareText } = useClipboardShare();
  const sfxRef = useRef<EchoShiftSfx | null>(null);
  const hapticsRef = useRef<Haptics | null>(null);
  const serial = useRef(0);
  const timers = useRef<number[]>([]);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;

  // Load the save, a daily link (?seed=YYYY-MM-DD), a floor link (?stage=N, up to the unlocked floor) or the run in
  // progress, after hydration.
  useEffect(() => {
    const loaded = loadEchoSave();
    setToday(getTodayDateStr());
    setTouch(typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches);
    hapticsRef.current = createHaptics({ enabled: readHapticsEnabled() });
    const params = new URLSearchParams(window.location.search);
    const linked = params.get('seed');
    const askedStage = Number(params.get('stage'));
    const unlocked = echoUnlockedStage(loaded);
    let nextMode: Mode = { kind: 'stage', n: unlocked };
    let nextRun: EchoRun | null = null;
    const resume = (m: Mode) => {
      if (!loaded.run || loaded.run.moves.length === 0) return null;
      const same = loaded.run.mode === 'stage' ? m.kind === 'stage' && m.n === loaded.run.stage : m.kind === 'daily' && m.day === loaded.run.day;
      if (!same) return null;
      const replayed = replayEcho(floorFor(m), loaded.run.moves);
      return replayed && replayed.phase === 'playing' ? replayed : null;
    };
    if (linked && echoDailyStage(linked)) nextMode = { kind: 'daily', day: linked };
    else if (Number.isInteger(askedStage) && askedStage >= 1) nextMode = { kind: 'stage', n: Math.min(askedStage, unlocked) };
    else if (loaded.run) nextMode = loaded.run.mode === 'stage' ? { kind: 'stage', n: Math.min(loaded.run.stage, unlocked) } : { kind: 'daily', day: loaded.run.day };
    nextRun = resume(nextMode);
    setSave(loaded);
    setMode(nextMode);
    setRun(nextRun ?? startEchoRun(floorFor(nextMode)));
    if (nextRun) setStatus(COPY[locale]?.restored ?? COPY.en.restored);
    setReady(true);
  }, [locale]);

  // One write for stars, dailies, mute and the run in progress, so a refresh picks the run up.
  useEffect(() => {
    if (!ready) return;
    const keep = run.phase === 'playing' && run.moves.length > 0;
    const nextRun: EchoSave['run'] = keep ? (mode.kind === 'stage' ? { mode: 'stage', stage: mode.n, moves: run.moves } : { mode: 'daily', day: mode.day, moves: run.moves }) : null;
    storeEchoSave({ ...save, run: nextRun });
  }, [save, run, mode, ready]);

  useEffect(() => () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    sfxRef.current?.close();
  }, []);

  const sfx = useCallback((): EchoShiftSfx => {
    if (!sfxRef.current) {
      sfxRef.current = createEchoShiftSfx();
      sfxRef.current.setMuted(saveRef.current.muted);
    }
    return sfxRef.current;
  }, []);

  const started = run.turn > 0;
  useEffect(() => {
    sfxRef.current?.setAmbience(started && run.phase === 'playing');
  }, [started, run.phase]);

  // Keyboard play: the focus follows you on the hidden grid.
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || !grid.contains(document.activeElement)) return;
    grid.querySelector<HTMLElement>('[data-you="true"]')?.focus();
  }, [run.player, floor.key]);

  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const buzz = (kind: HapticKind) => hapticsRef.current?.fire(kind);
  const fire = (kind: EchoBoardEventKind, from: EchoRun, heard = false) => {
    serial.current += 1;
    setEvent({ kind, serial: serial.current, fromPlayer: from.player, fromHunters: from.hunters.map((h) => h.pos), heard });
  };

  const finish = (next: EchoRun) => {
    const escaped = next.phase === 'escaped';
    const stars = echoStars(floor, next);
    const previous = mode.kind === 'stage' ? save.best[mode.n - 1] ?? 0 : save.daily[mode.day]?.turns ?? 0;
    if (escaped) {
      const updated = mode.kind === 'stage' ? recordEchoStage(save, mode.n, stars, next.turn) : recordEchoDaily(save, mode.day, stars, next.turn);
      setSave({ ...updated, run: null });
      if (mode.kind === 'daily') recordDailyPuzzleClear(SLUG, mode.day);
    }
    setResult({ stars, best: escaped ? (previous > 0 ? Math.min(previous, next.turn) : next.turn) : previous, newBest: escaped && (previous === 0 || next.turn < previous) });
    savePrototypeResult(escaped ? { slug: SLUG, outcome: 'w', score: Math.max(1, floor.limit - next.turn) } : { slug: SLUG, outcome: 'l' });
    later(reducedMotion ? 150 : 750, () => setShowResult(true));
  };

  const dirOf = (e: { dx: number; dy: number }) => t.dirs[sector(e.dx, e.dy)]!;

  const act = (move: EchoMove) => {
    if (run.phase !== 'playing') {
      sfx().deny();
      fire('deny', run);
      return;
    }
    const next = advanceEcho(floor, run, move);
    if (next === run) return;
    const s = sfx();
    const lines: string[] = [];
    let kind: EchoBoardEventKind = 'step';
    if (next.last.noise === 'soft' || next.last.noise === 'loud') {
      kind = next.last.noise;
      if (kind === 'soft') s.soft(); else s.loud();
      if (next.echo && next.phase === 'playing') {
        const e = next.echo;
        const near = Math.max(0, 1 - e.dist / 12);
        later(reducedMotion ? 0 : 120 + e.dist * 30, () => s.echo(near, Math.max(-1, Math.min(1, e.dx / 6))));
        lines.push(kind === 'soft' ? t.softSent(e.dist, dirOf(e)) : t.loudSent(e.dist, dirOf(e)));
      }
      buzz('tap');
    } else if (next.last.bumped) {
      kind = 'bump';
      s.bump();
      buzz('tap');
      lines.push(t.bump);
    } else if (next.last.noise === 'glass') {
      kind = 'glass';
      s.glass();
      buzz('place');
      lines.push(t.glass);
    } else {
      if (move !== 'w') { s.step(); buzz('place'); }
      lines.push(move === 'w' ? t.wait : t.stepped);
    }
    if (next.last.alerted > 0) {
      if (kind === 'step') kind = 'heard';
      later(reducedMotion ? 0 : 160, () => { s.heard(); buzz('combo'); });
      lines.push(t.heard(next.last.alerted));
    } else if (next.last.noise) lines.push(t.unheard);
    if (next.last.tookRelic) {
      kind = 'relic';
      later(reducedMotion ? 0 : 90, () => { s.relic(); buzz('success'); });
      lines.push(t.relicTaken);
    }
    if (next.phase === 'playing' && next.hunters.some((h) => echoDistance(floor, h.pos, next.player) === 1)) {
      later(reducedMotion ? 0 : 200, () => s.near());
      lines.push(t.near);
    }
    if (next.phase === 'caught') { kind = 'caught'; later(reducedMotion ? 0 : 60, () => { s.fail(); buzz('fail'); }); lines.push(t.caughtTitle); }
    if (next.phase === 'expired') { kind = 'expired'; later(reducedMotion ? 0 : 60, () => { s.fail(); buzz('fail'); }); lines.push(t.expiredTitle); }
    if (next.phase === 'escaped') { kind = 'escaped'; later(reducedMotion ? 0 : 60, () => { s.clear(); buzz('win'); }); lines.push(t.clearTitle); }
    fire(kind, run, next.last.alerted > 0);
    // The line under the board stays two lines tall at most: at the end it says only how the run ended.
    setStatus(next.phase === 'playing' ? lines.join(' ') : lines[lines.length - 1]!);
    setRun(next);
    if (next.phase !== 'playing') finish(next);
  };

  const tapCell = (cell: number) => {
    const move = echoMoveToward(floor, run.player, cell);
    act(move ?? 'w');
  };

  const begin = (nextMode: Mode) => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    const f = floorFor(nextMode);
    setMode(nextMode);
    setRun(startEchoRun(f));
    setShowResult(false);
    setResult(null);
    setEvent(null);
    setStatus('');
    sfx().start();
  };

  const toggleMute = () => {
    const muted = !save.muted;
    setSave({ ...save, muted });
    sfx().setMuted(muted);
  };

  // Moves from anywhere in the game (not while typing elsewhere); M mutes.
  const onRootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const onButton = e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement || e.target instanceof HTMLElement && e.target.tagName === 'SUMMARY';
    if (e.key === 'm' || e.key === 'M') { toggleMute(); return; }
    const move = KEY_MOVES[e.key];
    if (!move) return;
    if (onButton && (e.key === ' ' || e.key === 'Enter')) return;
    e.preventDefault();
    act(move);
  };

  const unlocked = echoUnlockedStage(save);
  const stageLabel = mode.kind === 'stage' ? t.stage(mode.n) : t.dailyOf(mode.day);
  const ended = run.phase !== 'playing';
  const escaped = run.phase === 'escaped';
  const maxStars = ECHO_STAGE_COUNT * 3;
  const tip = t.tip[(floor.key.length + run.turn) % t.tip.length]!;
  const savedStars = mode.kind === 'stage' ? save.stars[mode.n - 1] ?? 0 : save.daily[mode.day]?.stars ?? 0;
  const turnsLeft = Math.max(0, floor.limit - run.turn);

  const share = () => {
    if (!result) return;
    const url = `${window.location.origin}${window.location.pathname}${mode.kind === 'daily' ? `?seed=${mode.day}` : ''}`;
    void shareText(`${t.shareLine(stageLabel, result.stars, run.turn, run.heard)}\n${url}`);
  };

  const cellLabel = (c: number): string => {
    const { x, y } = echoXY(floor, c);
    const name = `${String.fromCharCode(65 + x)}${y + 1}`;
    const parts: string[] = [];
    if (c === run.player) parts.push(t.cell.you);
    const seen = echoSees(floor, run, c) || ended;
    if (run.hunters.some((h) => h.pos === c) && seen) parts.push(t.cell.hunter);
    if (c === floor.relic && !run.carrying && seen) parts.push(t.cell.relic);
    if (c === floor.exit) parts.push(t.cell.exit);
    parts.push(!seen ? t.cell.dark : floor.tiles[c] === TILE_WALL ? t.cell.wall : floor.tiles[c] === TILE_GLASS ? t.cell.glass : t.cell.floor);
    return `${name}: ${parts.join(', ')}`;
  };

  const rows = Array.from({ length: floor.h }, (_, y) => y);
  const cols = Array.from({ length: floor.w }, (_, x) => x);


  // The first tap or key inside the game counts it as played (for the Achievements page), as the prototype shell's
  // beacon did on main before this page stopped using it.
  const playedRef = useRef(false);
  const markPlayed = () => {
    if (playedRef.current) return;
    playedRef.current = true;
    recordAchievementEvent(SLUG, 'played');
  };
  return (
    <div className="mx-auto w-full max-w-md px-2 text-sonar-mist sm:px-0" onKeyDown={onRootKey} onPointerDownCapture={markPlayed} onKeyDownCapture={markPlayed}>
      <div className="rounded-3xl border border-sonar-wet/40 bg-sonar-basalt p-2 shadow-lg sm:p-3">
        {/* HUD: floor, mode, restart, sound. */}
        <div className="flex items-center gap-1">
          {mode.kind === 'stage' ? (
            <>
              <button type="button" className={iconButtonClass()} aria-label={t.prev} title={t.prev} disabled={mode.n <= 1} onClick={() => begin({ kind: 'stage', n: mode.n - 1 })}>
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <div className="min-w-0 flex-1 text-center">
                <p className="truncate text-sm font-black text-sonar-phosphor">{t.stage(mode.n)} · {t.chapterNames[floor.chapter]}</p>
                <p className="truncate text-xs text-sonar-mist/80">
                  {'★'.repeat(savedStars)}{'☆'.repeat(3 - savedStars)} · {t.totalStars(totalEchoStars(save), maxStars)}
                </p>
              </div>
              <button type="button" className={iconButtonClass()} aria-label={t.nextStage} title={t.nextStage} disabled={mode.n >= unlocked} onClick={() => begin({ kind: 'stage', n: mode.n + 1 })}>
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <div className="min-w-0 flex-1 px-1">
              <p className="truncate text-sm font-black text-sonar-phosphor">{t.daily}</p>
              <p className="truncate text-xs text-sonar-mist/80">{mode.day} · {'★'.repeat(savedStars)}{'☆'.repeat(3 - savedStars)}</p>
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

        {/* Run numbers: turns left, the relic, the last echo. */}
        <div className="mt-1 flex items-center justify-between gap-2 px-1 text-xs font-bold">
          <span className={turnsLeft <= 8 && !ended ? 'text-sonar-alarm' : 'text-sonar-mist'}>
            {t.turns} <span className="tabular-nums">{turnsLeft}</span>
          </span>
          <span className={run.carrying ? 'text-sonar-amber' : 'text-sonar-mist/80'}>
            <span aria-hidden="true">{run.carrying ? '◆' : '◇'}</span> {t.relic} {run.carrying ? t.relicHave : t.relicMissing}
          </span>
          <span className="text-sonar-mist/80">
            {t.echo}{' '}
            {run.echo ? (
              <span className="text-sonar-phosphor tabular-nums">
                <span aria-hidden="true">{ARROWS[sector(run.echo.dx, run.echo.dy)]}</span> {run.echo.dist}
              </span>
            ) : (
              '—'
            )}
          </span>
        </div>

        <div className="mt-1">
          <EchoShiftCanvas
            floor={floor}
            run={run}
            minCell={touch ? 44 : 28}
            focus={focus}
            pressedCell={pressed}
            reducedMotion={reducedMotion}
            event={event}
            onCellTap={tapCell}
            onPress={setPressed}
          >
            {/* Title on the board until the first move; taps go through to the floor. */}
            {ready && !started && run.phase === 'playing' && (
              <div className={`pointer-events-none absolute inset-x-3 z-20 rounded-2xl ${echoXY(floor, run.player).y >= floor.h / 2 ? 'top-3' : 'bottom-3'} border border-sonar-phosphor/40 bg-sonar-abyss/85 px-3 py-2 text-center`}>
                <p className="text-xs font-bold uppercase tracking-widest text-sonar-phosphor">{stageLabel} · {t.chapterNames[floor.chapter]}</p>
                <p className="text-lg font-black text-sonar-mist">{t.title}</p>
                <p className="text-xs text-sonar-mist/90">{t.hook}</p>
                <p className="mt-1 text-sm font-bold text-sonar-amber">{t.goal}</p>
                <p className="mt-1 text-xs text-sonar-mist/80">{touch ? t.howTouch : t.howKeys}</p>
              </div>
            )}

            {/* Clear and fail look different: a phosphor-lit slab with amber stars, or dark basalt with an alarm edge. */}
            {ended && showResult && result && (
              <div
                className={
                  escaped
                    ? 'absolute inset-x-2 bottom-2 z-30 rounded-2xl border-2 border-sonar-amber bg-sonar-mist p-3 text-center text-sonar-abyss shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4'
                    : 'absolute inset-x-2 bottom-2 z-30 rounded-2xl border-2 border-sonar-alarm bg-sonar-abyss/95 p-3 text-center text-sonar-mist shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95'
                }
                role="dialog"
                aria-label={escaped ? t.clearTitle : run.phase === 'caught' ? t.caughtTitle : t.expiredTitle}
              >
                <p className={escaped ? 'text-xl font-black text-sonar-abyss' : 'text-xl font-black text-sonar-alarm'}>
                  {escaped ? t.clearTitle : run.phase === 'caught' ? t.caughtTitle : t.expiredTitle}
                </p>
                {escaped ? (
                  <>
                    <p className="text-2xl font-black tracking-widest text-sonar-abyss" aria-label={t.stars(result.stars)}>
                      {'★'.repeat(result.stars)}
                      <span className="text-sonar-wet">{'☆'.repeat(3 - result.stars)}</span>
                    </p>
                    <p className="text-xs text-sonar-abyss/80">
                      {t.starRules(floor.par).map((rule, i) => (
                        <span key={rule}>
                          {i > 0 ? ' · ' : ''}
                          {(i === 0 || (i === 1 && run.turn <= floor.par) || (i === 2 && run.heard === 0)) ? '★' : '☆'} {rule}
                        </span>
                      ))}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-xs text-sonar-mist/85">{tip}</p>
                )}
                <dl className="mt-2 grid grid-cols-3 gap-1 text-xs">
                  <div>
                    <dt className={escaped ? 'text-sonar-abyss/75' : 'text-sonar-mist/75'}>{t.turnsUsed}</dt>
                    <dd className="text-base font-black tabular-nums">{run.turn}/{floor.limit}</dd>
                  </div>
                  <div>
                    <dt className={escaped ? 'text-sonar-abyss/75' : 'text-sonar-mist/75'}>{t.pulses}</dt>
                    <dd className="text-base font-black tabular-nums">{run.pulses}</dd>
                  </div>
                  <div>
                    <dt className={escaped ? 'text-sonar-abyss/75' : 'text-sonar-mist/75'}>{t.heardCount}</dt>
                    <dd className="text-base font-black tabular-nums">{run.heard}</dd>
                  </div>
                </dl>
                {escaped && <p className="mt-1 text-xs font-bold text-sonar-abyss">{result.newBest ? t.newBest : `${t.best} ${result.best}`}</p>}
                {escaped && mode.kind === 'stage' && mode.n === ECHO_STAGE_COUNT && <p className="mt-1 text-xs font-bold text-sonar-abyss">{t.allClear}</p>}
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  {escaped && mode.kind === 'stage' && mode.n < ECHO_STAGE_COUNT ? (
                    <button type="button" className="min-h-11 rounded-xl bg-sonar-abyss px-4 text-sm font-black text-sonar-phosphor transition-transform active:scale-95 active:bg-sonar-slate" onClick={() => begin({ kind: 'stage', n: mode.n + 1 })}>
                      {t.next}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={escaped ? 'min-h-11 rounded-xl border border-sonar-abyss/50 px-4 text-sm font-bold text-sonar-abyss transition-transform active:scale-95 active:bg-sonar-abyss/10' : 'min-h-11 rounded-xl bg-sonar-alarm px-4 text-sm font-black text-sonar-abyss transition-transform active:scale-95 active:brightness-90'}
                    onClick={() => begin(mode)}
                  >
                    {t.retry}
                  </button>
                  <button
                    type="button"
                    className={escaped ? 'min-h-11 rounded-xl border border-sonar-abyss/50 px-4 text-sm font-bold text-sonar-abyss transition-transform active:scale-95 active:bg-sonar-abyss/10' : 'min-h-11 rounded-xl border border-sonar-wet px-4 text-sm font-bold text-sonar-mist transition-transform active:scale-95 active:bg-sonar-slate'}
                    onClick={share}
                  >
                    {mode.kind === 'daily' ? challengeLinkLabel(locale, copied) : shareTextLabel(locale, copied)}
                  </button>
                </div>
              </div>
            )}
          </EchoShiftCanvas>
        </div>

        {/* Pulses and waiting; steps are taps on the board (or arrow keys). */}
        <div className="mt-2 grid grid-cols-3 gap-2">
          <button type="button" className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-sonar-phosphor/60 bg-sonar-phosphor/10 px-1 text-sm font-bold text-sonar-phosphor transition-transform active:scale-95 active:bg-sonar-phosphor/30 disabled:opacity-40" disabled={ended} onClick={() => act('s')}>
            <Radio className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.soft}</span>
          </button>
          <button type="button" className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-sonar-amber/70 bg-sonar-amber/10 px-1 text-sm font-bold text-sonar-amber transition-transform active:scale-95 active:bg-sonar-amber/30 disabled:opacity-40" disabled={ended} onClick={() => act('L')}>
            <Waves className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.loud}</span>
          </button>
          <button type="button" className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-sonar-wet/60 px-1 text-sm font-bold text-sonar-mist transition-transform active:scale-95 active:bg-sonar-slate disabled:opacity-40" disabled={ended} onClick={() => act('w')}>
            <Hourglass className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.wait}</span>
          </button>
        </div>

        <p className="mt-1 line-clamp-2 min-h-8 px-1 text-xs font-bold text-sonar-phosphor" aria-live="polite">{status || (run.echo ? '' : t.echoNone)}</p>

        {/* The floor as you know it, for keyboard and screen readers: arrows/WASD step, Q/E pulse, Space waits. */}
        <div
          ref={gridRef}
          role="grid"
          aria-label={`${t.gridLabel}. ${t.howKeys}`}
          className="sr-only"
          onFocus={() => setFocus(true)}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false); }}
        >
          {rows.map((y) => (
            <div key={y} role="row" aria-label={t.row(y + 1)}>
              {cols.map((x) => {
                const c = y * floor.w + x;
                const you = c === run.player;
                return (
                  <div key={x} role="gridcell" tabIndex={you ? 0 : -1} data-you={you ? 'true' : undefined} aria-selected={you} aria-label={cellLabel(c)} />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
