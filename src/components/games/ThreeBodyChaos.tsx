import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Clapperboard,
  Cpu,
  Flame,
  GitBranch,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Snowflake,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { Locale } from '../../lib/i18n';
import {
  ThreeBodySim,
  type ThermalEra,
  type ThreeBodyPreset,
  type ThreeBodyTelemetry,
  type Vec2,
} from '../../lib/games/three-body-chaos';
import { ThreeBodyWebGlRenderer } from '../../lib/games/three-body-renderer';
import {
  detectDeviceHints,
  resolveQualityTier,
  type QualityPreference,
  type ResolvedQualityTier,
} from '../../lib/games/engine/quality-tier';

export interface ThreeBodyChaosProps {
  locale: Locale;
}

interface Copy {
  presets: Record<ThreeBodyPreset, string>;
  eras: Record<ThermalEra, string>;
  dehydrate: string;
  rehydrate: string;
  perturb: string;
  butterflyToggle: string;
  reset: string;
  cinema: string;
  standard: string;
  speedLabel: string;
  hudTemp: string;
  hudIntegrity: string;
  hudFuel: string;
  hudScore: string;
  hudButterfly: string;
  dragHint: string;
  lostOverlay: string;
  rebuildBtn: string;
  webglFallback: string;
  notes: readonly [string, string, string];
}

