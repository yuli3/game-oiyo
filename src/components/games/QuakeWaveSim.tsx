import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Activity,
  AlertTriangle,
  Clapperboard,
  Download,
  ExternalLink,
  Layers,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Square,
  Target,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { Locale } from "../../lib/i18n";
import {
  KOREA_BOUNDS,
  KOREA_CITIES,
  canvasToGeo,
  computeViewportTransform,
  geoToCanvas,
  type GeoPoint,
  type ViewportTransform,
} from "../../lib/games/korea-map-data";
import {
  OFFICIAL_LINKS,
  QUAKE_PRESETS,
  clampDepthKm,
  clampMagnitude,
  evaluateStationReport,
  type QuakePresetId,
  type StationQuakeReport,
} from "../../lib/games/quake-wave";
import {
  QuakeWaveWebGlRenderer,
  drawSeismicOverlay,
} from "../../lib/games/quake-wave-renderer";
import { createCuePlayer, type CuePlayer, type CueTable } from "../../lib/games/game-audio";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";

export interface QuakeWaveSimProps {
  locale: Locale;
}

type MapToolMode = "epicenter" | "city";
type RecordDurationSec = 30 | 45 | 60;
type SpeedOption = 1 | 2 | 5;
type QuakeCue = "tap" | "trigger" | "pArrive" | "sArrive";

const QUAKE_CUES: CueTable<QuakeCue> = {
  tap: [[0, 680, 0.035, 0.02]],
  trigger: [
    [0, 140, 0.14, 0.04],
    [60, 96, 0.18, 0.04],
  ],
  pArrive: [
    [0, 1180, 0.07, 0.03],
    [85, 1480, 0.09, 0.03],
  ],
  sArrive: [
    [0, 120, 0.16, 0.05],
    [90, 92, 0.2, 0.05],
    [190, 74, 0.24, 0.045],
  ],
};

interface Copy {
  disclaimerBadge: string;
  disclaimerText: string;
  safetyLinkLabel: string;
  mapToolEpicenter: string;
  mapToolCity: string;
  cinema: string;
  standard: string;
  heatmapOn: string;
  heatmapOff: string;
  soundOn: string;
  soundOff: string;
  triggerQuake: string;
  pause: string;
  play: string;
  speedLabel: string;
  timelineLabel: string;
  magLabel: string;
  depthLabel: string;
  targetCityLabel: string;
  epicenterLabel: string;
  epicentralDistLabel: string;
  pArrivalLabel: string;
  sArrivalLabel: string;
  spGapLabel: string;
  predictedMmiLabel: string;
  estPgaLabel: string;
  cityTableTitle: string;
  cityColName: string;
  cityColDist: string;
  cityColP: string;
  cityColS: string;
  cityColGap: string;
  cityColMmi: string;
  recordTitle: string;
  recordDurationLabel: string;
  recordStart: string;
  recordStop: string;
  recordReady: string;
  recordRunning: string;
  recordDownload: string;
  recordUnsupported: string;
  recordHint: string;
  modelTitle: string;
  modelFormula: string;
  modelSimplifications: readonly [string, string, string];
  sourcesTitle: string;
  kmaOriginLabel: string;
  kmaDepthLabel: string;
  kmaObservedLabel: string;
  kmaSourceLink: string;
  kmaSearchLink: string;
  kmaIntensityLink: string;
  mapHintEpicenter: string;
  mapHintCity: string;
  webglFallback: string;
  overlayP: string;
  overlayS: string;
  overlayMmi: string;
  overlaySeismo: string;
  overlayDisclaimerShort: string;
  phaseLabels: {
    waiting: string;
    pArrived: string;
    sShaking: string;
    passed: string;
  };
}

