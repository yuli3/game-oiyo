import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Clapperboard,
  Eraser,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Trash2,
  Wind,
} from 'lucide-react';
import type { Locale } from '../../lib/i18n';
import {
  WindTunnelSim,
  type AeroMetrics,
  type WindPreset,
  type WindVizMode,
} from '../../lib/games/wind-tunnel';
import { WindTunnelWebGlRenderer } from '../../lib/games/wind-tunnel-renderer';

export interface WindTunnelLabProps {
  locale: Locale;
}

interface Copy {
  presets: Record<WindPreset, string>;
  viz: Record<WindVizMode, string>;
  draw: string;
  erase: string;
  clear: string;
  reset: string;
  cinema: string;
  standard: string;
  aoaLabel: string;
  windSpeedLabel: string;
  viscosityLabel: string;
  hudLift: string;
  hudDrag: string;
  hudRatio: string;
  hudReynolds: string;
  drawHint: string;
  webglFallback: string;
  notes: readonly [string, string, string];
}

const COPY: Record<Locale, Copy> = {
  ko: {
    presets: {
      airfoil: '✈️ 항공기 날개',
      f1: '🏎️ F1 레이싱카',
      cylinder: '🌀 카르만 와류',
      teardrop: '☂️ 우산 저항',
    },
    viz: {
      smoke: '연기 스트림',
      vorticity: '카르만 와류',
      velocity: '속도 · 베르누이',
    },
    draw: '물체 그리기',
    erase: '지우개',
    clear: '비우기',
    reset: '초기화',
    cinema: '9:16 숏폼',
    standard: '일반 화면',
    aoaLabel: '받음각 (Angle of Attack)',
    windSpeedLabel: '풍속 (Wind Speed)',
    viscosityLabel: '유체 점성 (난류 강도)',
    hudLift: '양력 (Lift)',
    hudDrag: '항력 (Drag)',
    hudRatio: '양항비 (L/D)',
    hudReynolds: '레이놀즈 수',
    drawHint: '캔버스 위를 직접 드래그해 날개·차체·벽을 그려 보세요',
    webglFallback: '이 브라우저에서는 WebGL 2를 사용할 수 없습니다.',
    notes: [
      '베르누이 양력 & 실속(Stall): 날개 받음각을 8~12°로 두면 위쪽 기류가 빨라지며 양력이 커지지만, 22°를 넘기면 기류가 떨어져 나가며 거대한 실속 소용돌이가 생깁니다.',
      '카르만 와류(Kármán Vortex Street): 원기둥이나 우산처럼 뭉툭한 물체 뒤에서는 시계·반시계 방향의 소용돌이가 주기적으로 번갈아 떨어져 나갑니다.',
      'F1 다운포스: 프론트 윙과 리어 윙이 공기를 위로 꺾어 올려 차체를 노면에 짓누르는 음(-)의 양력(다운포스)을 만들어 냅니다.',
    ],
  },
  en: {
    presets: {
      airfoil: '✈️ NACA Airfoil',
      f1: '🏎️ F1 Race Car',
      cylinder: '🌀 Kármán Vortex',
      teardrop: '☂️ Wind Umbrella',
    },
    viz: {
      smoke: 'Smoke Ribbons',
      vorticity: 'Vorticity Curl',
      velocity: 'Velocity Field',
    },
    draw: 'Draw Solid',
    erase: 'Eraser',
    clear: 'Clear',
    reset: 'Reset',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    aoaLabel: 'Angle of Attack',
    windSpeedLabel: 'Wind Speed',
    viscosityLabel: 'Viscosity (Turbulence)',
    hudLift: 'Lift (F_L)',
    hudDrag: 'Drag (F_D)',
    hudRatio: 'L/D Ratio',
    hudReynolds: 'Reynolds',
    drawHint: 'Drag directly on the tunnel to sketch custom wings, cars, or barriers',
    webglFallback: 'WebGL 2 is unavailable in this browser.',
    notes: [
      'Lift & Aerodynamic Stall: Around 8–12° Angle of Attack, smooth accelerated flow over the upper camber creates crisp Lift; push past 22° to trigger violent stall vortices.',
      'Kármán Vortex Street: Bluff obstacles like cylinders or open umbrellas shed alternating clockwise and counter-clockwise swirling vortices downstream.',
      'F1 Downforce: Angled front and rear wings deflect air upward to press the chassis into the asphalt with negative lift (downforce).',
    ],
  },
  ja: {
    presets: {
      airfoil: '✈️ 航空機の翼',
      f1: '🏎️ F1マシン',
      cylinder: '🌀 カルマン渦',
      teardrop: '☂️ 傘の空気抵抗',
    },
    viz: {
      smoke: 'スモーク流線',
      vorticity: '渦度ヒートマップ',
      velocity: '速度・ベルヌーイ',
    },
    draw: '描く',
    erase: '消しゴム',
    clear: '全消去',
    reset: 'リセット',
    cinema: '9:16 縦画面',
    standard: '通常表示',
    aoaLabel: '迎え角 (AoA)',
    windSpeedLabel: '風速',
    viscosityLabel: '粘性 (乱流)',
    hudLift: '揚力 (Lift)',
    hudDrag: '抗力 (Drag)',
    hudRatio: '揚抗比 (L/D)',
    hudReynolds: 'レイノルズ数',
    drawHint: '画面上をドラッグして自由に翼や車体を描けます',
    webglFallback: 'このブラウザではWebGL 2を利用できません。',
    notes: [
      '翼の迎え角を8〜12°にすると揚力が増えますが、22°を超えると気流が剥離し失速渦が発生します。',
      '円柱や傘の背後では時計回り・反時計回りのカルマン渦が交互に生まれます。',
      'F1マシンは前後ウイングで下向きの力（ダウンフォース）を生み出します。',
    ],
  },
  zh: {
    presets: {
      airfoil: '✈️ 飞机翼型',
      f1: '🏎️ F1赛车',
      cylinder: '🌀 卡门涡街',
      teardrop: '☂️ 雨伞风阻',
    },
    viz: {
      smoke: '烟雾流线',
      vorticity: '涡量热图',
      velocity: '速度与伯努利',
    },
    draw: '绘制障碍物',
    erase: '橡皮擦',
    clear: '清空',
    reset: '重置',
    cinema: '9:16 短视频',
    standard: '标准视图',
    aoaLabel: '攻角 (Angle of Attack)',
    windSpeedLabel: '风速',
    viscosityLabel: '流体粘度',
    hudLift: '升力 (Lift)',
    hudDrag: '阻力 (Drag)',
    hudRatio: '升阻比 (L/D)',
    hudReynolds: '雷诺数',
    drawHint: '直接在风洞画布上拖动即可手绘机翼、车身或障碍物',
    webglFallback: '当前浏览器不支持 WebGL 2。',
    notes: [
      '翼型攻角在8~12°时升力高效平滑；超过22°则发生气流分离与失速涡旋。',
      '钝体圆柱后方会周期性脱落交替旋转的卡门涡街。',
      'F1赛车通过前后翼产生强大下压力（负升力）。',
    ],
  },
  fr: {
    presets: {
      airfoil: '✈️ Profil d’Aile',
      f1: '🏎️ Formule 1',
      cylinder: '🌀 Allée de Kármán',
      teardrop: '☂️ Parapluie',
    },
    viz: {
      smoke: 'Fumée',
      vorticity: 'Vorticité',
      velocity: 'Vitesse',
    },
    draw: 'Dessiner',
    erase: 'Gomme',
    clear: 'Effacer',
    reset: 'Réinitialiser',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    aoaLabel: 'Angle d’Attaque',
    windSpeedLabel: 'Vitesse du Vent',
    viscosityLabel: 'Viscosité',
    hudLift: 'Portance',
    hudDrag: 'Traînée',
    hudRatio: 'Finesse (L/D)',
    hudReynolds: 'Reynolds',
    drawHint: 'Dessinez librement une aile ou une carrosserie dans la soufflerie',
    webglFallback: 'WebGL 2 indisponible sur ce navigateur.',
    notes: [
      'À 8–12° d’incidence, l’aile crée une portance propre ; au-delà de 22°, le décrochage éclate en tourbillons.',
      'Un cylindre crée une allée tourbillonnaire de von Kármán alternée.',
      'Une F1 génère un appui aérodynamique (portance négative) grâce à ses ailerons.',
    ],
  },
  es: {
    presets: {
      airfoil: '✈️ Ala NACA',
      f1: '🏎️ Fórmula 1',
      cylinder: '🌀 Vórtice Kármán',
      teardrop: '☂️ Paraguas',
    },
    viz: {
      smoke: 'Humo',
      vorticity: 'Vorticidad',
      velocity: 'Velocidad',
    },
    draw: 'Dibujar',
    erase: 'Borrador',
    clear: 'Limpiar',
    reset: 'Reiniciar',
    cinema: '9:16 Shorts',
    standard: 'Estándar',
    aoaLabel: 'Ángulo de Ataque',
    windSpeedLabel: 'Velocidad del Viento',
    viscosityLabel: 'Viscosidad',
    hudLift: 'Sustentación',
    hudDrag: 'Arrastre',
    hudRatio: 'Relación L/D',
    hudReynolds: 'Reynolds',
    drawHint: 'Dibuja directamente sobre el túnel de viento para probar tus formas',
    webglFallback: 'WebGL 2 no está disponible en este navegador.',
    notes: [
      'Entre 8° y 12° el perfil genera sustentación limpia; sobre 22° entra en pérdida con grandes vórtices.',
      'Un cilindro genera una calle de vórtices de von Kármán alternados.',
      'Un F1 genera carga aerodinámica (sustentación negativa) con sus alerones.',
    ],
  },
};

