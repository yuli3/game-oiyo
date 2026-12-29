import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  CheckCircle2,
  Circle,
  Clapperboard,
  Cpu,
  Orbit,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Locale } from '../../lib/i18n';
import {
  SpacetimeForgeSim,
  type CelestialBody,
  type ForgeStage,
  type ForgeTelemetry,
  type TrailPoint,
} from '../../lib/games/spacetime-forge';
import {
  SpacetimeFabricRenderer,
  buildViewProjMatrix,
  evalWellY,
  projectWorldPoint,
  unprojectToOrbitPlane,
  type Camera3D,
} from '../../lib/games/spacetime-forge-renderer';
import {
  AdaptiveTierMonitor,
  QUALITY_PROFILES,
  detectDeviceHints,
  resolveQualityTier,
  type QualityPreference,
  type ResolvedQualityTier,
} from '../../lib/games/engine/quality-tier';

export interface SpacetimeForgeProps {
  locale: Locale;
}

type SpawnClass = 'rocky' | 'gas' | 'star' | 'blackhole';

const SPAWN_MASS: Record<SpawnClass, number> = {
  rocky: 6.5,
  gas: 24,
  star: 95,
  blackhole: 360,
};

interface Copy {
  stages: Record<ForgeStage, string>;
  spawns: Record<SpawnClass, string>;
  pulseWave: string;
  orbitCam: string;
  launchMode: string;
  cinema: string;
  standard: string;
  reset: string;
  soundOn: string;
  soundOff: string;
  gravityLabel: string;
  waveLabel: string;
  timeScaleLabel: string;
  hudScore: string;
  hudHabitable: string;
  hudStrain: string;
  hudRings: string;
  hintLaunch: string;
  hintOrbit: string;
  webglFallback: string;
  notes: readonly [string, string, string];
}

