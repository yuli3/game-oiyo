import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertTriangle,
  Clapperboard,
  CloudLightning,
  Compass,
  FastForward,
  Gauge,
  Pause,
  PlaneLanding,
  Play,
  Radar,
  RefreshCw,
  RotateCcw,
  Shield,
  Sliders,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Locale } from '../../lib/i18n';
import {
  AdaptiveTierMonitor,
  QUALITY_PROFILES,
  detectDeviceHints,
  resolveQualityTier,
  type QualityPreference,
  type ResolvedQualityTier,
} from '../../lib/games/engine/quality-tier';
import {
  ATC_SCENARIOS,
  SEPARATION_CONFLICT_WORLD,
  SPEED_KNOTS,
  assignAircraftPath,
  createAtcState,
  cycleAircraftSpeed,
  getAtcScenario,
  pointInIlsCone,
  stepAtcState,
  toggleHoldOrbit,
  triggerGoAround,
  type AtcEvent,
  type AtcScenarioId,
  type AtcState,
  type SpeedSetting,
  type Vec2,
} from '../../lib/games/skyline-atc';
import { SkylineAtcRenderer, computeRadarScale } from '../../lib/games/skyline-atc-renderer';

export interface SkylineAtcProps {
  locale: Locale;
}

interface Copy {
  landed: string;
  score: string;
  safety: string;
  airborne: string;
  selectedLabel: string;
  noSelected: string;
  holdBtn: string;
  unholdBtn: string;
  speedBtn: string;
  goAroundBtn: string;
  pause: string;
  resume: string;
  reset: string;
  cinema: string;
  standard: string;
  soundOn: string;
  soundOff: string;
  qualityAuto: string;
  qualityHigh: string;
  qualityLow: string;
  dragHint: string;
  trafficSlider: string;
  stormSlider: string;
  conflictOverTitle: string;
  fuelOverTitle: string;
  replay: string;
  webglFallback: string;
  notes: readonly [string, string, string];
}

