/**
 * 6-locale UI copy for Orbit Fleet (초거대 우주전함 함대 · 새 판).
 * Korean uses natural polite 해요체; Chinese is Simplified; zero KO/EN leakage across locales.
 */
import type { Locale } from '../i18n';
import type { FleetFailReason, FleetLodLabel, FleetRank, FormationKind } from './star-fleet';

export interface StarFleetCopy {
  title: string;
  subtitle: string;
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
  ringProgress: (pct: number, done: number, total: number) => string;
  hullLabel: string;
  pulsesLabel: string;
  formationTitle: string;
  formations: Record<FormationKind, string>;
  formationShort: Record<FormationKind, string>;
  sectorLabel: (n: number) => string;
  sectorLocked: string;
  sectorHazard: string;
  sectorNextHazard: string;
  sectorBonus: string;
  sectorStrict: string;
  deployBtn: (sector: number) => string;
  stabilizeBtn: string;
  cameraTitle: string;
  cameraClose: string;
  cameraRing: string;
  cameraSystem: string;
  lodLabels: Record<FleetLodLabel, string>;
  lodInstances: (shown: number, total: number) => string;
  hintReady: string;
  hintHazard: string;
  hintMismatch: string;
  hintHarmonic: string;
  hintOvercharge: string;
  hintStabilized: string;
  hintRingComplete: string;
  hintBeltIntro: string;
  clearTitle: string;
  failTitle: string;
  failReasons: Record<FleetFailReason, string>;
  scoreLabel: string;
  bestLabel: string;
  rankLabel: string;
  beltStatusFormed: string;
  beltStatusFailed: string;
  newBestBadge: string;
  challengeLinkBtn: string;
  challengeCopied: string;
  resultCardBtn: string;
  resultCardCopied: string;
  nextStageBtn: string;
  retrySameBtn: string;
  allClearedNote: string;
  beltsFormedCount: (n: number) => string;
  rankDesc: Record<FleetRank, string>;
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
  webglFallbackBody: string;
}

