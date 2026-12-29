/**
 * 6-locale UI copy for Orbit Fleet (초거대 우주전함 함대 · 새 판).
 * Korean uses natural polite 해요체; Chinese is Simplified; zero KO/EN leakage across locales.
 */
import type { Locale } from '../i18n';
import type { FleetFailReason, FleetRank, FormationKind } from './star-fleet';

export interface StarFleetCopy {
  subtitle: string;
  turnsLabel: string;
  formations: Record<FormationKind, string>;
  /** 1~4단계에서 새로 나오는 요소 한 줄 설명. 5단계부터는 마지막 줄을 다시 쓰지 않고 `hintPick`을 쓴다. */
  stageIntro: readonly [string, string, string, string];
  sectorAria: (n: number, formation: string, turns: number, hits: number) => string;
  deadlineAria: (left: number) => string;
  homeAria: string;
  pickFirst: string;
  launch: (turns: number) => string;
  hintClose: (points: number) => string;
  routeClose: (points: number) => string;
  closeLabel: string;
  streakLabel: string;
  routeSafe: string;
  routeRefit: (formation: string) => string;
  routeStorm: (n: number) => string;
  routeBurst: (n: number) => string;
  otherWay: (turns: number) => string;
  wait: string;
  hintPick: string;
  hintLocked: string;
  hintStorm: string;
  hintBurst: string;
  hintWait: string;
  hintWaited: string;
  hintFewTurns: string;
  turnsResult: (used: number, best: number) => string;
  rankDesc: Record<FleetRank, string>;
  webglFallbackBody: string;
  title: string;
  startBtn: string;
  resumeBtn: string;
  stageSelect: string;
  stageLabel: (n: number) => string;
  chapters: readonly [string, string, string];
  seedLabel: (seed: number) => string;
  newBoard: string;
  backToMap: string;
  restart: string;
  mute: string;
  unmute: string;
  fullscreen: string;
  exitFullscreen: string;
  shipsUnit: (count: string) => string;
  hullLabel: string;
  cameraLabel: string;
  cameraClose: string;
  cameraRing: string;
  cameraSystem: string;
  hintRingComplete: string;
  clearTitle: string;
  failTitle: string;
  failReasons: Record<FleetFailReason, string>;
  scoreLabel: string;
  bestLabel: string;
  rankLabel: string;
  newBestBadge: string;
  challengeLinkBtn: string;
  challengeCopied: string;
  resultCardBtn: string;
  resultCardCopied: string;
  nextStageBtn: string;
  retrySameBtn: string;
  allClearedNote: string;
  beltsFormedCount: (n: number) => string;
  shareCardText: (args: {
    stage: number;
    seed: number;
    rank: FleetRank;
    stars: string;
    score: number;
    ships: number;
    url: string;
  }) => string;
  webglFallbackTitle: string;
}

