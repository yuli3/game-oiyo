import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Layers, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { Locale } from '../../lib/i18n';
import {
  RUMOR_STAGE_COUNT,
  applyRumorAction,
  canCheckRumor,
  rumorChoices,
  rumorDailyStage,
  rumorRunScore,
  rumorStage,
  rumorStars,
  replayRumorActions,
  startRumorRun,
  type RumorAction,
  type RumorFields,
  type RumorPersona,
  type RumorRun,
  type RumorStage,
} from '../../lib/games/rumor-network';
import {
  emptyRumorSave,
  loadRumorSave,
  recordRumorDaily,
  recordRumorStage,
  rumorUnlockedStage,
  storeRumorSave,
  totalRumorStars,
  type RumorSave,
} from '../../lib/games/rumor-network-save';
import { createRumorNetworkSfx, type RumorNetworkSfx } from '../../lib/games/rumor-network-sfx';
import { createHaptics, readHapticsEnabled, type Haptics, type HapticKind } from '../../lib/games/haptics';
import { usePrefersReducedMotion } from '../../lib/games/reduced-motion';
import { getTodayDateStr, recordDailyPuzzleClear } from '../../lib/games/daily-calendar';
import { challengeLinkLabel, shareTextLabel } from '../../lib/games/share-labels';
import { useClipboardShare } from '../../lib/games/use-clipboard-share';
import { savePrototypeResult } from '../../lib/games/prototype-result-bridge';
import { recordAchievementEvent } from '../../lib/games/records';
import RumorNetworkCanvas, { type RumorBoardEvent, type RumorBoardEventKind } from './RumorNetworkCanvas';

/* ────────────────────────────────────────────────────────────────────────────
 * Rumor Network (2026-12-08, rebuilt from the static prototype to the indie bar).
 *
 * A festival notice — 20 lanterns · at dusk · harbor square — goes from the
 * host to the town crier through a network of people, and each person has a
 * habit that may bend one fact. Pick the route, spend the few checks of the
 * original where they count, and get it there intact. Rules: lib/games/
 * rumor-network.ts (pure, seeded; 15 stages on a curve + a daily). Save:
 * rumor-network-save.ts under oiyo:rumor-network:v1 (stars, best, the run in
 * progress as replayable actions, dailies, mute). Sound: rumor-network-sfx.ts.
 *
 * Board: RumorNetworkCanvas draws the lanterns; over it sits a role="grid" of
 * transparent buttons, one row per row of people, laid out with flex so each
 * button covers its lantern (the canvas uses the same row/column geometry).
 * Keyboard: arrows move between people, Enter/Space passes the notice, keys
 * 1-3 check the original for quantity / time / place, M mutes. Every move is
 * read out through the aria-live status line under the board.
 * ──────────────────────────────────────────────────────────────────────────── */

const SLUG = 'rumor-network';

type Mode = { kind: 'stage'; n: number } | { kind: 'daily'; day: string };

interface Copy {
  title: string;
  stage: (n: number) => string;
  chapter: (n: number) => string;
  daily: string;
  stages: string;
  dailyOf: (day: string) => string;
  deliver: string;
  howTouch: string;
  howMouse: string;
  checksLine: (n: number) => string;
  checksLeft: string;
  boardHere: string;
  noBoardHere: string;
  boardShort: string;
  fields: readonly [string, string, string];
  values: readonly [readonly string[], readonly string[], readonly string[]];
  persona: Record<RumorPersona, readonly [string, string]>;
  board: string;
  checkHint: string;
  sent: (name: string, message: string) => string;
  bent: string;
  mended: string;
  checked: (field: string) => string;
  denyAway: string;
  denyHere: string;
  denyNoBoard: string;
  denyNothing: string;
  denyNoChecks: string;
  restored: string;
  gridLabel: string;
  row: (n: number) => string;
  stateCurrent: string;
  stateChoice: string;
  stateVisited: string;
  stateAway: string;
  stateLater: string;
  clearTitle: string;
  failTitle: string;
  arrivedAs: string;
  score: string;
  best: string;
  newBest: string;
  hops: string;
  checksUsed: string;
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
  shareLine: (label: string, stars: number, hops: number, checks: number) => string;
}