const COPY: Record<Locale, Copy> = {
  ko: {
    disclaimerBadge: "교육용 시뮬레이션",
    disclaimerText:
      "이 화면은 실제 지진 경보나 예측이 아니에요. 실제 지진 정보는 기상청, 행동요령은 국민재난안전포털에서 확인해 주세요.",
    safetyLinkLabel: "국민재난안전포털 지진 행동요령",
    mapToolEpicenter: "진앙 찍기",
    mapToolCity: "동네 고르기",
    cinema: "9:16 촬영",
    standard: "일반 화면",
    heatmapOn: "진도 분포 켜짐",
    heatmapOff: "진도 분포 꺼짐",
    soundOn: "소리 켜짐",
    soundOff: "음소거",
    triggerQuake: "처음부터 발생",
    pause: "일시정지",
    play: "재생",
    speedLabel: "재생 배속",
    timelineLabel: "경과 시간",
    magLabel: "규모 (M)",
    depthLabel: "진원 깊이",
    targetCityLabel: "내 동네 선택",
    epicenterLabel: "현재 진앙",
    epicentralDistLabel: "진앙 거리",
    pArrivalLabel: "P파 도달",
    sArrivalLabel: "S파 도달",
    spGapLabel: "S-P 여유 시간",
    predictedMmiLabel: "예상 진도 (MMI)",
    estPgaLabel: "추정 최대지반가속도",
    cityTableTitle: "주요 도시별 P파·S파 도달 시간과 예상 진도",
    cityColName: "동네",
    cityColDist: "거리",
    cityColP: "P파",
    cityColS: "S파",
    cityColGap: "S-P 여유",
    cityColMmi: "예상 진도",
    recordTitle: "9:16 쇼츠 녹화 (30~60초)",
    recordDurationLabel: "녹화 길이",
    recordStart: "처음부터 녹화 시작",
    recordStop: "녹화 중지",
    recordReady: "9:16 세로 화면을 WebM 영상으로 바로 저장할 수 있어요.",
    recordRunning: "녹화 중",
    recordDownload: "녹화 영상(.webm) 저장",
    recordUnsupported: "이 브라우저에서는 영상 녹화(MediaRecorder)를 지원하지 않아요. 9:16 화면으로 맞춰 화면 녹화를 이용해 주세요.",
    recordHint: "녹화를 누르면 경과 시간 0초부터 지진파를 다시 발생시켜 깔끔한 9:16 영상을 만들어요.",
    modelTitle: "계산 근거와 단순화한 부분",
    modelFormula:
      "속도는 한반도 지각 평균 근사(P파 6.0 km/s, S파 3.5 km/s)와 3차원 진원거리 R=√(D²+h²)를 쓰고, 예상 진도는 공개된 Allen·Wald·Worden(2012) 감쇠식과 기상청 계기진도(MMI) 가속도 표를 적용했어요.",
    modelSimplifications: [
      "지각을 균질한 단일 매질로 가정했어요. 실제 지하 단층 구조·모호면 굴절에 따라 도달 시각이 몇 초 달라질 수 있어요.",
      "점 진원(point source) 가정이라 단층 파열 방향성이나 연약 지반 증폭(Vs30)·액상화는 반영하지 않았어요.",
      "예시 지진(2016 경주·2017 포항)의 공식 수치와 실제 관측 진도는 기상청 지진 아카이브 원문과 함께 확인해 주세요.",
    ],
    sourcesTitle: "공식 자료 출처",
    kmaOriginLabel: "발생 시각",
    kmaDepthLabel: "깊이 참고",
    kmaObservedLabel: "공식 관측 최대 진도",
    kmaSourceLink: "기상청 공식 지진 기록",
    kmaSearchLink: "기상청 국내지진 조회",
    kmaIntensityLink: "기상청 진도 등급표",
    mapHintEpicenter: "지도를 눌러 진앙을 옮겨 보세요",
    mapHintCity: "지도의 도시 근처를 눌러 동네를 골라 보세요",
    webglFallback: "이 브라우저에서는 WebGL 2를 사용할 수 없어요.",
    overlayP: "P파",
    overlayS: "S파",
    overlayMmi: "진도",
    overlaySeismo: "실시간 지진계",
    overlayDisclaimerShort: "교육용 시뮬레이션 · 실제 지진 경보 아님 (기상청·국민재난안전포털 참고)",
    phaseLabels: {
      waiting: "도달 전 대기",
      pArrived: "P파 도달 · S파 접근 중",
      sShaking: "S파 흔들림 진행 중",
      passed: "주요 파동 통과",
    },
  },
  en: {
    disclaimerBadge: "Educational Simulation",
    disclaimerText:
      "This is NOT a real earthquake warning or prediction. Check KMA for live alerts and the National Disaster and Safety Portal for safety actions.",
    safetyLinkLabel: "Earthquake Safety Guide (SafeKorea)",
    mapToolEpicenter: "Place Epicenter",
    mapToolCity: "Pick City",
    cinema: "9:16 Shorts",
    standard: "Standard",
    heatmapOn: "Intensity Map On",
    heatmapOff: "Intensity Map Off",
    soundOn: "Audio On",
    soundOff: "Muted",
    triggerQuake: "Replay Quake",
    pause: "Pause",
    play: "Play",
    speedLabel: "Playback Speed",
    timelineLabel: "Elapsed Time",
    magLabel: "Magnitude (M)",
    depthLabel: "Focal Depth",
    targetCityLabel: "Selected City",
    epicenterLabel: "Epicenter",
    epicentralDistLabel: "Epicentral Dist.",
    pArrivalLabel: "P-Wave Arrival",
    sArrivalLabel: "S-Wave Arrival",
    spGapLabel: "S-P Lead Time",
    predictedMmiLabel: "Predicted MMI",
    estPgaLabel: "Estimated PGA",
    cityTableTitle: "P/S Arrival Times & Predicted Intensity by City",
    cityColName: "City",
    cityColDist: "Dist.",
    cityColP: "P-Wave",
    cityColS: "S-Wave",
    cityColGap: "S-P Gap",
    cityColMmi: "Est. MMI",
    recordTitle: "9:16 Shorts Recording (30–60s)",
    recordDurationLabel: "Duration",
    recordStart: "Start Recording from T=0",
    recordStop: "Stop Recording",
    recordReady: "Capture the 9:16 vertical stage directly as a WebM video clip.",
    recordRunning: "Recording",
    recordDownload: "Download .webm Video",
    recordUnsupported: "MediaRecorder is unavailable in this browser. Use screen recording in 9:16 framing mode.",
    recordHint: "Starting a recording automatically resets T=0 so you get a clean 30–60s Shorts clip.",
    modelTitle: "Published Model & Simplifications",
    modelFormula:
      "Uses uniform Korean crustal velocities (P = 6.0 km/s, S = 3.5 km/s) over 3D hypocentral distance R=√(D²+h²), with the Allen, Wald & Worden (2012) MMI attenuation equation and KMA instrumental intensity PGA scale.",
    modelSimplifications: [
      "Assumes a uniform isotropic crust; real layered geology and Moho refractions shift arrival times by several seconds.",
      "Models a point source without finite-fault directivity, soft-soil amplification (Vs30), or liquefaction.",
      "Always verify historical records and live bulletins directly at the official KMA archive.",
    ],
    sourcesTitle: "Official Sources",
    kmaOriginLabel: "Origin Time",
    kmaDepthLabel: "Depth Note",
    kmaObservedLabel: "Official Max MMI",
    kmaSourceLink: "KMA Official Event Archive",
    kmaSearchLink: "KMA Domestic Quake Search",
    kmaIntensityLink: "KMA MMI Intensity Scale",
    mapHintEpicenter: "Tap anywhere on the map to move the epicenter",
    mapHintCity: "Tap near a city to monitor its arrival countdown",
    webglFallback: "WebGL 2 is unavailable in this browser.",
    overlayP: "P-wave",
    overlayS: "S-wave",
    overlayMmi: "MMI",
    overlaySeismo: "Live Seismograph",
    overlayDisclaimerShort: "Educational simulation · Not a live warning (KMA / SafeKorea)",
    phaseLabels: {
      waiting: "Waiting for waves",
      pArrived: "P-wave arrived · S approaching",
      sShaking: "S-wave shaking",
      passed: "Main wave passed",
    },
  },
  ja: {
    disclaimerBadge: "教育用シミュレーション",
    disclaimerText:
      "これは実際の地震警報や予知ではありません。公式情報は韓国気象庁、防災行動は国民災難安全ポータルをご確認ください。",
    safetyLinkLabel: "国民災難安全ポータル 地震行動要領",
    mapToolEpicenter: "震央を置く",
    mapToolCity: "街を選ぶ",
    cinema: "9:16 撮影",
    standard: "通常表示",
    heatmapOn: "震度分布 ON",
    heatmapOff: "震度分布 OFF",
    soundOn: "音声 ON",
    soundOff: "ミュート",
    triggerQuake: "最初から再生",
    pause: "一時停止",
    play: "再生",
    speedLabel: "再生速度",
    timelineLabel: "経過時間",
    magLabel: "マグニチュード",
    depthLabel: "震源の深さ",
    targetCityLabel: "観測する街",
    epicenterLabel: "現在の震央",
    epicentralDistLabel: "震央距離",
    pArrivalLabel: "P波到達",
    sArrivalLabel: "S波到達",
    spGapLabel: "初期微動継続(S-P)",
    predictedMmiLabel: "予想震度 (MMI)",
    estPgaLabel: "推定最大加速度",
    cityTableTitle: "主要都市のP波・S波到達時間と予想震度",
    cityColName: "都市",
    cityColDist: "距離",
    cityColP: "P波",
    cityColS: "S波",
    cityColGap: "S-P時間",
    cityColMmi: "予想震度",
    recordTitle: "9:16 ショート録画 (30〜60秒)",
    recordDurationLabel: "録画時間",
    recordStart: "T=0から録画開始",
    recordStop: "録画停止",
    recordReady: "9:16縦画面をそのままWebM動画として保存できます。",
    recordRunning: "録画中",
    recordDownload: "動画(.webm)を保存",
    recordUnsupported: "このブラウザでは録画機能(MediaRecorder)を利用できません。",
    recordHint: "録画開始と同時に0秒から地震波を再生し、縦型クリップを作成します。",
    modelTitle: "計算根拠と簡略化した点",
    modelFormula:
      "均質地殻近似（P波 6.0 km/s・S波 3.5 km/s）と3次元震源距離を用い、Allen・Wald・Worden (2012) のMMI減衰式および韓国気象庁の計器震度表を適用しています。",
    modelSimplifications: [
      "地殻を均質な単層と仮定しているため、実際の層構造や屈折により到達秒数は数秒前後します。",
      "点震源モデルのため、断層破壊の指向性や軟弱地盤増幅(Vs30)・液状化は含みません。",
      "過去の地震記録は韓国気象庁の公式アーカイブもあわせてご確認ください。",
    ],
    sourcesTitle: "公式出典",
    kmaOriginLabel: "発生時刻",
    kmaDepthLabel: "深さの補足",
    kmaObservedLabel: "公式観測最大震度",
    kmaSourceLink: "韓国気象庁 公式記録",
    kmaSearchLink: "韓国気象庁 国内地震検索",
    kmaIntensityLink: "韓国気象庁 震度等級表",
    mapHintEpicenter: "地図をタップして震央を移動できます",
    mapHintCity: "都市の近くをタップして観測地点を変更します",
    webglFallback: "このブラウザではWebGL 2を利用できません。",
    overlayP: "P波",
    overlayS: "S波",
    overlayMmi: "震度",
    overlaySeismo: "リアルタイム地震計",
    overlayDisclaimerShort: "教育用シミュレーション・実際の警報ではありません",
    phaseLabels: {
      waiting: "到達前",
      pArrived: "P波到達・S波接近中",
      sShaking: "S波の強い揺れ",
      passed: "主要動通過",
    },
  },
  zh: {
    disclaimerBadge: "科普教学模拟",
    disclaimerText:
      "本工具并非真实地震预警或预测。实时地震信息请查看韩国气象厅，防灾避险指南请查看国民灾难安全门户。",
    safetyLinkLabel: "国民灾难安全门户 地震避险指南",
    mapToolEpicenter: "设置震中",
    mapToolCity: "选择城市",
    cinema: "9:16 拍摄",
    standard: "标准视图",
    heatmapOn: "烈度分布 开",
    heatmapOff: "烈度分布 关",
    soundOn: "声音 开",
    soundOff: "静音",
    triggerQuake: "从头播放",
    pause: "暂停",
    play: "播放",
    speedLabel: "播放倍速",
    timelineLabel: "经过时间",
    magLabel: "震级 (M)",
    depthLabel: "震源深度",
    targetCityLabel: "关注城市",
    epicenterLabel: "当前震中",
    epicentralDistLabel: "震中距",
    pArrivalLabel: "P波到达",
    sArrivalLabel: "S波到达",
    spGapLabel: "S-P 预警间隔",
    predictedMmiLabel: "预计烈度 (MMI)",
    estPgaLabel: "估算峰值加速度",
    cityTableTitle: "主要城市 P波/S波 到达时间与预计烈度",
    cityColName: "城市",
    cityColDist: "距离",
    cityColP: "P波",
    cityColS: "S波",
    cityColGap: "S-P间隔",
    cityColMmi: "预计烈度",
    recordTitle: "9:16 竖屏录制 (30~60秒)",
    recordDurationLabel: "录制时长",
    recordStart: "从0秒开始录制",
    recordStop: "停止录制",
    recordReady: "可将 9:16 竖屏画面直接导出为 WebM 短视频。",
    recordRunning: "录制中",
    recordDownload: "下载 .webm 视频",
    recordUnsupported: "当前浏览器不支持 MediaRecorder 录制，请使用系统录屏。",
    recordHint: "点击录制会自动从 T=0 重新触发地震波，便于制作竖屏短视频。",
    modelTitle: "计算依据与简化说明",
    modelFormula:
      "采用均匀地壳近似（P波 6.0 km/s、S波 3.5 km/s）与三维震源距，结合 Allen·Wald·Worden (2012) MMI 衰减公式及韩国气象厅仪器烈度表。",
    modelSimplifications: [
      "假设地壳为均匀单一介质，未计入多层折射与莫霍面变化，实际到达时间可能有数秒偏差。",
      "采用点震源模型，未包含有限断层方向性、软土场地放大(Vs30)或液化效应。",
      "历史地震参数请以韩国气象厅官方档案为准。",
    ],
    sourcesTitle: "官方资料来源",
    kmaOriginLabel: "发震时刻",
    kmaDepthLabel: "深度说明",
    kmaObservedLabel: "官方实测最大烈度",
    kmaSourceLink: "韩国气象厅官方记录",
    kmaSearchLink: "韩国气象厅国内地震查询",
    kmaIntensityLink: "韩国气象厅烈度表",
    mapHintEpicenter: "点击地图任意位置移动震中",
    mapHintCity: "点击城市附近切换观测目标",
    webglFallback: "当前浏览器不支持 WebGL 2。",
    overlayP: "P波",
    overlayS: "S波",
    overlayMmi: "烈度",
    overlaySeismo: "实时地震仪",
    overlayDisclaimerShort: "教学模拟 · 非真实地震预警（韩国气象厅/安全门户参考）",
    phaseLabels: {
      waiting: "等待波前到达",
      pArrived: "P波到达 · S波逼近",
      sShaking: "S波强烈震动中",
      passed: "主震波已通过",
    },
  },
  fr: {
    disclaimerBadge: "Simulation pédagogique",
    disclaimerText:
      "Ceci n’est PAS une alerte ni une prévision sismique réelle. Consultez la KMA pour les bulletins officiels et SafeKorea pour les consignes de sécurité.",
    safetyLinkLabel: "Consignes séisme (SafeKorea)",
    mapToolEpicenter: "Placer l’épicentre",
    mapToolCity: "Choisir la ville",
    cinema: "9:16 Shorts",
    standard: "Standard",
    heatmapOn: "Carte MMI active",
    heatmapOff: "Carte MMI masquée",
    soundOn: "Audio activé",
    soundOff: "Muet",
    triggerQuake: "Relancer",
    pause: "Pause",
    play: "Lecture",
    speedLabel: "Vitesse",
    timelineLabel: "Temps écoulé",
    magLabel: "Magnitude (M)",
    depthLabel: "Profondeur",
    targetCityLabel: "Ville suivie",
    epicenterLabel: "Épicentre",
    epicentralDistLabel: "Distance épicentrale",
    pArrivalLabel: "Arrivée onde P",
    sArrivalLabel: "Arrivée onde S",
    spGapLabel: "Délai S-P",
    predictedMmiLabel: "Intensité MMI",
    estPgaLabel: "PGA estimée",
    cityTableTitle: "Arrivée des ondes P/S et intensité estimée par ville",
    cityColName: "Ville",
    cityColDist: "Dist.",
    cityColP: "Onde P",
    cityColS: "Onde S",
    cityColGap: "Écart S-P",
    cityColMmi: "MMI",
    recordTitle: "Enregistrement 9:16 (30–60 s)",
    recordDurationLabel: "Durée",
    recordStart: "Enregistrer dès T=0",
    recordStop: "Arrêter",
    recordReady: "Capturez le cadre vertical 9:16 directement en vidéo WebM.",
    recordRunning: "Enregistrement",
    recordDownload: "Télécharger .webm",
    recordUnsupported: "MediaRecorder n’est pas disponible sur ce navigateur.",
    recordHint: "L’enregistrement relance l’onde à T=0 pour produire un clip vertical propre.",
    modelTitle: "Formules publiques et simplifications",
    modelFormula:
      "Vitesses crustales uniformes (P = 6,0 km/s, S = 3,5 km/s), distance hypocentrale 3D, loi d’atténuation Allen, Wald & Worden (2012) et échelle MMI de la KMA.",
    modelSimplifications: [
      "Croûte homogène simplifiée : la stratification réelle peut décaler l’arrivée de quelques secondes.",
      "Source ponctuelle sans directivité de faille, amplification locale des sols (Vs30) ni liquéfaction.",
      "Consultez les archives officielles de la KMA pour les paramètres historiques vérifiés.",
    ],
    sourcesTitle: "Sources officielles",
    kmaOriginLabel: "Heure d’origine",
    kmaDepthLabel: "Note profondeur",
    kmaObservedLabel: "MMI max observée",
    kmaSourceLink: "Archive officielle KMA",
    kmaSearchLink: "Recherche séismes KMA",
    kmaIntensityLink: "Échelle d’intensité KMA",
    mapHintEpicenter: "Touchez la carte pour déplacer l’épicentre",
    mapHintCity: "Touchez près d’une ville pour la suivre",
    webglFallback: "WebGL 2 est indisponible sur ce navigateur.",
    overlayP: "Onde P",
    overlayS: "Onde S",
    overlayMmi: "MMI",
    overlaySeismo: "Sismographe",
    overlayDisclaimerShort: "Simulation pédagogique · Pas une alerte réelle",
    phaseLabels: {
      waiting: "En attente",
      pArrived: "Onde P reçue · S en approche",
      sShaking: "Secousse onde S",
      passed: "Onde principale passée",
    },
  },
  es: {
    disclaimerBadge: "Simulación educativa",
    disclaimerText:
      "Esto NO es una alerta ni una predicción sísmica real. Consulta KMA para avisos oficiales y SafeKorea para medidas de seguridad.",
    safetyLinkLabel: "Guía de seguridad sísmica (SafeKorea)",
    mapToolEpicenter: "Mover epicentro",
    mapToolCity: "Elegir ciudad",
    cinema: "9:16 Shorts",
    standard: "Estándar",
    heatmapOn: "Mapa MMI activo",
    heatmapOff: "Mapa MMI oculto",
    soundOn: "Sonido activo",
    soundOff: "Silencio",
    triggerQuake: "Reiniciar sismo",
    pause: "Pausa",
    play: "Reproducir",
    speedLabel: "Velocidad",
    timelineLabel: "Tiempo transcurrido",
    magLabel: "Magnitud (M)",
    depthLabel: "Profundidad",
    targetCityLabel: "Ciudad seleccionada",
    epicenterLabel: "Epicentro",
    epicentralDistLabel: "Distancia epicentral",
    pArrivalLabel: "Llegada onda P",
    sArrivalLabel: "Llegada onda S",
    spGapLabel: "Margen S-P",
    predictedMmiLabel: "Intensidad MMI",
    estPgaLabel: "PGA estimada",
    cityTableTitle: "Llegada de ondas P/S e intensidad estimada por ciudad",
    cityColName: "Ciudad",
    cityColDist: "Dist.",
    cityColP: "Onda P",
    cityColS: "Onda S",
    cityColGap: "Margen S-P",
    cityColMmi: "MMI",
    recordTitle: "Grabación 9:16 (30–60 s)",
    recordDurationLabel: "Duración",
    recordStart: "Grabar desde T=0",
    recordStop: "Detener",
    recordReady: "Exporta el encuadre vertical 9:16 directamente como video WebM.",
    recordRunning: "Grabando",
    recordDownload: "Descargar .webm",
    recordUnsupported: "MediaRecorder no está disponible en este navegador.",
    recordHint: "Al iniciar la grabación, la onda se reinicia en T=0 para un clip vertical limpio.",
    modelTitle: "Modelo publicado y simplificaciones",
    modelFormula:
      "Usa velocidades corticales uniformes (P = 6,0 km/s, S = 3,5 km/s), distancia hipocentral 3D, ecuación de atenuación Allen, Wald & Worden (2012) y tabla MMI de la KMA.",
    modelSimplifications: [
      "Supone corteza homogénea; la estructura geológica real puede variar el tiempo de llegada varios segundos.",
      "Modelo de fuente puntual sin directividad de falla, amplificación local del suelo (Vs30) ni licuefacción.",
      "Verifica siempre los registros históricos directamente en el archivo oficial de la KMA.",
    ],
    sourcesTitle: "Fuentes oficiales",
    kmaOriginLabel: "Hora de origen",
    kmaDepthLabel: "Nota profundidad",
    kmaObservedLabel: "MMI máx. oficial",
    kmaSourceLink: "Registro oficial KMA",
    kmaSearchLink: "Buscador de sismos KMA",
    kmaIntensityLink: "Escala MMI de la KMA",
    mapHintEpicenter: "Toca el mapa para mover el epicentro",
    mapHintCity: "Toca cerca de una ciudad para seguir su llegada",
    webglFallback: "WebGL 2 no está disponible en este navegador.",
    overlayP: "Onda P",
    overlayS: "Onda S",
    overlayMmi: "MMI",
    overlaySeismo: "Sismógrafo",
    overlayDisclaimerShort: "Simulación educativa · No es una alerta real",
    phaseLabels: {
      waiting: "Esperando ondas",
      pArrived: "Onda P recibida · S acercándose",
      sShaking: "Sacudida onda S",
      passed: "Onda principal pasada",
    },
  },
};