const COPY: Record<Locale, Copy> = {
  ko: {
    stages: {
      genesis: '🪐 태양계 창조',
      waves: '🌊 쌍성 중력파',
      roche: '💍 로슈 한계',
      sandbox: '🌌 자유 시공간',
    },
    spawns: {
      rocky: '암석 행성',
      gas: '가스 거인',
      star: '황색 항성',
      blackhole: '블랙홀',
    },
    pulseWave: '중력파 발사',
    orbitCam: '3D 시점 회전',
    launchMode: '천체 발사 모드',
    cinema: '9:16 숏폼',
    standard: '일반 화면',
    reset: '초기화',
    soundOn: 'LIGO 처프 켜짐',
    soundOff: '음소거',
    gravityLabel: '중력 상수 (G)',
    waveLabel: '중력파 증폭',
    timeScaleLabel: '시간 배속',
    hudScore: '우주 점수',
    hudHabitable: '생명 행성 · 공전',
    hudStrain: '시공간 변형 (h)',
    hudRings: '로슈 고리',
    hintLaunch: '시공간 위를 드래그해 새 천체를 공전 궤도로 발사하세요 · 우클릭 드래그로 3D 회전',
    hintOrbit: '드래그로 3D 시공간 격자를 자유롭게 회전 · 스크롤로 줌',
    webglFallback: '이 브라우저에서는 WebGL 2를 사용할 수 없습니다.',
    notes: [
      '아인슈타인 시공간 곡률: 모든 천체는 질량에 비례해 시공간 격자를 아래로 움푹 휘게 만들고, 주변 행성과 먼지는 그 곡면을 따라 공전합니다.',
      'LIGO 중력파(Gravitational Waves): 쌍성 블랙홀이 공전하거나 두 천체가 충돌·병합하면 시공간 자체의 물결이 사방으로 퍼지며 주변 궤도를 흔듭니다.',
      '로슈 한계 & 골디락스 존: 위성이 붉은 점선(로슈 한계) 안으로 깊숙이 들어가면 조석력에 산산조각 나 토성 고리가 되고, 초록 띠(골디락스 존)를 돌면 생명 행성으로 진화합니다.',
    ],
  },
  en: {
    stages: {
      genesis: '🪐 Solar Genesis',
      waves: '🌊 Binary Waves',
      roche: '💍 Roche Limit',
      sandbox: '🌌 Gravity Forge',
    },
    spawns: {
      rocky: 'Rocky Planet',
      gas: 'Gas Giant',
      star: 'Yellow Star',
      blackhole: 'Black Hole',
    },
    pulseWave: 'Emit Gravity Wave',
    orbitCam: '3D Orbit View',
    launchMode: 'Launch Planet',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    reset: 'Reset',
    soundOn: 'LIGO Chirp On',
    soundOff: 'Muted',
    gravityLabel: 'Gravity (G)',
    waveLabel: 'Wave Amplifier',
    timeScaleLabel: 'Time Speed',
    hudScore: 'Cosmic Score',
    hudHabitable: 'Habitable · Orbits',
    hudStrain: 'Spacetime Strain',
    hudRings: 'Roche Rings',
    hintLaunch: 'Drag on spacetime to slingshot-launch planets · Right-drag to orbit 3D view',
    hintOrbit: 'Drag to orbit the 3D curved spacetime grid · Scroll to zoom',
    webglFallback: 'WebGL 2 is unavailable in this browser.',
    notes: [
      'Einstein Spacetime Curvature: Every body bends the glowing 3D spacetime fabric downward into a gravity well that curves all passing orbits.',
      'Gravitational Waves: Orbiting binary black holes and cosmic mergers send real quadrupole ripples across spacetime that physically nudge nearby worlds.',
      'Roche Limit & Goldilocks Zone: Moons plunging inside the crimson Roche Limit shatter into sparkling planetary rings; worlds orbiting the emerald zone bloom into living ocean planets.',
    ],
  },
  ja: {
    stages: {
      genesis: '🪐 太陽系創造',
      waves: '🌊 連星重力波',
      roche: '💍 ロッシュ限界',
      sandbox: '🌌 自由時空',
    },
    spawns: {
      rocky: '岩石惑星',
      gas: 'ガス惑星',
      star: '恒星',
      blackhole: 'ブラックホール',
    },
    pulseWave: '重力波パルス',
    orbitCam: '3D視点回転',
    launchMode: '天体発射',
    cinema: '9:16 縦画面',
    standard: '通常表示',
    reset: 'リセット',
    soundOn: 'LIGOチャープ音',
    soundOff: 'ミュート',
    gravityLabel: '重力定数 (G)',
    waveLabel: '重力波増幅',
    timeScaleLabel: '時間倍率',
    hudScore: 'スコア',
    hudHabitable: '生命惑星・公転',
    hudStrain: '時空ひずみ',
    hudRings: 'ロッシュ環',
    hintLaunch: 'ドラッグして天体を軌道へ打ち上げ・右ドラッグで3D回転',
    hintOrbit: 'ドラッグで3D時空グリッドを回転・スクロールでズーム',
    webglFallback: 'WebGL 2を利用できません。',
    notes: [
      '質量に応じて3D時空グリッドが深く湾曲し、惑星や塵がその重力井戸に沿って公転します。',
      '連星ブラックホールや天体合体によって重力波のさざ波が時空全体へ広がります。',
      '赤いロッシュ限界内で衛星が砕けて土星のような環になり、緑のハビタブルゾーンで生命惑星へ進化します。',
    ],
  },
  zh: {
    stages: {
      genesis: '🪐 太阳系创世',
      waves: '🌊 双黑洞引力波',
      roche: '💍 洛希极限',
      sandbox: '🌌 自由时空',
    },
    spawns: {
      rocky: '岩石行星',
      gas: '气态巨行星',
      star: '恒星',
      blackhole: '黑洞',
    },
    pulseWave: '发射引力波',
    orbitCam: '3D旋转视角',
    launchMode: '弹射天体',
    cinema: '9:16 短视频',
    standard: '标准视图',
    reset: '重置',
    soundOn: 'LIGO啁啾声',
    soundOff: '静音',
    gravityLabel: '引力常数 (G)',
    waveLabel: '引力波增益',
    timeScaleLabel: '时间倍速',
    hudScore: '宇宙得分',
    hudHabitable: '宜居星·公转',
    hudStrain: '时空应变',
    hudRings: '洛希光环',
    hintLaunch: '在时空网格上拖动弹射新行星 · 右键拖动旋转3D视角',
    hintOrbit: '拖动旋转3D弯曲时空 · 滚轮缩放',
    webglFallback: '当前浏览器不支持 WebGL 2。',
    notes: [
      '大质量天体将3D时空网格向下压弯成引力井，行星与星尘沿测地线公转。',
      '双黑洞绕转与天体并合会激发向外扩散的时空引力波涟漪。',
      '卫星闯入红色洛希极限会被潮汐撕碎成光环，进入绿色宜居带则会演化出海洋生命行星。',
    ],
  },
  fr: {
    stages: {
      genesis: '🪐 Genèse Solaire',
      waves: '🌊 Ondes Binaires',
      roche: '💍 Limite de Roche',
      sandbox: '🌌 Forge Libre',
    },
    spawns: {
      rocky: 'Planète Rocheuse',
      gas: 'Géante Gazeuse',
      star: 'Étoile',
      blackhole: 'Trou Noir',
    },
    pulseWave: 'Onde Gravitationnelle',
    orbitCam: 'Caméra 3D',
    launchMode: 'Lancer Planète',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    reset: 'Réinitialiser',
    soundOn: 'Chirp LIGO',
    soundOff: 'Muet',
    gravityLabel: 'Gravité (G)',
    waveLabel: 'Amplitude Ondes',
    timeScaleLabel: 'Vitesse',
    hudScore: 'Score',
    hudHabitable: 'Habitables · Orbites',
    hudStrain: 'Déformation (h)',
    hudRings: 'Anneaux Roche',
    hintLaunch: 'Glisser pour lancer une planète · Clic droit pour pivoter la 3D',
    hintOrbit: 'Glisser pour pivoter l’espace-temps 3D · Molette pour zoomer',
    webglFallback: 'WebGL 2 indisponible.',
    notes: [
      'Chaque masse courbe la grille 3D de l’espace-temps en un puits gravitationnel vivant.',
      'Les trous noirs binaires et les fusions propagent de véritables ondes gravitationnelles.',
      'Sous la limite de Roche, une lune se brise en anneaux ; dans la zone habitable, la vie émerge.',
    ],
  },
  es: {
    stages: {
      genesis: '🪐 Génesis Solar',
      waves: '🌊 Ondas Binarias',
      roche: '💍 Límite de Roche',
      sandbox: '🌌 Forja Libre',
    },
    spawns: {
      rocky: 'Planeta Rocoso',
      gas: 'Gigante Gaseoso',
      star: 'Estrella',
      blackhole: 'Agujero Negro',
    },
    pulseWave: 'Emitir Onda',
    orbitCam: 'Cámara 3D',
    launchMode: 'Lanzar Planeta',
    cinema: '9:16 Shorts',
    standard: 'Estándar',
    reset: 'Reiniciar',
    soundOn: 'Chirp LIGO',
    soundOff: 'Silencio',
    gravityLabel: 'Gravedad (G)',
    waveLabel: 'Amplificar Ondas',
    timeScaleLabel: 'Velocidad',
    hudScore: 'Puntos',
    hudHabitable: 'Habitables · Órbitas',
    hudStrain: 'Deformación (h)',
    hudRings: 'Anillos Roche',
    hintLaunch: 'Arrastra para lanzar planetas en órbita · Clic derecho para rotar 3D',
    hintOrbit: 'Arrastra para girar el espacio-tiempo 3D · Rueda para zoom',
    webglFallback: 'WebGL 2 no disponible.',
    notes: [
      'Cada cuerpo curva la malla 3D del espacio-tiempo creando pozos gravitacionales reales.',
      'Los agujeros negros binarios y fusiones irradian ondas gravitacionales por toda la malla.',
      'Cruzar el límite de Roche fragmenta lunas en anillos; la zona habitable genera mundos oceánicos.',
    ],
  },
};