export default function WindTunnelLab({ locale }: WindTunnelLabProps) {
  const c = COPY[locale] ?? COPY.en;

  const [preset, setPreset] = useState<WindPreset>('airfoil');
  const [vizMode, setVizMode] = useState<WindVizMode>('smoke');
  const [aoaDeg, setAoaDeg] = useState(11);
  const [windSpeed, setWindSpeed] = useState(0.125);
  const [viscosity, setViscosity] = useState(0.013);
  const [tool, setTool] = useState<'draw' | 'erase'>('draw');
  const [playing, setPlaying] = useState(true);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [aero, setAero] = useState<AeroMetrics>({
    lift: 0,
    drag: 0,
    liftToDrag: 0,
    reynolds: 380,
    maxSpeed: 0.12,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<WindTunnelSim | null>(null);
  const rendererRef = useRef<WindTunnelWebGlRenderer | null>(null);
  const drawRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);

  const vizModeRef = useRef<WindVizMode>(vizMode);
  vizModeRef.current = vizMode;
  const playingRef = useRef(playing);
  playingRef.current = playing;

  // Read shareable query parameters (?preset=f1&viz=vorticity&aoa=24&cinema=1) on mount
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const p = sp.get('preset');
    const v = sp.get('viz');
    const a = sp.get('aoa');
    if (p === 'airfoil' || p === 'f1' || p === 'cylinder' || p === 'teardrop') setPreset(p);
    if (v === 'smoke' || v === 'vorticity' || v === 'velocity') setVizMode(v);
    if (a !== null && !Number.isNaN(Number(a))) {
      setAoaDeg(Math.max(-18, Math.min(34, Number(a))));
    }
    if (sp.get('cinema') === '1') setCinemaMode(true);
  }, []);

  // Mount LBM simulation + WebGL 2 renderer once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const sim = new WindTunnelSim(224, 126);
    sim.inletSpeed = windSpeed;
    sim.viscosity = viscosity;
    sim.applyPreset(preset, aoaDeg);
    sim.resetFlow();
    // Pre-warm 650 steps so full-width smoke ribbons & alternating Kármán vortex streets burst on frame 1!
    sim.step(650);
    simRef.current = sim;
    setAero(sim.metrics());

    const renderer = WindTunnelWebGlRenderer.create(canvas, sim.width, sim.height);
    if (!renderer) {
      setWebglFailed(true);
      return;
    }
    setWebglFailed(false);
    rendererRef.current = renderer;

    const ro = new ResizeObserver(() => renderer.resize());
    ro.observe(canvas);

    let raf = 0;
    const startMs = performance.now();
    let frameCount = 0;

    const loop = (now: number) => {
      if (playingRef.current) {
        sim.step(5);
      }
      renderer.render(sim.packedRgba, vizModeRef.current, (now - startMs) / 1000);
      frameCount += 1;
      if (frameCount % 8 === 0) {
        setAero(sim.metrics());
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

  // Apply preset & AoA changes with fast pre-warm so flow & Kármán wake develop immediately
  useEffect(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.inletSpeed = windSpeed;
    sim.viscosity = viscosity;
    sim.applyPreset(preset, aoaDeg);
    sim.resetFlow();
    sim.step(650);
    setAero(sim.metrics());
  }, [preset, aoaDeg]);

  // Live update speed & viscosity without resetting obstacles or user drawings
  useEffect(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.inletSpeed = windSpeed;
    sim.viscosity = viscosity;
  }, [windSpeed, viscosity]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => rendererRef.current?.resize());
    return () => window.cancelAnimationFrame(id);
  }, [cinemaMode]);

  const toNorm = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      nx: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      ny: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { nx, ny } = toNorm(e);
    drawRef.current = { id: e.pointerId, lastX: nx, lastY: ny };
    const isSolid = e.button === 2 ? false : tool === 'draw';
    simRef.current?.paintCircle(nx, ny, isSolid ? 0.032 : 0.055, isSolid);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drawRef.current;
    if (!d || d.id !== e.pointerId) return;
    const { nx, ny } = toNorm(e);
    const isSolid = tool === 'draw';
    simRef.current?.paintLine(d.lastX, d.lastY, nx, ny, isSolid ? 0.032 : 0.055, isSolid);
    d.lastX = nx;
    d.lastY = ny;
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (drawRef.current?.id === e.pointerId) {
      drawRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleClear = () => {
    simRef.current?.clearObstacles();
    simRef.current?.resetFlow();
    simRef.current?.step(40);
  };

  const handleReset = () => {
    const sim = simRef.current;
    if (!sim) return;
    sim.applyPreset(preset, aoaDeg);
    sim.resetFlow();
    sim.step(650);
    setAero(sim.metrics());
  };

  return (
    <section className="mx-auto w-full max-w-6xl px-3 sm:px-4">
      {/* Top Preset Selector & Utility Bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Wind Tunnel Models">
          {(['airfoil', 'f1', 'cylinder', 'teardrop'] as const).map((p) => {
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
                    ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors'
                    : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent'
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
            onClick={() => setCinemaMode((prev) => !prev)}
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
            {c.reset}
          </button>
        </div>
      </div>

      {/* Wind Tunnel GPU Viewport */}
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
            onContextMenu={(e) => e.preventDefault()}
            className="h-full w-full cursor-crosshair touch-none"
            aria-label={c.presets[preset]}
          />
        )}

        {/* Top-Left Live Aerodynamic Telemetry HUD */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-2">
          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="text-xs text-muted-foreground">{c.hudLift}</div>
            <div className="text-sm font-bold tabular-nums text-foreground">
              {aero.lift >= 0 ? `+${aero.lift.toFixed(1)}` : aero.lift.toFixed(1)} N
            </div>
          </div>
          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="text-xs text-muted-foreground">{c.hudDrag}</div>
            <div className="text-sm font-bold tabular-nums text-foreground">{aero.drag.toFixed(1)} N</div>
          </div>
          {!cinemaMode && (
            <>
              <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md sm:block">
                <div className="text-xs text-muted-foreground">{c.hudRatio}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">{aero.liftToDrag.toFixed(2)}</div>
              </div>
              <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md md:block">
                <div className="text-xs text-muted-foreground">{c.hudReynolds}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">Re {aero.reynolds}</div>
              </div>
            </>
          )}
        </div>

        {/* Bottom-Right Interactive Brush Hint */}
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-background/80 px-3 py-1 text-xs font-medium text-foreground backdrop-blur-md">
          {c.drawHint}
        </div>
      </div>

      {/* Control Deck (Flat Single Surface — OIYO 결) */}
      <div className="mt-4 rounded-xl border border-border bg-card p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {/* Visualization Mode Switcher */}
          {(['smoke', 'vorticity', 'velocity'] as const).map((vm) => {
            const active = vizMode === vm;
            return (
              <button
                key={vm}
                type="button"
                onClick={() => setVizMode(vm)}
                className={
                  active
                    ? 'inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground'
                    : 'inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent'
                }
              >
                <Wind className="h-4 w-4" aria-hidden="true" />
                {c.viz[vm]}
              </button>
            );
          })}

          <div className="mx-1 hidden h-6 w-px bg-border sm:block" aria-hidden="true" />

          {/* Interactive Brush Tools */}
          <button
            type="button"
            onClick={() => setTool('draw')}
            className={
              tool === 'draw'
                ? 'inline-flex h-11 items-center gap-1.5 rounded-lg bg-secondary px-3.5 text-sm font-semibold text-secondary-foreground'
                : 'inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent'
            }
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            {c.draw}
          </button>

          <button
            type="button"
            onClick={() => setTool('erase')}
            className={
              tool === 'erase'
                ? 'inline-flex h-11 items-center gap-1.5 rounded-lg bg-secondary px-3.5 text-sm font-semibold text-secondary-foreground'
                : 'inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent'
            }
          >
            <Eraser className="h-4 w-4" aria-hidden="true" />
            {c.erase}
          </button>

          <button
            type="button"
            onClick={handleClear}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {c.clear}
          </button>

          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="ml-auto inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-accent"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {playing ? 'Pause' : 'Play'}
          </button>
        </div>

        {/* Sliders */}
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-foreground">
              <span>{c.aoaLabel}</span>
              <span className="tabular-nums text-muted-foreground">{aoaDeg}°</span>
            </div>
            <input
              type="range"
              min={-16}
              max={32}
              step={1}
              value={aoaDeg}
              disabled={preset !== 'airfoil'}
              onChange={(e) => setAoaDeg(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-primary disabled:opacity-40"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-foreground">
              <span>{c.windSpeedLabel}</span>
              <span className="tabular-nums text-muted-foreground">{Math.round(windSpeed * 2200)} km/h</span>
            </div>
            <input
              type="range"
              min={0.055}
              max={0.165}
              step={0.005}
              value={windSpeed}
              onChange={(e) => setWindSpeed(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-primary"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-foreground">
              <span>{c.viscosityLabel}</span>
              <span className="tabular-nums text-muted-foreground">{viscosity.toFixed(4)}</span>
            </div>
            <input
              type="range"
              min={0.006}
              max={0.032}
              step={0.001}
              value={viscosity}
              onChange={(e) => setViscosity(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-primary"
            />
          </label>
        </div>
      </div>

      {/* Aerodynamics Science Strip */}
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
