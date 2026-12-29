import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Activity,
  AlertOctagon,
  Bot,
  Car,
  Clapperboard,
  FlaskConical,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Sliders,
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
  JAM_SCENARIOS,
  createJamState,
  getJamScenario,
  setAutonomousCount,
  setTotalVehicles,
  stepJamState,
  triggerBrakeTap,
  vehicleToWorld,
  type JamScenarioId,
  type JamState,
} from '../../lib/games/phantom-jam';
import { PhantomJamRenderer, computeHighwayScale } from '../../lib/games/phantom-jam-renderer';

export interface PhantomJamProps {
  locale: Locale;
}

interface Copy {
  avgSpeed: string;
  throughput: string;
  throughputUnit: string;
  jammed: string;
  avLabel: string;
  statusJam: string;
  statusDamping: string;
  statusSmooth: string;
  brakeBtn: string;
  addAvBtn: string;
  clearAvBtn: string;
  vslBtn: string;
  pause: string;
  resume: string;
  reset: string;
  cinema: string;
  standard: string;
  qualityAuto: string;
  qualityHigh: string;
  qualityLow: string;
  tapHint: string;
  densitySlider: string;
  avSlider: string;
  vslSlider: string;
  aggrSlider: string;
  webglFallback: string;
  notes: readonly [string, string, string];
}