export const STAR_FLEET_COPY: Record<Locale, StarFleetCopy> = {
  ko: {
    title: '초거대 우주전함 함대',
    subtitle: '함대를 궤도에 배치해 고리를 완성하고, 행성 파편으로 위성 띠를 만들어요.',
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
    ringProgress: (pct, d, t) => `고리 완성 ${pct}% (${d}/${t})`,
    hullLabel: '함대 내구',
    pulsesLabel: '남은 기동',
    formationTitle: '편대 대형',
    formations: { equatorial: '적도 편대', polar: '극지 편대', cross: '교차 편대' },
    formationShort: { equatorial: '적도', polar: '극지', cross: '교차' },
    sectorLabel: (n) => `${n}번 궤도`,
    sectorLocked: '고리 고정됨',
    sectorHazard: '위험 구역',
    sectorNextHazard: '다음 위험',
    sectorBonus: '공명 보너스',
    sectorStrict: '대형 일치 필수',
    deployBtn: (n) => `${n}번 궤도 배치`,
    stabilizeBtn: '궤도 정비 (+내구)',
    cameraTitle: '카메라 시야',
    cameraClose: '기함 근접',
    cameraRing: '궤도 고리',
    cameraSystem: '항성계 전체',
    lodLabels: { closeup: '근접 세부', formation: '편대 전개', cluster: '원거리 군집' },
    lodInstances: (shown, total) => `${shown}묶음 · ${total}척`,
    hintReady: '붉은 위험 구역을 피해 빈 궤도 칸에 편대를 배치하세요.',
    hintHazard: '위험 구역과 충돌했어요! 붉은 구역을 피해 배치하거나 정비하세요.',
    hintMismatch: '공명 대형이 맞지 않아 튕겨 나왔어요! 칸에 적힌 대형으로 바꾸세요.',
    hintHarmonic: '완벽한 대형 일치예요! 추가 함선이 합류했어요.',
    hintOvercharge: '공명 보너스 성공! 기동 횟수 1회를 돌려받았어요.',
    hintStabilized: '안전 궤도에서 함대를 정비해 내구를 회복했어요.',
    hintRingComplete: '고리가 완성되었어요! 행성 파편이 위성 띠로 모이고 있어요.',
    hintBeltIntro: '줌을 움직여 기함 근접부터 항성계 전체까지 위성 띠를 살펴보세요.',
    clearTitle: '위성 띠 재편 완료!',
    failTitle: '포위 고리가 무너졌어요',
    failReasons: {
      hull_breach: '위험 구역 충격으로 함대 내구가 모두 소진되었어요.',
      out_of_pulses: '남은 기동 횟수로 고리를 닫을 수 없어요.',
    },
    scoreLabel: '점수',
    bestLabel: '최고',
    rankLabel: '등급',
    beltStatusFormed: '위성 띠 안정화 완료',
    beltStatusFailed: '고리 미완성',
    newBestBadge: '새 기록',
    challengeLinkBtn: '같은 판 도전 링크',
    challengeCopied: '도전 링크를 복사했어요!',
    resultCardBtn: '결과 카드 복사',
    resultCardCopied: '결과 카드를 복사했어요!',
    nextStageBtn: '다음 단계로',
    retrySameBtn: '같은 판 다시 하기',
    allClearedNote: '12단계 성계 대함대 작전을 모두 마쳤어요!',
    beltsFormedCount: (n) => `위성 띠 ${n}개 완성`,
    rankDesc: { S: '완벽한 공명 지휘', A: '정밀한 고리 포위', B: '안정적인 위성 재편', C: '작전 완수' },
    shareCardText: ({ stage, seed, rank, stars, score, ships, url }) =>
      `[초거대 우주전함 함대] ${stage}단계 (#${seed}) · 등급 ${rank} (${stars})\n점수 ${score.toLocaleString('ko')} · 최종 함대 ${ships.toLocaleString('ko')}척 · 위성 띠 완성\n같은 판 도전: ${url}`,
    webglFallbackTitle: 'WebGL 2 화면을 열 수 없어요',
    webglFallbackBody: '이 브라우저에서는 3D 궤도 뷰를 표시할 수 없어요. 아래 전술 패널로 단계를 진행할 수 있어요.',
  },
  en: {
    title: 'Orbit Fleet',
    subtitle: 'Command warships into an orbital ring and reform planetary shards into a satellite belt.',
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
    ringProgress: (pct, d, t) => `Ring ${pct}% (${d}/${t})`,
    hullLabel: 'Fleet hull',
    pulsesLabel: 'Pulses left',
    formationTitle: 'Formation',
    formations: { equatorial: 'Equatorial', polar: 'Polar', cross: 'Cross-Orbit' },
    formationShort: { equatorial: 'EQ', polar: 'PL', cross: 'CR' },
    sectorLabel: (n) => `Arc ${n}`,
    sectorLocked: 'Locked',
    sectorHazard: 'Hazard',
    sectorNextHazard: 'Next hazard',
    sectorBonus: 'Bonus arc',
    sectorStrict: 'Match stance',
    deployBtn: (n) => `Deploy to Arc ${n}`,
    stabilizeBtn: 'Stabilize (+Hull)',
    cameraTitle: 'Camera range',
    cameraClose: 'Flagship',
    cameraRing: 'Orbit ring',
    cameraSystem: 'Star system',
    lodLabels: { closeup: 'Detail LOD0', formation: 'Fleet LOD1', cluster: 'Cluster LOD2' },
    lodInstances: (shown, total) => `${shown} groups · ${total} ships`,
    hintReady: 'Avoid red hazard arcs and deploy squadrons into open orbital sectors.',
    hintHazard: 'Hazard impact! Pick a clear arc or stabilize to let the shear pass.',
    hintMismatch: 'Formation mismatch bounced the squadron! Match the sector stance first.',
    hintHarmonic: 'Harmonic formation match! Extra warships joined the ring.',
    hintOvercharge: 'Overcharge resonance! Regained 1 command pulse.',
    hintStabilized: 'Fleet stabilized in safe orbit and repaired hull integrity.',
    hintRingComplete: 'Ring complete! Planetary debris is forming a satellite belt.',
    hintBeltIntro: 'Zoom smoothly from the flagship hull out to the full star system.',
    clearTitle: 'Satellite belt formed!',
    failTitle: 'Orbital ring lost',
    failReasons: {
      hull_breach: 'Fleet hull integrity dropped to zero under hazard shear.',
      out_of_pulses: 'Not enough command pulses remain to close the ring.',
    },
    scoreLabel: 'Score',
    bestLabel: 'Best',
    rankLabel: 'Rank',
    beltStatusFormed: 'Satellite belt stable',
    beltStatusFailed: 'Ring incomplete',
    newBestBadge: 'New best',
    challengeLinkBtn: 'Copy challenge link',
    challengeCopied: 'Challenge link copied!',
    resultCardBtn: 'Copy result card',
    resultCardCopied: 'Result card copied!',
    nextStageBtn: 'Next stage',
    retrySameBtn: 'Retry same board',
    allClearedNote: 'All 12 System Armada stages cleared!',
    beltsFormedCount: (n) => `${n} belts formed`,
    rankDesc: { S: 'Flawless harmonic command', A: 'Precision encirclement', B: 'Steady belt formation', C: 'Operation complete' },
    shareCardText: ({ stage, seed, rank, stars, score, ships, url }) =>
      `[Orbit Fleet] Stage ${stage} (#${seed}) · Rank ${rank} (${stars})\nScore ${score.toLocaleString('en')} · ${ships.toLocaleString('en')} ships · Satellite belt formed\nChallenge same board: ${url}`,
    webglFallbackTitle: 'WebGL 2 viewport unavailable',
    webglFallbackBody: 'This browser cannot open the 3D WebGL 2 canvas. You can still command every stage below.',
  },
  ja: {
    title: '超巨大宇宙艦隊',
    subtitle: '艦隊を軌道に展開してリングを完成させ、惑星の破片を衛星帯へ再編します。',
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
    ringProgress: (pct, d, t) => `リング完成 ${pct}% (${d}/${t})`,
    hullLabel: '艦隊耐久',
    pulsesLabel: '残り機動',
    formationTitle: '編隊陣形',
    formations: { equatorial: '赤道編隊', polar: '極軌道編隊', cross: '交差編隊' },
    formationShort: { equatorial: '赤道', polar: '極軌', cross: '交差' },
    sectorLabel: (n) => `区画 ${n}`,
    sectorLocked: '固定済み',
    sectorHazard: '危険域',
    sectorNextHazard: '次の危険',
    sectorBonus: '共鳴ボーナス',
    sectorStrict: '陣形一致必須',
    deployBtn: (n) => `区画 ${n} へ展開`,
    stabilizeBtn: '軌道整備 (+耐久)',
    cameraTitle: 'カメラ距離',
    cameraClose: '旗艦近接',
    cameraRing: '軌道リング',
    cameraSystem: '恒星系全体',
    lodLabels: { closeup: '近接詳細', formation: '編隊展開', cluster: '遠距離群集' },
    lodInstances: (shown, total) => `${shown}群 · ${total}隻`,
    hintReady: '赤い危険域を避けて空いた軌道区画へ艦隊を展開しましょう。',
    hintHazard: '危険域と接触しました。安全な区画を選ぶか整備でやり過ごしましょう。',
    hintMismatch: '陣形が合わず弾かれました。区画の指定陣形に合わせてください。',
    hintHarmonic: '陣形が完全一致し、増援艦が合流しました。',
    hintOvercharge: '共鳴ボーナス達成！機動回数が1回復しました。',
    hintStabilized: '安全軌道で整備し、艦隊耐久を回復しました。',
    hintRingComplete: 'リング完成！惑星の破片が衛星帯へと集まっています。',
    hintBeltIntro: 'ズームで旗艦の近接から恒星系全体まで見渡せます。',
    clearTitle: '衛星帯の再編完了！',
    failTitle: '包囲リングが崩壊しました',
    failReasons: {
      hull_breach: '危険域の衝撃で艦隊耐久が尽きました。',
      out_of_pulses: '残りの機動回数ではリングを閉じられません。',
    },
    scoreLabel: 'スコア',
    bestLabel: '最高',
    rankLabel: 'ランク',
    beltStatusFormed: '衛星帯の安定完了',
    beltStatusFailed: 'リング未完成',
    newBestBadge: '新記録',
    challengeLinkBtn: '同じ盤の挑戦リンク',
    challengeCopied: '挑戦リンクをコピーしました！',
    resultCardBtn: '結果カードをコピー',
    resultCardCopied: '結果カードをコピーしました！',
    nextStageBtn: '次のステージへ',
    retrySameBtn: '同じ盤をやり直す',
    allClearedNote: '全12ステージの恒星系作戦を完遂しました！',
    beltsFormedCount: (n) => `衛星帯 ${n}個形成`,
    rankDesc: { S: '完璧な共鳴指揮', A: '精密なリング包囲', B: '安定した衛星再編', C: '作戦完了' },
    shareCardText: ({ stage, seed, rank, stars, score, ships, url }) =>
      `[超巨大宇宙艦隊] ステージ${stage} (#${seed}) · ランク${rank} (${stars})\nスコア ${score.toLocaleString('ja')} · ${ships.toLocaleString('ja')}隻 · 衛星帯完成\n同じ盤に挑戦: ${url}`,
    webglFallbackTitle: 'WebGL 2 画面を開けません',
    webglFallbackBody: 'この環境では3D軌道表示を利用できません。下の戦術パネルで全ステージを進行できます。',
  },
  zh: {
    title: '太空巨舰队',
    subtitle: '指挥战舰编队闭合轨道圆环，让裂解的行星碎片重组成卫星带。',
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
    ringProgress: (pct, d, t) => `圆环进度 ${pct}% (${d}/${t})`,
    hullLabel: '舰队耐久',
    pulsesLabel: '剩余机动',
    formationTitle: '编队阵型',
    formations: { equatorial: '赤道编队', polar: '极地编队', cross: '交叉编队' },
    formationShort: { equatorial: '赤道', polar: '极地', cross: '交叉' },
    sectorLabel: (n) => `${n} 号扇区`,
    sectorLocked: '已锁定',
    sectorHazard: '危险区',
    sectorNextHazard: '下轮危险',
    sectorBonus: '共振奖励',
    sectorStrict: '需匹配阵型',
    deployBtn: (n) => `部署至 ${n} 号扇区`,
    stabilizeBtn: '轨道整备 (+耐久)',
    cameraTitle: '镜头视距',
    cameraClose: '旗舰近景',
    cameraRing: '轨道圆环',
    cameraSystem: '恒星系全景',
    lodLabels: { closeup: '近景细节', formation: '编队展开', cluster: '远距集群' },
    lodInstances: (shown, total) => `${shown} 集群 · ${total} 艘`,
    hintReady: '避开红色危险区，将编队部署到空闲轨道扇区。',
    hintHazard: '撞上危险区！请选择安全扇区或整备等待危险掠过。',
    hintMismatch: '阵型不匹配被弹回！请先切换为扇区指定的阵型。',
    hintHarmonic: '完美共振匹配！更多增援战舰已加入轨道环。',
    hintOvercharge: '共振充能成功！恢复 1 次机动指令。',
    hintStabilized: '舰队在安全轨道完成整备，耐久已恢复。',
    hintRingComplete: '轨道圆环闭合！行星碎片正在重组成卫星带。',
    hintBeltIntro: '拖动缩放滑块，从旗舰近景一路拉远至整个恒星系。',
    clearTitle: '卫星带重组完成！',
    failTitle: '轨道圆环失守',
    failReasons: {
      hull_breach: '危险区冲击耗尽了舰队耐久。',
      out_of_pulses: '剩余机动次数不足以闭合圆环。',
    },
    scoreLabel: '得分',
    bestLabel: '最高',
    rankLabel: '评级',
    beltStatusFormed: '卫星带已稳定',
    beltStatusFailed: '圆环未闭合',
    newBestBadge: '新纪录',
    challengeLinkBtn: '复制同局挑战链接',
    challengeCopied: '挑战链接已复制！',
    resultCardBtn: '复制战绩卡',
    resultCardCopied: '战绩卡已复制！',
    nextStageBtn: '下一关',
    retrySameBtn: '重玩本局',
    allClearedNote: '已通关全部 12 关恒星系大舰队作战！',
    beltsFormedCount: (n) => `已成型 ${n} 条卫星带`,
    rankDesc: { S: '完美共振指挥', A: '精密轨道合围', B: '稳健卫星重组', C: '作战完成' },
    shareCardText: ({ stage, seed, rank, stars, score, ships, url }) =>
      `[太空巨舰队] 第${stage}关 (#${seed}) · 评级 ${rank} (${stars})\n得分 ${score.toLocaleString('zh')} · ${ships.toLocaleString('zh')} 艘战舰 · 卫星带成型\n同局挑战: ${url}`,
    webglFallbackTitle: '无法启动 WebGL 2 画面',
    webglFallbackBody: '当前浏览器暂不支持 3D 轨道画面，您仍可通过下方战术面板游玩全部关卡。',
  },
  fr: {
    title: 'Flotte orbitale',
    subtitle: 'Placez votre flotte pour fermer l’anneau orbital et réorganiser la planète en ceinture de satellites.',
    startBtn: 'Lancer la flotte',
    resumeBtn: 'Reprendre le commandement',
    stageSelect: 'Secteurs',
    stageLabel: (n) => `Étape ${n}`,
    chapters: ['Orbite d’avant-garde', 'Anneau de résonance', 'Armada stellaire'],
    seedLabel: (s) => `Graine #${s}`,
    newBoard: 'Nouvelle partie aléatoire',
    backToMap: 'Étapes',
    restart: 'Recommencer',
    mute: 'Couper le son',
    unmute: 'Activer le son',
    fullscreen: 'Plein écran',
    exitFullscreen: 'Réduire',
    shipsUnit: (c) => `${c} vaisseaux`,
    ringProgress: (pct, d, t) => `Anneau ${pct}% (${d}/${t})`,
    hullLabel: 'Coque',
    pulsesLabel: 'Ordres restants',
    formationTitle: 'Formation',
    formations: { equatorial: 'Équatoriale', polar: 'Polaire', cross: 'Croisée' },
    formationShort: { equatorial: 'ÉQ', polar: 'PL', cross: 'CR' },
    sectorLabel: (n) => `Arc ${n}`,
    sectorLocked: 'Verrouillé',
    sectorHazard: 'Danger',
    sectorNextHazard: 'Danger suivant',
    sectorBonus: 'Arc bonus',
    sectorStrict: 'Formation requise',
    deployBtn: (n) => `Déployer sur l’arc ${n}`,
    stabilizeBtn: 'Stabiliser (+Coque)',
    cameraTitle: 'Zoom continu',
    cameraClose: 'Vaisseau amiral',
    cameraRing: 'Anneau orbital',
    cameraSystem: 'Système entier',
    lodLabels: { closeup: 'Détail LOD0', formation: 'Flotte LOD1', cluster: 'Groupes LOD2' },
    lodInstances: (shown, total) => `${shown} groupes · ${total} vaisseaux`,
    hintReady: 'Évitez les arcs rouges et déployez la flotte sur un secteur libre.',
    hintHazard: 'Impact de cisaillement ! Choisissez un arc sûr ou stabilisez.',
    hintMismatch: 'Formation inadaptée ! Alignez d’abord la formation demandée.',
    hintHarmonic: 'Accord harmonique parfait ! Des renforts rejoignent l’anneau.',
    hintOvercharge: 'Résonance bonus ! +1 ordre de manœuvre récupéré.',
    hintStabilized: 'Flotte stabilisée en orbite sûre et coque réparée.',
    hintRingComplete: 'Anneau complet ! Les fragments forment une ceinture de satellites.',
    hintBeltIntro: 'Zoomez sans coupure du vaisseau amiral au système stellaire entier.',
    clearTitle: 'Ceinture de satellites formée !',
    failTitle: 'Anneau orbital rompu',
    failReasons: {
      hull_breach: 'La coque de la flotte a cédé face aux zones de danger.',
      out_of_pulses: 'Il ne reste plus assez d’ordres pour refermer l’anneau.',
    },
    scoreLabel: 'Score',
    bestLabel: 'Record',
    rankLabel: 'Rang',
    beltStatusFormed: 'Ceinture stabilisée',
    beltStatusFailed: 'Anneau incomplet',
    newBestBadge: 'Nouveau record',
    challengeLinkBtn: 'Lien de défi (même partie)',
    challengeCopied: 'Lien de défi copié !',
    resultCardBtn: 'Copier la carte résultat',
    resultCardCopied: 'Carte résultat copiée !',
    nextStageBtn: 'Étape suivante',
    retrySameBtn: 'Rejouer cette graine',
    allClearedNote: 'Toutes les 12 étapes de l’armada stellaire sont réussies !',
    beltsFormedCount: (n) => `${n} ceintures formées`,
    rankDesc: { S: 'Commandement harmonique parfait', A: 'Encerclement précis', B: 'Ceinture stabilisée', C: 'Mission accomplie' },
    shareCardText: ({ stage, seed, rank, stars, score, ships, url }) =>
      `[Flotte orbitale] Étape ${stage} (#${seed}) · Rang ${rank} (${stars})\nScore ${score.toLocaleString('fr')} · ${ships.toLocaleString('fr')} vaisseaux · Ceinture formée\nDéfier la même partie : ${url}`,
    webglFallbackTitle: 'Vue WebGL 2 indisponible',
    webglFallbackBody: 'Ce navigateur ne peut pas afficher la scène 3D WebGL 2. Vous pouvez tout de même commander chaque étape ci-dessous.',
  },
  es: {
    title: 'Flota orbital',
    subtitle: 'Guía a la flota para cerrar el anillo orbital y reorganizar los fragmentos en un cinturón de satélites.',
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
    ringProgress: (pct, d, t) => `Anillo ${pct}% (${d}/${t})`,
    hullLabel: 'Casco',
    pulsesLabel: 'Órdenes',
    formationTitle: 'Formación',
    formations: { equatorial: 'Ecuatorial', polar: 'Polar', cross: 'Cruzada' },
    formationShort: { equatorial: 'EC', polar: 'PL', cross: 'CR' },
    sectorLabel: (n) => `Arco ${n}`,
    sectorLocked: 'Fijado',
    sectorHazard: 'Peligro',
    sectorNextHazard: 'Siguiente peligro',
    sectorBonus: 'Arco bono',
    sectorStrict: 'Requiere formación',
    deployBtn: (n) => `Desplegar en arco ${n}`,
    stabilizeBtn: 'Estabilizar (+Casco)',
    cameraTitle: 'Zoom continuo',
    cameraClose: 'Nave insignia',
    cameraRing: 'Anillo orbital',
    cameraSystem: 'Sistema estelar',
    lodLabels: { closeup: 'Detalle LOD0', formation: 'Flota LOD1', cluster: 'Grupos LOD2' },
    lodInstances: (shown, total) => `${shown} grupos · ${total} naves`,
    hintReady: 'Evita los arcos rojos de peligro y despliega tu flota en sectores libres.',
    hintHazard: '¡Impacto en zona de peligro! Elige un arco libre o estabiliza.',
    hintMismatch: '¡Formación incompatible! Cambia primero a la formación del sector.',
    hintHarmonic: '¡Coincidencia armónica perfecta! Se suman naves de refuerzo.',
    hintOvercharge: '¡Resonancia extra! Recuperaste 1 orden de maniobra.',
    hintStabilized: 'Flota estabilizada en órbita segura y casco reparado.',
    hintRingComplete: '¡Anillo completo! Los fragmentos forman un cinturón de satélites.',
    hintBeltIntro: 'Aleja el zoom sin cortes desde la nave insignia hasta todo el sistema.',
    clearTitle: '¡Cinturón de satélites formado!',
    failTitle: 'Anillo orbital perdido',
    failReasons: {
      hull_breach: 'El casco de la flota se agotó por los impactos de peligro.',
      out_of_pulses: 'No quedan suficientes órdenes para cerrar el anillo.',
    },
    scoreLabel: 'Puntos',
    bestLabel: 'Récord',
    rankLabel: 'Rango',
    beltStatusFormed: 'Cinturón estable',
    beltStatusFailed: 'Anillo incompleto',
    newBestBadge: 'Nuevo récord',
    challengeLinkBtn: 'Copiar enlace de reto',
    challengeCopied: '¡Enlace de reto copiado!',
    resultCardBtn: 'Copiar tarjeta resultado',
    resultCardCopied: '¡Tarjeta resultado copiada!',
    nextStageBtn: 'Siguiente etapa',
    retrySameBtn: 'Repetir tablero',
    allClearedNote: '¡Superaste las 12 etapas de la Armada estelar!',
    beltsFormedCount: (n) => `${n} cinturones formados`,
    rankDesc: { S: 'Mando armónico impecable', A: 'Cerco orbital preciso', B: 'Cinturón estabilizado', C: 'Operación cumplida' },
    shareCardText: ({ stage, seed, rank, stars, score, ships, url }) =>
      `[Flota orbital] Etapa ${stage} (#${seed}) · Rango ${rank} (${stars})\nPuntos ${score.toLocaleString('es')} · ${ships.toLocaleString('es')} naves · Cinturón formado\nReto en el mismo tablero: ${url}`,
    webglFallbackTitle: 'Vista WebGL 2 no disponible',
    webglFallbackBody: 'Este navegador no puede abrir la escena 3D WebGL 2. Aún puedes jugar todas las etapas abajo.',
  },
};