const COPY: Record<Locale, Copy> = {
  ko: {
    presets: {
      trisolaris: '🔥 삼체 난세기',
      figure8: '∞ 8자 안정 궤도',
      syzygy: '⚡ 삼성 직렬',
      butterfly: '🦋 나비효과 실험',
    },
    eras: {
      stable: '항성기 (안정)',
      freeze: '극한 빙하기',
      scorch: '삼중 태양 소각',
      lost: '문명 소멸',
    },
    dehydrate: '탈수 동면 (Space)',
    rehydrate: '해동 재개 (Space)',
    perturb: '0.01% 카오스 섭동',
    butterflyToggle: '나비효과 쌍둥이',
    reset: '문명 재건',
    cinema: '9:16 숏폼',
    standard: '일반 화면',
    speedLabel: '우주 시간 배속',
    hudTemp: '행성 표면 온도',
    hudIntegrity: '문명 내구도 · 세대',
    hudFuel: '궤도 추력 연료',
    hudScore: '생존 점수',
    hudButterfly: '나비효과 오차 Δd',
    dragHint: '캔버스를 드래그해 미세 추력 점화 · Space 키로 탈수 동면 전환',
    lostOverlay: '행성이 항성에 삼켜졌거나 성간 우주로 튕겨 나갔습니다.',
    rebuildBtn: '새 문명 재건',
    webglFallback: '이 브라우저에서는 WebGL 2를 사용할 수 없습니다.',
    notes: [
      '3체 문제(Three-Body Problem): 항성이 3개만 모여도 해석적 일반해가 존재하지 않아, 천체들은 예측 불가능한 카오스 궤도를 그리며 끝없이 얽힙니다.',
      '항성기 vs 난세기 & 탈수 동면: 세 태양이 멀어지면 영하로 얼어붙고, 한꺼번에 다가오면 용암 행성으로 녹아내립니다. 위기 순간 탈수 동면(Space)으로 문명을 보존하세요.',
      '나비효과(Lyapunov Chaos): 보라색 유령 행성은 실제 행성과 단 0.008 거리 차이로 출발하지만, 3체 카오스에 의해 몇 초 만에 완전히 다른 우주로 갈라집니다.',
    ],
  },
  en: {
    presets: {
      trisolaris: '🔥 Trisolaris Chaos',
      figure8: '∞ Figure-8 Periodic',
      syzygy: '⚡ Triple Syzygy',
      butterfly: '🦋 Butterfly Chaos',
    },
    eras: {
      stable: 'Stable Era',
      freeze: 'Deep Freeze',
      scorch: 'Triple Scorch',
      lost: 'Civilization Lost',
    },
    dehydrate: 'Dehydrate (Space)',
    rehydrate: 'Rehydrate (Space)',
    perturb: '0.01% Chaos Nudge',
    butterflyToggle: 'Butterfly Twin',
    reset: 'Rebuild',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    speedLabel: 'Time Speed',
    hudTemp: 'Surface Temp',
    hudIntegrity: 'Civ Integrity · Era',
    hudFuel: 'Thruster Fuel',
    hudScore: 'Survival Score',
    hudButterfly: 'Butterfly Δd',
    dragHint: 'Drag on space to fire micro-thrusters · Press Space to Dehydrate/Rehydrate',
    lostOverlay: 'Your world was swallowed by a sun or ejected into interstellar void.',
    rebuildBtn: 'Rebuild Civilization',
    webglFallback: 'WebGL 2 is unavailable in this browser.',
    notes: [
      'The Three-Body Problem: Even three simple point masses have no closed-form general solution, producing endlessly twisting chaotic orbits.',
      'Stable vs Chaotic Eras: Survive triple-sun scorching and deep freezes by toggling Dehydrate (Space) and steering with orbital micro-thrusters.',
      'Lyapunov Butterfly Effect: The violet ghost twin starts just 0.008 units away, yet chaos rips both worlds onto completely divergent paths within seconds.',
    ],
  },
  ja: {
    presets: { trisolaris: '🔥 三体乱紀', figure8: '∞ 8の字安定軌道', syzygy: '⚡ 三星直列', butterfly: '🦋 バタフライ効果' },
    eras: { stable: '恒紀（安定）', freeze: '極寒氷河期', scorch: '三重太陽灼熱', lost: '文明滅亡' },
    dehydrate: '脱水冬眠 (Space)',
    rehydrate: '解凍再開 (Space)',
    perturb: '0.01% カオス摂動',
    butterflyToggle: 'バタフライ双子星',
    reset: '文明再建',
    cinema: '9:16 縦画面',
    standard: '通常表示',
    speedLabel: '時間倍率',
    hudTemp: '惑星表面温度',
    hudIntegrity: '文明耐久・世代',
    hudFuel: '推進燃料',
    hudScore: '生存スコア',
    hudButterfly: 'カオス乖離 Δd',
    dragHint: 'ドラッグで微推力噴射・Spaceキーで脱水冬眠',
    lostOverlay: '惑星が恒星に飲まれたか星間空間へ弾き出されました。',
    rebuildBtn: '文明を再建する',
    webglFallback: 'WebGL 2を利用できません。',
    notes: [
      '3つの恒星が互いに引き合う三体問題には一般解がなく、予測不能なカオス軌道を描きます。',
      '恒紀に文明を育て、灼熱や極寒の乱紀には脱水冬眠と微推力で生き延びましょう。',
      '紫の双子ゴーストはわずか0.008の初期差から数秒で別々の軌道へ分裂します。',
    ],
  },
  zh: {
    presets: { trisolaris: '🔥 三体乱纪元', figure8: '∞ 8字周期解', syzygy: '⚡ 三星连珠', butterfly: '🦋 蝴蝶效应' },
    eras: { stable: '恒纪元', freeze: '极寒冰期', scorch: '三日凌空', lost: '文明毁灭' },
    dehydrate: '脱水休眠 (Space)',
    rehydrate: '浸泡复苏 (Space)',
    perturb: '0.01% 混沌扰动',
    butterflyToggle: '蝴蝶孪生星',
    reset: '重建文明',
    cinema: '9:16 短视频',
    standard: '标准视图',
    speedLabel: '时间倍速',
    hudTemp: '行星表面温度',
    hudIntegrity: '文明完整·世代',
    hudFuel: '推进燃料',
    hudScore: '生存得分',
    hudButterfly: '蝴蝶偏离 Δd',
    dragHint: '拖动画面点燃微推力变轨 · 按空格键一键脱水/浸泡',
    lostOverlay: '行星被恒星吞噬或被甩入星际深空。',
    rebuildBtn: '重建新文明',
    webglFallback: '当前浏览器不支持 WebGL 2。',
    notes: [
      '三体问题不存在解析通解，三颗恒星相互牵引演化出不可预测的混沌舞步。',
      '恒纪元全力发展文明，三日凌空或极寒乱纪元立刻脱水休眠并微调轨道。',
      '紫色幽灵孪生星初始仅偏移0.008，几秒内便因混沌效应分道扬镳。',
    ],
  },
  fr: {
    presets: { trisolaris: '🔥 Chaos Trisolaris', figure8: '∞ Orbite en 8', syzygy: '⚡ Syzygie Triple', butterfly: '🦋 Effet Papillon' },
    eras: { stable: 'Ère Stable', freeze: 'Glaciation', scorch: 'Fournaise', lost: 'Perdue' },
    dehydrate: 'Déshydrater (Espace)',
    rehydrate: 'Réhydrater (Espace)',
    perturb: 'Perturbation 0.01%',
    butterflyToggle: 'Jumeau Papillon',
    reset: 'Reconstruire',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    speedLabel: 'Vitesse',
    hudTemp: 'Température',
    hudIntegrity: 'Intégrité · Ère',
    hudFuel: 'Carburant',
    hudScore: 'Score',
    hudButterfly: 'Écart Δd',
    dragHint: 'Glisser pour pousser la planète · Espace pour Déshydrater',
    lostOverlay: 'Votre planète a été avalée ou éjectée dans le vide.',
    rebuildBtn: 'Reconstruire',
    webglFallback: 'WebGL 2 indisponible.',
    notes: [
      'Le problème à trois corps n’a pas de solution générale et génère un chaos imprévisible.',
      'Déshydratez votre civilisation durant les ères chaotiques et corrigez votre orbite.',
      'Le jumeau violet part à 0,008 d’écart et diverge brutalement par chaos de Lyapunov.',
    ],
  },
  es: {
    presets: { trisolaris: '🔥 Caos Trisolaris', figure8: '∞ Órbita en 8', syzygy: '⚡ Sicigia Triple', butterfly: '🦋 Efecto Mariposa' },
    eras: { stable: 'Era Estable', freeze: 'Congelación', scorch: 'Infierno Triple', lost: 'Perdida' },
    dehydrate: 'Deshidratar (Espacio)',
    rehydrate: 'Rehidratar (Espacio)',
    perturb: 'Perturbación 0.01%',
    butterflyToggle: 'Gemelo Mariposa',
    reset: 'Reconstruir',
    cinema: '9:16 Shorts',
    standard: 'Estándar',
    speedLabel: 'Velocidad',
    hudTemp: 'Temperatura',
    hudIntegrity: 'Integridad · Era',
    hudFuel: 'Combustible',
    hudScore: 'Puntos',
    hudButterfly: 'Brecha Δd',
    dragHint: 'Arrastra para encender micro-impulsores · Espacio para Deshidratar',
    lostOverlay: 'Tu planeta fue devorado por un sol o expulsado al vacío.',
    rebuildBtn: 'Reconstruir',
    webglFallback: 'WebGL 2 no disponible.',
    notes: [
      'El problema de los tres cuerpos carece de solución general y produce órbitas caóticas.',
      'Deshidrata tu civilización en eras extremas y usa micro-impulsores para estabilizarte.',
      'El gemelo violeta parte con solo 0,008 de diferencia y diverge por caos determinista.',
    ],
  },
};

