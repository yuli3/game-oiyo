import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  Clapperboard,
  Cpu,
  Droplets,
  Flame,
  FlaskConical,
  Gauge,
  Pause,
  Play,
  Radiation,
  RotateCcw,
  Scissors,
  ShieldCheck,
  Sun,
  Zap,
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
  GRID_SCENARIOS,
  NOMINAL_HZ,
  adjustGasTarget,
  createGridState,
  formatGridClock,
  getGridScenario,
  setEssMode,
  stepGridState,
  toggleLoadShedding,
  triggerPumpedHydro,
  type EssMode,
  type GridEvent,
  type GridScenarioId,
  type GridState,
} from '../../lib/games/grid-blackout';
import {
  GRID_NODES,
  GridBlackoutRenderer,
  SCOPE_RECT,
} from '../../lib/games/grid-blackout-renderer';

export interface GridBlackoutProps {
  locale: Locale;
}

interface Copy {
  clock: string;
  freq: string;
  balance: string;
  inertia: string;
  nucLabel: string;
  solarLabel: string;
  gasLabel: string;
  essLabel: string;
  metroLabel: string;
  aiLabel: string;
  fabLabel: string;
  gasDownBtn: string;
  gasUpBtn: string;
  essDischargeBtn: string;
  essStandbyBtn: string;
  hydroBtn: string;
  shedBtn: string;
  shedOffBtn: string;
  pause: string;
  resume: string;
  reset: string;
  cinema: string;
  standard: string;
  qualityAuto: string;
  qualityHigh: string;
  qualityLow: string;
  solarSlider: string;
  aiSlider: string;
  gasSlider: string;
  blackoutLowTitle: string;
  blackoutHighTitle: string;
  defendedTitle: string;
  replay: string;
  webglFallback: string;
  notes: readonly [string, string, string];
}