const COPY: Record<Locale, Copy> = {
  ko: {
    title: '소문 네트워크',
    stage: (n) => `${n}단계`,
    chapter: (n) => `${n}장`,
    daily: '오늘의 소문',
    stages: '단계',
    dailyOf: (d) => `오늘의 소문 · ${d}`,
    deliver: '이 소식을 그대로 전하세요',
    howTouch: '빛나는 등불을 탭해서 소식을 넘겨요',
    howMouse: '빛나는 등불을 클릭해서 소식을 넘겨요',
    checksLine: (n) => (n === 0 ? '원문 확인 없이 가야 해요' : `원문 확인은 ${n}번까지 할 수 있어요`),
    checksLeft: '원문 확인',
    boardHere: '게시판이 있어요: 바뀐 칸을 탭해 원문을 확인하세요',
    noBoardHere: '여기에는 게시판이 없어요',
    boardShort: '게시판 있음',
    fields: ['수량', '시간', '장소'],
    values: [['등불 20개', '등불 200개', '등불 2,000개'], ['해 질 무렵', '정오'], ['항구 광장', '장소 빠짐']],
    persona: {
      source: ['주최자', '원문을 써요'],
      target: ['마을 전령', '받은 그대로 알려요'],
      relay: ['서기', '그대로 전해요'],
      boaster: ['허풍쟁이', '수량을 10배로 부풀려요'],
      hurrier: ['급한 배달원', '장소를 빼먹어요'],
      dreamer: ['몽상가', '해 질 무렵과 정오를 바꿔요'],
      gossip: ['수다쟁이', '수량을 부풀리고 시간도 바꿔요'],
      editor: ['편집자', '수량을 원래대로 고쳐요'],
      guide: ['항구 안내원', '장소를 원래대로 고쳐요'],
    },
    board: '게시판: 여기서 원문을 확인할 수 있어요',
    checkHint: '원문 확인하기',
    sent: (name, m) => `${name}에게 전했어요: ${m}`,
    bent: '소식이 바뀌었어요.',
    mended: '바뀐 내용이 원래대로 돌아왔어요.',
    checked: (f) => `원문을 확인해 ${f}을(를) 고쳤어요.`,
    denyAway: '지금 소식이 있는 사람과 이어진 등불만 고를 수 있어요.',
    denyHere: '소식이 지금 여기에 있어요. 다음 사람을 고르세요.',
    denyNoBoard: '게시판이 있는 사람에게서만 원문을 확인할 수 있어요.',
    denyNothing: '이 칸은 원문과 같아요.',
    denyNoChecks: '원문 확인을 모두 썼어요.',
    restored: '하던 판을 이어서 해요.',
    gridLabel: '소문 네트워크 판',
    row: (n) => `${n}번째 줄`,
    stateCurrent: '지금 소식이 여기 있어요',
    stateChoice: '다음으로 고를 수 있어요',
    stateVisited: '지나온 사람',
    stateAway: '이제 닿을 수 없어요',
    stateLater: '아직 멀어요',
    clearTitle: '그대로 전해졌어요!',
    failTitle: '소문이 바뀌었어요',
    arrivedAs: '전령이 들은 내용',
    score: '점수',
    best: '최고',
    newBest: '새 최고 기록!',
    hops: '전달',
    checksUsed: '원문 확인',
    next: '다음 단계',
    retry: '다시 하기',
    allClear: '15단계를 모두 깼어요!',
    stars: (n) => `별 ${n}개`,
    totalStars: (n, max) => `별 ${n}/${max}`,
    tip: ['몽상가 두 명을 지나면 시간이 원래대로 돌아와요.', '원문 확인은 마지막 왜곡 뒤에 써야 아깝지 않아요.', '편집자와 항구 안내원은 바뀐 사실을 공짜로 고쳐 줘요.', '건너뛰는 밧줄을 타면 전달 횟수가 줄어 별을 더 받아요.'],
    restart: '처음부터',
    prev: '이전 단계',
    nextStage: '다음 단계',
    mute: '소리 끄기',
    unmute: '소리 켜기',
    legend: '이 판의 사람들',
    shareLine: (label, s, h, c) => `소문 네트워크 · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · 전달 ${h}번 · 원문 확인 ${c}번`,
  },
  en: {
    title: 'Rumor Network',
    stage: (n) => `Stage ${n}`,
    chapter: (n) => `Chapter ${n}`,
    daily: "Today's rumor",
    stages: 'Stages',
    dailyOf: (d) => `Today's rumor · ${d}`,
    deliver: 'Deliver this notice intact',
    howTouch: 'Tap a glowing lantern to pass the notice on',
    howMouse: 'Click a glowing lantern to pass the notice on',
    checksLine: (n) => (n === 0 ? 'No checks of the original this time' : `You may check the original ${n} time${n > 1 ? 's' : ''}`),
    checksLeft: 'Checks',
    boardHere: 'A notice board: tap a changed fact to check the original',
    noBoardHere: 'No notice board here',
    boardShort: 'Notice board here',
    fields: ['Quantity', 'Time', 'Place'],
    values: [['20 lanterns', '200 lanterns', '2,000 lanterns'], ['at dusk', 'at noon'], ['harbor square', 'place missing']],
    persona: {
      source: ['Host', 'writes the original'],
      target: ['Town crier', 'announces what arrives'],
      relay: ['Clerk', 'passes it on unchanged'],
      boaster: ['Boaster', 'inflates the count ×10'],
      hurrier: ['Hurrier', 'drops the place'],
      dreamer: ['Dreamer', 'swaps dusk and noon'],
      gossip: ['Gossip', 'inflates the count and swaps the time'],
      editor: ['Editor', 'restores the count'],
      guide: ['Harbor guide', 'restores the place'],
    },
    board: 'Notice board: the original can be checked here',
    checkHint: 'Check the original',
    sent: (name, m) => `Passed to ${name}: ${m}`,
    bent: 'The notice changed.',
    mended: 'A changed fact is back to the original.',
    checked: (f) => `Checked the original and fixed the ${f.toLowerCase()}.`,
    denyAway: 'Pick a lantern joined to the person who has the notice now.',
    denyHere: 'The notice is here now. Pick the next person.',
    denyNoBoard: 'The original can only be checked at a notice board.',
    denyNothing: 'This fact already matches the original.',
    denyNoChecks: 'No checks of the original left.',
    restored: 'Picked up where you left off.',
    gridLabel: 'Rumor Network board',
    row: (n) => `Row ${n}`,
    stateCurrent: 'the notice is here',
    stateChoice: 'can be picked next',
    stateVisited: 'already passed',
    stateAway: 'out of reach now',
    stateLater: 'further down',
    clearTitle: 'Delivered intact!',
    failTitle: 'The rumor changed',
    arrivedAs: 'What the crier heard',
    score: 'Score',
    best: 'Best',
    newBest: 'New best!',
    hops: 'Hops',
    checksUsed: 'Checks',
    next: 'Next stage',
    retry: 'Try again',
    allClear: 'All 15 stages cleared!',
    stars: (n) => `${n} star${n === 1 ? '' : 's'}`,
    totalStars: (n, max) => `Stars ${n}/${max}`,
    tip: ['Two Dreamers in a row put the time back.', 'Check the original after the last bend, or the check is wasted.', 'Editors and harbor guides fix a fact for free.', 'An express rope skips a row: fewer hops earn a star.'],
    restart: 'Restart',
    prev: 'Previous stage',
    nextStage: 'Next stage',
    mute: 'Mute',
    unmute: 'Unmute',
    legend: 'People in this network',
    shareLine: (label, s, h, c) => `Rumor Network · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${h} hops · ${c} checks`,
  },
  ja: {
    title: 'うわさネットワーク',
    stage: (n) => `ステージ${n}`,
    chapter: (n) => `第${n}章`,
    daily: '今日のうわさ',
    stages: 'ステージ',
    dailyOf: (d) => `今日のうわさ · ${d}`,
    deliver: 'この知らせをそのまま届けましょう',
    howTouch: '光る灯籠をタップして知らせを渡します',
    howMouse: '光る灯籠をクリックして知らせを渡します',
    checksLine: (n) => (n === 0 ? '今回は原文確認なしで届けます' : `原文確認は${n}回までです`),
    checksLeft: '原文確認',
    boardHere: '掲示板があります：変わった項目をタップして原文を確認',
    noBoardHere: 'ここには掲示板がありません',
    boardShort: '掲示板あり',
    fields: ['数量', '時間', '場所'],
    values: [['灯籠20個', '灯籠200個', '灯籠2,000個'], ['日暮れ', '正午'], ['港の広場', '場所なし']],
    persona: {
      source: ['主催者', '原文を書きます'],
      target: ['町の触れ役', '届いたまま告げます'],
      relay: ['書記', 'そのまま伝えます'],
      boaster: ['ほら吹き', '数量を10倍に盛ります'],
      hurrier: ['せっかち', '場所を抜かします'],
      dreamer: ['夢見る人', '日暮れと正午を取り違えます'],
      gossip: ['おしゃべり', '数量を盛り、時間も取り違えます'],
      editor: ['編集者', '数量を元に戻します'],
      guide: ['港の案内人', '場所を元に戻します'],
    },
    board: '掲示板：ここで原文を確認できます',
    checkHint: '原文を確認',
    sent: (name, m) => `${name}に渡しました：${m}`,
    bent: '知らせが変わりました。',
    mended: '変わった内容が元に戻りました。',
    checked: (f) => `原文を確認して${f}を直しました。`,
    denyAway: '今知らせを持つ人とつながった灯籠だけ選べます。',
    denyHere: '知らせは今ここにあります。次の人を選びましょう。',
    denyNoBoard: '原文は掲示板のある人のところでだけ確認できます。',
    denyNothing: 'この項目は原文と同じです。',
    denyNoChecks: '原文確認を使い切りました。',
    restored: '途中から再開しました。',
    gridLabel: 'うわさネットワークの盤面',
    row: (n) => `${n}列目`,
    stateCurrent: '知らせは今ここ',
    stateChoice: '次に選べます',
    stateVisited: '通過済み',
    stateAway: 'もう届きません',
    stateLater: 'まだ先です',
    clearTitle: 'そのまま届きました！',
    failTitle: 'うわさが変わりました',
    arrivedAs: '触れ役が聞いた内容',
    score: 'スコア',
    best: '最高',
    newBest: '最高記録！',
    hops: '伝達',
    checksUsed: '原文確認',
    next: '次のステージ',
    retry: 'もう一度',
    allClear: '全15ステージクリア！',
    stars: (n) => `星${n}つ`,
    totalStars: (n, max) => `星 ${n}/${max}`,
    tip: ['夢見る人を2人通ると時間が元に戻ります。', '原文確認は最後の歪みの後に使うと無駄になりません。', '編集者と港の案内人は変わった事実を無料で直します。', '飛び越しロープを使うと伝達回数が減り、星が増えます。'],
    restart: '最初から',
    prev: '前のステージ',
    nextStage: '次のステージ',
    mute: '消音',
    unmute: '消音解除',
    legend: 'この盤面の人々',
    shareLine: (label, s, h, c) => `うわさネットワーク · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · 伝達${h}回 · 原文確認${c}回`,
  },
  zh: {
    title: '传言网络',
    stage: (n) => `第${n}关`,
    chapter: (n) => `第${n}章`,
    daily: '今日传言',
    stages: '关卡',
    dailyOf: (d) => `今日传言 · ${d}`,
    deliver: '把这条消息原样送到',
    howTouch: '点按发光的灯笼，把消息传下去',
    howMouse: '点击发光的灯笼，把消息传下去',
    checksLine: (n) => (n === 0 ? '这次不能核对原文' : `最多可核对原文${n}次`),
    checksLeft: '核对原文',
    boardHere: '这里有告示板：点按变化的内容即可核对原文',
    noBoardHere: '这里没有告示板',
    boardShort: '有告示板',
    fields: ['数量', '时间', '地点'],
    values: [['20盏灯笼', '200盏灯笼', '2,000盏灯笼'], ['黄昏', '中午'], ['港口广场', '缺少地点']],
    persona: {
      source: ['主办方', '写下原文'],
      target: ['镇上报信人', '照收到的内容宣布'],
      relay: ['书记员', '原样传递'],
      boaster: ['吹牛者', '把数量夸大10倍'],
      hurrier: ['急性子', '漏掉地点'],
      dreamer: ['空想家', '把黄昏和中午弄反'],
      gossip: ['长舌者', '夸大数量并弄反时间'],
      editor: ['编辑', '把数量改回原样'],
      guide: ['港口向导', '把地点改回原样'],
    },
    board: '告示板：可以在这里核对原文',
    checkHint: '核对原文',
    sent: (name, m) => `已传给${name}：${m}`,
    bent: '消息变了。',
    mended: '变化的内容恢复原样了。',
    checked: (f) => `已核对原文并修正${f}。`,
    denyAway: '只能选择与当前持有消息者相连的灯笼。',
    denyHere: '消息现在在这里，请选择下一个人。',
    denyNoBoard: '只有在有告示板的人那里才能核对原文。',
    denyNothing: '这一项与原文相同。',
    denyNoChecks: '核对原文的次数已用完。',
    restored: '已恢复上次的进度。',
    gridLabel: '传言网络棋盘',
    row: (n) => `第${n}行`,
    stateCurrent: '消息在这里',
    stateChoice: '下一步可选',
    stateVisited: '已经过',
    stateAway: '已无法到达',
    stateLater: '还在后面',
    clearTitle: '原样送达！',
    failTitle: '传言变样了',
    arrivedAs: '报信人听到的内容',
    score: '得分',
    best: '最佳',
    newBest: '新纪录！',
    hops: '传递',
    checksUsed: '核对',
    next: '下一关',
    retry: '再试一次',
    allClear: '15关全部通过！',
    stars: (n) => `${n}颗星`,
    totalStars: (n, max) => `星 ${n}/${max}`,
    tip: ['连续经过两个空想家，时间会恢复原样。', '在最后一次失真之后再核对原文，才不浪费。', '编辑和港口向导会免费修正变化的内容。', '走跳过一行的快线可以减少传递次数，多拿一颗星。'],
    restart: '重新开始',
    prev: '上一关',
    nextStage: '下一关',
    mute: '静音',
    unmute: '开启声音',
    legend: '这张网络里的人',
    shareLine: (label, s, h, c) => `传言网络 · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · 传递${h}次 · 核对${c}次`,
  },
  fr: {
    title: 'Réseau de rumeurs',
    stage: (n) => `Niveau ${n}`,
    chapter: (n) => `Chapitre ${n}`,
    daily: 'Rumeur du jour',
    stages: 'Niveaux',
    dailyOf: (d) => `Rumeur du jour · ${d}`,
    deliver: 'Transmettez cette annonce intacte',
    howTouch: 'Touchez une lanterne allumée pour passer l’annonce',
    howMouse: 'Cliquez sur une lanterne allumée pour passer l’annonce',
    checksLine: (n) => (n === 0 ? 'Aucune vérification de l’original cette fois' : `Vous pouvez vérifier l’original ${n} fois`),
    checksLeft: 'Vérifications',
    boardHere: 'Un panneau d’affichage : touchez un fait changé pour vérifier l’original',
    noBoardHere: 'Pas de panneau d’affichage ici',
    boardShort: 'Panneau ici',
    fields: ['Quantité', 'Heure', 'Lieu'],
    values: [['20 lanternes', '200 lanternes', '2 000 lanternes'], ['au crépuscule', 'à midi'], ['place du port', 'lieu manquant']],
    persona: {
      source: ['Hôte', 'écrit l’original'],
      target: ['Crieur public', 'annonce ce qui arrive'],
      relay: ['Greffier', 'transmet sans changer'],
      boaster: ['Vantard', 'multiplie la quantité par 10'],
      hurrier: ['Pressé', 'oublie le lieu'],
      dreamer: ['Rêveur', 'confond crépuscule et midi'],
      gossip: ['Commère', 'gonfle la quantité et confond l’heure'],
      editor: ['Éditeur', 'rétablit la quantité'],
      guide: ['Guide du port', 'rétablit le lieu'],
    },
    board: 'Panneau d’affichage : l’original peut être vérifié ici',
    checkHint: 'Vérifier l’original',
    sent: (name, m) => `Transmis à ${name} : ${m}`,
    bent: 'L’annonce a changé.',
    mended: 'Un fait changé est revenu à l’original.',
    checked: (f) => `Original vérifié : ${f.toLowerCase()} corrigé(e).`,
    denyAway: 'Choisissez une lanterne reliée à la personne qui a l’annonce.',
    denyHere: 'L’annonce est ici. Choisissez la personne suivante.',
    denyNoBoard: 'L’original ne se vérifie qu’à un panneau d’affichage.',
    denyNothing: 'Ce fait correspond déjà à l’original.',
    denyNoChecks: 'Plus aucune vérification disponible.',
    restored: 'Partie reprise là où vous l’aviez laissée.',
    gridLabel: 'Plateau du réseau de rumeurs',
    row: (n) => `Rangée ${n}`,
    stateCurrent: 'l’annonce est ici',
    stateChoice: 'peut être choisi ensuite',
    stateVisited: 'déjà passé',
    stateAway: 'hors d’atteinte',
    stateLater: 'plus loin',
    clearTitle: 'Arrivée intacte !',
    failTitle: 'La rumeur a changé',
    arrivedAs: 'Ce que le crieur a entendu',
    score: 'Score',
    best: 'Record',
    newBest: 'Nouveau record !',
    hops: 'Relais',
    checksUsed: 'Vérifications',
    next: 'Niveau suivant',
    retry: 'Réessayer',
    allClear: 'Les 15 niveaux sont réussis !',
    stars: (n) => `${n} étoile${n > 1 ? 's' : ''}`,
    totalStars: (n, max) => `Étoiles ${n}/${max}`,
    tip: ['Deux Rêveurs de suite remettent l’heure en place.', 'Vérifiez l’original après la dernière déformation, sinon la vérification est perdue.', 'Éditeurs et guides du port corrigent un fait gratuitement.', 'Une corde express saute une rangée : moins de relais, une étoile de plus.'],
    restart: 'Recommencer',
    prev: 'Niveau précédent',
    nextStage: 'Niveau suivant',
    mute: 'Couper le son',
    unmute: 'Activer le son',
    legend: 'Les gens de ce réseau',
    shareLine: (label, s, h, c) => `Réseau de rumeurs · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${h} relais · ${c} vérifications`,
  },
  es: {
    title: 'Red de rumores',
    stage: (n) => `Nivel ${n}`,
    chapter: (n) => `Capítulo ${n}`,
    daily: 'Rumor del día',
    stages: 'Niveles',
    dailyOf: (d) => `Rumor del día · ${d}`,
    deliver: 'Entrega este aviso intacto',
    howTouch: 'Toca un farol encendido para pasar el aviso',
    howMouse: 'Haz clic en un farol encendido para pasar el aviso',
    checksLine: (n) => (n === 0 ? 'Esta vez no puedes consultar el original' : `Puedes consultar el original ${n} ${n === 1 ? 'vez' : 'veces'}`),
    checksLeft: 'Consultas',
    boardHere: 'Hay un tablón: toca un dato cambiado para consultar el original',
    noBoardHere: 'Aquí no hay tablón de anuncios',
    boardShort: 'Hay tablón',
    fields: ['Cantidad', 'Hora', 'Lugar'],
    values: [['20 faroles', '200 faroles', '2.000 faroles'], ['al anochecer', 'al mediodía'], ['plaza del puerto', 'falta el lugar']],
    persona: {
      source: ['Organizador', 'escribe el original'],
      target: ['Pregonero', 'anuncia lo que llega'],
      relay: ['Escribano', 'lo pasa sin cambios'],
      boaster: ['Fanfarrón', 'multiplica la cantidad por 10'],
      hurrier: ['Apresurado', 'omite el lugar'],
      dreamer: ['Soñador', 'confunde anochecer y mediodía'],
      gossip: ['Chismoso', 'infla la cantidad y cambia la hora'],
      editor: ['Editor', 'restaura la cantidad'],
      guide: ['Guía del puerto', 'restaura el lugar'],
    },
    board: 'Tablón de anuncios: aquí se puede consultar el original',
    checkHint: 'Consultar el original',
    sent: (name, m) => `Pasado a ${name}: ${m}`,
    bent: 'El aviso cambió.',
    mended: 'Un dato cambiado volvió al original.',
    checked: (f) => `Original consultado: ${f.toLowerCase()} corregido.`,
    denyAway: 'Elige un farol unido a quien tiene el aviso ahora.',
    denyHere: 'El aviso está aquí. Elige a la siguiente persona.',
    denyNoBoard: 'El original solo se consulta en un tablón de anuncios.',
    denyNothing: 'Este dato ya coincide con el original.',
    denyNoChecks: 'No te quedan consultas del original.',
    restored: 'Seguimos donde lo dejaste.',
    gridLabel: 'Tablero de la red de rumores',
    row: (n) => `Fila ${n}`,
    stateCurrent: 'el aviso está aquí',
    stateChoice: 'se puede elegir ahora',
    stateVisited: 'ya pasó por aquí',
    stateAway: 'fuera de alcance',
    stateLater: 'más adelante',
    clearTitle: '¡Llegó intacto!',
    failTitle: 'El rumor cambió',
    arrivedAs: 'Lo que oyó el pregonero',
    score: 'Puntos',
    best: 'Récord',
    newBest: '¡Nuevo récord!',
    hops: 'Envíos',
    checksUsed: 'Consultas',
    next: 'Siguiente nivel',
    retry: 'Reintentar',
    allClear: '¡Superaste los 15 niveles!',
    stars: (n) => `${n} estrella${n === 1 ? '' : 's'}`,
    totalStars: (n, max) => `Estrellas ${n}/${max}`,
    tip: ['Dos Soñadores seguidos devuelven la hora original.', 'Consulta el original después de la última deformación o la desperdiciarás.', 'Editores y guías del puerto corrigen un dato gratis.', 'Una cuerda exprés salta una fila: menos envíos, una estrella más.'],
    restart: 'Empezar de nuevo',
    prev: 'Nivel anterior',
    nextStage: 'Nivel siguiente',
    mute: 'Silenciar',
    unmute: 'Activar sonido',
    legend: 'La gente de esta red',
    shareLine: (label, s, h, c) => `Red de rumores · ${label} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${h} envíos · ${c} consultas`,
  },
};