const COPY: Record<Locale, Copy> = {
  ko: {
    avgSpeed: '평균 속도',
    throughput: '통과량',
    throughputUnit: '대/분',
    jammed: '정체 차량',
    avLabel: '자율주행차',
    statusJam: '적색 유령 정체 파동!',
    statusDamping: '자율주행 파동 흡수 중',
    statusSmooth: '원활한 고속 주행',
    brakeBtn: '브레이크 1초 밟기',
    addAvBtn: '+ 자율주행차 투입',
    clearAvBtn: '자율주행 해제',
    vslBtn: '가변 속도제한',
    pause: '일시정지',
    resume: '재개',
    reset: '초기화',
    cinema: '9:16 숏폼',
    standard: '일반 화면',
    qualityAuto: '화질 자동',
    qualityHigh: '고화질',
    qualityLow: '절전',
    tapHint: '도로 위 아무 차나 클릭해 브레이크 1초를 밟아 유령 정체 충격파를 만들어 보세요',
    densitySlider: '차량 밀도 (대)',
    avSlider: '자율주행 페이스메이커 (대)',
    vslSlider: '가변 속도제한 VSL (km/h)',
    aggrSlider: '운전자 급정거 성향',
    webglFallback: '이 브라우저에서는 WebGL 2를 사용할 수 없습니다.',
    notes: [
      '스기야마 유령 정체(Phantom Jam): 차간 거리가 좁을 때 앞차 1대가 1초만 브레이크를 밟아도, 인간의 0.65초 반응 지연이 연쇄 증폭되어 차는 앞으로 가는데 정체 파동은 뒤로 전파됩니다.',
      '자율주행 5%의 기적(Stern 2018): 전체 차량 중 단 5~8%(3~4대)의 자율주행 페이스메이커가 반응 지연 없이 일정한 쿠션 간격을 유지하면 뒤따라오는 충격파 전체를 흡수해 정체를 지웁니다.',
      '가변 속도제한(VSL)의 역설: 최고 속도를 110→80km/h로 낮추면 오히려 급가속·급제동 파동이 줄어들어 도로 전체 통과량(대/분)과 평균 속도가 높아집니다.',
    ],
  },
  en: {
    avgSpeed: 'Avg Speed',
    throughput: 'Throughput',
    throughputUnit: 'veh/m',
    jammed: 'Jammed',
    avLabel: 'Auto AVs',
    statusJam: 'PHANTOM SHOCKWAVE!',
    statusDamping: 'AV WAVE DAMPING',
    statusSmooth: 'SMOOTH FREE-FLOW',
    brakeBtn: 'Tap Brake (1.4s)',
    addAvBtn: '+ Inject AV Pacemaker',
    clearAvBtn: 'Remove AVs',
    vslBtn: 'VSL Limit',
    pause: 'Pause',
    resume: 'Resume',
    reset: 'Reset',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    qualityAuto: 'Auto GFX',
    qualityHigh: 'High GFX',
    qualityLow: 'Eco GFX',
    tapHint: 'Click any car on the highway to tap its brakes and spawn a backward crimson shockwave',
    densitySlider: 'Traffic Density (vehicles)',
    avSlider: 'Autonomous Pacemakers',
    vslSlider: 'Variable Speed Limit (km/h)',
    aggrSlider: 'Human Tailgating / Lag',
    webglFallback: 'WebGL 2 is unavailable in this browser.',
    notes: [
      'Sugiyama Phantom Jam: Even with zero accidents, human 0.65s reaction lag amplifies a single brief brake tap into a self-sustaining crimson stop-and-go shockwave traveling backward.',
      'The 5% Autonomous Miracle: Adding just 3–4 zero-lag Autonomous Pacemaker cars absorbs downstream stop-and-go oscillations and restores smooth flow across the entire highway.',
      'Variable Speed Limit (VSL) Paradox: Lowering peak limit from 110 to 80 km/h suppresses sudden hard braking, often increasing real highway throughput.',
    ],
  },
  ja: {
    avgSpeed: '平均速度',
    throughput: '通過台数',
    throughputUnit: '台/分',
    jammed: '渋滞車両',
    avLabel: '自動運転',
    statusJam: '自然渋滞ショック波！',
    statusDamping: '自動運転で波を吸収中',
    statusSmooth: 'スムーズな巡航',
    brakeBtn: '1秒ブレーキを踏む',
    addAvBtn: '+ 自動運転ペースカー投入',
    clearAvBtn: '自動運転解除',
    vslBtn: '可変速度制限',
    pause: '一時停止',
    resume: '再開',
    reset: 'リセット',
    cinema: '9:16 縦画面',
    standard: '通常表示',
    qualityAuto: '画質自動',
    qualityHigh: '高画質',
    qualityLow: '軽量',
    tapHint: '道路上の任意の車をクリックしてブレーキを踏み、後方へ伝わる自然渋滞波を観察しましょう',
    densitySlider: '交通密度 (台)',
    avSlider: '自動運転ペースカー (台)',
    vslSlider: '可変速度制限 VSL (km/h)',
    aggrSlider: '急ブレーキ傾向',
    webglFallback: 'WebGL 2を利用できません。',
    notes: [
      '杉山リング実験：事故がなくても人間の反応遅れにより、たった1台の減速が後方へ伝わる自然渋滞波を生み出します。',
      '自動運転5%の奇跡：全体のわずか数台の自動運転車が車間クッションを保つだけで渋滞波全体を吸収できます。',
      '可変速度制限（VSL）：上限速度を抑えることで急減速連鎖を防ぎ、結果的に通過台数が増えます。',
    ],
  },
  zh: {
    avgSpeed: '平均车速',
    throughput: '通行量',
    throughputUnit: '辆/分',
    jammed: '拥堵车辆',
    avLabel: '自动驾驶',
    statusJam: '幽灵堵车冲击波！',
    statusDamping: '自动驾驶吸收波峰中',
    statusSmooth: '高速畅通',
    brakeBtn: '轻踩刹车 1 秒',
    addAvBtn: '+ 投入自动驾驶引导车',
    clearAvBtn: '撤出自动驾驶',
    vslBtn: '可变限速',
    pause: '暂停',
    resume: '继续',
    reset: '重置',
    cinema: '9:16 短视频',
    standard: '标准视图',
    qualityAuto: '画质自动',
    qualityHigh: '高画质',
    qualityLow: '节能',
    tapHint: '点击环路上任意车辆轻踩刹车，观察红色幽灵堵车冲击波如何逆向传播',
    densitySlider: '车辆密度 (辆)',
    avSlider: '自动驾驶引导车 (辆)',
    vslSlider: '可变限速 VSL (km/h)',
    aggrSlider: '驾驶员急刹倾向',
    webglFallback: '当前浏览器不支持 WebGL 2。',
    notes: [
      '杉山环路幽灵堵车：无事故时，人类0.65秒反应延迟会将一次轻刹放大为向后传播的红色走停冲击波。',
      '5% 自动驾驶奇迹：仅需投入3~4辆零延迟自动驾驶引导车，即可平滑缓冲并消除整条环路的幽灵拥堵。',
      '可变限速悖论：适度降低最高限速能抑制急刹波动，反而提升整条高速的通行效率。',
    ],
  },
  fr: {
    avgSpeed: 'Vitesse Moy.',
    throughput: 'Débit',
    throughputUnit: 'véh/m',
    jammed: 'Bloqués',
    avLabel: 'Voitures AV',
    statusJam: 'ONDE DE BOUCHON !',
    statusDamping: 'ABSORPTION AV ACTIVE',
    statusSmooth: 'TRAFIC FLUIDE',
    brakeBtn: 'Freiner 1,4 s',
    addAvBtn: '+ Ajouter AV Régulateur',
    clearAvBtn: 'Retirer AV',
    vslBtn: 'Limite VSL',
    pause: 'Pause',
    resume: 'Reprendre',
    reset: 'Réinitialiser',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    qualityAuto: 'GFX Auto',
    qualityHigh: 'GFX Haut',
    qualityLow: 'GFX Éco',
    tapHint: 'Cliquez sur une voiture pour freiner et déclencher une onde de bouchon fantôme vers l’arrière',
    densitySlider: 'Densité (véhicules)',
    avSlider: 'Régulateurs Autonomes',
    vslSlider: 'Vitesse Variable VSL (km/h)',
    aggrSlider: 'Agressivité Humaine',
    webglFallback: 'WebGL 2 indisponible.',
    notes: [
      'Bouchon fantôme de Sugiyama : le temps de réaction humain amplifie un simple coup de frein en onde rouge remontant la circulation.',
      'Miracle des 5 % autonomes : quelques véhicules autonomes lissent les écarts et dissolvent toute l’onde de choc.',
      'Paradoxe VSL : réduire la vitesse maximale stabilise le flux et augmente souvent le débit réel.',
    ],
  },
  es: {
    avgSpeed: 'Vel. Media',
    throughput: 'Flujo',
    throughputUnit: 'veh/m',
    jammed: 'Atascados',
    avLabel: 'Autos AV',
    statusJam: '¡ONDA DE ATASCO!',
    statusDamping: 'AMORTIGUACIÓN AV',
    statusSmooth: 'TRÁFICO FLUIDO',
    brakeBtn: 'Frenar 1.4 s',
    addAvBtn: '+ Inyectar Auto AV',
    clearAvBtn: 'Quitar AVs',
    vslBtn: 'Límite VSL',
    pause: 'Pausa',
    resume: 'Reanudar',
    reset: 'Reiniciar',
    cinema: '9:16 Shorts',
    standard: 'Estándar',
    qualityAuto: 'GFX Auto',
    qualityHigh: 'GFX Alto',
    qualityLow: 'GFX Eco',
    tapHint: 'Haz clic en cualquier coche para frenar y ver cómo la onda roja viaja hacia atrás',
    densitySlider: 'Densidad (vehículos)',
    avSlider: 'Marcapasos Autónomos',
    vslSlider: 'Límite Variable VSL (km/h)',
    aggrSlider: 'Frenado Brusco Humano',
    webglFallback: 'WebGL 2 no disponible.',
    notes: [
      'Atasco fantasma de Sugiyama: el retraso de reacción humano convierte un leve frenazo en una onda roja que retrocede.',
      'El milagro del 5% autónomo: bastan 3 o 4 coches autónomos sin latencia para absorber toda la onda de choque.',
      'Paradoja VSL: bajar el límite máximo reduce frenazos bruscos y suele elevar la velocidad media real.',
    ],
  },
};