/** Synthesizes an authentic rising LIGO gravitational-wave chirp or Roche-ring shimmer via Web Audio. */
function playLigoSound(ctxRef: { current: AudioContext | null }, kind: 'chirp' | 'shatter'): void {
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    if (!ctxRef.current) ctxRef.current = new Ctor();
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === 'chirp') {
      // Classic LIGO binary merger frequency sweep: 55Hz -> 310Hz quick chirp!
      osc.type = 'sine';
      osc.frequency.setValueAtTime(55, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.38);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.30);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.48);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.52);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.07, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.58);
    }
  } catch {
    // Ignore blocked audio context cleanly.
  }
}

export default function SpacetimeForge({ locale }: SpacetimeForgeProps) {
  const c = COPY[locale] ?? COPY.en;

  const [stage, setStage] = useState<ForgeStage>('genesis');
  const [spawnClass, setSpawnClass] = useState<SpawnClass>('rocky');
  const [pointerMode, setPointerMode] = useState<'launch' | 'orbit'>('launch');
  const [gravityScale, setGravityScale] = useState(1.0);
  const [waveAmp, setWaveAmp] = useState(1.15);
  const [timeScale, setTimeScale] = useState(1.0);
  const [playing, setPlaying] = useState(true);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [qualityPref, setQualityPref] = useState<QualityPreference>('auto');
  const [resolvedTier, setResolvedTier] = useState<ResolvedQualityTier>('high');
  const [webglFailed, setWebglFailed] = useState(false);

  const [telemetry, setTelemetry] = useState<ForgeTelemetry>({
    score: 0,
    bodyCount: 4,
    habitableCount: 1,
    totalOrbits: 0,
    rocheRingsCreated: 0,
    waveCount: 1,
    strainPeak: 0.7,
    maxStrainSeen: 0.7,
    lagrangeTicks: 0,
    lagrangePoints: [],
    missions: [],
    goldilocksInner: 6.2,
    goldilocksOuter: 10.6,
    rocheRadius: 0,
    rocheCenterX: 0,
    rocheCenterZ: 0,
  });

  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<SpacetimeFabricRenderer | null>(null);
  const simRef = useRef<SpacetimeForgeSim | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const tierMonRef = useRef<AdaptiveTierMonitor>(new AdaptiveTierMonitor('high'));
  const qualityPrefRef = useRef<QualityPreference>('auto');
  qualityPrefRef.current = qualityPref;
  const maxParticlesRef = useRef<number>(QUALITY_PROFILES.high.maxParticles);

  const camRef = useRef<Camera3D>({ azimuth: 0.35, elevation: 0.62, distance: 31.5, fovY: 0.74 });
  const targetCamRef = useRef<Camera3D>({ azimuth: 0.35, elevation: 0.62, distance: 31.5, fovY: 0.74 });

  const playingRef = useRef(playing);
  playingRef.current = playing;
  const timeScaleRef = useRef(timeScale);
  timeScaleRef.current = timeScale;
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const cinemaRef = useRef(cinemaMode);
  cinemaRef.current = cinemaMode;

  const slingshotRef = useRef<{
    id: number;
    mode: 'launch' | 'orbit';
    startX: number;
    startZ: number;
    currX: number;
    currZ: number;
    lastScreenX: number;
    lastScreenY: number;
    preview: TrailPoint[];
  } | null>(null);

  // Support shareable ?stage=genesis|waves|roche|sandbox&cinema=1 deep links
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const st = sp.get('stage');
    if (st === 'genesis' || st === 'waves' || st === 'roche' || st === 'sandbox') {
      setStage(st);
    }
    if (sp.get('cinema') === '1') setCinemaMode(true);
  }, []);

  // Mount WebGL 2 3D Spacetime Fabric + Matching HiDPI Celestial Body Overlay once
  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const ovCanvas = overlayCanvasRef.current;
    if (!glCanvas || !ovCanvas) return;

    const sim = new SpacetimeForgeSim(stage);
    sim.gravityScale = gravityScale;
    sim.waveAmp = waveAmp;
    // Pre-warm orbits so trails, spiral waves, & Roche rings look immediately alive on frame 1!
    for (let i = 0; i < 65; i += 1) sim.step(0.028, 2);
    simRef.current = sim;
    setTelemetry(sim.telemetry());

    const renderer = SpacetimeFabricRenderer.create(glCanvas);
    if (!renderer) {
      setWebglFailed(true);
      return;
    }
    setWebglFailed(false);
    rendererRef.current = renderer;

    // Detect device/mobile hardware hints & apply initial adaptive quality tier
    const initTier = resolveQualityTier(qualityPrefRef.current, detectDeviceHints(renderer.context));
    tierMonRef.current.setTier(initTier);
    const initProf = QUALITY_PROFILES[initTier];
    renderer.setQuality(initProf.meshSegments, initProf.dprCap);
    maxParticlesRef.current = initProf.maxParticles;
    setResolvedTier(initTier);

    const ctx = ovCanvas.getContext('2d');
    const resizeAll = () => {
      renderer.resize();
      const prof = QUALITY_PROFILES[tierMonRef.current.current];
      const dpr = Math.min(window.devicePixelRatio || 1, prof.dprCap);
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

    // Pre-bake soft glowing star sprite for sparkling 3D proto-dust & Roche ring shards
    const dustSprite = document.createElement('canvas');
    dustSprite.width = 20;
    dustSprite.height = 20;
    const dctx = dustSprite.getContext('2d');
    if (dctx) {
      const g = dctx.createRadialGradient(10, 10, 0.5, 10, 10, 10);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.38, 'rgba(147,210,255,0.48)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = g;
      dctx.fillRect(0, 0, 20, 20);
    }

    let raf = 0;
    let lastTs = performance.now();
    let frameNum = 0;
    let lastChirp = sim.chirpSerial;
    let lastShatter = sim.shatterSerial;

    const drawBody = (c2d: CanvasRenderingContext2D, b: CelestialBody, sx: number, sy: number, rPx: number) => {
      if (b.kind === 'blackhole') {
        // Luminous golden-violet photon ring + absolute pitch-black event horizon void!
        c2d.save();
        c2d.globalCompositeOperation = 'lighter';
        const halo = c2d.createRadialGradient(sx, sy, rPx * 0.88, sx, sy, rPx * 3.1);
        halo.addColorStop(0, 'rgba(255, 224, 150, 0.95)');
        halo.addColorStop(0.28, 'rgba(192, 132, 252, 0.55)');
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c2d.fillStyle = halo;
        c2d.beginPath();
        c2d.arc(sx, sy, rPx * 3.1, 0, Math.PI * 2);
        c2d.fill();
        c2d.restore();

        c2d.fillStyle = '#020205';
        c2d.beginPath();
        c2d.arc(sx, sy, rPx * 0.96, 0, Math.PI * 2);
        c2d.fill();
        c2d.strokeStyle = 'rgba(254, 240, 180, 0.95)';
        c2d.lineWidth = Math.max(1.5, rPx * 0.12);
        c2d.stroke();
        return;
      }

      if (b.kind === 'star' || b.kind === 'blue_giant') {
        c2d.save();
        c2d.globalCompositeOperation = 'lighter';
        const corona = c2d.createRadialGradient(sx, sy, rPx * 0.15, sx, sy, rPx * 3.8);
        if (b.kind === 'blue_giant') {
          corona.addColorStop(0, 'rgba(255,255,255,1)');
          corona.addColorStop(0.28, 'rgba(125,211,252,0.88)');
          corona.addColorStop(0.65, 'rgba(56,189,248,0.22)');
          corona.addColorStop(1, 'rgba(0,0,0,0)');
        } else {
          corona.addColorStop(0, 'rgba(255,254,240,1)');
          corona.addColorStop(0.26, 'rgba(253,186,60,0.88)');
          corona.addColorStop(0.60, 'rgba(249,115,22,0.24)');
          corona.addColorStop(1, 'rgba(0,0,0,0)');
        }
        c2d.fillStyle = corona;
        c2d.beginPath();
        c2d.arc(sx, sy, rPx * 3.8, 0, Math.PI * 2);
        c2d.fill();
        c2d.restore();
        return;
      }

      // Habitable Ocean World gets a glowing emerald atmosphere aura!
      if (b.kind === 'ocean') {
        c2d.save();
        c2d.globalCompositeOperation = 'lighter';
        const atmo = c2d.createRadialGradient(sx, sy, rPx * 0.6, sx, sy, rPx * 2.3);
        atmo.addColorStop(0, 'rgba(56, 189, 248, 0.72)');
        atmo.addColorStop(0.45, 'rgba(52, 211, 153, 0.35)');
        atmo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c2d.fillStyle = atmo;
        c2d.beginPath();
        c2d.arc(sx, sy, rPx * 2.3, 0, Math.PI * 2);
        c2d.fill();
        c2d.restore();
      }

      // Gas giant tilted atmospheric ring
      if (b.kind === 'gas') {
        c2d.save();
        c2d.strokeStyle = 'rgba(253, 224, 140, 0.58)';
        c2d.lineWidth = Math.max(1.5, rPx * 0.24);
        c2d.beginPath();
        c2d.ellipse(sx, sy, rPx * 2.1, rPx * 0.65, -0.25, 0, Math.PI * 2);
        c2d.stroke();
        c2d.restore();
      }

      // 3D shaded planetary sphere
      const sphere = c2d.createRadialGradient(sx - rPx * 0.32, sy - rPx * 0.32, rPx * 0.1, sx, sy, rPx);
      sphere.addColorStop(0, '#ffffff');
      sphere.addColorStop(0.38, b.color);
      sphere.addColorStop(1, '#090d1a');
      c2d.fillStyle = sphere;
      c2d.beginPath();
      c2d.arc(sx, sy, rPx, 0, Math.PI * 2);
      c2d.fill();

      // Roche stress red warning ring right before tidal shattering!
      if (b.rocheStress > 0.12) {
        c2d.strokeStyle = `rgba(251, 113, 133, ${Math.min(1, b.rocheStress).toFixed(2)})`;
        c2d.lineWidth = 2;
        c2d.beginPath();
        c2d.arc(sx, sy, rPx * 1.55, 0, Math.PI * 2);
        c2d.stroke();
      }
    };

    const loop = (now: number) => {
      const rawDt = Math.max(0.004, (now - lastTs) / 1000);
      const dt = Math.min(0.04, rawDt);
      lastTs = now;

      if (tierMonRef.current.record(rawDt, qualityPrefRef.current === 'auto')) {
        const nextTier = tierMonRef.current.current;
        const prof = QUALITY_PROFILES[nextTier];
        renderer.setQuality(prof.meshSegments, prof.dprCap);
        maxParticlesRef.current = prof.maxParticles;
        resizeAll();
        setResolvedTier(nextTier);
      }

      if (cinemaRef.current) {
        targetCamRef.current.azimuth += dt * 0.16;
      }

      const cam = camRef.current;
      const tCam = targetCamRef.current;
      const k = Math.min(1, dt * 8);
      cam.azimuth += (tCam.azimuth - cam.azimuth) * k;
      cam.elevation += (tCam.elevation - cam.elevation) * k;
      cam.distance += (tCam.distance - cam.distance) * k;

      if (playingRef.current) {
        sim.step(dt * timeScaleRef.current, 2);
      }

      if (soundOnRef.current) {
        if (sim.chirpSerial !== lastChirp) {
          lastChirp = sim.chirpSerial;
          playLigoSound(audioCtxRef, 'chirp');
        }
        if (sim.shatterSerial !== lastShatter) {
          lastShatter = sim.shatterSerial;
          playLigoSound(audioCtxRef, 'shatter');
        }
      } else {
        lastChirp = sim.chirpSerial;
        lastShatter = sim.shatterSerial;
      }

      const aspect = glCanvas.width / Math.max(1, glCanvas.height);
      const vp = buildViewProjMatrix(cam, aspect);
      renderer.render(sim, vp);

      // Draw pixel-locked celestial overlay (trails, Roche rings, glowing stars, slingshot trajectory)
      if (ctx) {
        const w = ovCanvas.width;
        const h = ovCanvas.height;
        ctx.clearRect(0, 0, w, h);

        // 1. Glowing proto-nebula & Roche Ring shards (bounded by adaptive quality particle cap)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const dustCap = Math.min(sim.dust.length, maxParticlesRef.current);
        for (let i = 0; i < dustCap; i += 1) {
          const pt = sim.dust[i];
          const wy = evalWellY(sim, pt.x, pt.z) * 0.55 + 0.18;
          const pr = projectWorldPoint(vp, pt.x, wy, pt.z, w, h);
          if (!pr) continue;
          const sz = Math.max(3.5, Math.min(10, (pt.size * 65) / pr.w));
          ctx.drawImage(dustSprite, pr.sx - sz * 0.5, pr.sy - sz * 0.5, sz, sz);
        }
        ctx.restore();

        // 1b. Golden L4 / L5 Triangular Lagrange Point 2x Bonus Beacons
        const liveTel = sim.telemetry();
        for (let li = 0; li < liveTel.lagrangePoints.length; li += 1) {
          const lp = liveTel.lagrangePoints[li];
          const wy = evalWellY(sim, lp.x, lp.z) * 0.65 + 0.3;
          const pr = projectWorldPoint(vp, lp.x, wy, lp.z, w, h);
          if (!pr) continue;
          const sz = lp.active ? 14 : 10;
          ctx.save();
          ctx.strokeStyle = lp.active ? 'rgba(250, 204, 21, 0.98)' : 'rgba(250, 204, 21, 0.58)';
          ctx.lineWidth = lp.active ? 2.2 : 1.4;
          ctx.beginPath();
          ctx.moveTo(pr.sx, pr.sy - sz);
          ctx.lineTo(pr.sx + sz, pr.sy);
          ctx.lineTo(pr.sx, pr.sy + sz);
          ctx.lineTo(pr.sx - sz, pr.sy);
          ctx.closePath();
          ctx.stroke();
          ctx.fillStyle = lp.active ? 'rgba(254, 240, 138, 0.98)' : 'rgba(253, 224, 71, 0.78)';
          ctx.font = `600 ${Math.max(11, Math.round(w * 0.0095))}px system-ui, sans-serif`;
          ctx.fillText(`${lp.label} ×2`, pr.sx + sz + 5, pr.sy + 4);
          ctx.restore();
        }

        // 2. Silky orbital trails
        for (let i = 0; i < sim.bodies.length; i += 1) {
          const b = sim.bodies[i];
          if (b.trail.length < 2) continue;
          ctx.lineWidth = Math.max(1.2, w * 0.0014);
          for (let t = 1; t < b.trail.length; t += 1) {
            const p0 = b.trail[t - 1];
            const p1 = b.trail[t];
            const a = projectWorldPoint(vp, p0.x, evalWellY(sim, p0.x, p0.z) * 0.65 + 0.25, p0.z, w, h);
            const bp = projectWorldPoint(vp, p1.x, evalWellY(sim, p1.x, p1.z) * 0.65 + 0.25, p1.z, w, h);
            if (!a || !bp) continue;
            ctx.strokeStyle = b.kind === 'blackhole' ? '#c084fc' : b.color;
            ctx.globalAlpha = (t / b.trail.length) * 0.65;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(bp.sx, bp.sy);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;

        // 3. Depth-sorted glowing stars, habitable planets, & black holes
        const drawables: Array<{ depth: number; body: CelestialBody; sx: number; sy: number; rPx: number }> = [];
        for (let i = 0; i < sim.bodies.length; i += 1) {
          const b = sim.bodies[i];
          const wy = evalWellY(sim, b.x, b.z) * 0.72 + b.radius * 0.35;
          const pr = projectWorldPoint(vp, b.x, wy, b.z, w, h);
          if (!pr) continue;
          const rPx = Math.max(5.5, (b.radius * h * 0.58) / pr.w);
          drawables.push({ depth: pr.w, body: b, sx: pr.sx, sy: pr.sy, rPx });
        }
        drawables.sort((a, b) => b.depth - a.depth);
        for (let i = 0; i < drawables.length; i += 1) {
          const d = drawables[i];
          drawBody(ctx, d.body, d.sx, d.sy, d.rPx);
        }

        // 4. Live curved geodesic slingshot launch preview
        const sl = slingshotRef.current;
        if (sl && sl.mode === 'launch' && sl.preview.length > 1) {
          ctx.save();
          ctx.strokeStyle = 'rgba(56, 232, 255, 0.92)';
          ctx.lineWidth = Math.max(2, w * 0.002);
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          let started = false;
          for (let i = 0; i < sl.preview.length; i += 1) {
            const pt = sl.preview[i];
            const pr = projectWorldPoint(vp, pt.x, evalWellY(sim, pt.x, pt.z) * 0.65 + 0.3, pt.z, w, h);
            if (!pr) continue;
            if (!started) {
              ctx.moveTo(pr.sx, pr.sy);
              started = true;
            } else {
              ctx.lineTo(pr.sx, pr.sy);
            }
          }
          ctx.stroke();
          ctx.restore();
        }
      }

      frameNum += 1;
      if (frameNum % 8 === 0) {
        setTelemetry(sim.telemetry());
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

  // Switch stage cleanly with instant pre-warm
  useEffect(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.gravityScale = gravityScale;
    sim.waveAmp = waveAmp;
    sim.loadStage(stage);
    for (let i = 0; i < 65; i += 1) sim.step(0.028, 2);
    setTelemetry(sim.telemetry());
  }, [stage]);

  useEffect(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.gravityScale = gravityScale;
    sim.waveAmp = waveAmp;
  }, [gravityScale, waveAmp]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => rendererRef.current?.resize());
    return () => window.cancelAnimationFrame(id);
  }, [cinemaMode]);

  // Apply user quality override (Auto / High / Low) live on GPU
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const nextTier = resolveQualityTier(qualityPref, detectDeviceHints(renderer.context));
    tierMonRef.current.setTier(nextTier);
    const prof = QUALITY_PROFILES[nextTier];
    renderer.setQuality(prof.meshSegments, prof.dprCap);
    maxParticlesRef.current = prof.maxParticles;
    setResolvedTier(nextTier);
  }, [qualityPref]);

  const cycleQuality = () => {
    setQualityPref((p) => (p === 'auto' ? 'high' : p === 'high' ? 'low' : 'auto'));
  };

  const qualityBadge = () => {
    const ko = locale === 'ko';
    const tierTxt = ko
      ? resolvedTier === 'high'
        ? '높음'
        : resolvedTier === 'medium'
          ? '보통'
          : '절전'
      : resolvedTier.toUpperCase();
    if (qualityPref === 'auto') return ko ? `자동(${tierTxt})` : `Auto (${tierTxt})`;
    return ko ? tierTxt : tierTxt;
  };

  const missionTitle = (id: string): string => {
    const ko = locale === 'ko';
    switch (id) {
      case 'habitable':
        return ko ? '골디락스 존 생명 행성 진화' : 'Evolve a Habitable World';
      case 'orbits':
        return ko ? '안정 공전 바퀴 수 달성' : 'Complete Stable Orbits';
      case 'lagrange_or_ring':
        return ko ? 'L4/L5 공명 또는 로슈 고리' : 'L4/L5 Resonance or Roche Ring';
      case 'strain':
        return ko ? '쌍성 중력파 변형 h ≥ 2.0' : 'Observe Wave Strain h ≥ 2.0';
      case 'waves':
        return ko ? '중력파 3회 이상 방출' : 'Emit 3+ Gravity Waves';
      case 'ring1':
        return ko ? '로슈 한계 첫 고리 생성' : 'Shatter 1st Roche Ring';
      case 'ring2':
        return ko ? '다중 로슈 고리 2개 생성' : 'Create 2 Roche Rings';
      case 'score1500':
        return ko ? '우주 점수 1,500점 달성' : 'Reach 1,500 Cosmic Score';
      case 'bodies5':
        return ko ? '천체 5개 이상 동시 공전' : 'Orbit 5+ Celestial Bodies';
      case 'waves2':
        return ko ? '중력파 2회 방출' : 'Emit 2 Gravity Waves';
      default:
        return ko ? '우주 점수 1,000점 달성' : 'Reach 1,000 Cosmic Score';
    }
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    const aspect = rect.width / Math.max(1, rect.height);

    const effectiveMode = e.button === 2 ? 'orbit' : pointerMode;
    if (effectiveMode === 'orbit') {
      slingshotRef.current = {
        id: e.pointerId,
        mode: 'orbit',
        startX: 0,
        startZ: 0,
        currX: 0,
        currZ: 0,
        lastScreenX: e.clientX,
        lastScreenY: e.clientY,
        preview: [],
      };
      return;
    }

    const hit = unprojectToOrbitPlane(camRef.current, aspect, nx, ny);
    if (!hit) return;
    slingshotRef.current = {
      id: e.pointerId,
      mode: 'launch',
      startX: hit.x,
      startZ: hit.z,
      currX: hit.x,
      currZ: hit.z,
      lastScreenX: e.clientX,
      lastScreenY: e.clientY,
      preview: [{ x: hit.x, z: hit.z }],
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const sl = slingshotRef.current;
    if (!sl || sl.id !== e.pointerId) return;

    if (sl.mode === 'orbit') {
      const dx = e.clientX - sl.lastScreenX;
      const dy = e.clientY - sl.lastScreenY;
      sl.lastScreenX = e.clientX;
      sl.lastScreenY = e.clientY;
      targetCamRef.current.azimuth -= dx * 0.007;
      targetCamRef.current.elevation = Math.max(0.24, Math.min(1.32, targetCamRef.current.elevation + dy * 0.006));
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    const hit = unprojectToOrbitPlane(camRef.current, rect.width / Math.max(1, rect.height), nx, ny);
    if (!hit || !simRef.current) return;
    sl.currX = hit.x;
    sl.currZ = hit.z;
    const vx = (sl.startX - sl.currX) * 1.45;
    const vz = (sl.startZ - sl.currZ) * 1.45;
    sl.preview = simRef.current.predictTrajectory(sl.startX, sl.startZ, vx, vz);
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const sl = slingshotRef.current;
    if (!sl || sl.id !== e.pointerId) return;
    slingshotRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (sl.mode === 'launch' && simRef.current) {
      let vx = (sl.startX - sl.currX) * 1.45;
      let vz = (sl.startZ - sl.currZ) * 1.45;
      // If user clicked without dragging, auto-inject a crisp tangential circular orbit velocity!
      if (Math.hypot(vx, vz) < 0.8) {
        const dist = Math.hypot(sl.startX, sl.startZ) || 6;
        const primaryMass = simRef.current.bodies.reduce((m, b) => Math.max(m, b.mass), 120);
        const vCirc = Math.sqrt((28.0 * gravityScale * primaryMass) / Math.max(1.5, dist));
        vx = (-sl.startZ / dist) * vCirc;
        vz = (sl.startX / dist) * vCirc;
      }
      simRef.current.spawnBody(sl.startX, sl.startZ, vx, vz, SPAWN_MASS[spawnClass]);
      simRef.current.emitWave(sl.startX, sl.startZ, spawnClass === 'blackhole' ? 1.4 : 0.45);
    }
  };

  const handleWheel = (e: ReactWheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    targetCamRef.current.distance = Math.max(16, Math.min(54, targetCamRef.current.distance + e.deltaY * 0.025));
  };

  const handlePulseWave = () => {
    simRef.current?.emitWave(0, 0, 1.45);
  };

  const handleReset = () => {
    const sim = simRef.current;
    if (!sim) return;
    sim.loadStage(stage);
    for (let i = 0; i < 65; i += 1) sim.step(0.028, 2);
    targetCamRef.current = { azimuth: 0.35, elevation: 0.62, distance: 31.5, fovY: 0.74 };
    setTelemetry(sim.telemetry());
  };

  return (
    <section className="mx-auto w-full max-w-6xl px-3 sm:px-4">
      {/* Top Stage Switcher & Utilities */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Gravity Stages">
          {(['genesis', 'waves', 'roche', 'sandbox'] as const).map((st) => {
            const active = stage === st;
            return (
              <button
                key={st}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStage(st)}
                className={
                  active
                    ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors'
                    : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent'
                }
              >
                {c.stages[st]}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={cycleQuality}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
            title="Adaptive Graphics Quality"
          >
            <Cpu className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <span>{qualityBadge()}</span>
          </button>

          <button
            type="button"
            onClick={() => setSoundOn((p) => !p)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-muted-foreground" />}
            <span className="hidden sm:inline">{soundOn ? c.soundOn : c.soundOff}</span>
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
            onClick={handleReset}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{c.reset}</span>
          </button>
        </div>
      </div>

      {/* Main 3D Curved Spacetime Viewport */}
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
              ref={overlayCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
              onContextMenu={(e) => e.preventDefault()}
              className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
              aria-label={c.stages[stage]}
            />
          </>
        )}

        {/* Top-Left Live Relativity & Game Telemetry HUD */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-2">
          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="text-xs text-muted-foreground">{c.hudScore}</div>
            <div className="text-sm font-bold tabular-nums text-foreground">{telemetry.score.toLocaleString()}</div>
          </div>
          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="text-xs text-muted-foreground">{c.hudStrain}</div>
            <div className="text-sm font-bold tabular-nums text-foreground">h = {telemetry.strainPeak.toFixed(2)}</div>
          </div>
          {!cinemaMode && (
            <>
              <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md sm:block">
                <div className="text-xs text-muted-foreground">{c.hudHabitable}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">
                  {telemetry.habitableCount} · {telemetry.totalOrbits}
                </div>
              </div>
              <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md md:block">
                <div className="text-xs text-muted-foreground">{c.hudRings}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">{telemetry.rocheRingsCreated}</div>
              </div>
            </>
          )}
        </div>

        {/* Bottom-Right Subtle Control Hint */}
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-background/80 px-3 py-1 text-xs font-medium text-foreground backdrop-blur-md">
          {pointerMode === 'launch' ? c.hintLaunch : c.hintOrbit}
        </div>
      </div>

      {/* Compact 3-Mission Objective Strip (Flat OIYO 결 — zero card-in-card) */}
      {telemetry.missions.length > 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {telemetry.missions.map((ms) => (
            <div
              key={ms.id}
              className={
                ms.done
                  ? 'flex items-center justify-between gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-xs font-semibold text-foreground'
                  : 'flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-muted-foreground'
              }
            >
              <span className="flex items-center gap-1.5">
                {ms.done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                <span>{missionTitle(ms.id)}</span>
              </span>
              <span className="tabular-nums font-semibold text-foreground">{ms.progress}</span>
            </div>
          ))}
        </div>
      )}

      {/* Control Deck (Flat Single Surface — OIYO 결) */}
      <div className="mt-4 rounded-xl border border-border bg-card p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePulseWave}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90"
          >
            <Radio className="h-4 w-4" aria-hidden="true" />
            {c.pulseWave}
          </button>

          {/* Spawn Mass Selector */}
          {(['rocky', 'gas', 'star', 'blackhole'] as const).map((sc) => {
            const active = spawnClass === sc && pointerMode === 'launch';
            return (
              <button
                key={sc}
                type="button"
                onClick={() => {
                  setSpawnClass(sc);
                  setPointerMode('launch');
                }}
                className={
                  active
                    ? 'inline-flex h-11 items-center gap-1.5 rounded-lg bg-secondary px-3.5 text-sm font-semibold text-secondary-foreground'
                    : 'inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent'
                }
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {c.spawns[sc]}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setPointerMode((m) => (m === 'launch' ? 'orbit' : 'launch'))}
            className={
              pointerMode === 'orbit'
                ? 'inline-flex h-11 items-center gap-1.5 rounded-lg bg-secondary px-3.5 text-sm font-semibold text-secondary-foreground'
                : 'inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent'
            }
          >
            <Orbit className="h-4 w-4" aria-hidden="true" />
            {pointerMode === 'orbit' ? c.launchMode : c.orbitCam}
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
              <span>{c.gravityLabel}</span>
              <span className="tabular-nums text-muted-foreground">{gravityScale.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.2}
              step={0.05}
              value={gravityScale}
              onChange={(e) => setGravityScale(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-primary"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-foreground">
              <span>{c.waveLabel}</span>
              <span className="tabular-nums text-muted-foreground">{Math.round(waveAmp * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={2.0}
              step={0.05}
              value={waveAmp}
              onChange={(e) => setWaveAmp(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-primary"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-foreground">
              <span>{c.timeScaleLabel}</span>
              <span className="tabular-nums text-muted-foreground">{timeScale.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={2.5}
              step={0.1}
              value={timeScale}
              onChange={(e) => setTimeScale(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-primary"
            />
          </label>
        </div>
      </div>

      {/* Relativity & Gravity Theory Strip */}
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