const COPY: Record<Locale, Copy> = {
  ko: {
    clock: '급전 시각',
    freq: '계통 주파수',
    balance: '수급 차',
    inertia: '계통 관성',
    nucLabel: '원자력',
    solarLabel: '태양광',
    gasLabel: 'LNG 화력',
    essLabel: 'ESS 배터리',
    metroLabel: '수도권',
    aiLabel: 'AI 클러스터',
    fabLabel: '반도체 단지',
    gasDownBtn: 'LNG 감발 (-300)',
    gasUpBtn: 'LNG 증발 (+300)',
    essDischargeBtn: 'ESS 방전 (+650MW)',
    essStandbyBtn: 'ESS 방전 중지',
    hydroBtn: '양수 비상 (+420MW)',
    shedBtn: '순환 단전 (-420MW)',
    shedOffBtn: '순환 단전 해제',
    pause: '일시정지',
    resume: '재개',
    reset: '초기화',
    cinema: '9:16 숏폼',
    standard: '일반 화면',
    qualityAuto: '화질 자동',
    qualityHigh: '고화질',
    qualityLow: '절전',
    solarSlider: '태양광 설비 비중',
    aiSlider: 'AI 데이터센터 부하',
    gasSlider: 'LNG 복합화력 목표 출력',
    blackoutLowTitle: '💥 59.00Hz 붕괴 — 전국 대정전(Blackout)!',
    blackoutHighTitle: '💥 61.00Hz 과주파수 — 발전기 연쇄 트립!',
    defendedTitle: '🏆 60.00Hz 대정전 방어 성공!',
    replay: '다시 급전하기',
    webglFallback: '이 브라우저에서는 WebGL 2를 사용할 수 없습니다.',
    notes: [
      '60.00Hz 주파수 법칙(Swing Equation): 전기는 저장하지 못하므로 매 초 발전량과 소비량이 일치해야 합니다. 공급이 부족하면 전국 터빈이 느려지며 59.00Hz 이하에서 연쇄 대정전이 터집니다.',
      '태양광 덕 커브 & 저관성 위기: 오후 5시 일몰로 태양광이 급감할 때, 회전 관성이 없는 인버터 비중이 높을수록 주파수 추락 속도(RoCoF)가 훨씬 빨라집니다.',
      '실전 급전 4단계 방어: 0.1초 반응 ESS 배터리로 1차 충격을 흡수하고, 그사이 양수발전과 LNG 복합화력 램프업을 가동해 60.00Hz로 복원합니다.',
    ],
  },
  en: {
    clock: 'Dispatch Time',
    freq: 'Grid Freq',
    balance: 'Net MW',
    inertia: 'Inertia H',
    nucLabel: 'Nuclear',
    solarLabel: 'Solar',
    gasLabel: 'LNG Gas',
    essLabel: 'Battery ESS',
    metroLabel: 'Metro City',
    aiLabel: 'AI Cluster',
    fabLabel: 'Chip Fab',
    gasDownBtn: 'LNG -300 MW',
    gasUpBtn: 'LNG +300 MW',
    essDischargeBtn: 'Fire ESS (+650 MW)',
    essStandbyBtn: 'Stop ESS',
    hydroBtn: 'Hydro (+420 MW)',
    shedBtn: 'Load Shed (-420 MW)',
    shedOffBtn: 'Restore Load',
    pause: 'Pause',
    resume: 'Resume',
    reset: 'Reset',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    qualityAuto: 'Auto GFX',
    qualityHigh: 'High GFX',
    qualityLow: 'Eco GFX',
    solarSlider: 'Solar Capacity Share',
    aiSlider: 'AI Data Center Load',
    gasSlider: 'LNG Peaker Setpoint',
    blackoutLowTitle: '💥 59.00 Hz BREACH — NATIONWIDE BLACKOUT!',
    blackoutHighTitle: '💥 61.00 Hz OVERSPEED — TURBINE TRIP!',
    defendedTitle: '🏆 NATIONAL GRID DEFENDED AT 60.00 Hz!',
    replay: 'Restart Dispatch Shift',
    webglFallback: 'WebGL 2 is unavailable in this browser.',
    notes: [
      'The 60.00 Hz Swing Equation: Electricity must match demand every millisecond. Deficit slows spinning turbines nationwide—crossing 59.00 Hz triggers cascade blackout.',
      'Solar Duck Curve & Low Inertia: Sunset removes gigawatts of zero-inertia solar right as evening loads surge, making frequency drop far faster.',
      'Real Control-Room Defense: Catch instant shocks with millisecond Battery ESS while ramping Pumped Hydro and LNG gas peakers back to 60.00 Hz.',
    ],
  },
  ja: {
    clock: '給電時刻',
    freq: '系統周波数',
    balance: '需給差',
    inertia: '慣性力 H',
    nucLabel: '原子力',
    solarLabel: '太陽光',
    gasLabel: 'LNG火力',
    essLabel: '蓄電池ESS',
    metroLabel: '首都圏',
    aiLabel: 'AI基盤',
    fabLabel: '半導体工場',
    gasDownBtn: 'LNG -300 MW',
    gasUpBtn: 'LNG +300 MW',
    essDischargeBtn: 'ESS放電 (+650MW)',
    essStandbyBtn: 'ESS停止',
    hydroBtn: '揚水発電 (+420MW)',
    shedBtn: '計画停電 (-420MW)',
    shedOffBtn: '停電解除',
    pause: '一時停止',
    resume: '再開',
    reset: 'リセット',
    cinema: '9:16 縦画面',
    standard: '通常表示',
    qualityAuto: '画質自動',
    qualityHigh: '高画質',
    qualityLow: '軽量',
    solarSlider: '太陽光比率',
    aiSlider: 'AIデータセンター負荷',
    gasSlider: 'LNG目標出力',
    blackoutLowTitle: '💥 59.00Hz崩壊 — 大規模ブラックアウト！',
    blackoutHighTitle: '💥 61.00Hz過周波数 — 発電機トリップ！',
    defendedTitle: '🏆 60.00Hz 系統防衛成功！',
    replay: 'もう一度給電する',
    webglFallback: 'WebGL 2を利用できません。',
    notes: [
      '同時同量と60Hz：発電と消費が崩れると周波数が急変し、59.00Hz割れで連鎖停電が発生します。',
      '太陽光ダックカーブ：日没時の急激な出力低下と夕方の需要急増を予測して火力を立ち上げる必要があります。',
      'ESS蓄電池で瞬時のショックを吸収しつつ、揚水発電とLNG火力を起動するのが実務の鉄則です。',
    ],
  },
  zh: {
    clock: '调度时间',
    freq: '电网频率',
    balance: '供需差',
    inertia: '系统惯量',
    nucLabel: '核电基荷',
    solarLabel: '光伏发电',
    gasLabel: '燃气调峰',
    essLabel: '储能 ESS',
    metroLabel: '都市负荷',
    aiLabel: 'AI 算力群',
    fabLabel: '芯片工厂',
    gasDownBtn: '燃气 -300 MW',
    gasUpBtn: '燃气 +300 MW',
    essDischargeBtn: '储能放电 (+650MW)',
    essStandbyBtn: '停止放电',
    hydroBtn: '抽水蓄能 (+420MW)',
    shedBtn: '紧急切负荷 (-420)',
    shedOffBtn: '恢复供电',
    pause: '暂停',
    resume: '继续',
    reset: '重置',
    cinema: '9:16 短视频',
    standard: '标准视图',
    qualityAuto: '画质自动',
    qualityHigh: '高画质',
    qualityLow: '节能',
    solarSlider: '光伏装机比例',
    aiSlider: 'AI 数据中心负荷',
    gasSlider: '燃气目标出力',
    blackoutLowTitle: '💥 跌破 59.00Hz — 全国连锁大停电！',
    blackoutHighTitle: '💥 超过 61.00Hz — 机组超速跳闸！',
    defendedTitle: '🏆 成功守住 60.00Hz 电网！',
    replay: '重新开始调度',
    webglFallback: '当前浏览器不支持 WebGL 2。',
    notes: [
      '60Hz 摇摆方程：发用电必须毫秒级实时平衡，跌破 59.00Hz 将触发全国连锁解列停电。',
      '光伏鸭子曲线：傍晚日落导致零惯量光伏骤降，同时晚高峰负荷飙升，极易引发频率崩溃。',
      '先用毫秒级 ESS 储能顶住冲击，再快速拉升燃气机组与抽水蓄能即可稳住电网。',
    ],
  },
  fr: {
    clock: 'Heure',
    freq: 'Fréquence',
    balance: 'Écart MW',
    inertia: 'Inertie H',
    nucLabel: 'Nucléaire',
    solarLabel: 'Solaire',
    gasLabel: 'Gaz LNG',
    essLabel: 'Batterie ESS',
    metroLabel: 'Métropole',
    aiLabel: 'Cluster IA',
    fabLabel: 'Usine Puces',
    gasDownBtn: 'Gaz -300 MW',
    gasUpBtn: 'Gaz +300 MW',
    essDischargeBtn: 'Décharger ESS (+650)',
    essStandbyBtn: 'Stop ESS',
    hydroBtn: 'Hydro (+420 MW)',
    shedBtn: 'Délestage (-420 MW)',
    shedOffBtn: 'Rétablir',
    pause: 'Pause',
    resume: 'Reprendre',
    reset: 'Réinitialiser',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    qualityAuto: 'GFX Auto',
    qualityHigh: 'GFX Haut',
    qualityLow: 'GFX Éco',
    solarSlider: 'Part Solaire',
    aiSlider: 'Charge Data Center IA',
    gasSlider: 'Consigne Gaz LNG',
    blackoutLowTitle: '💥 SOUS-FRÉQUENCE 59 Hz — BLACK-OUT !',
    blackoutHighTitle: '💥 SUR-FRÉQUENCE 61 Hz — DÉCLENCHEMENT !',
    defendedTitle: '🏆 RÉSEAU STABILISÉ À 60.00 Hz !',
    replay: 'Recommencer',
    webglFallback: 'WebGL 2 indisponible.',
    notes: [
      'Équation de fréquence : production et consommation doivent s’équilibrer à chaque instant autour de 60.00 Hz.',
      'Courbe en canard solaire : au coucher du soleil, la chute brutale du solaire met le réseau sous tension.',
      'Les batteries ESS absorbent le choc immédiat pendant que les turbines gaz et STEP montent en puissance.',
    ],
  },
  es: {
    clock: 'Hora Red',
    freq: 'Frecuencia',
    balance: 'Saldo MW',
    inertia: 'Inercia H',
    nucLabel: 'Nuclear',
    solarLabel: 'Solar',
    gasLabel: 'Gas LNG',
    essLabel: 'Batería ESS',
    metroLabel: 'Metrópoli',
    aiLabel: 'Clúster IA',
    fabLabel: 'Fábrica Chips',
    gasDownBtn: 'Gas -300 MW',
    gasUpBtn: 'Gas +300 MW',
    essDischargeBtn: 'Descargar ESS (+650)',
    essStandbyBtn: 'Parar ESS',
    hydroBtn: 'Hidro (+420 MW)',
    shedBtn: 'Corte Rotativo (-420)',
    shedOffBtn: 'Restaurar',
    pause: 'Pausa',
    resume: 'Reanudar',
    reset: 'Reiniciar',
    cinema: '9:16 Shorts',
    standard: 'Estándar',
    qualityAuto: 'GFX Auto',
    qualityHigh: 'GFX Alto',
    qualityLow: 'GFX Eco',
    solarSlider: 'Cuota Solar',
    aiSlider: 'Carga Centro IA',
    gasSlider: 'Consigna Gas LNG',
    blackoutLowTitle: '💥 BAJA FRECUENCIA 59 Hz — ¡APAGÓN!',
    blackoutHighTitle: '💥 SOBREFRECUENCIA 61 Hz — ¡DISPARO!',
    defendedTitle: '🏆 ¡RED NACIONAL DEFENDIDA A 60.00 Hz!',
    replay: 'Reiniciar Turno',
    webglFallback: 'WebGL 2 no disponible.',
    notes: [
      'Ecuación de oscilación: la generación debe igualar la demanda cada segundo o la frecuencia colapsa.',
      'Curva del pato solar: al anochecer el desplome solar coincide con el pico de consumo urbano.',
      'Usa baterías ESS al instante mientras suben las turbinas de gas y bombeo hidroeléctrico.',
    ],
  },
};