function mmiBadgeClass(level: number): string {
  if (level >= 7) {
    return "inline-flex items-center rounded-md bg-quake-severe px-2.5 py-1 text-xs font-bold text-quake-ink";
  }
  if (level >= 5) {
    return "inline-flex items-center rounded-md bg-quake-s px-2.5 py-1 text-xs font-bold text-quake-ink";
  }
  if (level >= 4) {
    return "inline-flex items-center rounded-md bg-quake-warn px-2.5 py-1 text-xs font-bold text-quake-void";
  }
  return "inline-flex items-center rounded-md bg-quake-p px-2.5 py-1 text-xs font-bold text-quake-void";
}

function mmiCellBadgeClass(level: number): string {
  if (level >= 7) {
    return "inline-flex rounded bg-quake-severe px-2 py-0.5 text-xs font-bold text-quake-ink";
  }
  if (level >= 5) {
    return "inline-flex rounded bg-quake-s px-2 py-0.5 text-xs font-bold text-quake-ink";
  }
  if (level >= 4) {
    return "inline-flex rounded bg-quake-warn px-2 py-0.5 text-xs font-bold text-quake-void";
  }
  return "inline-flex rounded bg-quake-p px-2 py-0.5 text-xs font-bold text-quake-void";
}

function phaseTextClass(phase: StationQuakeReport["phase"]): string {
  if (phase === "s-shaking") return "text-xs font-semibold text-quake-s";
  if (phase === "p-arrived") return "text-xs font-semibold text-quake-p";
  return "text-xs font-semibold text-muted-foreground";
}