function stageFor(mode: Mode): RumorStage {
  return mode.kind === 'stage' ? rumorStage(mode.n) : rumorDailyStage(mode.day) ?? rumorStage(1);
}

function bentCount(m: RumorFields): number {
  return m.filter((v) => v !== 0).length;
}

function iconButtonClass(active = false): string {
  return active
    ? 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-rumor-brass bg-rumor-brass/20 text-rumor-ember transition-transform active:scale-95 disabled:opacity-40'
    : 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-rumor-brass/40 text-rumor-paper transition-transform hover:bg-rumor-dusk active:scale-95 disabled:opacity-40';
}

export default function RumorNetwork({ locale = 'en' }: { locale?: Locale }) {
  const t = COPY[locale] ?? COPY.en;
  const reducedMotion = usePrefersReducedMotion();
  const [save, setSave] = useState<RumorSave>(emptyRumorSave);
  const [mode, setMode] = useState<Mode>({ kind: 'stage', n: 1 });
  const stage = useMemo(() => stageFor(mode), [mode]);
  const [run, setRun] = useState<RumorRun>(() => startRumorRun(rumorStage(1)));
  const [event, setEvent] = useState<RumorBoardEvent | null>(null);
  const [focusNode, setFocusNode] = useState<number | null>(null);
  const [pressedNode, setPressedNode] = useState<number | null>(null);
  // The focus ring is drawn only for keyboard play; a tap shows the press instead.
  const [keyboard, setKeyboard] = useState(false);
  const [status, setStatus] = useState('');
  const [showResult, setShowResult] = useState(false);
  const [result, setResult] = useState<{ stars: number; score: number; best: number; newBest: boolean } | null>(null);
  const [touch, setTouch] = useState(true);
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState('');
  const { copied, shareText } = useClipboardShare();
  const sfxRef = useRef<RumorNetworkSfx | null>(null);
  const hapticsRef = useRef<Haptics | null>(null);
  const serial = useRef(0);
  const timers = useRef<number[]>([]);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;

  // Load the save, a daily link (?day=YYYY-MM-DD) or the run in progress, after hydration.
  useEffect(() => {
    const loaded = loadRumorSave();
    const day = getTodayDateStr();
    setToday(day);
    setTouch(typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches);
    hapticsRef.current = createHaptics({ enabled: readHapticsEnabled() });
    const linked = new URLSearchParams(window.location.search).get('day');
    let nextMode: Mode = { kind: 'stage', n: rumorUnlockedStage(loaded) };
    let nextRun: RumorRun | null = null;
    if (linked && rumorDailyStage(linked)) {
      nextMode = { kind: 'daily', day: linked };
    } else if (loaded.run) {
      const savedMode: Mode = loaded.run.mode === 'stage' ? { kind: 'stage', n: Math.min(loaded.run.stage, rumorUnlockedStage(loaded)) } : { kind: 'daily', day: loaded.run.day };
      const replayed = replayRumorActions(stageFor(savedMode), loaded.run.actions);
      if (replayed && replayed.phase === 'playing' && replayed.actions.length > 0) {
        nextMode = savedMode;
        nextRun = replayed;
      }
    }
    if (nextMode.kind === 'daily' && loaded.run?.mode === 'daily' && loaded.run.day === nextMode.day && !nextRun) {
      const replayed = replayRumorActions(stageFor(nextMode), loaded.run.actions);
      if (replayed && replayed.phase === 'playing') nextRun = replayed;
    }
    setSave(loaded);
    setMode(nextMode);
    setRun(nextRun ?? startRumorRun(stageFor(nextMode)));
    if (nextRun) setStatus(COPY[locale]?.restored ?? COPY.en.restored);
    setReady(true);
  }, [locale]);

  // One write for stars, dailies, mute and the run in progress, so a refresh picks the run up.
  useEffect(() => {
    if (!ready) return;
    const keep = run.phase === 'playing' && run.actions.length > 0;
    const nextRun: RumorSave['run'] = keep ? (mode.kind === 'stage' ? { mode: 'stage', stage: mode.n, actions: [...run.actions] } : { mode: 'daily', day: mode.day, actions: [...run.actions] }) : null;
    storeRumorSave({ ...save, run: nextRun });
  }, [save, run, mode, ready]);

  useEffect(() => () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    sfxRef.current?.close();
  }, []);

  const sfx = useCallback((): RumorNetworkSfx => {
    if (!sfxRef.current) {
      sfxRef.current = createRumorNetworkSfx();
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

  const fire = (kind: RumorBoardEventKind, from: number, node: number) => {
    serial.current += 1;
    setEvent({ kind, from, node, serial: serial.current });
  };

  const message = (m: RumorFields) => m.map((v, i) => t.values[i]![v]).join(' · ');
  const nameOf = (n: number) => t.persona[stage.personas[n]!][0];

  const finish = (next: RumorRun) => {
    const won = next.phase === 'won';
    const stars = rumorStars(stage, next);
    const score = rumorRunScore(stage, next);
    const previous = mode.kind === 'stage' ? save.best[mode.n - 1] ?? 0 : save.daily[mode.day]?.score ?? 0;
    if (won) {
      const updated = mode.kind === 'stage' ? recordRumorStage(save, mode.n, stars, score) : recordRumorDaily(save, mode.day, stars, score);
      setSave({ ...updated, run: null });
      if (mode.kind === 'daily') recordDailyPuzzleClear(SLUG, mode.day);
    }
    setResult({ stars, score, best: Math.max(previous, score), newBest: won && score > previous });
    savePrototypeResult(won ? { slug: SLUG, outcome: 'w', score } : { slug: SLUG, outcome: 'l' });
    later(reducedMotion ? 150 : 700, () => setShowResult(true));
  };

  const deny = (reason: string, node: number) => {
    sfx().deny();
    buzz('tap');
    fire('deny', node, node);
    setStatus(reason);
  };

  const act = (action: RumorAction) => {
    if (run.phase !== 'playing') return;
    const next = applyRumorAction(stage, run, action);
    if (next === run) return;
    const s = sfx();
    if (action.t === 's') {
      const before = bentCount(run.message);
      const after = bentCount(next.message);
      const changed = next.message.some((v, i) => v !== run.message[i]);
      const kind: RumorBoardEventKind = next.phase === 'won' ? 'clear' : next.phase === 'lost' ? 'fail' : changed && after >= before ? 'warp' : changed ? 'mend' : 'send';
      s.send();
      buzz('place');
      later(reducedMotion ? 0 : 280, () => {
        if (kind === 'warp') s.warp();
        if (kind === 'mend') s.mend();
        if (kind === 'fail') { s.fail(); buzz('fail'); }
        if (kind === 'clear') { s.clear(); buzz('win'); }
      });
      fire(kind, run.node, action.n);
      const line = t.sent(nameOf(action.n), message(next.message));
      const atBoard = next.phase === 'playing' && stage.boards[action.n] && next.checksLeft > 0 && bentCount(next.message) > 0 ? ` ${t.boardHere}` : '';
      setStatus(`${kind === 'warp' ? `${line}. ${t.bent}` : kind === 'mend' ? `${line}. ${t.mended}` : line}${atBoard}`);
      const nextFocus = rumorChoices(stage, next)[0] ?? action.n;
      setFocusNode(nextFocus);
      if (keyboard) window.requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-node="${nextFocus}"]`)?.focus());
    } else {
      s.check();
      buzz('success');
      fire('check', run.node, run.node);
      setStatus(t.checked(t.fields[action.f]!));
    }
    setRun(next);
    if (next.phase !== 'playing') finish(next);
  };

  const tapNode = (n: number) => {
    if (run.phase !== 'playing') return;
    if (rumorChoices(stage, run).includes(n)) act({ t: 's', n });
    else deny(n === run.node ? t.denyHere : t.denyAway, n);
  };

  const tapField = (f: number) => {
    if (run.phase !== 'playing') return;
    if (canCheckRumor(stage, run, f)) act({ t: 'c', f });
    else if (run.message[f] === 0) deny(t.denyNothing, run.node);
    else if (run.checksLeft <= 0) deny(t.denyNoChecks, run.node);
    else deny(t.denyNoBoard, run.node);
  };

  const begin = (nextMode: Mode) => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    const s = stageFor(nextMode);
    setMode(nextMode);
    setRun(startRumorRun(s));
    setShowResult(false);
    setResult(null);
    setEvent(null);
    setFocusNode(s.links[0]?.[0] ?? null);
    setStatus('');
    sfx().unfurl();
  };

  const toggleMute = () => {
    const muted = !save.muted;
    setSave({ ...save, muted });
    sfx().setMuted(muted);
  };

  const unlocked = rumorUnlockedStage(save);
  const stageLabel = mode.kind === 'stage' ? t.stage(mode.n) : t.dailyOf(mode.day);
  const choices = rumorChoices(stage, run);
  const boardHere = run.phase === 'playing' && stage.boards[run.node] === true;

  // Keyboard on the grid: arrows move between people, Enter/Space passes the notice.
  const onGridKey = (e: KeyboardEvent<HTMLButtonElement>, n: number) => {
    if (!keyboard) setKeyboard(true);
    const slotRow = stage.layers.findIndex((l) => l.includes(n));
    const col = stage.layers[slotRow]!.indexOf(n);
    let target: number | null = null;
    if (e.key === 'ArrowLeft') target = stage.layers[slotRow]![Math.max(0, col - 1)]!;
    if (e.key === 'ArrowRight') target = stage.layers[slotRow]![Math.min(stage.layers[slotRow]!.length - 1, col + 1)]!;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const row = Math.max(0, Math.min(stage.layers.length - 1, slotRow + (e.key === 'ArrowUp' ? -1 : 1)));
      const layer = stage.layers[row]!;
      const frac = (col + 0.5) / stage.layers[slotRow]!.length;
      target = layer[Math.min(layer.length - 1, Math.floor(frac * layer.length))]!;
    }
    if (target !== null) {
      e.preventDefault();
      setFocusNode(target);
      gridRef.current?.querySelector<HTMLButtonElement>(`[data-node="${target}"]`)?.focus();
    }
  };

  // Keys 1-3 check a fact, M mutes (anywhere in the game, not while typing elsewhere).
  const onRootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === '1' || e.key === '2' || e.key === '3') {
      e.preventDefault();
      tapField(Number(e.key) - 1);
    } else if (e.key === 'm' || e.key === 'M') {
      toggleMute();
    }
  };

  const nodeState = (n: number): string => {
    if (n === run.node) return t.stateCurrent;
    if (choices.includes(n)) return t.stateChoice;
    if (run.path.includes(n)) return t.stateVisited;
    const reach = new Set<number>([run.node]);
    for (const layer of stage.layers) for (const m of layer) if (reach.has(m)) stage.links[m]!.forEach((k) => reach.add(k));
    return reach.has(n) ? t.stateLater : t.stateAway;
  };

  const present = useMemo(() => {
    const seen: RumorPersona[] = [];
    for (const p of stage.personas) if (!seen.includes(p)) seen.push(p);
    return seen;
  }, [stage]);

  const share = () => {
    if (!result) return;
    const url = `${window.location.origin}${window.location.pathname}${mode.kind === 'daily' ? `?day=${mode.day}` : ''}`;
    void shareText(`${t.shareLine(stageLabel, result.stars, run.path.length - 1, run.checksUsed)}\n${url}`);
  };

  const won = run.phase === 'won';
  const ended = run.phase !== 'playing';
  const tip = t.tip[(stage.key.length + run.path.length) % t.tip.length]!;
  const maxStars = RUMOR_STAGE_COUNT * 3;


  // The first tap or key inside the game counts it as played (for the Achievements page), as the prototype shell's
  // beacon did on main before this page stopped using it.
  const playedRef = useRef(false);
  const markPlayed = () => {
    if (playedRef.current) return;
    playedRef.current = true;
    recordAchievementEvent(SLUG, 'played');
  };
  return (
    <div className="mx-auto w-full max-w-md px-2 text-rumor-paper sm:px-0" onKeyDown={onRootKey} onPointerDownCapture={markPlayed} onKeyDownCapture={markPlayed}>
      <div className="rounded-3xl border border-rumor-brass/30 bg-rumor-ink p-2 shadow-lg sm:p-3">
        {/* HUD: stage, mode, restart, sound. */}
        <div className="flex items-center gap-1">
          {mode.kind === 'stage' ? (
            <>
              <button type="button" className={iconButtonClass()} aria-label={t.prev} disabled={mode.n <= 1} onClick={() => begin({ kind: 'stage', n: mode.n - 1 })}>
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <div className="min-w-0 flex-1 text-center">
                <p className="truncate text-sm font-black text-rumor-ember">{t.stage(mode.n)}</p>
                <p className="truncate text-xs text-rumor-paper/75">
                  {t.chapter(stage.chapter + 1)} · {'★'.repeat(save.stars[mode.n - 1] ?? 0)}{'☆'.repeat(3 - (save.stars[mode.n - 1] ?? 0))} · {t.totalStars(totalRumorStars(save), maxStars)}
                </p>
              </div>
              <button type="button" className={iconButtonClass()} aria-label={t.nextStage} disabled={mode.n >= unlocked} onClick={() => begin({ kind: 'stage', n: mode.n + 1 })}>
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <div className="min-w-0 flex-1 px-1">
              <p className="truncate text-sm font-black text-rumor-ember">{t.daily}</p>
              <p className="truncate text-xs text-rumor-paper/75">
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

        {/* The notice as it is now; a bent fact can be tapped to check the original. */}
        <div className="mt-1 flex items-center justify-between gap-2 px-1 text-xs">
          <span className="font-bold text-rumor-paper/80">
            {t.checksLeft}{' '}
            <span className="inline-flex translate-y-0.5 gap-1" aria-hidden="true">
              {Array.from({ length: stage.checks }, (_, i) => (
                <span key={i} className={i < run.checksLeft ? 'inline-block size-3 rounded-full border border-rumor-brass bg-rumor-jade' : 'inline-block size-3 rounded-full border border-rumor-brass/50'} />
              ))}
            </span>
            <span className="ml-1 text-rumor-ember">{run.checksLeft}/{stage.checks}</span>
          </span>
          <span className={boardHere ? 'truncate font-bold text-rumor-ember' : 'truncate text-rumor-paper/60'}>{run.phase === 'playing' ? (boardHere ? t.boardShort : t.noBoardHere) : ''}</span>
        </div>
        <div className="mt-1 grid grid-cols-3 gap-1">
          {run.message.map((v, f) => {
            const bent = v !== 0;
            const can = canCheckRumor(stage, run, f);
            return (
              <button
                key={f}
                type="button"
                aria-disabled={!can}
                onClick={() => tapField(f)}
                className={
                  can
                    ? 'min-h-11 rounded-xl border-2 border-rumor-ember bg-rumor-vermilion/30 px-1 py-1 text-left transition-transform active:scale-95 motion-safe:animate-pulse'
                    : bent
                      ? 'min-h-11 rounded-xl border border-rumor-vermilion bg-rumor-vermilion/20 px-1 py-1 text-left transition-transform active:scale-95'
                      : 'min-h-11 rounded-xl border border-rumor-brass/30 bg-rumor-dusk px-1 py-1 text-left transition-transform active:scale-95'
                }
              >
                <span className="block text-xs text-rumor-paper/70">{f + 1}. {t.fields[f]}</span>
                <span className={bent ? 'block truncate text-xs font-black text-rumor-ember line-through decoration-rumor-vermilion decoration-2' : 'block truncate text-xs font-black text-rumor-paper'}>{t.values[f]![v]}</span>
                <span className="sr-only">{t.checkHint}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-2">
          <RumorNetworkCanvas stage={stage} run={run} names={stage.personas.map((p) => t.persona[p][0])} event={event} focusNode={keyboard ? focusNode : null} pressedNode={pressedNode} reducedMotion={reducedMotion}>
            <div ref={gridRef} role="grid" aria-label={t.gridLabel} className="absolute inset-0 z-10 flex flex-col">
              {stage.layers.map((layer, row) => (
                <div key={row} role="row" aria-label={t.row(row + 1)} className="flex min-h-0 flex-1">
                  {layer.map((n) => {
                    const [name, habit] = t.persona[stage.personas[n]!];
                    return (
                      <button
                        key={n}
                        type="button"
                        role="gridcell"
                        data-node={n}
                        tabIndex={(focusNode ?? choices[0] ?? 0) === n ? 0 : -1}
                        aria-label={`${name}, ${habit}. ${nodeState(n)}.${stage.boards[n] ? ` ${t.board}.` : ''}`}
                        onFocus={(e) => { setFocusNode(n); if (e.currentTarget.matches(':focus-visible')) setKeyboard(true); }}
                        onClick={() => tapNode(n)}
                        onKeyDown={(e) => onGridKey(e, n)}
                        onPointerDown={() => { setPressedNode(n); setKeyboard(false); }}
                        onPointerUp={() => setPressedNode(null)}
                        onPointerLeave={() => setPressedNode(null)}
                        onPointerCancel={() => setPressedNode(null)}
                        className="min-h-0 min-w-0 flex-1 cursor-pointer bg-transparent focus-visible:outline-none"
                      />
                    );
                  })}
                </div>
              ))}
            </div>

            {/* Title on the board until the first move; taps go through to the lanterns. */}
            {ready && !started && run.phase === 'playing' && (
              <div className="pointer-events-none absolute inset-x-3 bottom-14 z-20 rounded-2xl border border-rumor-brass/50 bg-rumor-ink/80 px-3 py-2 text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-rumor-brass">{stageLabel}</p>
                <p className="text-lg font-black text-rumor-paper">{t.title}</p>
                <p className="mt-1 text-xs text-rumor-paper/80">{t.deliver}</p>
                <p className="text-sm font-bold text-rumor-ember">{message([0, 0, 0])}</p>
                <p className="mt-1 text-xs text-rumor-paper/80">{t.checksLine(stage.checks)} · {touch ? t.howTouch : t.howMouse}</p>
              </div>
            )}

            {/* Clear and fail look different: warm paper with brass stars, or night ink with a vermilion edge. */}
            {ended && showResult && result && (
              <div
                className={
                  won
                    ? 'absolute inset-x-2 bottom-2 z-30 rounded-2xl border-2 border-rumor-brass bg-rumor-paper p-3 text-center text-rumor-ink shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4'
                    : 'absolute inset-x-2 bottom-2 z-30 rounded-2xl border-2 border-rumor-vermilion bg-rumor-ink/95 p-3 text-center text-rumor-paper shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95'
                }
                role="dialog"
                aria-label={won ? t.clearTitle : t.failTitle}
              >
                <p className={won ? 'text-xl font-black text-rumor-ink' : 'text-xl font-black text-rumor-vermilion'}>{won ? t.clearTitle : t.failTitle}</p>
                {won ? (
                  <p className="text-2xl font-black tracking-widest text-rumor-brass" aria-label={t.stars(result.stars)}>
                    {'★'.repeat(result.stars)}
                    <span className="text-rumor-rope/50">{'☆'.repeat(3 - result.stars)}</span>
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-rumor-paper/80">
                    {t.arrivedAs}: <span className="font-bold text-rumor-ember">{message(run.message)}</span>
                  </p>
                )}
                <dl className="mt-2 grid grid-cols-3 gap-1 text-xs">
                  <div>
                    <dt className={won ? 'text-rumor-ink/70' : 'text-rumor-paper/70'}>{t.hops}</dt>
                    <dd className="text-base font-black">{run.path.length - 1}</dd>
                  </div>
                  <div>
                    <dt className={won ? 'text-rumor-ink/70' : 'text-rumor-paper/70'}>{t.checksUsed}</dt>
                    <dd className="text-base font-black">{run.checksUsed}/{stage.checks}</dd>
                  </div>
                  <div>
                    <dt className={won ? 'text-rumor-ink/70' : 'text-rumor-paper/70'}>{won ? t.score : t.best}</dt>
                    <dd className="text-base font-black">{won ? result.score : result.best}</dd>
                  </div>
                </dl>
                {won && <p className="mt-1 text-xs font-bold text-rumor-jade">{result.newBest ? t.newBest : `${t.best} ${result.best}`}</p>}
                {!won && <p className="mt-1 text-xs text-rumor-paper/80">{tip}</p>}
                {won && mode.kind === 'stage' && mode.n === RUMOR_STAGE_COUNT && <p className="mt-1 text-xs font-bold text-rumor-ink">{t.allClear}</p>}
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  {won && mode.kind === 'stage' && mode.n < RUMOR_STAGE_COUNT ? (
                    <button type="button" className="min-h-11 rounded-xl bg-rumor-ink px-4 text-sm font-black text-rumor-ember transition-transform active:scale-95" onClick={() => begin({ kind: 'stage', n: mode.n + 1 })}>
                      {t.next}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={won ? 'min-h-11 rounded-xl border border-rumor-ink/40 px-4 text-sm font-bold text-rumor-ink transition-transform active:scale-95' : 'min-h-11 rounded-xl bg-rumor-vermilion px-4 text-sm font-black text-rumor-paper transition-transform active:scale-95'}
                    onClick={() => begin(mode)}
                  >
                    {t.retry}
                  </button>
                  <button
                    type="button"
                    className={won ? 'min-h-11 rounded-xl border border-rumor-brass px-4 text-sm font-bold text-rumor-ink transition-transform active:scale-95' : 'min-h-11 rounded-xl border border-rumor-brass/60 px-4 text-sm font-bold text-rumor-paper transition-transform active:scale-95'}
                    onClick={share}
                  >
                    {mode.kind === 'daily' ? challengeLinkLabel(locale, copied) : shareTextLabel(locale, copied)}
                  </button>
                </div>
              </div>
            )}
          </RumorNetworkCanvas>
        </div>

        <p className="mt-2 min-h-5 px-1 text-xs font-bold text-rumor-ember" aria-live="polite">{status}</p>

        <details className="mt-1 px-1 text-xs text-rumor-paper/80" open>
          <summary className="min-h-11 cursor-pointer py-3 font-bold text-rumor-paper">{t.legend}</summary>
          <ul className="grid gap-1 pb-1">
            {present.map((p) => (
              <li key={p} className="flex items-baseline gap-2">
                <span
                  aria-hidden="true"
                  className={
                    p === 'editor' || p === 'guide'
                      ? 'inline-block size-2.5 shrink-0 rounded-full bg-rumor-jade'
                      : p === 'relay'
                        ? 'inline-block size-2.5 shrink-0 rounded-full bg-rumor-paper'
                        : p === 'source' || p === 'target'
                          ? 'inline-block size-2.5 shrink-0 rounded-full bg-rumor-brass'
                          : 'inline-block size-2.5 shrink-0 rounded-full bg-rumor-vermilion'
                  }
                />
                <span>
                  <b className="text-rumor-paper">{t.persona[p][0]}</b> — {t.persona[p][1]}
                </span>
              </li>
            ))}
            <li className="flex items-baseline gap-2">
              <span aria-hidden="true" className="inline-block size-2.5 shrink-0 rounded-sm bg-rumor-rope" />
              <span>{t.board}</span>
            </li>
          </ul>
        </details>
      </div>
    </div>
  );
}