const COPY: Record<Locale, Copy> = {
  ko: {
    landed: '착륙 완료',
    score: '관제 점수',
    safety: '안전 지수',
    airborne: '관제 중',
    selectedLabel: '선택 항공기',
    noSelected: '레이더에서 항공기를 클릭·드래그하세요',
    holdBtn: '보유 선회 (Hold)',
    unholdBtn: '선회 해제',
    speedBtn: '속도 조절',
    goAroundBtn: '복행 (Go-Around)',
    pause: '일시정지',
    resume: '재개',
    reset: '초기화',
    cinema: '9:16 숏폼',
    standard: '일반 화면',
    soundOn: '관제음 ON',
    soundOff: '음소거',
    qualityAuto: '화질 자동',
    qualityHigh: '고화질',
    qualityLow: '절전',
    dragHint: '항공기를 직접 드래그해 녹색 ILS 접근 콘으로 비행 경로를 그려 보세요',
    trafficSlider: '항공기 도착 간격 (초)',
    stormSlider: '도플러 뇌우 강도',
    conflictOverTitle: '🚨 수평 분리(3NM) 위반 — 공역 안전 붕괴',
    fuelOverTitle: '🚨 MAYDAY 비상기 연료 고갈',
    replay: '다시 관제하기',
    webglFallback: '이 브라우저에서는 WebGL 2를 사용할 수 없습니다.',
    notes: [
      'ICAO 3NM 수평 분리(Separation): 같은 고도의 두 항공기가 3해리(약 5.5km) 이내로 접근하면 TCAS 충돌 경보가 울립니다. 속도 제어·보유 선회·우회 벡터로 간격을 벌려야 합니다.',
      'ILS 계기착륙 진입 콘: 활주로 연장선 뒤쪽 녹색 부채꼴(Localizer) 안으로 경로를 그려 넣으면 항공기가 자동으로 활공각(Glideslope)을 포착해 하강·착륙합니다.',
      '도플러 기상 레이더 & MAYDAY 우선권: 붉은 적란운(뇌우 셀) 중심을 피하고, 연료가 급격히 줄어드는 MAYDAY 비상기는 선행기를 보유 선회시켜 최우선 착륙 경로를 열어 주세요.',
    ],
  },
  en: {
    landed: 'Landed',
    score: 'ATC Score',
    safety: 'Safety',
    airborne: 'Airborne',
    selectedLabel: 'Selected Flight',
    noSelected: 'Click or drag any radar blip to vector',
    holdBtn: 'Hold Orbit',
    unholdBtn: 'Exit Hold',
    speedBtn: 'Speed',
    goAroundBtn: 'Go-Around',
    pause: 'Pause',
    resume: 'Resume',
    reset: 'Reset',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    soundOn: 'Radar Audio ON',
    soundOff: 'Muted',
    qualityAuto: 'Auto GFX',
    qualityHigh: 'High GFX',
    qualityLow: 'Eco GFX',
    dragHint: 'Click and drag directly from any aircraft into a green ILS approach funnel',
    trafficSlider: 'Arrival Spacing (sec)',
    stormSlider: 'Doppler Storm Intensity',
    conflictOverTitle: '🚨 3 NM SEPARATION LOSS — TCAS BREACH',
    fuelOverTitle: '🚨 MAYDAY AIRCRAFT FUEL EXHAUSTED',
    replay: 'Restart Approach Control',
    webglFallback: 'WebGL 2 is unavailable in this browser.',
    notes: [
      'ICAO 3 NM Separation: Keep same-altitude aircraft at least 3 nautical miles apart using speed changes (180/220/270 kt), holding orbits, and lateral vectors.',
      'ILS Localizer Capture: Drag a flight path into any glowing emerald runway funnel—sequenced ALSF-2 approach lights guide the jet smoothly down the glideslope to touchdown.',
      'NEXRAD Doppler Cells & MAYDAY Priority: Route traffic around crimson convective storm cores and clear direct finals for low-fuel MAYDAY emergencies.',
    ],
  },
  ja: {
    landed: '着陸完了',
    score: '管制スコア',
    safety: '安全指数',
    airborne: '管制中',
    selectedLabel: '選択機',
    noSelected: 'レーダー上の機体をドラッグして誘導',
    holdBtn: '待機旋回 (Hold)',
    unholdBtn: '旋回解除',
    speedBtn: '速度調整',
    goAroundBtn: '復行 (Go-Around)',
    pause: '一時停止',
    resume: '再開',
    reset: 'リセット',
    cinema: '9:16 縦画面',
    standard: '通常表示',
    soundOn: '管制音 ON',
    soundOff: 'ミュート',
    qualityAuto: '画質自動',
    qualityHigh: '高画質',
    qualityLow: '軽量',
    dragHint: '航空機を直接ドラッグして緑色のILS進入コーンへ誘導してください',
    trafficSlider: '到着間隔 (秒)',
    stormSlider: 'ドップラー積乱雲強度',
    conflictOverTitle: '🚨 3NM管制間隔違反 — ニアミス発生',
    fuelOverTitle: '🚨 MAYDAY緊急機 燃料切れ',
    replay: 'もう一度管制する',
    webglFallback: 'WebGL 2を利用できません。',
    notes: [
      'ICAO 3NM水平間隔：同高度の航空機同士を3海里以上離して誘導するのが進入管制の鉄則です。',
      'ILS進入コーン：滑走路手前の緑色の誘導帯へ経路を引くと自動で最終着陸態勢に入ります。',
      'ドップラー雷雲回避とMAYDAY優先：赤い積乱雲を避け、燃料不足の緊急機を最優先で着陸させましょう。',
    ],
  },
  zh: {
    landed: '已着陆',
    score: '管制得分',
    safety: '安全指数',
    airborne: '空域在飞',
    selectedLabel: '选中航班',
    noSelected: '在雷达上点击或拖动航班规划航线',
    holdBtn: '盘旋等待 (Hold)',
    unholdBtn: '解除等待',
    speedBtn: '调整航速',
    goAroundBtn: '复飞 (Go-Around)',
    pause: '暂停',
    resume: '继续',
    reset: '重置',
    cinema: '9:16 短视频',
    standard: '标准视图',
    soundOn: '雷达音效 ON',
    soundOff: '静音',
    qualityAuto: '画质自动',
    qualityHigh: '高画质',
    qualityLow: '节能',
    dragHint: '直接从任意航班拖动绘制航线，接入绿色 ILS 盲降引导扇区',
    trafficSlider: '进场间隔 (秒)',
    stormSlider: '多普勒雷暴强度',
    conflictOverTitle: '🚨 违反 3 海里水平间隔 — 空中冲突',
    fuelOverTitle: '🚨 MAYDAY 紧急航班燃油耗尽',
    replay: '重新开始进近管制',
    webglFallback: '当前浏览器不支持 WebGL 2。',
    notes: [
      'ICAO 3 海里水平间隔：同高度航班接近至 3 海里内将触发 TCAS 告警，善用调速与盘旋拉开间距。',
      'ILS 仪表着陆：将航线拖入跑道延长线的绿色引导区，飞机即自动截获下滑道平稳降落。',
      '多普勒雷雨绕飞与 MAYDAY 优先：避开红色强对流雷暴区，并优先引导低油量紧急航班降落。',
    ],
  },
  fr: {
    landed: 'Atterris',
    score: 'Score ATC',
    safety: 'Sécurité',
    airborne: 'En vol',
    selectedLabel: 'Vol sélectionné',
    noSelected: 'Glissez un avion sur le radar pour le guider',
    holdBtn: 'Attente (Hold)',
    unholdBtn: 'Quitter Attente',
    speedBtn: 'Vitesse',
    goAroundBtn: 'Remise de gaz',
    pause: 'Pause',
    resume: 'Reprendre',
    reset: 'Réinitialiser',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    soundOn: 'Audio ATC ON',
    soundOff: 'Muet',
    qualityAuto: 'GFX Auto',
    qualityHigh: 'GFX Haut',
    qualityLow: 'GFX Éco',
    dragHint: 'Glissez directement un appareil vers le cône vert ILS pour l’aligner sur la piste',
    trafficSlider: 'Cadence Arrivées (s)',
    stormSlider: 'Intensité Orages Doppler',
    conflictOverTitle: '🚨 PERTE DE SÉPARATION 3 NM — ALERTE TCAS',
    fuelOverTitle: '🚨 PANNE DE CARBURANT VOL MAYDAY',
    replay: 'Recommencer',
    webglFallback: 'WebGL 2 indisponible.',
    notes: [
      'Séparation 3 NM : maintenez 3 milles nautiques entre appareils à même altitude grâce aux vecteurs et circuits d’attente.',
      'Capture ILS : tracez une trajectoire dans le faisceau vert pour déclencher l’approche finale automatique.',
      'Cellules orageuses & MAYDAY : contournez les noyaux rouges Doppler et donnez la priorité absolue aux vols en détresse.',
    ],
  },
  es: {
    landed: 'Aterrizados',
    score: 'Puntos ATC',
    safety: 'Seguridad',
    airborne: 'En vuelo',
    selectedLabel: 'Vuelo seleccionado',
    noSelected: 'Arrastra cualquier avión en el radar para vectorizar',
    holdBtn: 'Espera (Hold)',
    unholdBtn: 'Salir Espera',
    speedBtn: 'Velocidad',
    goAroundBtn: 'Frustrada',
    pause: 'Pausa',
    resume: 'Reanudar',
    reset: 'Reiniciar',
    cinema: '9:16 Shorts',
    standard: 'Estándar',
    soundOn: 'Audio ATC ON',
    soundOff: 'Silencio',
    qualityAuto: 'GFX Auto',
    qualityHigh: 'GFX Alto',
    qualityLow: 'GFX Eco',
    dragHint: 'Arrastra cualquier avión hacia el cono verde ILS para guiarlo a la pista',
    trafficSlider: 'Intervalo Llegadas (s)',
    stormSlider: 'Intensidad Tormentas Doppler',
    conflictOverTitle: '🚨 PÉRDIDA DE SEPARACIÓN 3 NM — ALERTA TCAS',
    fuelOverTitle: '🚨 VUELO MAYDAY SIN COMBUSTIBLE',
    replay: 'Reiniciar Control',
    webglFallback: 'WebGL 2 no disponible.',
    notes: [
      'Separación ICAO 3 NM: controla velocidades y circuitos de espera para evitar alertas TCAS.',
      'Captura ILS: traza la ruta dentro del cono verde para iniciar el descenso automático a pista.',
      'Radar Doppler y MAYDAY: rodea las tormentas rojas y da prioridad inmediata a emergencias de combustible.',
    ],
  },
};