interface HudSnap {
  hour: number;
  frequencyHz: number;
  netBalanceMw: number;
  inertiaH: number;
  gasMw: number;
  gasTargetMw: number;
  essMode: EssMode;
  essSocPct: number;
  hydroActiveSec: number;
  hydroCooldownSec: number;
  loadShedActive: boolean;
  stabilityScore: number;
  paused: boolean;
  status: GridState['status'];
  grade: GridState['grade'];
  latestEvent: GridEvent | null;
}

export default function GridBlackout({ locale }: GridBlackoutProps) {
  const c = COPY[locale] ?? COPY.en;

  const [scenarioId, setScenarioId] = useState<GridScenarioId>('duck_curve');
  const [cinemaMode, setCinemaMode] = useState(false);
  const [qualityPref, setQualityPref] = useState<QualityPreference>('auto');
  const [resolvedTier, setResolvedTier] = useState<ResolvedQualityTier>('high');
  const [webglFailed, setWebglFailed] = useState(false);

  // Grid Sandbox sliders
  const [labSolar, setLabSolar] = useState(1.0);
  const [labAi, setLabAi] = useState(1.0);
  const [labGas, setLabGas] = useState(500);

  const stateRef = useRef<GridState>(createGridState('duck_curve', { warmupSec: 26 }));
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ovCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<GridBlackoutRenderer | null>(null);
  const monitorRef = useRef<AdaptiveTierMonitor>(new AdaptiveTierMonitor('high'));
  const qualityPrefRef = useRef<QualityPreference>('auto');

  const toHud = useCallback(
    (st: GridState): HudSnap => ({
      hour: st.hour,
      frequencyHz: st.frequencyHz,
      netBalanceMw: Math.round(st.netBalanceMw),
      inertiaH: st.inertiaH,
      gasMw: Math.round(st.gasMw),
      gasTargetMw: Math.round(st.gasTargetMw),
      essMode: st.essMode,
      essSocPct: Math.round(st.essSocPct),
      hydroActiveSec: Math.ceil(st.hydroActiveSec),
      hydroCooldownSec: Math.ceil(st.hydroCooldownSec),
      loadShedActive: st.loadShedActive,
      stabilityScore: Math.round(st.stabilityScore),
      paused: st.paused,
      status: st.status,
      grade: st.grade,
      latestEvent: st.events[0] ?? null,
    }),
    [],
  );

  const [hud, setHud] = useState<HudSnap>(() => toHud(stateRef.current));
  const scenario = getGridScenario(scenarioId);

  const loadScenario = useCallback(
    (id: GridScenarioId, warmupSec = 0) => {
      const sc = getGridScenario(id);
      setScenarioId(sc.id);
      const next = createGridState(sc.id, { warmupSec });
      if (sc.isSandbox) {
        setLabSolar(1.0);
        setLabAi(1.0);
        setLabGas(Math.round(next.gasTargetMw));
      }
      stateRef.current = next;
      setHud(toHud(next));
    },
    [toHud],
  );

  // Support shareable ?scenario=duck_curve|ai_surge|plant_trip|grid_lab&warmup=28&cinema=1 deep links
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const scParam = sp.get('scenario') as GridScenarioId | null;
    const warmParam = sp.get('warmup');
    const warm = warmParam !== null && !Number.isNaN(Number(warmParam)) ? Math.max(0, Math.min(55, Number(warmParam))) : 24;
    if (scParam && GRID_SCENARIOS.some((s) => s.id === scParam)) {
      loadScenario(scParam, warm);
    } else if (warmParam !== null) {
      loadScenario('duck_curve', warm);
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

  // Mount 4-Pass WebGL 2 Power Grid Renderer + Crisp HiDPI Dispatch Label Overlay
  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const ovCanvas = ovCanvasRef.current;
    if (!glCanvas || !ovCanvas) return;

    const renderer = GridBlackoutRenderer.create(glCanvas);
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

    const tick = (now: number) => {
      const dt = Math.min((now - lastMs) / 1000, 0.05);
      lastMs = now;

      const st = stateRef.current;
      stepGridState(st, dt);

      if (monitorRef.current.record(dt, qualityPrefRef.current === 'auto')) {
        const nextTier = monitorRef.current.current;
        setResolvedTier(nextTier);
        renderer.setQualityTier(nextTier);
        resizeAll();
      }

      renderer.render(st, dt);

      // Render crisp vector typography for the 7 substation nodes + central 60.00 Hz core + oscilloscope labels
      if (ctx) {
        const w = ovCanvas.width;
        const h = ovCanvas.height;
        const compact = w < 720;
        const s = Math.max(0.7, Math.min(1.4, w / 1150));
        ctx.clearRect(0, 0, w, h);

        const toPx = (u: number, v: number) => ({ x: u * w, y: (1 - v) * h });

        const drawNodeText = (node: { u: number; v: number }, label: string, val: string, accent: string) => {
          const p = toPx(node.u, node.v);
          ctx.save();
          ctx.shadowColor = 'rgba(2, 6, 23, 0.95)';
          ctx.shadowBlur = 8 * s;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.font = `700 ${Math.round((compact ? 10 : 12) * s)}px system-ui, -apple-system, sans-serif`;
          ctx.fillStyle = 'rgba(241, 245, 249, 0.94)';
          ctx.fillText(label, p.x, p.y - 2 * s);

          ctx.textBaseline = 'top';
          ctx.font = `800 ${Math.round((compact ? 11 : 14) * s)}px ui-monospace, SFMono-Regular, monospace`;
          ctx.fillStyle = accent;
          ctx.fillText(val, p.x, p.y + 3 * s);
          ctx.restore();
        };

        drawNodeText(
          GRID_NODES.nuclear,
          st.nuclearTripped ? `${c.nucLabel} TRIP` : c.nucLabel,
          `${Math.round(st.nuclearMw)} MW`,
          st.nuclearTripped ? '#fb7185' : '#93c5fd',
        );
        drawNodeText(GRID_NODES.solar, c.solarLabel, `${Math.round(st.solarMw)} MW`, '#fcd34d');
        drawNodeText(GRID_NODES.gas, c.gasLabel, `${Math.round(st.gasMw)} MW`, '#fdba74');
        drawNodeText(
          GRID_NODES.ess,
          `${c.essLabel} ${Math.round(st.essSocPct)}%`,
          st.essMw > 0 ? `+${Math.round(st.essMw)} MW` : st.essMw < 0 ? `${Math.round(st.essMw)} MW` : 'STBY',
          st.essMw > 0 ? '#5eead4' : '#cbd5e1',
        );

        drawNodeText(
          GRID_NODES.metro,
          st.loadShedActive ? `${c.metroLabel} (SHED)` : c.metroLabel,
          `${Math.round(st.metroMw)} MW`,
          st.loadShedActive ? '#fb923c' : '#67e8f9',
        );
        drawNodeText(GRID_NODES.ai, c.aiLabel, `${Math.round(st.aiDcMw)} MW`, '#e879f9');
        drawNodeText(GRID_NODES.fab, c.fabLabel, `${Math.round(st.fabMw)} MW`, '#6ee7b7');

        // Central 345kV National Synchronous Frequency Core (dark inner glass disc for 100% legibility over additive sparks)
        const bus = toPx(GRID_NODES.bus.u, GRID_NODES.bus.v);
        const drift = Math.abs(st.frequencyHz - NOMINAL_HZ);
        const hzCol = drift > 0.55 ? '#fb7185' : drift > 0.28 ? '#fbbf24' : '#5eead4';
        ctx.save();
        ctx.beginPath();
        ctx.arc(bus.x, bus.y, Math.min(w, h) * (compact ? 0.095 : 0.082), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(6, 12, 26, 0.78)';
        ctx.fill();
        ctx.shadowColor = 'rgba(2, 6, 23, 0.98)';
        ctx.shadowBlur = 10 * s;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${Math.round((compact ? 17 : 25) * s)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillStyle = hzCol;
        ctx.fillText(`${st.frequencyHz.toFixed(2)} Hz`, bus.x, bus.y - 6 * s);

        ctx.font = `700 ${Math.round((compact ? 10 : 12) * s)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillStyle = st.netBalanceMw < -80 ? '#fda4af' : '#e2e8f0';
        const sign = st.netBalanceMw >= 0 ? '+' : '';
        ctx.fillText(`${sign}${Math.round(st.netBalanceMw)} MW`, bus.x, bus.y + 17 * s);
        ctx.restore();

        // Lower Oscilloscope Scale Labels
        const topLeft = toPx(SCOPE_RECT.x0 + 0.015, SCOPE_RECT.y1 - 0.018);
        const botLeft = toPx(SCOPE_RECT.x0 + 0.015, SCOPE_RECT.y0 + 0.014);
        const midRight = toPx(SCOPE_RECT.x1 - 0.015, 0.18);
        ctx.textAlign = 'left';
        ctx.font = `700 ${Math.round((compact ? 9 : 11) * s)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.textBaseline = 'top';
        ctx.fillStyle = 'rgba(251, 113, 133, 0.88)';
        ctx.fillText('61.00 Hz OVER-TRIP', topLeft.x, topLeft.y);
        ctx.textBaseline = 'bottom';
        ctx.fillText('59.00 Hz BLACKOUT', botLeft.x, botLeft.y);

        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(94, 234, 212, 0.82)';
        ctx.fillText('60.00 Hz AC', midRight.x, midRight.y);
      }

      hudAccum += dt;
      if (hudAccum >= 0.1 || st.status !== 'running') {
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
  }, [c, toHud]);

  const togglePause = () => {
    stateRef.current.paused = !stateRef.current.paused;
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
      {/* Top Toolbar: Scenarios + Playback / Quality / Cinema */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist">
          {GRID_SCENARIOS.map((sc) => {
            const active = sc.id === scenarioId;
            return (
              <button
                key={sc.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => loadScenario(sc.id, sc.id === 'duck_curve' ? 24 : sc.id === 'plant_trip' ? 14 : 12)}
                className={
                  active
                    ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground shadow-sm'
                    : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground hover:bg-accent'
                }
              >
                {sc.id === 'duck_curve' ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : sc.id === 'ai_surge' ? (
                  <Cpu className="h-4 w-4" aria-hidden="true" />
                ) : sc.id === 'plant_trip' ? (
                  <Radiation className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <FlaskConical className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{locale === 'ko' ? sc.name.ko : sc.name.en}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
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
            onClick={() => loadScenario(scenarioId, 0)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {c.reset}
          </button>
        </div>
      </div>

      {/* Main 4-Pass WebGL 2 National Power Grid Dispatch Viewport */}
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
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-label={locale === 'ko' ? scenario.name.ko : scenario.name.en}
            />
          </>
        )}

        {/* Top-Left Live Grid Telemetry HUD */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="text-xs text-muted-foreground">{c.clock}</div>
            <div className="text-sm font-bold tabular-nums text-foreground">{formatGridClock(hud.hour)}</div>
          </div>

          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              {c.freq}
            </div>
            <div
              className={
                Math.abs(hud.frequencyHz - NOMINAL_HZ) > 0.45
                  ? 'text-sm font-bold tabular-nums text-destructive'
                  : 'text-sm font-bold tabular-nums text-primary'
              }
            >
              {hud.frequencyHz.toFixed(2)} Hz
            </div>
          </div>

          {!cinemaMode && (
            <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md sm:block">
              <div className="text-xs text-muted-foreground">{c.inertia}</div>
              <div className="text-sm font-bold tabular-nums text-foreground">{hud.inertiaH.toFixed(1)} s</div>
            </div>
          )}
        </div>

        {/* Top-Right Latest Dispatch Alert */}
        {hud.latestEvent && (
          <div className="pointer-events-none absolute top-3 right-3 hidden max-w-xs truncate rounded-lg bg-background/85 px-3 py-1.5 text-xs font-medium text-foreground backdrop-blur-md sm:block">
            {locale === 'ko' ? hud.latestEvent.textKo : hud.latestEvent.textEn}
          </div>
        )}

        {/* Blackout / Defended Outcome Overlay */}
        {hud.status !== 'running' && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-xl space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary">
                {hud.status === 'defended' ? (
                  <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-6 w-6 text-destructive" aria-hidden="true" />
                )}
              </div>
              <h2 className="text-lg font-bold text-foreground">
                {hud.status === 'defended'
                  ? `${c.defendedTitle} (${hud.grade})`
                  : hud.status === 'blackout_high'
                    ? c.blackoutHighTitle
                    : c.blackoutLowTitle}
              </h2>
              <div className="grid grid-cols-2 gap-3 text-center">
                <div>
                  <div className="text-xs text-muted-foreground">{c.clock}</div>
                  <div className="text-base font-bold tabular-nums text-foreground">{formatGridClock(hud.hour)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">{c.freq}</div>
                  <div className="text-base font-bold tabular-nums text-primary">{hud.frequencyHz.toFixed(2)} Hz</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => loadScenario(scenarioId, 0)}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {c.replay}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Dispatch Operator Control Deck (Flat Single Surface — OIYO 결) */}
      <div className="mt-4 rounded-xl border border-border bg-card p-4 space-y-3">
        <p className="text-sm font-medium text-foreground">
          {locale === 'ko' ? scenario.subtitle.ko : scenario.subtitle.en}
        </p>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <button
            type="button"
            disabled={hud.status !== 'running'}
            onClick={() => {
              adjustGasTarget(stateRef.current, -300);
              setLabGas(Math.round(stateRef.current.gasTargetMw));
              setHud(toHud(stateRef.current));
            }}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-45"
          >
            <Flame className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{c.gasDownBtn}</span>
          </button>

          <button
            type="button"
            disabled={hud.status !== 'running'}
            onClick={() => {
              adjustGasTarget(stateRef.current, 300);
              setLabGas(Math.round(stateRef.current.gasTargetMw));
              setHud(toHud(stateRef.current));
            }}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-sm disabled:opacity-45"
          >
            <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{c.gasUpBtn}</span>
          </button>

          <button
            type="button"
            disabled={hud.status !== 'running' || (hud.essMode !== 'discharge' && hud.essSocPct < 2)}
            onClick={() => {
              const next: EssMode = stateRef.current.essMode === 'discharge' ? 'standby' : 'discharge';
              setEssMode(stateRef.current, next);
              setHud(toHud(stateRef.current));
            }}
            className={
              hud.essMode === 'discharge'
                ? 'inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-sm'
                : 'inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-45'
            }
          >
            <BatteryCharging className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {hud.essMode === 'discharge' ? `${c.essStandbyBtn} (${hud.essSocPct}%)` : `${c.essDischargeBtn}`}
            </span>
          </button>

          <button
            type="button"
            disabled={hud.status !== 'running' || hud.hydroActiveSec > 0 || hud.hydroCooldownSec > 0}
            onClick={() => {
              triggerPumpedHydro(stateRef.current);
              setHud(toHud(stateRef.current));
            }}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-45"
          >
            <Droplets className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {hud.hydroActiveSec > 0
                ? `Hydro ON (${hud.hydroActiveSec}s)`
                : hud.hydroCooldownSec > 0
                  ? `Hydro (${hud.hydroCooldownSec}s)`
                  : c.hydroBtn}
            </span>
          </button>

          <button
            type="button"
            disabled={hud.status !== 'running'}
            onClick={() => {
              toggleLoadShedding(stateRef.current);
              setHud(toHud(stateRef.current));
            }}
            className={
              hud.loadShedActive
                ? 'inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-destructive px-3 text-xs font-semibold text-destructive-foreground shadow-sm'
                : 'inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-45'
            }
          >
            <Scissors className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{hud.loadShedActive ? c.shedOffBtn : c.shedBtn}</span>
          </button>
        </div>

        {/* Grid Inertia Sandbox Sliders */}
        {scenario.isSandbox && (
          <div className="grid gap-4 pt-2 sm:grid-cols-3">
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span>{c.solarSlider}</span>
                <span className="tabular-nums text-muted-foreground">{Math.round(labSolar * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={labSolar}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setLabSolar(v);
                  stateRef.current.solarScale = v;
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span>{c.aiSlider}</span>
                <span className="tabular-nums text-muted-foreground">{Math.round(labAi * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.0}
                step={0.05}
                value={labAi}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setLabAi(v);
                  stateRef.current.aiLoadScale = v;
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span>{c.gasSlider}</span>
                <span className="tabular-nums text-muted-foreground">{labGas} MW</span>
              </div>
              <input
                type="range"
                min={0}
                max={2400}
                step={50}
                value={labGas}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setLabGas(v);
                  stateRef.current.gasTargetMw = v;
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>
          </div>
        )}
      </div>

      {/* Power-Grid Engineering Explainer Strip */}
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