export default function ThreeBodyChaos({ locale }: ThreeBodyChaosProps) {
  const c = COPY[locale] ?? COPY.en;

  const [preset, setPreset] = useState<ThreeBodyPreset>('trisolaris');
  const [timeSpeed, setTimeSpeed] = useState(1.0);
  const [playing, setPlaying] = useState(true);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [showButterfly, setShowButterfly] = useState(true);
  const [dehydrated, setDehydrated] = useState(false);
  const [qualityPref, setQualityPref] = useState<QualityPreference>('auto');
  const [resolvedQuality, setResolvedQuality] = useState<ResolvedQualityTier>('high');
  const [webglFailed, setWebglFailed] = useState(false);

  const [tel, setTel] = useState<ThreeBodyTelemetry>({
    era: 'stable',
    tempC: 18,
    dehydrated: false,
    integrity: 100,
    fuel: 100,
    yearsSurvived: 0,
    civLevel: 1,
    score: 0,
    butterflyDiv: 0.01,
    syzygyIndex: 0.2,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<ThreeBodySim | null>(null);
  const rendererRef = useRef<ThreeBodyWebGlRenderer | null>(null);
  const dragRef = useRef<{ id: number; startW: Vec2; currW: Vec2 } | null>(null);
  const previewRef = useRef<Vec2[]>([]);

  const playingRef = useRef(playing);
  playingRef.current = playing;
  const speedRef = useRef(timeSpeed);
  speedRef.current = timeSpeed;
  const qualityRef = useRef(resolvedQuality);
  qualityRef.current = resolvedQuality;

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const p = sp.get('preset');
    if (p === 'trisolaris' || p === 'figure8' || p === 'syzygy' || p === 'butterfly') {
      setPreset(p);
    }
    if (sp.get('cinema') === '1') setCinemaMode(true);
  }, []);

  useEffect(() => {
    setResolvedQuality(resolveQualityTier(qualityPref, detectDeviceHints(null)));
  }, [qualityPref]);

  // Mount RK4 simulation + 4-Pass WebGL 2 AAA Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const sim = new ThreeBodySim(preset);
    // Pre-warm 85 steps (warmup=true keeps civilization integrity at 100% until player begins!)
    for (let i = 0; i < 85; i += 1) sim.step(0.025, 4, true);
    simRef.current = sim;
    setDehydrated(sim.dehydrated);
    setShowButterfly(sim.showButterfly);
    setTel(sim.telemetry());

    const renderer = ThreeBodyWebGlRenderer.create(canvas);
    if (!renderer) {
      setWebglFailed(true);
      return;
    }
    setWebglFailed(false);
    rendererRef.current = renderer;

    const ro = new ResizeObserver(() => renderer.resize(qualityRef.current));
    ro.observe(canvas);

    let raf = 0;
    let lastTs = performance.now();
    let fCount = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.036, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      if (playingRef.current) {
        sim.step(dt * speedRef.current, 4);
      }
      renderer.render(sim, previewRef.current, qualityRef.current);
      fCount += 1;
      if (fCount % 6 === 0) {
        setTel(sim.telemetry());
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      rendererRef.current = null;
      simRef.current = null;
    };
  }, []);

  // Switch preset cleanly with instant pre-warm
  useEffect(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.loadPreset(preset);
    for (let i = 0; i < 85; i += 1) sim.step(0.025, 4, true);
    setDehydrated(sim.dehydrated);
    setShowButterfly(sim.showButterfly);
    setTel(sim.telemetry());
  }, [preset]);

  useEffect(() => {
    rendererRef.current?.resize(resolvedQuality);
  }, [resolvedQuality, cinemaMode]);

  // Spacebar shortcut for instant Dehydrate / Rehydrate
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && e.target === document.body) {
        e.preventDefault();
        const sim = simRef.current;
        if (!sim) return;
        sim.dehydrated = !sim.dehydrated;
        setDehydrated(sim.dehydrated);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toWorld = (e: ReactPointerEvent<HTMLCanvasElement>): Vec2 => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    return rendererRef.current?.screenToWorld(nx, ny) ?? { x: 0, y: 0 };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || !simRef.current || simRef.current.era === 'lost') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const w = toWorld(e);
    dragRef.current = { id: e.pointerId, startW: w, currW: w };
    previewRef.current = simRef.current.predictPlanetPath(0, 0);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId || !simRef.current) return;
    const w = toWorld(e);
    d.currW = w;
    const dvx = (d.startW.x - w.x) * 0.45;
    const dvy = (d.startW.y - w.y) * 0.45;
    previewRef.current = simRef.current.predictPlanetPath(dvx, dvy);
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    previewRef.current = [];
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (simRef.current) {
      const dvx = (d.startW.x - d.currW.x) * 0.45;
      const dvy = (d.startW.y - d.currW.y) * 0.45;
      simRef.current.applyThrust(dvx, dvy);
      setTel(simRef.current.telemetry());
    }
  };

  const toggleDehydrate = () => {
    const sim = simRef.current;
    if (!sim) return;
    sim.dehydrated = !sim.dehydrated;
    setDehydrated(sim.dehydrated);
  };

  const toggleButterfly = () => {
    const sim = simRef.current;
    if (!sim) return;
    sim.showButterfly = !sim.showButterfly;
    if (sim.showButterfly) sim.resetButterflyGhost();
    setShowButterfly(sim.showButterfly);
  };

  const handlePerturb = () => {
    simRef.current?.perturbChaos();
  };

  const handleReset = () => {
    const sim = simRef.current;
    if (!sim) return;
    sim.loadPreset(preset);
    for (let i = 0; i < 65; i += 1) sim.step(0.025, 4);
    setDehydrated(false);
    setShowButterfly(sim.showButterfly);
    setTel(sim.telemetry());
  };

  const cycleQuality = () => {
    setQualityPref((p) => (p === 'auto' ? 'high' : p === 'high' ? 'low' : 'auto'));
  };

  const qualityLabel = () => {
    const ko = locale === 'ko';
    const t = ko
      ? resolvedQuality === 'high'
        ? '높음'
        : resolvedQuality === 'medium'
          ? '보통'
          : '절전'
      : resolvedQuality.toUpperCase();
    return qualityPref === 'auto' ? (ko ? `자동(${t})` : `Auto (${t})`) : t;
  };

  const EraIcon = tel.era === 'scorch' ? Flame : tel.era === 'freeze' ? Snowflake : Sparkles;

  return (
    <section className="mx-auto w-full max-w-6xl px-3 sm:px-4">
      {/* Top Preset Tabs & Utilities */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Three-Body Presets">
          {(['trisolaris', 'figure8', 'syzygy', 'butterfly'] as const).map((p) => {
            const active = preset === p;
            return (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPreset(p)}
                className={
                  active
                    ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground shadow-sm'
                    : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground hover:bg-accent'
                }
              >
                {c.presets[p]}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={cycleQuality}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <Cpu className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <span>{qualityLabel()}</span>
          </button>

          <button
            type="button"
            onClick={() => setCinemaMode((v) => !v)}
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
            onClick={handleReset}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{c.reset}</span>
          </button>
        </div>
      </div>

      {/* Main WebGL 2 Three-Body Viewport */}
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
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="h-full w-full cursor-crosshair touch-none"
            aria-label={c.presets[preset]}
          />
        )}

        {/* Top-Left Live Era & Survival Telemetry HUD */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-2">
          <div
            className={
              tel.era === 'stable'
                ? 'flex items-center gap-2 rounded-lg bg-background/85 px-3 py-1.5 backdrop-blur-md'
                : 'flex items-center gap-2 rounded-lg bg-primary px-3 py-1.5 text-primary-foreground shadow-sm'
            }
          >
            <EraIcon className="h-4 w-4" aria-hidden="true" />
            <div>
              <div className={tel.era === 'stable' ? 'text-xs text-muted-foreground' : 'text-xs opacity-90'}>
                {c.eras[tel.era]}
              </div>
              <div className="text-sm font-bold tabular-nums">
                {tel.tempC >= 0 ? `+${tel.tempC}°C` : `${tel.tempC}°C`}
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="text-xs text-muted-foreground">{c.hudIntegrity}</div>
            <div className="text-sm font-bold tabular-nums text-foreground">
              {tel.integrity}% · Lv.{tel.civLevel}
            </div>
          </div>

          {!cinemaMode && (
            <>
              <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md sm:block">
                <div className="text-xs text-muted-foreground">{c.hudScore}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">{tel.score.toLocaleString()}</div>
              </div>
              <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md md:block">
                <div className="text-xs text-muted-foreground">{c.hudButterfly}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">{tel.butterflyDiv.toFixed(2)} AU</div>
              </div>
            </>
          )}
        </div>

        {/* Lost Civilization Overlay */}
        {tel.era === 'lost' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/70 p-6 text-center backdrop-blur-sm">
            <p className="max-w-md text-base font-bold text-foreground">{c.lostOverlay}</p>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm"
            >
              <RotateCcw className="h-4 w-4" />
              {c.rebuildBtn}
            </button>
          </div>
        )}

        {/* Bottom-Right Thruster Hint */}
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-background/80 px-3 py-1 text-xs font-medium text-foreground backdrop-blur-md">
          {c.dragHint}
        </div>
      </div>

      {/* Control Deck (Flat Single Surface — OIYO 결) */}
      <div className="mt-4 rounded-xl border border-border bg-card p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleDehydrate}
            className={
              dehydrated
                ? 'inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm'
                : 'inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-background px-4 text-sm font-semibold text-foreground hover:bg-accent'
            }
          >
            <Shield className="h-4 w-4" aria-hidden="true" />
            {dehydrated ? c.rehydrate : c.dehydrate}
          </button>

          <button
            type="button"
            onClick={handlePerturb}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent"
          >
            <Zap className="h-4 w-4" aria-hidden="true" />
            {c.perturb}
          </button>

          <button
            type="button"
            onClick={toggleButterfly}
            className={
              showButterfly
                ? 'inline-flex h-11 items-center gap-1.5 rounded-lg bg-secondary px-3.5 text-sm font-semibold text-secondary-foreground'
                : 'inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent'
            }
          >
            <GitBranch className="h-4 w-4" aria-hidden="true" />
            {c.butterflyToggle}
          </button>

          <div className="ml-auto flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              {c.hudFuel}: <strong className="tabular-nums text-foreground">{tel.fuel}%</strong>
            </span>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-accent"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {playing ? 'Pause' : 'Play'}
            </button>
          </div>
        </div>

        <label className="block max-w-md space-y-1.5">
          <div className="flex justify-between text-xs font-medium text-foreground">
            <span>{c.speedLabel}</span>
            <span className="tabular-nums text-muted-foreground">{timeSpeed.toFixed(1)}×</span>
          </div>
          <input
            type="range"
            min={0.2}
            max={2.4}
            step={0.1}
            value={timeSpeed}
            onChange={(e) => setTimeSpeed(Number(e.target.value))}
            className="h-2 w-full cursor-pointer accent-primary"
          />
        </label>
      </div>

      {/* Three-Body Chaos Explainer Strip */}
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