export default function QuakeWaveSim({ locale }: QuakeWaveSimProps) {
  const c = COPY[locale] ?? COPY.en;

  const [presetId, setPresetId] = useState<QuakePresetId>("gyeongju-2016");
  const [epicenter, setEpicenter] = useState<GeoPoint>({
    lat: QUAKE_PRESETS["gyeongju-2016"].lat,
    lon: QUAKE_PRESETS["gyeongju-2016"].lon,
  });
  const [magnitude, setMagnitude] = useState<number>(QUAKE_PRESETS["gyeongju-2016"].magnitude);
  const [depthKm, setDepthKm] = useState<number>(QUAKE_PRESETS["gyeongju-2016"].depthKm);
  const [selectedCityId, setSelectedCityId] = useState<string>(
    QUAKE_PRESETS["gyeongju-2016"].defaultCityId,
  );
  const [mapTool, setMapTool] = useState<MapToolMode>("epicenter");
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<SpeedOption>(2);
  const [elapsedSec, setElapsedSec] = useState(14);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [muted, setMuted] = useState(true);
  const [webglFailed, setWebglFailed] = useState(false);

  // 9:16 WebM recording state (30s / 45s / 60s)
  const [recordDuration, setRecordDuration] = useState<RecordDurationSec>(30);
  const [isRecording, setIsRecording] = useState(false);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recorderSupported, setRecorderSupported] = useState(true);

  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<QuakeWaveWebGlRenderer | null>(null);
  const vpRef = useRef<ViewportTransform>(computeViewportTransform(960, 540, KOREA_BOUNDS));
  const cuePlayerRef = useRef<CuePlayer<QuakeCue> | null>(null);
  const hapticsRef = useRef<Haptics | null>(null);

  // Recording refs (composite canvas + MediaRecorder)
  const recordCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordStartMsRef = useRef<number>(0);

  // Mutable live refs for 60fps animation loop without re-creating WebGL context
  const simStateRef = useRef({
    epicenter,
    magnitude,
    depthKm,
    selectedCityId,
    playing,
    speed,
    elapsedSec,
    showHeatmap,
    cinemaMode,
    isRecording,
    recordDuration,
    presetId,
  });
  simStateRef.current = {
    epicenter,
    magnitude,
    depthKm,
    selectedCityId,
    playing,
    speed,
    elapsedSec,
    showHeatmap,
    cinemaMode,
    isRecording,
    recordDuration,
    presetId,
  };

  const prevSelectedPhaseRef = useRef<StationQuakeReport["phase"]>("waiting");

  const activePreset = QUAKE_PRESETS[presetId];

  // Live city reports sorted by epicentral distance
  const reports = useMemo(() => {
    return KOREA_CITIES.map((station) =>
      evaluateStationReport(epicenter, magnitude, depthKm, station, elapsedSec),
    ).sort((a, b) => a.epicentralKm - b.epicentralKm);
  }, [epicenter, magnitude, depthKm, elapsedSec]);

  const selectedReport = useMemo(() => {
    return reports.find((r) => r.station.id === selectedCityId) ?? reports[0];
  }, [reports, selectedCityId]);

  const stopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    }
    setIsRecording(false);
  };

  // Query param bootstrap (?preset=pohang-2017&city=daegu&cinema=1&t=18)
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const p = sp.get("preset");
    if (p === "gyeongju-2016" || p === "pohang-2017" || p === "custom") {
      const cfg = QUAKE_PRESETS[p];
      setPresetId(p);
      setEpicenter({ lat: cfg.lat, lon: cfg.lon });
      setMagnitude(cfg.magnitude);
      setDepthKm(cfg.depthKm);
      setSelectedCityId(cfg.defaultCityId);
    }
    const city = sp.get("city");
    if (city && KOREA_CITIES.some((ct) => ct.id === city)) {
      setSelectedCityId(city);
    }
    if (sp.get("cinema") === "1") setCinemaMode(true);
    const t = sp.get("t");
    if (t !== null && !Number.isNaN(Number(t))) {
      setElapsedSec(Math.max(0, Math.min(120, Number(t))));
    }
    if (typeof window !== "undefined") {
      setRecorderSupported(
        typeof MediaRecorder !== "undefined" &&
          typeof HTMLCanvasElement !== "undefined" &&
          typeof HTMLCanvasElement.prototype.captureStream === "function",
      );
    }
  }, []);

  // Audio + Haptics lifecycle
  useEffect(() => {
    const player = createCuePlayer({ cues: QUAKE_CUES, muted: true });
    cuePlayerRef.current = player;
    hapticsRef.current = createHaptics({ enabled: readHapticsEnabled() });
    return () => {
      player.close();
      cuePlayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    cuePlayerRef.current?.setMuted(muted);
  }, [muted]);

  // Trigger audio + haptic feedback when P-wave or S-wave hits the selected city
  useEffect(() => {
    const prev = prevSelectedPhaseRef.current;
    const next = selectedReport.phase;
    if (prev !== next) {
      if (next === "p-arrived" && prev === "waiting") {
        cuePlayerRef.current?.play("pArrive");
        hapticsRef.current?.fire("tap");
      } else if (next === "s-shaking" && (prev === "waiting" || prev === "p-arrived")) {
        cuePlayerRef.current?.play("sArrive");
        hapticsRef.current?.fire("fail");
      }
      prevSelectedPhaseRef.current = next;
    }
  }, [selectedReport.phase]);

  // Cleanup object URL on unmount or replacement
  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  // Mount WebGL 2 renderer + 60fps animation loop
  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const ovCanvas = overlayCanvasRef.current;
    if (!glCanvas || !ovCanvas) return;

    const renderer = QuakeWaveWebGlRenderer.create(glCanvas);
    if (!renderer) {
      setWebglFailed(true);
      return;
    }
    setWebglFailed(false);
    rendererRef.current = renderer;

    const syncSize = () => {
      const vp = renderer.resize();
      vpRef.current = vp;
      if (ovCanvas.width !== glCanvas.width || ovCanvas.height !== glCanvas.height) {
        ovCanvas.width = glCanvas.width;
        ovCanvas.height = glCanvas.height;
      }
    };
    syncSize();

    const ro = new ResizeObserver(syncSize);
    ro.observe(glCanvas);

    let raf = 0;
    let lastNow = performance.now();
    const bootMs = lastNow;
    let uiSyncAccum = 0;
    let localElapsed = simStateRef.current.elapsedSec;
    let lastCommittedElapsed = localElapsed;

    const loop = (now: number) => {
      const dtSec = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;
      const st = simStateRef.current;

      // Sync external slider/reset jumps cleanly into animation clock
      if (Math.abs(st.elapsedSec - lastCommittedElapsed) > 0.25) {
        localElapsed = st.elapsedSec;
        lastCommittedElapsed = st.elapsedSec;
      }

      if (st.playing) {
        localElapsed += dtSec * st.speed;
        if (localElapsed > 120) {
          localElapsed = 0;
        }
        uiSyncAccum += dtSec;
        if (uiSyncAccum >= 0.08) {
          uiSyncAccum = 0;
          lastCommittedElapsed = localElapsed;
          setElapsedSec(localElapsed);
        }
      }

      const clockSec = Math.max(0, now - bootMs) / 1000;
      renderer.setCinemaMode(st.cinemaMode);
      const vp = renderer.render({
        epicenter: st.epicenter,
        magnitude: st.magnitude,
        depthKm: st.depthKm,
        elapsedSec: localElapsed,
        showHeatmap: st.showHeatmap,
        clockSec,
      });
      vpRef.current = vp;

      const ovCtx = ovCanvas.getContext("2d");
      if (ovCtx) {
        const frameReports = KOREA_CITIES.map((station) =>
          evaluateStationReport(st.epicenter, st.magnitude, st.depthKm, station, localElapsed),
        );
        const eventTitle =
          st.presetId === "custom"
            ? `${QUAKE_PRESETS.custom.label[locale]} · M ${st.magnitude.toFixed(1)}`
            : QUAKE_PRESETS[st.presetId].label[locale];

        drawSeismicOverlay(ovCtx, {
          locale,
          vp,
          epicenter: st.epicenter,
          magnitude: st.magnitude,
          depthKm: st.depthKm,
          elapsedSec: localElapsed,
          clockSec,
          reports: frameReports,
          selectedCityId: st.selectedCityId,
          cinemaMode: st.cinemaMode,
          eventTitle,
          disclaimerShort: c.overlayDisclaimerShort,
          pLabel: c.overlayP,
          sLabel: c.overlayS,
          mmiLabel: c.overlayMmi,
          seismographLabel: c.overlaySeismo,
          phaseLabels: c.phaseLabels,
        });
      }

      // Composite into 720x1280 recording canvas while MediaRecorder is active (aspect-safe)
      if (st.isRecording && recordCanvasRef.current) {
        const rCanvas = recordCanvasRef.current;
        const rCtx = rCanvas.getContext("2d");
        if (rCtx) {
          rCtx.fillStyle = "#07101f";
          rCtx.fillRect(0, 0, rCanvas.width, rCanvas.height);
          const scaleFit = Math.min(
            rCanvas.width / Math.max(1, glCanvas.width),
            rCanvas.height / Math.max(1, glCanvas.height),
          );
          const drawW = glCanvas.width * scaleFit;
          const drawH = glCanvas.height * scaleFit;
          const dx = (rCanvas.width - drawW) * 0.5;
          const dy = (rCanvas.height - drawH) * 0.5;
          rCtx.drawImage(glCanvas, dx, dy, drawW, drawH);
          rCtx.drawImage(ovCanvas, dx, dy, drawW, drawH);
        }
        const recSec = (now - recordStartMsRef.current) / 1000;
        if (Math.floor(recSec * 4) !== Math.floor((recSec - dtSec) * 4)) {
          setRecordElapsedSec(Math.min(st.recordDuration, recSec));
        }
        if (recSec >= st.recordDuration) {
          stopRecording();
        }
      }

      raf = window.requestAnimationFrame(loop);
    };

    raf = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [locale, c]);

  // Resize renderer when toggling 9:16 Shorts mode
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      const renderer = rendererRef.current;
      const glCanvas = glCanvasRef.current;
      const ovCanvas = overlayCanvasRef.current;
      if (renderer && glCanvas && ovCanvas) {
        vpRef.current = renderer.resize();
        ovCanvas.width = glCanvas.width;
        ovCanvas.height = glCanvas.height;
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [cinemaMode]);

  const applyPreset = (id: QuakePresetId) => {
    const cfg = QUAKE_PRESETS[id];
    setPresetId(id);
    setEpicenter({ lat: cfg.lat, lon: cfg.lon });
    setMagnitude(cfg.magnitude);
    setDepthKm(cfg.depthKm);
    setSelectedCityId(cfg.defaultCityId);
    setElapsedSec(0);
    setPlaying(true);
    prevSelectedPhaseRef.current = "waiting";
    cuePlayerRef.current?.play("trigger");
    hapticsRef.current?.fire("place");
  };

  const handleTriggerReplay = () => {
    setElapsedSec(0);
    setPlaying(true);
    prevSelectedPhaseRef.current = "waiting";
    cuePlayerRef.current?.play("trigger");
    hapticsRef.current?.fire("place");
  };

  const handleMapPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const dpr = Math.max(1, e.currentTarget.width / Math.max(1, rect.width));
    const pxX = (e.clientX - rect.left) * dpr;
    const pxY = (e.clientY - rect.top) * dpr;
    const vp = vpRef.current;

    if (mapTool === "city") {
      // Find nearest city within tap radius
      let bestId = selectedCityId;
      let bestDistSq = Infinity;
      for (const city of KOREA_CITIES) {
        const pt = geoToCanvas(city, vp);
        const dx = pt.x - pxX;
        const dy = pt.y - pxY;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestId = city.id;
        }
      }
      setSelectedCityId(bestId);
      cuePlayerRef.current?.play("tap");
      hapticsRef.current?.fire("tap");
      return;
    }

    const geo = canvasToGeo(pxX, pxY, vp);
    setPresetId("custom");
    setEpicenter(geo);
    setElapsedSec(0);
    setPlaying(true);
    prevSelectedPhaseRef.current = "waiting";
    cuePlayerRef.current?.play("trigger");
    hapticsRef.current?.fire("place");
  };

  const startShortsRecording = () => {
    if (!recorderSupported || isRecording) return;
    const needsResize = !cinemaMode;
    setCinemaMode(true);
    setElapsedSec(0);
    setPlaying(true);
    prevSelectedPhaseRef.current = "waiting";

    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }

    const beginCapture = () => {
      const rCanvas = document.createElement("canvas");
      rCanvas.width = 720;
      rCanvas.height = 1280;
      recordCanvasRef.current = rCanvas;

      const stream = rCanvas.captureStream(30);
      const mimeCandidates = [
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm",
      ];
      const mimeType =
        mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";

      try {
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 })
          : new MediaRecorder(stream);

        recordChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            recordChunksRef.current.push(ev.data);
          }
        };
        recorder.onstop = () => {
          const blob = new Blob(recordChunksRef.current, {
            type: mimeType || "video/webm",
          });
          if (blob.size > 0) {
            setRecordedUrl(URL.createObjectURL(blob));
          }
          setIsRecording(false);
        };

        mediaRecorderRef.current = recorder;
        recordStartMsRef.current = performance.now();
        setElapsedSec(0);
        setRecordElapsedSec(0);
        setIsRecording(true);
        recorder.start(250);
      } catch {
        setRecorderSupported(false);
        setIsRecording(false);
      }
    };

    if (needsResize) {
      window.requestAnimationFrame(() => window.requestAnimationFrame(beginCapture));
    } else {
      beginCapture();
    }
  };

  const formatSec = (s: number) => `${s.toFixed(1)}s`;

  return (
    <section className="mx-auto w-full max-w-6xl space-y-4 px-3 sm:px-4">
      {/* Safety Disclaimer & Official Action Guide Banner (Flat Single Surface) */}
      <div
        role="note"
        className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-quake-s"
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-foreground">{c.disclaimerBadge}</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {c.disclaimerText}
            </p>
          </div>
        </div>
        <a
          href={OFFICIAL_LINKS.safeKorea}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:opacity-90"
        >
          {c.safetyLinkLabel}
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {/* Top Preset Tabs & Mode Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Earthquake Presets"
        >
          {(["gyeongju-2016", "pohang-2017", "custom"] as const).map((id) => {
            const active = presetId === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => applyPreset(id)}
                className={
                  active
                    ? "inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors"
                    : "inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                }
              >
                <Activity className="h-4 w-4" aria-hidden="true" />
                {QUAKE_PRESETS[id].label[locale]}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCinemaMode((prev) => !prev)}
            className={
              cinemaMode
                ? "inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground"
                : "inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
            }
          >
            <Clapperboard className="h-4 w-4" aria-hidden="true" />
            {cinemaMode ? c.standard : c.cinema}
          </button>

          <button
            type="button"
            onClick={() => setShowHeatmap((prev) => !prev)}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
            {showHeatmap ? c.heatmapOn : c.heatmapOff}
          </button>

          <button
            type="button"
            onClick={() => setMuted((prev) => !prev)}
            aria-pressed={!muted}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            {muted ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
            {muted ? c.soundOff : c.soundOn}
          </button>
        </div>
      </div>

      {/* Interactive WebGL 2 Seismic Map Stage (16:9 standard or 9:16 Shorts) */}
      <div
        className={
          cinemaMode
            ? "relative mx-auto h-160 w-full max-w-90 overflow-hidden rounded-2xl border border-border bg-quake-void shadow-xl"
            : "relative aspect-4/5 w-full overflow-hidden rounded-2xl border border-border bg-quake-void shadow-xl sm:aspect-video"
        }
      >
        {webglFailed ? (
          <div className="flex h-full w-full items-center justify-center p-6 text-center text-sm text-quake-ink">
            {c.webglFallback}
          </div>
        ) : (
          <>
            <canvas
              ref={glCanvasRef}
              onPointerDown={handleMapPointerDown}
              className="block h-full w-full cursor-crosshair touch-none"
              aria-label={activePreset.label[locale]}
            />
            <canvas
              ref={overlayCanvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            />
          </>
        )}

        {/* Top-Left Live Elapsed & Tool Hint in Standard View */}
        {!cinemaMode && (
          <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
            <div className="rounded-lg bg-quake-panel/90 px-3 py-1.5 text-quake-ink backdrop-blur-md">
              <div className="text-xs text-quake-dim">{c.timelineLabel}</div>
              <div className="text-base font-bold tabular-nums text-quake-p">
                T+{elapsedSec.toFixed(1)}s
              </div>
            </div>
            <div className="hidden rounded-lg bg-quake-panel/85 px-3 py-1.5 text-xs font-medium text-quake-ink backdrop-blur-md sm:block">
              {mapTool === "epicenter" ? c.mapHintEpicenter : c.mapHintCity}
            </div>
          </div>
        )}
      </div>

      {/* Selected Neighborhood Telemetry Summary Strip (Flat Surface, Hairline Grid — No Nested Cards) */}
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div>
            <p className="text-xs font-medium text-muted-foreground">{c.targetCityLabel}</p>
            <p className="text-lg font-bold text-foreground">
              {selectedReport.station.name[locale]}{" "}
              <span className="text-sm font-medium text-muted-foreground">
                · {Math.round(selectedReport.epicentralKm)} km
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={mmiBadgeClass(selectedReport.mmiSpec.level)}>
              {c.overlayMmi} {selectedReport.mmiSpec.roman}
            </span>
            <span className={phaseTextClass(selectedReport.phase)}>
              {selectedReport.phase === "s-shaking"
                ? c.phaseLabels.sShaking
                : selectedReport.phase === "p-arrived"
                  ? c.phaseLabels.pArrived
                  : selectedReport.phase === "passed"
                    ? c.phaseLabels.passed
                    : c.phaseLabels.waiting}
            </span>
          </div>
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div>
            <dt className="text-xs text-muted-foreground">{c.pArrivalLabel}</dt>
            <dd className="text-base font-bold tabular-nums text-quake-p">
              {formatSec(selectedReport.pArrivalSec)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{c.sArrivalLabel}</dt>
            <dd className="text-base font-bold tabular-nums text-quake-s">
              {formatSec(selectedReport.sArrivalSec)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{c.spGapLabel}</dt>
            <dd className="text-base font-bold tabular-nums text-foreground">
              +{formatSec(selectedReport.warningGapSec)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{c.predictedMmiLabel}</dt>
            <dd className="text-base font-bold tabular-nums text-foreground">
              {selectedReport.mmiSpec.roman} ({selectedReport.continuousMmi.toFixed(1)})
            </dd>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-xs text-muted-foreground">{c.estPgaLabel}</dt>
            <dd className="text-base font-bold tabular-nums text-foreground">
              {selectedReport.estimatedPgaPctG.toFixed(2)} %g
            </dd>
          </div>
        </dl>
        <p className="mt-3 border-t border-border pt-2.5 text-sm text-muted-foreground">
          {selectedReport.mmiSpec.summary[locale]}
        </p>
      </div>

      {/* Control Deck: Playback, Tap Mode, Magnitude/Depth Sliders & City Selector (Single Flat Surface) */}
      <div className="space-y-4 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTriggerReplay}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {c.triggerQuake}
          </button>

          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-accent"
          >
            {playing ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
            {playing ? c.pause : c.play}
          </button>

          <div className="flex items-center gap-1" role="group" aria-label={c.speedLabel}>
            {([1, 2, 5] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeed(sp)}
                className={
                  speed === sp
                    ? "inline-flex h-11 min-w-11 items-center justify-center rounded-lg bg-secondary px-2.5 text-xs font-bold text-secondary-foreground"
                    : "inline-flex h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-accent"
                }
              >
                {sp}x
              </button>
            ))}
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMapTool("epicenter")}
              className={
                mapTool === "epicenter"
                  ? "inline-flex h-11 items-center gap-1.5 rounded-lg bg-secondary px-3 text-xs font-semibold text-secondary-foreground"
                  : "inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
              }
            >
              <Target className="h-4 w-4" aria-hidden="true" />
              {c.mapToolEpicenter}
            </button>
            <button
              type="button"
              onClick={() => setMapTool("city")}
              className={
                mapTool === "city"
                  ? "inline-flex h-11 items-center gap-1.5 rounded-lg bg-secondary px-3 text-xs font-semibold text-secondary-foreground"
                  : "inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
              }
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {c.mapToolCity}
            </button>
          </div>
        </div>

        {/* Sliders: Magnitude, Focal Depth, Timeline Scrub */}
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-foreground">
              <span>{c.magLabel}</span>
              <span className="tabular-nums text-muted-foreground">M {magnitude.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={3.0}
              max={7.5}
              step={0.1}
              value={magnitude}
              onChange={(e) => {
                setPresetId("custom");
                setMagnitude(clampMagnitude(Number(e.target.value)));
              }}
              className="h-2 w-full cursor-pointer accent-primary"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-foreground">
              <span>{c.depthLabel}</span>
              <span className="tabular-nums text-muted-foreground">{depthKm} km</span>
            </div>
            <input
              type="range"
              min={3}
              max={30}
              step={1}
              value={depthKm}
              onChange={(e) => {
                setPresetId("custom");
                setDepthKm(clampDepthKm(Number(e.target.value)));
              }}
              className="h-2 w-full cursor-pointer accent-primary"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-foreground">
              <span>{c.timelineLabel}</span>
              <span className="tabular-nums text-muted-foreground">{elapsedSec.toFixed(1)} s</span>
            </div>
            <input
              type="range"
              min={0}
              max={120}
              step={0.5}
              value={elapsedSec}
              onChange={(e) => {
                setPlaying(false);
                setElapsedSec(Number(e.target.value));
              }}
              className="h-2 w-full cursor-pointer accent-primary"
            />
          </label>
        </div>

        {/* Quick Neighborhood Chips */}
        <div className="space-y-2 border-t border-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">{c.targetCityLabel}</span>
            <span className="tabular-nums">
              {c.epicenterLabel}: {epicenter.lat.toFixed(3)}°N, {epicenter.lon.toFixed(3)}°E
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {KOREA_CITIES.map((city) => {
              const active = city.id === selectedCityId;
              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => {
                    setSelectedCityId(city.id);
                    cuePlayerRef.current?.play("tap");
                    hapticsRef.current?.fire("tap");
                  }}
                  className={
                    active
                      ? "inline-flex h-11 items-center rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground"
                      : "inline-flex h-11 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
                  }
                >
                  {city.name[locale]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 9:16 Shorts Video Capture Bar (30–60s) */}
      <div className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Video className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="text-sm font-bold text-foreground">{c.recordTitle}</h2>
          </div>
          {isRecording && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive px-2.5 py-1 text-xs font-bold text-destructive-foreground tabular-nums">
              REC {recordElapsedSec.toFixed(1)}s / {recordDuration}s
            </span>
          )}
        </div>

        {recorderSupported ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {c.recordDurationLabel}:
            </span>
            {([30, 45, 60] as const).map((sec) => (
              <button
                key={sec}
                type="button"
                disabled={isRecording}
                onClick={() => setRecordDuration(sec)}
                className={
                  recordDuration === sec
                    ? "inline-flex h-11 min-w-11 items-center justify-center rounded-lg bg-secondary px-3 text-xs font-bold text-secondary-foreground disabled:opacity-50"
                    : "inline-flex h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-50"
                }
              >
                {sec}s
              </button>
            ))}

            {isRecording ? (
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-destructive px-4 text-xs font-semibold text-destructive-foreground"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                {c.recordStop}
              </button>
            ) : (
              <button
                type="button"
                onClick={startShortsRecording}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground"
              >
                <Video className="h-4 w-4" aria-hidden="true" />
                {c.recordStart}
              </button>
            )}

            {recordedUrl && !isRecording && (
              <a
                href={recordedUrl}
                download={`quake-wave-9x16-${presetId}-${recordDuration}s.webm`}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-4 text-xs font-semibold text-foreground hover:bg-accent"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {c.recordDownload}
              </a>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{c.recordUnsupported}</p>
        )}
        <p className="text-xs text-muted-foreground">{c.recordHint}</p>
      </div>

      {/* City Arrival Comparison Table */}
      <div className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-3 text-sm font-bold text-foreground">{c.cityTableTitle}</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-lg text-left text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-2 pr-2 font-semibold">{c.cityColName}</th>
                <th className="py-2 px-2 font-semibold">{c.cityColDist}</th>
                <th className="py-2 px-2 font-semibold">{c.cityColP}</th>
                <th className="py-2 px-2 font-semibold">{c.cityColS}</th>
                <th className="py-2 px-2 font-semibold">{c.cityColGap}</th>
                <th className="py-2 pl-2 font-semibold">{c.cityColMmi}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {reports.map((r) => {
                const isSelected = r.station.id === selectedCityId;
                return (
                  <tr
                    key={r.station.id}
                    onClick={() => setSelectedCityId(r.station.id)}
                    className={
                      isSelected
                        ? "cursor-pointer bg-accent/60 font-semibold text-foreground"
                        : "cursor-pointer text-foreground hover:bg-accent/30"
                    }
                  >
                    <td className="py-2.5 pr-2">{r.station.name[locale]}</td>
                    <td className="py-2.5 px-2 tabular-nums text-muted-foreground">
                      {Math.round(r.epicentralKm)} km
                    </td>
                    <td className="py-2.5 px-2 tabular-nums text-quake-p">
                      {formatSec(r.pArrivalSec)}
                    </td>
                    <td className="py-2.5 px-2 tabular-nums text-quake-s">
                      {formatSec(r.sArrivalSec)}
                    </td>
                    <td className="py-2.5 px-2 tabular-nums">
                      +{formatSec(r.warningGapSec)}
                    </td>
                    <td className="py-2.5 pl-2">
                      <span className={mmiCellBadgeClass(r.mmiSpec.level)}>
                        {r.mmiSpec.roman}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Scientific Model Disclosure & Verified Official Sources (Single Flat Two-Column Surface) */}
      <div className="grid gap-4 rounded-xl border border-border bg-card p-4 md:grid-cols-2">
        <div className="space-y-2">
          <h2 className="text-sm font-bold text-foreground">{c.modelTitle}</h2>
          <p className="text-xs leading-relaxed text-muted-foreground">{c.modelFormula}</p>
          <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-muted-foreground">
            {c.modelSimplifications.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="space-y-2 border-t border-border pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-4">
          <h2 className="text-sm font-bold text-foreground">{c.sourcesTitle}</h2>
          <p className="text-xs font-semibold text-foreground">{activePreset.label[locale]}</p>
          <p className="text-xs text-muted-foreground">{activePreset.locationNote[locale]}</p>
          {activePreset.originTimeKst && (
            <p className="text-xs text-muted-foreground tabular-nums">
              {c.kmaOriginLabel}: {activePreset.originTimeKst}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {c.kmaDepthLabel}: {activePreset.depthNote[locale]}
          </p>
          {activePreset.observedMaxMmi && (
            <p className="text-xs text-muted-foreground">
              {c.kmaObservedLabel}: MMI {activePreset.observedMaxMmi}
            </p>
          )}
          <div className="flex flex-wrap gap-x-4 gap-y-2 pt-2 text-xs font-semibold">
            <a
              href={activePreset.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
            >
              {c.kmaSourceLink}
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <a
              href={OFFICIAL_LINKS.kmaSearch}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
            >
              {c.kmaSearchLink}
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <a
              href={OFFICIAL_LINKS.kmaIntensity}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
            >
              {c.kmaIntensityLink}
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <a
              href={OFFICIAL_LINKS.safeKorea}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
            >
              {c.safetyLinkLabel}
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