/** Synthesizes crisp aviation ATC radar tones (ILS lock chime, touchdown chime, TCAS caution ping). */
class AtcAudioSynth {
  private ctx: AudioContext | null = null;
  enabled = false;

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  playTone(kind: 'ils' | 'landed' | 'conflict'): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    if (kind === 'conflict') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.setValueAtTime(660, now + 0.08);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    } else if (kind === 'landed') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046.5, now);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    }
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }
}

interface HudSnap {
  landedCount: number;
  score: number;
  safetyPct: number;
  airborneCount: number;
  paused: boolean;
  speedMult: 1 | 2;
  status: AtcState['status'];
  gameOverReason: AtcState['gameOverReason'];
  selected: {
    id: number;
    callsign: string;
    holding: boolean;
    speedSetting: SpeedSetting;
    ilsRunwayId: string | null;
  } | null;
  latestEvent: AtcEvent | null;
}

export default function SkylineAtc({ locale }: SkylineAtcProps) {
  const c = COPY[locale] ?? COPY.en;

  const [scenarioId, setScenarioId] = useState<AtcScenarioId>('incheon_rush');
  const [cinemaMode, setCinemaMode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [qualityPref, setQualityPref] = useState<QualityPreference>('auto');
  const [resolvedTier, setResolvedTier] = useState<ResolvedQualityTier>('high');
  const [webglFailed, setWebglFailed] = useState(false);
  const [labSpacing, setLabSpacing] = useState(8.5);
  const [labStorm, setLabStorm] = useState(1.0);

  const stateRef = useRef<AtcState>(createAtcState('incheon_rush', { warmup: true }));
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ovCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<SkylineAtcRenderer | null>(null);
  const monitorRef = useRef<AdaptiveTierMonitor>(new AdaptiveTierMonitor('high'));
  const qualityPrefRef = useRef<QualityPreference>('auto');
  const audioRef = useRef<AtcAudioSynth>(new AtcAudioSynth());
  const dragRef = useRef<{ pointerId: number; aircraftId: number; points: Vec2[] } | null>(null);

  const toHud = useCallback((st: AtcState): HudSnap => {
    const sel = st.aircraft.find((a) => a.id === st.selectedId) ?? null;
    return {
      landedCount: st.landedCount,
      score: st.score,
      safetyPct: Math.round(st.safetyPct),
      airborneCount: st.aircraft.length,
      paused: st.paused,
      speedMult: st.speedMult,
      status: st.status,
      gameOverReason: st.gameOverReason,
      selected: sel
        ? {
            id: sel.id,
            callsign: sel.callsign,
            holding: sel.holding,
            speedSetting: sel.speedSetting,
            ilsRunwayId: sel.ilsRunwayId,
          }
        : null,
      latestEvent: st.events[0] ?? null,
    };
  }, []);

  const [hud, setHud] = useState<HudSnap>(() => toHud(stateRef.current));
  const scenario = getAtcScenario(scenarioId);

  const loadScenario = useCallback(
    (id: AtcScenarioId) => {
      const sc = getAtcScenario(id);
      setScenarioId(sc.id);
      if (sc.isSandbox) {
        setLabSpacing(sc.spawnIntervalSec);
        setLabStorm(1.0);
      }
      dragRef.current = null;
      const next = createAtcState(sc.id, { warmup: true });
      stateRef.current = next;
      setHud(toHud(next));
    },
    [toHud],
  );

  // Support shareable ?scenario=incheon_rush|typhoon_cell|mayday_cross|radar_sandbox&cinema=1 deep links
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const scParam = sp.get('scenario') as AtcScenarioId | null;
    if (scParam && ATC_SCENARIOS.some((s) => s.id === scParam)) {
      loadScenario(scParam);
    }
    if (sp.get('cinema') === '1') setCinemaMode(true);
  }, [loadScenario]);

  // Quality tier sync
  useEffect(() => {
    qualityPrefRef.current = qualityPref;
    const gl = rendererRef.current?.getContext() ?? null;
    const nextTier = resolveQualityTier(qualityPref, detectDeviceHints(gl));
    monitorRef.current.setTier(nextTier);
    setResolvedTier(nextTier);
    if (rendererRef.current) {
      rendererRef.current.setQualityTier(nextTier);
      rendererRef.current.resize(QUALITY_PROFILES[nextTier].dprCap);
    }
  }, [qualityPref]);

  const clientToRadarWorld = (e: ReactPointerEvent<HTMLCanvasElement>): Vec2 | null => {
    const ov = ovCanvasRef.current;
    if (!ov) return null;
    const rect = ov.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const clipX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const clipY = 1 - ((e.clientY - rect.top) / rect.height) * 2;
    const { scaleX, scaleY } = computeRadarScale(ov.width, ov.height);
    return { x: clipX * scaleX, y: clipY * scaleY };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const pt = clientToRadarWorld(e);
    if (!pt) return;
    audioRef.current.unlock();
    const st = stateRef.current;

    // Find closest aircraft within generous touch-friendly radius
    let bestId: number | null = null;
    let bestD = 0.13;
    for (let i = 0; i < st.aircraft.length; i += 1) {
      const ac = st.aircraft[i];
      const d = Math.hypot(ac.x - pt.x, ac.y - pt.y);
      if (d < bestD) {
        bestD = d;
        bestId = ac.id;
      }
    }

    if (bestId !== null) {
      st.selectedId = bestId;
      dragRef.current = { pointerId: e.pointerId, aircraftId: bestId, points: [pt] };
      e.currentTarget.setPointerCapture(e.pointerId);
      setHud(toHud(st));
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const pt = clientToRadarWorld(e);
    if (!pt) return;
    const last = drag.points[drag.points.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 0.03) {
      drag.points.push(pt);
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (drag.points.length >= 2) {
      const st = stateRef.current;
      const beforeIls = st.aircraft.find((a) => a.id === drag.aircraftId)?.ilsRunwayId ?? null;
      assignAircraftPath(st, drag.aircraftId, drag.points);
      const afterIls = st.aircraft.find((a) => a.id === drag.aircraftId)?.ilsRunwayId ?? null;
      if (afterIls && afterIls !== beforeIls) {
        audioRef.current.playTone('ils');
      }
      setHud(toHud(st));
    }
  };

  // Mount WebGL 2 Phosphor Radar + Crisp HiDPI Aviation Data-Block Overlay
  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const ovCanvas = ovCanvasRef.current;
    if (!glCanvas || !ovCanvas) return;

    const renderer = SkylineAtcRenderer.create(glCanvas);
    if (!renderer) {
      setWebglFailed(true);
      return;
    }
    setWebglFailed(false);
    rendererRef.current = renderer;

    const initialTier = resolveQualityTier(qualityPrefRef.current, detectDeviceHints(renderer.getContext()));
    monitorRef.current.setTier(initialTier);
    setResolvedTier(initialTier);
    renderer.setQualityTier(initialTier);

    const ctx = ovCanvas.getContext('2d');
    const resizeAll = () => {
      const cap = QUALITY_PROFILES[monitorRef.current.current].dprCap;
      renderer.resize(cap);
      const dpr = Math.min(window.devicePixelRatio || 1, cap);
      const w = Math.max(2, Math.round(ovCanvas.clientWidth * dpr));
      const h = Math.max(2, Math.round(ovCanvas.clientHeight * dpr));
      if (ovCanvas.width !== w || ovCanvas.height !== h) {
        ovCanvas.width = w;
        ovCanvas.height = h;
      }
    };
    resizeAll();
    const ro = new ResizeObserver(resizeAll);
    ro.observe(glCanvas);

    let raf = 0;
    let lastMs = performance.now();
    let hudAccum = 0;
    let conflictBeepCooldown = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastMs) / 1000, 0.05);
      lastMs = now;
      conflictBeepCooldown = Math.max(0, conflictBeepCooldown - dt);

      const st = stateRef.current;
      const prevLanded = st.landedCount;

      stepAtcState(st, dt, false);

      if (st.landedCount > prevLanded) {
        audioRef.current.playTone('landed');
      }
      if (st.conflicts.some((cf) => cf.level === 2) && conflictBeepCooldown <= 0) {
        audioRef.current.playTone('conflict');
        conflictBeepCooldown = 1.2;
      }

      if (monitorRef.current.record(dt, qualityPrefRef.current === 'auto')) {
        const nextTier = monitorRef.current.current;
        setResolvedTier(nextTier);
        renderer.setQualityTier(nextTier);
        resizeAll();
      }

      renderer.render(st, dt);

      // Render crisp aviation blips, data blocks, runway labels, compass degrees & live drag spline
      if (ctx) {
        const w = ovCanvas.width;
        const h = ovCanvas.height;
        const { scaleX, scaleY } = computeRadarScale(w, h);
        const unitPx = Math.min(w / (2 * scaleX), h / (2 * scaleY));
        const s = Math.max(0.72, Math.min(1.35, unitPx / 460));
        const toPx = (wx: number, wy: number) => ({
          x: ((wx / scaleX) * 0.5 + 0.5) * w,
          y: (0.5 - (wy / scaleY) * 0.5) * h,
        });

        ctx.clearRect(0, 0, w, h);

        // 1. Compass cardinal markings & NM range labels
        ctx.font = `600 ${Math.round(11 * s)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillStyle = 'rgba(94, 234, 212, 0.62)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const north = toPx(0, 0.90);
        const south = toPx(0, -0.90);
        const east = toPx(0.90, 0);
        const west = toPx(-0.90, 0);
        ctx.fillText('360° N', north.x, north.y);
        ctx.fillText('180° S', south.x, south.y);
        ctx.fillText('090°', east.x, east.y);
        ctx.fillText('270°', west.x, west.y);

        ctx.font = `500 ${Math.round(10 * s)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillStyle = 'rgba(94, 234, 212, 0.42)';
        ctx.fillText('10NM', toPx(0.18, 0.18).x, toPx(0.18, 0.18).y);
        ctx.fillText('20NM', toPx(0.355, 0.355).x, toPx(0.355, 0.355).y);
        ctx.fillText('30NM', toPx(0.535, 0.535).x, toPx(0.535, 0.535).y);

        // 2. Runway Designators
        ctx.font = `700 ${Math.round(11 * s)}px ui-monospace, SFMono-Regular, monospace`;
        for (let i = 0; i < st.runways.length; i += 1) {
          const rw = st.runways[i];
          const endX = rw.x + Math.cos(rw.heading) * (rw.length + 0.045);
          const endY = rw.y + Math.sin(rw.heading) * (rw.length + 0.045);
          const pt = toPx(endX, endY);
          ctx.fillStyle = 'rgba(110, 231, 183, 0.92)';
          ctx.fillText(rw.label, pt.x, pt.y);
        }

        // 3. Live User Drag-to-Vector Preview Path
        const drag = dragRef.current;
        if (drag && drag.points.length >= 2) {
          const lastPt = drag.points[drag.points.length - 1];
          const snapping = st.runways.some(
            (rw) => pointInIlsCone(lastPt.x, lastPt.y, rw) || Math.hypot(lastPt.x - rw.x, lastPt.y - rw.y) < 0.07,
          );
          ctx.save();
          ctx.strokeStyle = snapping ? '#34d399' : '#38bdf8';
          ctx.lineWidth = 2.6 * s;
          ctx.setLineDash([7 * s, 5 * s]);
          ctx.beginPath();
          for (let i = 0; i < drag.points.length; i += 1) {
            const p = toPx(drag.points[i].x, drag.points[i].y);
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
          ctx.stroke();
          ctx.restore();

          if (snapping) {
            const lp = toPx(lastPt.x, lastPt.y);
            ctx.beginPath();
            ctx.arc(lp.x, lp.y, 14 * s, 0, Math.PI * 2);
            ctx.strokeStyle = '#34d399';
            ctx.lineWidth = 2 * s;
            ctx.stroke();
            ctx.fillStyle = '#34d399';
            ctx.font = `700 ${Math.round(11 * s)}px ui-monospace, monospace`;
            ctx.fillText('ILS LOCK', lp.x, lp.y - 20 * s);
          }
        }

        // 4. Aircraft Blips, Headings, 3NM Separation Rings & ATC Data Blocks
        for (let i = 0; i < st.aircraft.length; i += 1) {
          const ac = st.aircraft[i];
          const pos = toPx(ac.x, ac.y);
          const isSel = ac.id === st.selectedId;
          const isMayday = ac.kind === 'mayday';
          const isIls = ac.ilsRunwayId !== null;
          const col =
            ac.conflictLevel === 2
              ? '#fb7185'
              : isMayday
                ? '#f97316'
                : isIls
                  ? '#34d399'
                  : ac.inStorm
                    ? '#facc15'
                    : '#5eead4';

          // Selected aircraft 3NM ICAO separation reference ring
          if (isSel || ac.conflictLevel > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, SEPARATION_CONFLICT_WORLD * unitPx, 0, Math.PI * 2);
            ctx.strokeStyle = ac.conflictLevel === 2 ? 'rgba(251, 113, 133, 0.85)' : 'rgba(94, 234, 212, 0.35)';
            ctx.lineWidth = (ac.conflictLevel === 2 ? 2.0 : 1.2) * s;
            ctx.setLineDash([4 * s, 4 * s]);
            ctx.stroke();
            ctx.restore();
          }

          // Crisp aircraft chevron icon rotated to heading (note screen Y is inverted from radar Y!)
          ctx.save();
          ctx.translate(pos.x, pos.y);
          ctx.rotate(-ac.heading);
          ctx.fillStyle = col;
          ctx.beginPath();
          const sz = (ac.kind === 'heavy' ? 9.5 : 8) * s;
          ctx.moveTo(sz, 0);
          ctx.lineTo(-sz * 0.75, sz * 0.65);
          ctx.lineTo(-sz * 0.35, 0);
          ctx.lineTo(-sz * 0.75, -sz * 0.65);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          // Selection corner target bracket
          if (isSel) {
            const b = 14 * s;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.8 * s;
            ctx.strokeRect(pos.x - b, pos.y - b, b * 2, b * 2);
          }

          // ATC Data Block with leader line
          const tagX = pos.x + 18 * s;
          const tagY = pos.y - 16 * s;
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
          ctx.lineWidth = 1 * s;
          ctx.beginPath();
          ctx.moveTo(pos.x + 6 * s, pos.y - 5 * s);
          ctx.lineTo(tagX - 2 * s, tagY + 4 * s);
          ctx.stroke();

          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.font = `700 ${Math.round(11 * s)}px ui-monospace, SFMono-Regular, monospace`;
          ctx.fillStyle = col;
          const badge = isMayday ? `⚠ ${ac.callsign}` : ac.callsign;
          ctx.fillText(badge, tagX, tagY);

          ctx.font = `500 ${Math.round(10 * s)}px ui-monospace, SFMono-Regular, monospace`;
          ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
          const subLine = isMayday
            ? `FUEL ${Math.ceil(ac.fuelSec)}s · ${SPEED_KNOTS[ac.speedSetting]}kt`
            : isIls
              ? `ILS ${ac.ilsRunwayId} · ${Math.round(ac.altitudeFt / 100) * 100}ft`
              : ac.holding
                ? `HOLD · ${SPEED_KNOTS[ac.speedSetting]}kt`
                : `FL0${Math.round(ac.altitudeFt / 100)} · ${SPEED_KNOTS[ac.speedSetting]}kt`;
          ctx.fillText(subLine, tagX, tagY + 13 * s);
        }
      }

      hudAccum += dt;
      if (hudAccum >= 0.1 || st.status === 'gameover') {
        hudAccum = 0;
        setHud(toHud(st));
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [toHud]);

  const toggleSound = () => {
    audioRef.current.unlock();
    const next = !soundEnabled;
    audioRef.current.enabled = next;
    setSoundEnabled(next);
  };

  const togglePause = () => {
    stateRef.current.paused = !stateRef.current.paused;
    setHud(toHud(stateRef.current));
  };

  const toggleSpeed = () => {
    stateRef.current.speedMult = stateRef.current.speedMult === 1 ? 2 : 1;
    setHud(toHud(stateRef.current));
  };

  const cycleQuality = () => {
    setQualityPref((prev) => (prev === 'auto' ? 'high' : prev === 'high' ? 'low' : 'auto'));
  };

  const qualityLabel =
    qualityPref === 'auto'
      ? `${c.qualityAuto} (${resolvedTier.toUpperCase()})`
      : qualityPref === 'high'
        ? c.qualityHigh
        : c.qualityLow;

  return (
    <section className="mx-auto w-full max-w-6xl">
      {/* Top Toolbar: Scenarios + Playback / Audio / Quality / Cinema */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist">
          {ATC_SCENARIOS.map((sc) => {
            const active = sc.id === scenarioId;
            return (
              <button
                key={sc.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => loadScenario(sc.id)}
                className={
                  active
                    ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground shadow-sm'
                    : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground hover:bg-accent'
                }
              >
                {sc.id === 'typhoon_cell' ? (
                  <CloudLightning className="h-4 w-4" aria-hidden="true" />
                ) : sc.id === 'mayday_cross' ? (
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                ) : sc.id === 'radar_sandbox' ? (
                  <Sliders className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Radar className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{locale === 'ko' ? sc.name.ko : sc.name.en}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={toggleSound}
            className={
              soundEnabled
                ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground'
                : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent'
            }
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
            {soundEnabled ? c.soundOn : c.soundOff}
          </button>

          <button
            type="button"
            onClick={togglePause}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            {hud.paused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
            {hud.paused ? c.resume : c.pause}
          </button>

          <button
            type="button"
            onClick={toggleSpeed}
            className={
              hud.speedMult === 2
                ? 'inline-flex h-10 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground'
                : 'inline-flex h-10 items-center gap-1 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent'
            }
          >
            <FastForward className="h-4 w-4" aria-hidden="true" />
            {hud.speedMult}×
          </button>

          <button
            type="button"
            onClick={cycleQuality}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <Gauge className="h-4 w-4" aria-hidden="true" />
            {qualityLabel}
          </button>

          <button
            type="button"
            onClick={() => setCinemaMode((p) => !p)}
            className={
              cinemaMode
                ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground'
                : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent'
            }
          >
            <Clapperboard className="h-4 w-4" aria-hidden="true" />
            {cinemaMode ? c.standard : c.cinema}
          </button>

          <button
            type="button"
            onClick={() => loadScenario(scenarioId)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {c.reset}
          </button>
        </div>
      </div>

      {/* Main 4-Pass WebGL 2 Phosphor Radar Scope Viewport */}
      <div
        className={
          cinemaMode
            ? 'relative mx-auto h-160 w-full max-w-sm overflow-hidden rounded-2xl border border-border bg-foreground shadow-xl'
            : 'relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-foreground shadow-xl'
        }
      >
        {webglFailed ? (
          <div className="flex h-full w-full items-center justify-center p-6 text-center text-sm text-primary-foreground">
            {c.webglFallback}
          </div>
        ) : (
          <>
            <canvas ref={glCanvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
            <canvas
              ref={ovCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
              aria-label={locale === 'ko' ? scenario.name.ko : scenario.name.en}
            />
          </>
        )}

        {/* Top-Left Live TRACON Telemetry HUD */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <PlaneLanding className="h-3.5 w-3.5" aria-hidden="true" />
              {c.landed}
            </div>
            <div className="text-sm font-bold tabular-nums text-foreground">{hud.landedCount}</div>
          </div>

          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="text-xs text-muted-foreground">{c.score}</div>
            <div className="text-sm font-bold tabular-nums text-primary">{hud.score.toLocaleString()}</div>
          </div>

          {!scenario.isSandbox && (
            <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                {c.safety}
              </div>
              <div className="text-sm font-bold tabular-nums text-foreground">{hud.safetyPct}%</div>
            </div>
          )}

          {!cinemaMode && (
            <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md sm:block">
              <div className="text-xs text-muted-foreground">{c.airborne}</div>
              <div className="text-sm font-bold tabular-nums text-foreground">{hud.airborneCount}</div>
            </div>
          )}
        </div>

        {/* Top-Right Latest ATC Radio Log Pill */}
        {hud.latestEvent && (
          <div className="pointer-events-none absolute top-3 right-3 hidden max-w-xs truncate rounded-lg bg-background/85 px-3 py-1.5 text-xs font-medium text-foreground backdrop-blur-md sm:block">
            {locale === 'ko' ? hud.latestEvent.textKo : hud.latestEvent.textEn}
          </div>
        )}

        {/* Bottom-Right Drag Vector Hint */}
        {hud.status === 'running' && (
          <div className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-background/80 px-3 py-1 text-xs font-medium text-foreground backdrop-blur-md">
            {c.dragHint}
          </div>
        )}

        {/* Game Over Overlay */}
        {hud.status === 'gameover' && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-xl space-y-4">
              <h2 className="text-lg font-bold text-foreground">
                {hud.gameOverReason === 'fuel' ? c.fuelOverTitle : c.conflictOverTitle}
              </h2>
              <div className="grid grid-cols-2 gap-3 text-center">
                <div>
                  <div className="text-xs text-muted-foreground">{c.landed}</div>
                  <div className="text-base font-bold tabular-nums text-foreground">{hud.landedCount}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">{c.score}</div>
                  <div className="text-base font-bold tabular-nums text-primary">{hud.score.toLocaleString()}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => loadScenario(scenarioId)}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {c.replay}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Tactile ATC Clearance Deck (Flat Single Surface — OIYO 결) */}
      <div className="mt-4 rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-foreground">
              {locale === 'ko' ? scenario.subtitle.ko : scenario.subtitle.en}
            </p>
            <p className="text-xs text-muted-foreground">
              {hud.selected
                ? `${c.selectedLabel}: ${hud.selected.callsign} (${SPEED_KNOTS[hud.selected.speedSetting]}kt${hud.selected.ilsRunwayId ? ` · ILS ${hud.selected.ilsRunwayId}` : ''})`
                : c.noSelected}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!hud.selected || hud.status !== 'running'}
              onClick={() => {
                if (!hud.selected) return;
                toggleHoldOrbit(stateRef.current, hud.selected.id);
                setHud(toHud(stateRef.current));
              }}
              className={
                hud.selected?.holding
                  ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-sm'
                  : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-45'
              }
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {hud.selected?.holding ? c.unholdBtn : c.holdBtn}
            </button>

            <button
              type="button"
              disabled={!hud.selected || hud.status !== 'running'}
              onClick={() => {
                if (!hud.selected) return;
                cycleAircraftSpeed(stateRef.current, hud.selected.id);
                setHud(toHud(stateRef.current));
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-45"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              {c.speedBtn} ({hud.selected ? `${SPEED_KNOTS[hud.selected.speedSetting]}kt` : '—'})
            </button>

            <button
              type="button"
              disabled={!hud.selected || hud.status !== 'running'}
              onClick={() => {
                if (!hud.selected) return;
                triggerGoAround(stateRef.current, hud.selected.id);
                setHud(toHud(stateRef.current));
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-45"
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              {c.goAroundBtn}
            </button>
          </div>
        </div>

        {/* TRACON Training Lab Sliders */}
        {scenario.isSandbox && (
          <div className="grid gap-4 pt-1 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span>{c.trafficSlider}</span>
                <span className="tabular-nums text-muted-foreground">{labSpacing.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={3.8}
                max={14.0}
                step={0.5}
                value={labSpacing}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setLabSpacing(v);
                  stateRef.current.spawnIntervalSec = v;
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span>{c.stormSlider}</span>
                <span className="tabular-nums text-muted-foreground">{Math.round(labStorm * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.4}
                step={0.1}
                value={labStorm}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setLabStorm(v);
                  stateRef.current.stormIntensityScale = v;
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>
          </div>
        )}
      </div>

      {/* Aviation ATC Explainer Strip */}
      <ul className="mt-5 grid gap-3 sm:grid-cols-3">
        {c.notes.map((note, idx) => (
          <li key={idx} className="rounded-xl border border-border bg-card p-4 text-sm leading-relaxed text-muted-foreground">
            {note}
          </li>
        ))}
      </ul>
    </section>
  );
}