export const STAR_FLEET_COPY: Record<Locale, StarFleetCopy> = {
  ko: {
    subtitle: '폭풍을 피해 함대를 보내 고리를 모두 잇고, 갈라진 행성을 위성 띠로 만들어요.',
    turnsLabel: '남은 턴',
    formations: { equatorial: '원형 편대', polar: '쐐기 편대', cross: '십자 편대' },
    stageIntro: [
      '고리의 모든 칸을 이으세요. 칸의 숫자는 걸리는 턴이에요.',
      '칸 색이 바뀌면 대형을 바꾸느라 1턴이 더 들어요. 같은 색부터 이어 보세요.',
      '화살표가 보이는 폭풍은 다음 턴에 움직여요. 안 보이면 한 턴 쉬어요.',
      '붉은 테두리 칸은 적힌 턴 안에 잠그지 않으면 터져요.',
    ],
    sectorAria: (n, f, t, h) => `${n}번 칸, ${f}, ${t}턴${h > 0 ? `, 폭풍 ${h}번` : ''}`,
    deadlineAria: (n) => `${n}턴 안에 잠가야 함`,
    homeAria: '함대가 있는 칸',
    pickFirst: '칸 고르기',
    launch: (t) => `출발 · ${t}턴`,
    hintClose: (p) => `간발! 폭풍이 바로 뒤를 덮쳤어요. +${p}`,
    routeClose: (p) => `간발로 스쳐요 +${p}`,
    closeLabel: '간발',
    streakLabel: '연속',
    routeSafe: '폭풍 없이 도착해요',
    routeRefit: (f) => `${f}로 바꾸는 1턴 포함`,
    routeStorm: (n) => `가는 길에 폭풍 ${n}번 · 내구 -${n}`,
    routeBurst: (n) => `그사이 칸 ${n}개가 터져요 · 내구 -${n}`,
    otherWay: (t) => `반대로 ${t}턴`,
    wait: '기다리기 · 1턴',
    hintPick: '다음에 보낼 칸을 고르세요.',
    hintLocked: '칸을 잠갔어요. 이제 이 칸은 안전한 길이에요.',
    hintStorm: '폭풍에 맞았어요! 화살표를 보고 지나간 뒤에 가 보세요.',
    hintBurst: '기한이 지난 칸이 터졌어요. 붉은 테두리부터 챙기세요.',
    hintWait: '한 턴 쉬며 내구를 1 고쳤어요.',
    hintWaited: '한 턴 기다렸어요. 폭풍 위치를 다시 보세요.',
    hintFewTurns: '턴이 얼마 안 남았어요. 가까운 칸부터 이으세요.',
    turnsResult: (u, b) => `${u}턴 만에 완성 · 최단 ${b}턴`,
    rankDesc: { S: '한 턴도 버리지 않은 완벽한 항로', A: '피해 없는 빠른 항로', B: '잘 이은 고리', C: '고리 완성' },
    webglFallbackBody: '이 기기에서는 3D 화면이 열리지 않아요. 아래 칸을 눌러 그대로 즐길 수 있어요.',
    title: '초거대 우주전함 함대',
    startBtn: '출격하기',
    resumeBtn: '이어서 지휘하기',
    stageSelect: '작전 구역',
    stageLabel: (n) => `${n}단계`,
    chapters: ['전초 궤도', '공명 포위망', '성계 대함대'],
    seedLabel: (s) => `판 번호 #${s}`,
    newBoard: '새 판 무작위',
    backToMap: '단계 목록',
    restart: '다시 하기',
    mute: '소리 끄기',
    unmute: '소리 켜기',
    fullscreen: '전체 화면',
    exitFullscreen: '화면 축소',
    shipsUnit: (c) => `${c}척`,
    hullLabel: '함대 내구',
    cameraLabel: '시점',
    cameraClose: '기함 근접',
    cameraRing: '궤도 고리',
    cameraSystem: '항성계 전체',
    hintRingComplete: '고리가 완성되었어요! 행성 파편이 위성 띠로 모이고 있어요.',
    clearTitle: '위성 띠 재편 완료!',
    failTitle: '포위 고리가 무너졌어요',
    failReasons: {
      hull_breach: '폭풍에 너무 많이 맞아 함대가 버티지 못했어요.',
      out_of_pulses: '남은 턴으로는 고리를 닫을 수 없어요.',
    },
    scoreLabel: '점수',
    bestLabel: '최고',
    rankLabel: '등급',
    newBestBadge: '새 기록',
    challengeLinkBtn: '같은 판 도전 링크',
    challengeCopied: '도전 링크를 복사했어요!',
    resultCardBtn: '결과 카드 복사',
    resultCardCopied: '결과 카드를 복사했어요!',
    nextStageBtn: '다음 단계로',
    retrySameBtn: '같은 판 다시 하기',
    allClearedNote: '12단계 성계 대함대 작전을 모두 마쳤어요!',
    beltsFormedCount: (n) => `위성 띠 ${n}개 완성`,
    shareCardText: ({ stage, seed, rank, stars, score, ships, url }) =>
      `[초거대 우주전함 함대] ${stage}단계 (#${seed}) · 등급 ${rank} (${stars})\n점수 ${score.toLocaleString('ko')} · 최종 함대 ${ships.toLocaleString('ko')}척 · 위성 띠 완성\n같은 판 도전: ${url}`,
    webglFallbackTitle: 'WebGL 2 화면을 열 수 없어요',
  },
  en: {
    subtitle: 'Steer your fleet around the storms, link every arc of the ring, and turn the broken planet into a moon belt.',
    turnsLabel: 'Turns left',
    formations: { equatorial: 'Circle wing', polar: 'Wedge wing', cross: 'Cross wing' },
    stageIntro: [
      'Link every arc of the ring. The number on an arc is the turns it takes.',
      'A different colour costs 1 extra turn to change formation. Link the same colour first.',
      'A storm with an arrow moves next turn. No arrow means it rests one turn.',
      'Arcs with a red edge burst unless you link them in time.',
    ],
    sectorAria: (n, f, t, h) => `Arc ${n}, ${f}, ${t} ${t === 1 ? 'turn' : 'turns'}${h > 0 ? `, storm hits ${h}` : ''}`,
    deadlineAria: (n) => `link within ${n} ${n === 1 ? 'turn' : 'turns'}`,
    homeAria: 'Fleet is here',
    pickFirst: 'Pick an arc',
    launch: (t) => `Launch · ${t} ${t === 1 ? 'turn' : 'turns'}`,
    hintClose: (p) => `Close call! The storm swept in right behind you. +${p}`,
    routeClose: (p) => `Close call +${p}`,
    closeLabel: 'Close call',
    streakLabel: 'Streak',
    routeSafe: 'No storm on the way',
    routeRefit: (f) => `Includes 1 turn to form ${f}`,
    routeStorm: (n) => `${n} storm ${n === 1 ? 'hit' : 'hits'} on the way · hull -${n}`,
    routeBurst: (n) => `${n} ${n === 1 ? 'arc bursts' : 'arcs burst'} meanwhile · hull -${n}`,
    otherWay: (t) => `Other way · ${t}`,
    wait: 'Wait · 1 turn',
    hintPick: 'Pick the next arc.',
    hintLocked: 'Arc linked. It is a safe path from now on.',
    hintStorm: 'The storm hit you! Watch the arrows and go after it passes.',
    hintBurst: 'An arc ran out of time and burst. Take red edges first.',
    hintWait: 'You waited a turn and repaired 1 hull.',
    hintWaited: 'You waited a turn. Check where the storms are now.',
    hintFewTurns: 'Only a few turns left. Link the closest arcs.',
    turnsResult: (u, b) => `Done in ${u} turns · best possible ${b}`,
    rankDesc: { S: 'A perfect route, not one turn wasted', A: 'A fast route with no damage', B: 'A well-linked ring', C: 'Ring complete' },
    webglFallbackBody: 'The 3D view cannot open on this device. Tap the arcs below to play as usual.',
    title: 'Orbit Fleet',
    startBtn: 'Launch fleet',
    resumeBtn: 'Resume command',
    stageSelect: 'Sectors',
    stageLabel: (n) => `Stage ${n}`,
    chapters: ['Vanguard Orbit', 'Resonance Ring', 'System Armada'],
    seedLabel: (s) => `Board #${s}`,
    newBoard: 'New random board',
    backToMap: 'Stages',
    restart: 'Restart',
    mute: 'Mute sound',
    unmute: 'Enable sound',
    fullscreen: 'Fullscreen',
    exitFullscreen: 'Exit fullscreen',
    shipsUnit: (c) => `${c} ships`,
    hullLabel: 'Fleet hull',
    cameraLabel: 'View',
    cameraClose: 'Flagship',
    cameraRing: 'Orbit ring',
    cameraSystem: 'Star system',
    hintRingComplete: 'Ring complete! Planetary debris is forming a satellite belt.',
    clearTitle: 'Satellite belt formed!',
    failTitle: 'Orbital ring lost',
    failReasons: {
      hull_breach: 'Too many storm hits. The fleet could not hold.',
      out_of_pulses: 'Not enough turns left to close the ring.',
    },
    scoreLabel: 'Score',
    bestLabel: 'Best',
    rankLabel: 'Rank',
    newBestBadge: 'New best',
    challengeLinkBtn: 'Copy challenge link',
    challengeCopied: 'Challenge link copied!',
    resultCardBtn: 'Copy result card',
    resultCardCopied: 'Result card copied!',
    nextStageBtn: 'Next stage',
    retrySameBtn: 'Retry same board',
    allClearedNote: 'All 12 System Armada stages cleared!',
    beltsFormedCount: (n) => `${n} ${n === 1 ? 'belt' : 'belts'} formed`,
    shareCardText: ({ stage, seed, rank, stars, score, ships, url }) =>
      `[Orbit Fleet] Stage ${stage} (#${seed}) · Rank ${rank} (${stars})\nScore ${score.toLocaleString('en')} · ${ships.toLocaleString('en')} ships · Satellite belt formed\nChallenge same board: ${url}`,
    webglFallbackTitle: 'WebGL 2 viewport unavailable',
  },
  ja: {
    subtitle: '嵐をよけて艦隊を送り、リングをすべてつないで、割れた惑星を衛星の帯に変えましょう。',
    turnsLabel: '残りターン',
    formations: { equatorial: '円形編隊', polar: 'くさび編隊', cross: '十字編隊' },
    stageIntro: [
      'リングの全区画をつなぎましょう。数字はかかるターン数です。',
      '色が変わると編隊の組み替えに1ターン余計にかかります。同じ色からつなぎましょう。',
      '矢印のある嵐は次のターンに動きます。矢印がなければ1ターン休みます。',
      '赤い縁の区画は、書かれたターン以内につながないと爆発します。',
    ],
    sectorAria: (n, f, t, h) => `区画${n}、${f}、${t}ターン${h > 0 ? `、嵐${h}回` : ''}`,
    deadlineAria: (n) => `${n}ターン以内`,
    homeAria: '艦隊のいる区画',
    pickFirst: '行き先を選ぶ',
    launch: (t) => `出発・${t}ターン`,
    hintClose: (p) => `間一髪！嵐がすぐ後ろを通りました。+${p}`,
    routeClose: (p) => `間一髪 +${p}`,
    closeLabel: '間一髪',
    streakLabel: '連続',
    routeSafe: '嵐に当たらず着きます',
    routeRefit: (f) => `${f}に組み替える1ターン込み`,
    routeStorm: (n) => `途中で嵐に${n}回・耐久 -${n}`,
    routeBurst: (n) => `その間に${n}区画が爆発・耐久 -${n}`,
    otherWay: (t) => `逆回り・${t}ターン`,
    wait: '待つ・1ターン',
    hintPick: '次の行き先を選びましょう。',
    hintLocked: '区画をつなぎました。ここはもう安全な道です。',
    hintStorm: '嵐に当たりました。矢印を見て、通りすぎてから進みましょう。',
    hintBurst: '時間切れの区画が爆発しました。赤い縁を先につなぎましょう。',
    hintWait: '1ターン休んで耐久を1直しました。',
    hintWaited: '1ターン待ちました。嵐の位置を見直しましょう。',
    hintFewTurns: '残りターンがわずかです。近い区画からつなぎましょう。',
    turnsResult: (u, b) => `${u}ターンで完成・最短${b}ターン`,
    rankDesc: { S: '1ターンもむだのない完璧な航路', A: '無傷で速い航路', B: 'よくつながったリング', C: 'リング完成' },
    webglFallbackBody: 'この端末では3D画面を開けません。下の区画を押してそのまま遊べます。',
    title: '超巨大宇宙艦隊',
    startBtn: '出撃する',
    resumeBtn: '作戦を再開',
    stageSelect: '作戦宙域',
    stageLabel: (n) => `ステージ ${n}`,
    chapters: ['前哨軌道', '共鳴包囲網', '恒星系大艦隊'],
    seedLabel: (s) => `盤番号 #${s}`,
    newBoard: '新しい乱数盤',
    backToMap: 'ステージ一覧',
    restart: 'やり直す',
    mute: '消音',
    unmute: '音をオン',
    fullscreen: '全画面',
    exitFullscreen: '縮小',
    shipsUnit: (c) => `${c}隻`,
    hullLabel: '艦隊耐久',
    cameraLabel: '視点',
    cameraClose: '旗艦近接',
    cameraRing: '軌道リング',
    cameraSystem: '恒星系全体',
    hintRingComplete: 'リング完成！惑星の破片が衛星帯へと集まっています。',
    clearTitle: '衛星帯の再編完了！',
    failTitle: '包囲リングが崩壊しました',
    failReasons: {
      hull_breach: '嵐に当たりすぎて、艦隊が持ちこたえられませんでした。',
      out_of_pulses: '残りのターンではリングを閉じられません。',
    },
    scoreLabel: 'スコア',
    bestLabel: '最高',
    rankLabel: 'ランク',
    newBestBadge: '新記録',
    challengeLinkBtn: '同じ盤の挑戦リンク',
    challengeCopied: '挑戦リンクをコピーしました！',
    resultCardBtn: '結果カードをコピー',
    resultCardCopied: '結果カードをコピーしました！',
    nextStageBtn: '次のステージへ',
    retrySameBtn: '同じ盤をやり直す',
    allClearedNote: '全12ステージの恒星系作戦を完遂しました！',
    beltsFormedCount: (n) => `衛星帯 ${n}個形成`,
    shareCardText: ({ stage, seed, rank, stars, score, ships, url }) =>
      `[超巨大宇宙艦隊] ステージ${stage} (#${seed}) · ランク${rank} (${stars})\nスコア ${score.toLocaleString('ja')} · ${ships.toLocaleString('ja')}隻 · 衛星帯完成\n同じ盤に挑戦: ${url}`,
    webglFallbackTitle: 'WebGL 2 画面を開けません',
  },
  zh: {
    subtitle: '避开风暴派出舰队，连上圆环的每一格，让碎裂的行星变成卫星带。',
    turnsLabel: '剩余回合',
    formations: { equatorial: '圆形编队', polar: '楔形编队', cross: '十字编队' },
    stageIntro: [
      '把圆环的每一格都连上。数字是所需回合数。',
      '颜色不同时，换队形要多花1回合。先连同色的格子吧。',
      '带箭头的风暴下回合会移动，没有箭头就停一回合。',
      '红边的格子如果没在规定回合内连上就会爆炸。',
    ],
    sectorAria: (n, f, t, h) => `第${n}格，${f}，${t}回合${h > 0 ? `，遇风暴${h}次` : ''}`,
    deadlineAria: (n) => `需在${n}回合内连上`,
    homeAria: '舰队所在的格子',
    pickFirst: '选择目的地',
    launch: (t) => `出发 · ${t}回合`,
    hintClose: (p) => `好险！风暴紧跟着扫过身后。+${p}`,
    routeClose: (p) => `擦身而过 +${p}`,
    closeLabel: '擦身而过',
    streakLabel: '连续',
    routeSafe: '途中没有风暴',
    routeRefit: (f) => `含换成${f}的1回合`,
    routeStorm: (n) => `途中遇风暴${n}次 · 耐久 -${n}`,
    routeBurst: (n) => `期间有${n}格爆炸 · 耐久 -${n}`,
    otherWay: (t) => `反方向 · ${t}回合`,
    wait: '等待 · 1回合',
    hintPick: '选择下一个目的地吧。',
    hintLocked: '连上了！这一格以后就是安全通道。',
    hintStorm: '被风暴击中了！看箭头，等它过去再走。',
    hintBurst: '有一格超时爆炸了。先处理红边的格子。',
    hintWait: '休整1回合，耐久恢复了1点。',
    hintWaited: '等待了1回合，再看看风暴的位置。',
    hintFewTurns: '回合不多了，先连近处的格子。',
    turnsResult: (u, b) => `用${u}回合完成 · 最短${b}回合`,
    rankDesc: { S: '一回合都没浪费的完美航线', A: '毫发无损的快速航线', B: '连得漂亮的圆环', C: '圆环完成' },
    webglFallbackBody: '此设备无法打开3D画面。点击下方的格子即可照常游玩。',
    title: '太空巨舰队',
    startBtn: '舰队出击',
    resumeBtn: '继续指挥',
    stageSelect: '作战星区',
    stageLabel: (n) => `第 ${n} 关`,
    chapters: ['前哨轨道', '共振包围网', '恒星系大舰队'],
    seedLabel: (s) => `局号 #${s}`,
    newBoard: '随机新局',
    backToMap: '关卡列表',
    restart: '重新开始',
    mute: '关闭声音',
    unmute: '开启声音',
    fullscreen: '全屏',
    exitFullscreen: '退出全屏',
    shipsUnit: (c) => `${c} 艘`,
    hullLabel: '舰队耐久',
    cameraLabel: '视角',
    cameraClose: '旗舰近景',
    cameraRing: '轨道圆环',
    cameraSystem: '恒星系全景',
    hintRingComplete: '轨道圆环闭合！行星碎片正在重组成卫星带。',
    clearTitle: '卫星带重组完成！',
    failTitle: '轨道圆环失守',
    failReasons: {
      hull_breach: '被风暴击中太多次，舰队撑不住了。',
      out_of_pulses: '剩余回合不够闭合圆环。',
    },
    scoreLabel: '得分',
    bestLabel: '最高',
    rankLabel: '评级',
    newBestBadge: '新纪录',
    challengeLinkBtn: '复制同局挑战链接',
    challengeCopied: '挑战链接已复制！',
    resultCardBtn: '复制战绩卡',
    resultCardCopied: '战绩卡已复制！',
    nextStageBtn: '下一关',
    retrySameBtn: '重玩本局',
    allClearedNote: '已通关全部 12 关恒星系大舰队作战！',
    beltsFormedCount: (n) => `已成型 ${n} 条卫星带`,
    shareCardText: ({ stage, seed, rank, stars, score, ships, url }) =>
      `[太空巨舰队] 第${stage}关 (#${seed}) · 评级 ${rank} (${stars})\n得分 ${score.toLocaleString('zh')} · ${ships.toLocaleString('zh')} 艘战舰 · 卫星带成型\n同局挑战: ${url}`,
    webglFallbackTitle: '无法启动 WebGL 2 画面',
  },
  fr: {
    subtitle: 'Guidez la flotte entre les tempêtes, reliez tout l’anneau et changez la planète brisée en ceinture de lunes.',
    turnsLabel: 'Tours',
    formations: { equatorial: 'Cercle', polar: 'Flèche', cross: 'Croix' },
    stageIntro: [
      'Reliez tous les arcs de l’anneau. Le chiffre indique les tours nécessaires.',
      'Changer de couleur coûte 1 tour de plus. Reliez d’abord la même couleur.',
      'Une tempête avec flèche avance au prochain tour. Sans flèche, elle attend un tour.',
      'Un arc bordé de rouge explose s’il n’est pas relié à temps.',
    ],
    sectorAria: (n, f, t, h) => `Arc ${n}, ${f}, ${t} ${t === 1 ? 'tour' : 'tours'}${h > 0 ? `, ${h} choc de tempête` : ''}`,
    deadlineAria: (n) => `à relier en ${n} ${n === 1 ? 'tour' : 'tours'}`,
    homeAria: 'La flotte est ici',
    pickFirst: 'Choisissez un arc',
    launch: (t) => `Partir · ${t} ${t === 1 ? 'tour' : 'tours'}`,
    hintClose: (p) => `Moins une ! La tempête est passée juste derrière vous. +${p}`,
    routeClose: (p) => `De justesse +${p}`,
    closeLabel: 'De justesse',
    streakLabel: 'Série',
    routeSafe: 'Aucune tempête en route',
    routeRefit: (f) => `Dont 1 tour pour la formation ${f}`,
    routeStorm: (n) => `Tempête en route · coque -${n}`,
    routeBurst: (n) => `${n} ${n === 1 ? 'arc explose' : 'arcs explosent'} entre-temps · coque -${n}`,
    otherWay: (t) => `Autre sens · ${t}`,
    wait: 'Attendre · 1',
    hintPick: 'Choisissez l’arc suivant.',
    hintLocked: 'Arc relié. Ce passage est désormais sûr.',
    hintStorm: 'Touché par la tempête ! Suivez les flèches et passez après elle.',
    hintBurst: 'Un arc a explosé, trop tard. Commencez par les bords rouges.',
    hintWait: 'Un tour de repos : 1 point de coque réparé.',
    hintWaited: 'Un tour d’attente. Regardez où sont les tempêtes.',
    hintFewTurns: 'Il reste peu de tours. Reliez les arcs les plus proches.',
    turnsResult: (u, b) => `Fini en ${u} tours · minimum ${b}`,
    rankDesc: { S: 'Route parfaite, aucun tour perdu', A: 'Route rapide et sans dégâts', B: 'Anneau bien relié', C: 'Anneau complet' },
    webglFallbackBody: 'La vue 3D ne s’ouvre pas sur cet appareil. Touchez les arcs ci-dessous pour jouer normalement.',
    title: 'Flotte orbitale',
    startBtn: 'Lancer la flotte',
    resumeBtn: 'Reprendre le commandement',
    stageSelect: 'Secteurs',
    stageLabel: (n) => `Étape ${n}`,
    chapters: ['Orbite d’avant-garde', 'Anneau de résonance', 'Armada stellaire'],
    seedLabel: (s) => `Plateau #${s}`,
    newBoard: 'Autre plateau',
    backToMap: 'Étapes',
    restart: 'Recommencer',
    mute: 'Couper le son',
    unmute: 'Activer le son',
    fullscreen: 'Plein écran',
    exitFullscreen: 'Réduire',
    shipsUnit: (c) => `${c} vaisseaux`,
    hullLabel: 'Coque',
    cameraLabel: 'Vue',
    cameraClose: 'Vaisseau amiral',
    cameraRing: 'Anneau orbital',
    cameraSystem: 'Système entier',
    hintRingComplete: 'Anneau complet ! Les fragments forment une ceinture de satellites.',
    clearTitle: 'Ceinture de satellites formée !',
    failTitle: 'Anneau orbital rompu',
    failReasons: {
      hull_breach: 'Trop de tempêtes : la flotte n’a pas tenu.',
      out_of_pulses: 'Il ne reste plus assez de tours pour fermer l’anneau.',
    },
    scoreLabel: 'Score',
    bestLabel: 'Record',
    rankLabel: 'Rang',
    newBestBadge: 'Nouveau record',
    challengeLinkBtn: 'Lien de défi',
    challengeCopied: 'Lien de défi copié !',
    resultCardBtn: 'Copier la carte résultat',
    resultCardCopied: 'Carte résultat copiée !',
    nextStageBtn: 'Étape suivante',
    retrySameBtn: 'Rejouer ce plateau',
    allClearedNote: 'Toutes les 12 étapes de l’armada stellaire sont réussies !',
    beltsFormedCount: (n) => (n === 1 ? '1 ceinture formée' : `${n} ceintures formées`),
    shareCardText: ({ stage, seed, rank, stars, score, ships, url }) =>
      `[Flotte orbitale] Étape ${stage} (#${seed}) · Rang ${rank} (${stars})\nScore ${score.toLocaleString('fr')} · ${ships.toLocaleString('fr')} vaisseaux · Ceinture formée\nDéfier la même partie : ${url}`,
    webglFallbackTitle: 'Vue WebGL 2 indisponible',
  },
  es: {
    subtitle: 'Guía la flota entre tormentas, une todo el anillo y convierte el planeta roto en un cinturón de lunas.',
    turnsLabel: 'Turnos',
    formations: { equatorial: 'Círculo', polar: 'Cuña', cross: 'Cruz' },
    stageIntro: [
      'Une todos los arcos del anillo. El número indica los turnos.',
      'Cambiar de color cuesta 1 turno más. Une primero los del mismo color.',
      'Una tormenta con flecha avanza el próximo turno. Sin flecha, espera un turno.',
      'Los arcos de borde rojo estallan si no los unes a tiempo.',
    ],
    sectorAria: (n, f, t, h) => `Arco ${n}, ${f}, ${t} ${t === 1 ? 'turno' : 'turnos'}${h > 0 ? `, ${h} golpe de tormenta` : ''}`,
    deadlineAria: (n) => `unir en ${n} ${n === 1 ? 'turno' : 'turnos'}`,
    homeAria: 'La flota está aquí',
    pickFirst: 'Elige un arco',
    launch: (t) => `Despegar · ${t} ${t === 1 ? 'turno' : 'turnos'}`,
    hintClose: (p) => `¡Por los pelos! La tormenta pasó justo detrás. +${p}`,
    routeClose: (p) => `Por los pelos +${p}`,
    closeLabel: 'Por los pelos',
    streakLabel: 'Racha',
    routeSafe: 'Sin tormentas en el camino',
    routeRefit: (f) => `Incluye 1 turno para formar ${f}`,
    routeStorm: (n) => `Tormenta en el camino · casco -${n}`,
    routeBurst: (n) => `Mientras, ${n === 1 ? 'estalla 1 arco' : `estallan ${n} arcos`} · casco -${n}`,
    otherWay: (t) => `Al revés · ${t}`,
    wait: 'Esperar · 1',
    hintPick: 'Elige el siguiente arco.',
    hintLocked: 'Arco unido. Ahora es un paso seguro.',
    hintStorm: '¡Te alcanzó la tormenta! Mira las flechas y pasa después.',
    hintBurst: 'Un arco estalló por tardar. Ve primero a los bordes rojos.',
    hintWait: 'Descansaste un turno y reparaste 1 de casco.',
    hintWaited: 'Esperaste un turno. Mira dónde están las tormentas.',
    hintFewTurns: 'Quedan pocos turnos. Une los arcos más cercanos.',
    turnsResult: (u, b) => `Listo en ${u} turnos · mínimo ${b}`,
    rankDesc: { S: 'Ruta perfecta, sin perder un turno', A: 'Ruta rápida y sin daños', B: 'Un anillo bien unido', C: 'Anillo completo' },
    webglFallbackBody: 'La vista 3D no se abre en este dispositivo. Toca los arcos de abajo para jugar igual.',
    title: 'Flota orbital',
    startBtn: 'Desplegar flota',
    resumeBtn: 'Reanudar mando',
    stageSelect: 'Sectores',
    stageLabel: (n) => `Etapa ${n}`,
    chapters: ['Órbita vanguardia', 'Anillo resonante', 'Armada estelar'],
    seedLabel: (s) => `Tablero #${s}`,
    newBoard: 'Nueva partida al azar',
    backToMap: 'Etapas',
    restart: 'Reiniciar',
    mute: 'Silenciar',
    unmute: 'Activar sonido',
    fullscreen: 'Pantalla completa',
    exitFullscreen: 'Salir',
    shipsUnit: (c) => `${c} naves`,
    hullLabel: 'Casco',
    cameraLabel: 'Vista',
    cameraClose: 'Nave insignia',
    cameraRing: 'Anillo orbital',
    cameraSystem: 'Sistema estelar',
    hintRingComplete: '¡Anillo completo! Los fragmentos forman un cinturón de satélites.',
    clearTitle: '¡Cinturón de satélites formado!',
    failTitle: 'Anillo orbital perdido',
    failReasons: {
      hull_breach: 'Demasiadas tormentas: la flota no resistió.',
      out_of_pulses: 'No quedan turnos suficientes para cerrar el anillo.',
    },
    scoreLabel: 'Puntos',
    bestLabel: 'Récord',
    rankLabel: 'Rango',
    newBestBadge: 'Nuevo récord',
    challengeLinkBtn: 'Copiar enlace de reto',
    challengeCopied: '¡Enlace de reto copiado!',
    resultCardBtn: 'Copiar tarjeta resultado',
    resultCardCopied: '¡Tarjeta resultado copiada!',
    nextStageBtn: 'Siguiente etapa',
    retrySameBtn: 'Repetir tablero',
    allClearedNote: '¡Superaste las 12 etapas de la Armada estelar!',
    beltsFormedCount: (n) => `${n} ${n === 1 ? 'cinturón formado' : 'cinturones formados'}`,
    shareCardText: ({ stage, seed, rank, stars, score, ships, url }) =>
      `[Flota orbital] Etapa ${stage} (#${seed}) · Rango ${rank} (${stars})\nPuntos ${score.toLocaleString('es')} · ${ships.toLocaleString('es')} naves · Cinturón formado\nReto en el mismo tablero: ${url}`,
    webglFallbackTitle: 'Vista WebGL 2 no disponible',
  },
};