interface HudSnap {
  avgSpeedKmh: number;
  throughputPerMin: number;
  jammedCount: number;
  avCount: number;
  totalCars: number;
  speedLimitKmh: number;
  flowScore: number;
  paused: boolean;
}

export default function PhantomJam({ locale }: PhantomJamProps) {
  const c = COPY[locale] ?? COPY.en;

  const [scenarioId, setScenarioId] = useState<JamScenarioId>('sugiyama_ring');
  const [cinemaMode, setCinemaMode] = useState(false);
  const [qualityPref, setQualityPref] = useState<QualityPreference>('auto');
  const [resolvedTier, setResolvedTier] = useState<ResolvedQualityTier>('high');
  const [webglFailed, setWebglFailed] = useState(false);

  // Traffic Lab Sliders
  const [labCars, setLabCars] = useState(45);
  const [labAv, setLabAv] = useState(2);
  const [labVsl, setLabVsl] = useState(100);
  const [labAggr, setLabAggr] = useState(0.95);

  const stateRef = useRef<JamState>(createJamState('sugiyama_ring', { warmupSec: 11 }));
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ovCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<PhantomJamRenderer | null>(null);
  const monitorRef = useRef<AdaptiveTierMonitor>(new AdaptiveTierMonitor('high'));
  const qualityPrefRef = useRef<QualityPreference>('auto');
  const clickRippleRef = useRef<{ x: number; y: number; life: number } | null>(null);

  const toHud = useCallback(
    (st: JamState): HudSnap => ({
      avgSpeedKmh: st.avgSpeedKmh,
      throughputPerMin: st.throughputPerMin,
      jammedCount: st.jammedCount,
      avCount: st.avCount,
      totalCars: st.vehicles.length,
      speedLimitKmh: st.speedLimitKmh,
      flowScore: st.flowScore,
      paused: st.paused,
    }),
    [],
  );

  const [hud, setHud] = useState<HudSnap>(() => toHud(stateRef.current));
  const scenario = getJamScenario(scenarioId);

  const loadScenario = useCallback(
    (id: JamScenarioId, warmupSec = 11) => {
      const sc = getJamScenario(id);
      setScenarioId(sc.id);
      if (sc.isSandbox) {
        setLabCars(sc.carCount);
        setLabAv(sc.initialAvCount);
        setLabVsl(sc.speedLimitKmh);
        setLabAggr(sc.aggressiveness);
      }
      const next = createJamState(sc.id, { warmupSec });
      stateRef.current = next;
      setHud(toHud(next));
    },
    [toHud],
  );

  // Support shareable ?scenario=sugiyama_ring|av_miracle|cut_in_chaos|traffic_lab&cinema=1 deep links
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const scParam = sp.get('scenario') as JamScenarioId | null;
    if (scParam && JAM_SCENARIOS.some((s) => s.id === scParam)) {
      loadScenario(scParam, scParam === 'av_miracle' ? 16 : 11);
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

  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const ov = ovCanvasRef.current;
    if (!ov) return;
    const rect = ov.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const clipX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const clipY = 1 - ((e.clientY - rect.top) / rect.height) * 2;
    const { scaleX, scaleY } = computeHighwayScale(ov.width, ov.height);
    const wx = clipX * scaleX;
    const wy = clipY * scaleY;

    const st = stateRef.current;
    let bestId: number | undefined;
    let bestD = 0.16;
    for (let i = 0; i < st.vehicles.length; i += 1) {
      const p = vehicleToWorld(st.vehicles[i]);
      const d = Math.hypot(p.x - wx, p.y - wy);
      if (d < bestD) {
        bestD = d;
        bestId = st.vehicles[i].id;
      }
    }
    const tapped = triggerBrakeTap(st, bestId);
    if (tapped) {
      const tp = vehicleToWorld(tapped);
      clickRippleRef.current = { x: tp.x, y: tp.y, life: 0.9 };
      setHud(toHud(st));
    }
  };

  // Mount 4-Pass WebGL 2 Night-Highway Renderer + Center Holographic Speedometer & Sparkline Overlay
  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const ovCanvas = ovCanvasRef.current;
    if (!glCanvas || !ovCanvas) return;

    const renderer = PhantomJamRenderer.create(glCanvas);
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
      stepJamState(st, dt);

      if (monitorRef.current.record(dt, qualityPrefRef.current === 'auto')) {
        const nextTier = monitorRef.current.current;
        setResolvedTier(nextTier);
        renderer.setQualityTier(nextTier);
        resizeAll();
      }

      renderer.render(st, dt);

      // Render crisp center holographic speedometer + live speed sparkline + brake tap ripple
      if (ctx) {
        const w = ovCanvas.width;
        const h = ovCanvas.height;
        const { scaleX, scaleY } = computeHighwayScale(w, h);
        const unitPx = Math.min(w / (2 * scaleX), h / (2 * scaleY));
        const s = Math.max(0.68, Math.min(1.35, unitPx / 460));
        const cx = w * 0.5;
        const cy = h * 0.5;

        ctx.clearRect(0, 0, w, h);

        const isJammed = st.jammedCount >= 4;
        const statusCol = isJammed ? '#fb7185' : st.avCount > 0 ? '#38bdf8' : '#34d399';
        const statusText = isJammed ? c.statusJam : st.avCount > 0 ? c.statusDamping : c.statusSmooth;

        // Center Holographic Speedometer & Status inside inner ring
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `700 ${Math.round(11 * s)}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = statusCol;
        ctx.fillText(statusText, cx, cy - 52 * s);

        ctx.font = `800 ${Math.round(36 * s)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(`${st.avgSpeedKmh}`, cx, cy - 12 * s);

        ctx.font = `600 ${Math.round(12 * s)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillStyle = 'rgba(148, 163, 184, 0.92)';
        ctx.fillText(`km/h · ${st.throughputPerMin} ${c.throughputUnit}`, cx, cy + 18 * s);

        // Live Speed History Sparkline inside center hologram
        const hist = st.speedHistory;
        if (hist.length >= 2) {
          const sw = 124 * s;
          const sh = 28 * s;
          const x0 = cx - sw * 0.5;
          const y0 = cy + 62 * s;
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
          ctx.lineWidth = 1 * s;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 + sw, y0);
          ctx.stroke();

          ctx.strokeStyle = statusCol;
          ctx.lineWidth = 2.2 * s;
          ctx.beginPath();
          for (let i = 0; i < hist.length; i += 1) {
            const x = x0 + (i / Math.max(1, hist.length - 1)) * sw;
            const norm = Math.min(1, Math.max(0, hist[i] / 120));
            const y = y0 - norm * sh;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }

        // Expanding red ripple where user tapped a car's brakes
        if (clickRippleRef.current) {
          clickRippleRef.current.life -= dt;
          if (clickRippleRef.current.life <= 0) {
            clickRippleRef.current = null;
          } else {
            const rp = clickRippleRef.current;
            const prog = 1 - rp.life / 0.9;
            const px = ((rp.x / scaleX) * 0.5 + 0.5) * w;
            const py = (0.5 - (rp.y / scaleY) * 0.5) * h;
            ctx.beginPath();
            ctx.arc(px, py, (12 + prog * 44) * s, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(251, 113, 133, ${(1 - prog) * 0.9})`;
            ctx.lineWidth = 2.5 * s;
            ctx.stroke();
          }
        }
      }

      hudAccum += dt;
      if (hudAccum >= 0.12) {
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

  const toggleVsl = () => {
    const next = stateRef.current.speedLimitKmh > 90 ? 80 : 110;
    stateRef.current.speedLimitKmh = next;
    setLabVsl(next);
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
          {JAM_SCENARIOS.map((sc) => {
            const active = sc.id === scenarioId;
            return (
              <button
                key={sc.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => loadScenario(sc.id, sc.id === 'av_miracle' ? 16 : 11)}
                className={
                  active
                    ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground shadow-sm'
                    : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground hover:bg-accent'
                }
              >
                {sc.id === 'av_miracle' ? (
                  <Bot className="h-4 w-4" aria-hidden="true" />
                ) : sc.id === 'cut_in_chaos' ? (
                  <Shuffle className="h-4 w-4" aria-hidden="true" />
                ) : sc.id === 'traffic_lab' ? (
                  <FlaskConical className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Car className="h-4 w-4" aria-hidden="true" />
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
            onClick={() => loadScenario(scenarioId, scenarioId === 'av_miracle' ? 16 : 11)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {c.reset}
          </button>
        </div>
      </div>

      {/* Main 4-Pass WebGL 2 Aerial Ring Expressway Viewport */}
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
              onPointerDown={handleCanvasPointerDown}
              className="absolute inset-0 h-full w-full cursor-pointer touch-none"
              aria-label={locale === 'ko' ? scenario.name.ko : scenario.name.en}
            />
          </>
        )}

        {/* Top-Left Live Traffic Engineering Telemetry HUD */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              {c.avgSpeed}
            </div>
            <div className="text-sm font-bold tabular-nums text-foreground">{hud.avgSpeedKmh} km/h</div>
          </div>

          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="text-xs text-muted-foreground">{c.jammed}</div>
            <div className="text-sm font-bold tabular-nums text-destructive">
              {hud.jammedCount} / {hud.totalCars}
            </div>
          </div>

          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Bot className="h-3.5 w-3.5" aria-hidden="true" />
              {c.avLabel}
            </div>
            <div className="text-sm font-bold tabular-nums text-primary">
              {hud.avCount} ({Math.round((hud.avCount / Math.max(1, hud.totalCars)) * 100)}%)
            </div>
          </div>
        </div>

        {/* Top-Right VSL Speed Limit Sign */}
        <div className="pointer-events-none absolute top-3 right-3 rounded-lg bg-background/85 px-2.5 py-1.5 text-right backdrop-blur-md">
          <div className="text-xs text-muted-foreground">VSL</div>
          <div className="text-sm font-bold tabular-nums text-foreground">{hud.speedLimitKmh} km/h</div>
        </div>

        {/* Bottom-Right Interactive Hint */}
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-background/80 px-3 py-1 text-xs font-medium text-foreground backdrop-blur-md">
          {c.tapHint}
        </div>
      </div>

      {/* Interactive Traffic Control Deck (Flat Single Surface — OIYO 결) */}
      <div className="mt-4 rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-foreground">
            {locale === 'ko' ? scenario.subtitle.ko : scenario.subtitle.en}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const car = triggerBrakeTap(stateRef.current);
                if (car) {
                  const tp = vehicleToWorld(car);
                  clickRippleRef.current = { x: tp.x, y: tp.y, life: 0.9 };
                }
                setHud(toHud(stateRef.current));
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-accent"
            >
              <AlertOctagon className="h-4 w-4 text-destructive" aria-hidden="true" />
              {c.brakeBtn}
            </button>

            <button
              type="button"
              onClick={() => {
                const nextAv = Math.min(12, stateRef.current.avCount + 3);
                setAutonomousCount(stateRef.current, nextAv);
                setLabAv(nextAv);
                setHud(toHud(stateRef.current));
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-sm"
            >
              <Bot className="h-4 w-4" aria-hidden="true" />
              {c.addAvBtn} (+3)
            </button>

            {hud.avCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAutonomousCount(stateRef.current, 0);
                  setLabAv(0);
                  setHud(toHud(stateRef.current));
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
              >
                {c.clearAvBtn}
              </button>
            )}

            <button
              type="button"
              onClick={toggleVsl}
              className={
                hud.speedLimitKmh <= 85
                  ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground'
                  : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent'
              }
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              {c.vslBtn}: {hud.speedLimitKmh}
            </button>
          </div>
        </div>

        {/* Traffic Engineering Lab Sliders */}
        {scenario.isSandbox && (
          <div className="grid gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span className="flex items-center gap-1">
                  <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                  {c.densitySlider}
                </span>
                <span className="tabular-nums text-muted-foreground">{labCars}</span>
              </div>
              <input
                type="range"
                min={24}
                max={60}
                step={3}
                value={labCars}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setLabCars(v);
                  setTotalVehicles(stateRef.current, v);
                  setHud(toHud(stateRef.current));
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span>{c.avSlider}</span>
                <span className="tabular-nums text-muted-foreground">{labAv}</span>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                step={1}
                value={labAv}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setLabAv(v);
                  setAutonomousCount(stateRef.current, v);
                  setHud(toHud(stateRef.current));
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span>{c.vslSlider}</span>
                <span className="tabular-nums text-muted-foreground">{labVsl} km/h</span>
              </div>
              <input
                type="range"
                min={60}
                max={120}
                step={5}
                value={labVsl}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setLabVsl(v);
                  stateRef.current.speedLimitKmh = v;
                  setHud(toHud(stateRef.current));
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span>{c.aggrSlider}</span>
                <span className="tabular-nums text-muted-foreground">{Math.round(labAggr * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1.4}
                step={0.05}
                value={labAggr}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setLabAggr(v);
                  stateRef.current.aggressiveness = v;
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>
          </div>
        )}
      </div>

      {/* Traffic Engineering Explainer Strip */}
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
