import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  Clapperboard,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Locale } from '../../lib/i18n';
import {
  HELICAL_PLANETS,
  buildGalaxyStars,
  earthHoursPerLocalHour,
  formatEarthTime,
  galaxyMergerStarPos,
  helicalPlanetPosition,
  orbitalSpeedFractionC,
  schwarzschildRadiusKm,
  type CosmicMode,
} from '../../lib/games/event-horizon';
import { BlackHoleWebGlRenderer } from '../../lib/games/event-horizon-renderer';

export interface EventHorizonLabProps {
  locale: Locale;
}

interface Copy {
  modes: Record<CosmicMode, string>;
  throwStar: string;
  autoOrbit: string;
  cinemaMode: string;
  exitCinema: string;
  resetView: string;
  soundOn: string;
  soundOff: string;
  dragHint: string;
  massLabel: string;
  spinLabel: string;
  dopplerLabel: string;
  presets: { gargantua: string; polar: string; dive: string };
  helicalToggle: string;
  flatToggle: string;
  solarMassLabel: string;
  flightSpeedLabel: string;
  mergerTimeLabel: string;
  mergerPhases: [string, string, string, string];
  mergerJumps: [string, string, string, string];
  hudDistance: string;
  hudDilation: string;
  hudOrbital: string;
  hudHorizon: string;
  hudSunSpeed: string;
  hudGalaxyLabel: string;
  webglFallback: string;
  notes: Record<CosmicMode, readonly [string, string, string]>;
}

const COPY: Record<Locale, Copy> = {
  ko: {
    modes: {
      blackhole: '블랙홀 시뮬레이터',
      helical: '태양계 3D 나선',
      galaxy: '은하수 × 안드로메다',
    },
    throwStar: '별 던지기',
    autoOrbit: '자동 공전',
    cinemaMode: '9:16 숏폼',
    exitCinema: '일반 화면',
    resetView: '시점 초기화',
    soundOn: '우주 사운드 켜짐',
    soundOff: '음소거',
    dragHint: '드래그로 360° 회전 · 스크롤로 줌',
    massLabel: '질량 (M)',
    spinLabel: '강착원반 회전',
    dopplerLabel: '도플러 편이',
    presets: { gargantua: '가르강튀아', polar: '극지방 렌즈', dive: '지평선 다이브' },
    helicalToggle: '3D 나선 궤적',
    flatToggle: '평면 공전',
    solarMassLabel: '태양 질량',
    flightSpeedLabel: '은하 비행 속도',
    mergerTimeLabel: '우주 시간 (십억 년)',
    mergerPhases: ['접근 중', '1차 근접 통과', '조석 꼬리 분출', '밀코메다 병합'],
    mergerJumps: ['현재', '3.8B년', '4.7B년', '6.8B년'],
    hudDistance: '관측 거리',
    hudDilation: '1시간 체류 시',
    hudOrbital: '공전 속도',
    hudHorizon: '사건의 지평선',
    hudSunSpeed: '태양 은하 공전',
    hudGalaxyLabel: '별 2,800개 실시간 중력 병합',
    webglFallback: '이 브라우저에서는 WebGL 2를 사용할 수 없습니다. 최신 Chrome, Safari, Edge에서 열어 주세요.',
    notes: {
      blackhole: [
        '중력 렌즈 효과: 블랙홀 뒤편의 강착원반 빛이 시공간의 휘어짐을 따라 위와 아래로 동시에 휘어져 보입니다.',
        '상대론적 도플러 비밍: 관측자 쪽으로 고속 회전해 오는 플라즈마는 더 밝고 푸르게, 멀어지는 쪽은 어둡고 붉게 편이됩니다.',
        '중력 시간 지연: 사건의 지평선(1 r_s)에 가까워질수록 국소 시간이 느려져, 같은 1시간 동안 지구에서는 훨씬 긴 시간이 흐릅니다.',
      ],
      helical: [
        '태양계는 정지해 있지 않습니다. 태양은 초속 약 220km로 은하 중심을 향해 비행하고, 행성들은 그 뒤를 거대한 3D 나선(Helix)으로 따라갑니다.',
        '태양 질량 슬라이더를 높이면 케플러 법칙(v ∝ √M)에 따라 행성 공전 속도가 빨라지고 궤도가 안쪽으로 조여집니다.',
        '3D 나선 모드와 평면 공전 모드를 번갈아 눌러 교과서 속 2D 태양계와 실제 우주 운동의 차이를 비교해 보세요.',
      ],
      galaxy: [
        '약 40억 년 뒤 우리 은하(Milky Way)와 안드로메다 은하(M31)는 초속 110km의 속도로 접근해 첫 근접 통과를 일으킵니다.',
        '별들 사이 거리가 매우 멀어 개별 별이 직접 충돌할 확률은 극히 낮지만, 강력한 조석력이 거대한 별의 꼬리를 우주 공간으로 뻗어냅니다.',
        '약 65~70억 년 뒤 두 은하의 중심핵이 합쳐져 거대한 타원은하 "밀코메다(Milkomeda)"가 탄생합니다.',
      ],
    },
  },
  en: {
    modes: {
      blackhole: 'Black Hole Raymarcher',
      helical: 'Helical Solar System',
      galaxy: 'Galaxy Collision',
    },
    throwStar: 'Throw Star',
    autoOrbit: 'Auto-Orbit',
    cinemaMode: '9:16 Shorts',
    exitCinema: 'Standard',
    resetView: 'Reset View',
    soundOn: 'Cosmic Audio On',
    soundOff: 'Muted',
    dragHint: 'Drag to orbit 360° · Scroll to zoom',
    massLabel: 'Mass (M)',
    spinLabel: 'Disk Spin',
    dopplerLabel: 'Doppler Shift',
    presets: { gargantua: 'Gargantua', polar: 'Polar Lens', dive: 'Horizon Dive' },
    helicalToggle: '3D Helical Trail',
    flatToggle: 'Flat Ecliptic',
    solarMassLabel: 'Solar Mass',
    flightSpeedLabel: 'Galactic Drift',
    mergerTimeLabel: 'Cosmic Time (Gyr)',
    mergerPhases: ['Approaching', 'First Flyby', 'Tidal Tails', 'Milkomeda'],
    mergerJumps: ['Now', '3.8 Gyr', '4.7 Gyr', '6.8 Gyr'],
    hudDistance: 'Camera Orbit',
    hudDilation: '1 hr here =',
    hudOrbital: 'Orbital Speed',
    hudHorizon: 'Event Horizon',
    hudSunSpeed: 'Galactic Speed',
    hudGalaxyLabel: '2,800 Stars · Milky Way × Andromeda',
    webglFallback: 'WebGL 2 is unavailable in this browser. Please open in modern Chrome, Safari, or Edge.',
    notes: {
      blackhole: [
        'Gravitational Lensing: Light from the far side of the accretion disk bends over and under the black hole shadow along null geodesics.',
        'Relativistic Doppler Beaming: Plasma racing toward your camera appears brighter and blue-shifted; receding plasma dims into molten crimson.',
        'Time Dilation: Zooming toward the event horizon (1 r_s) slows local clocks relative to distant observers on Earth.',
      ],
      helical: [
        'The Solar System is not stationary—the Sun races through the Milky Way at ~220 km/s while planets carve glowing 3D corkscrew helices behind it.',
        'Increase Solar Mass to watch Keplerian orbital velocities climb (v ∝ √M) and tighten planetary tracks in real time.',
        'Toggle between 3D Helical Trail and Flat Ecliptic to compare textbook orbits with true galactic motion.',
      ],
      galaxy: [
        'In ~4 billion years, the Milky Way and Andromeda (M31) will make their first dramatic close flyby.',
        'Direct star-to-star collisions are almost impossible, yet immense gravitational tides rip luminous star tails across space.',
        'By ~6.8 Gyr, both galactic cores coalesce into a giant elliptical galaxy nicknamed Milkomeda.',
      ],
    },
  },
  ja: {
    modes: {
      blackhole: 'ブラックホール',
      helical: '太陽系3Dらせん',
      galaxy: '銀河衝突',
    },
    throwStar: '星を投げる',
    autoOrbit: '自動公転',
    cinemaMode: '9:16 縦画面',
    exitCinema: '通常表示',
    resetView: '視点リセット',
    soundOn: '音声オン',
    soundOff: 'ミュート',
    dragHint: 'ドラッグで360°回転・スクロールで拡大',
    massLabel: '質量 (M)',
    spinLabel: '降着円盤の回転',
    dopplerLabel: 'ドップラー効果',
    presets: { gargantua: 'ガルガンチュア', polar: '極レンズ', dive: '事象の地平線へ' },
    helicalToggle: '3Dらせん軌道',
    flatToggle: '平面公転',
    solarMassLabel: '太陽質量',
    flightSpeedLabel: '銀河移動速度',
    mergerTimeLabel: '宇宙時間 (十億年)',
    mergerPhases: ['接近中', '初回接近', '潮汐の尾', 'ミルコメダ合体'],
    mergerJumps: ['現在', '3.8 Gyr', '4.7 Gyr', '6.8 Gyr'],
    hudDistance: '観測距離',
    hudDilation: 'ここでの1時間 =',
    hudOrbital: '公転速度',
    hudHorizon: '事象の地平線',
    hudSunSpeed: '太陽の銀河速度',
    hudGalaxyLabel: '天の川銀河 × アンドロメダ (2,800星)',
    webglFallback: 'このブラウザではWebGL 2を利用できません。',
    notes: {
      blackhole: [
        '重力レンズ効果により、ブラックホール背面の降着円盤が影の上下に大きく湾曲して見えます。',
        '相対論的ドップラー効果で近づくガスは明るく青白く、遠ざかる側は赤暗く見えます。',
        '事象の地平線に近づくほど重力による時間の遅れが強くなります。',
      ],
      helical: [
        '太陽は秒速約220kmで銀河内を移動しており、惑星は3Dのらせん軌道を描きます。',
        '太陽質量を変えるとケプラーの法則に従って公転速度と軌道半径が変化します。',
        '平面公転と3Dらせんを切り替えて実際の宇宙運動を比較できます。',
      ],
      galaxy: [
        '約40億年後、天の川銀河とアンドロメダ銀河が初回接近を起こします。',
        '強大な潮汐力によって星々の長い尾が宇宙空間へ引き伸ばされます。',
        '約68億年後には巨大な楕円銀河「ミルコメダ」へ合体します。',
      ],
    },
  },
  zh: {
    modes: {
      blackhole: '黑洞光线追踪',
      helical: '太阳系3D螺旋',
      galaxy: '星系碰撞',
    },
    throwStar: '投掷恒星',
    autoOrbit: '自动环绕',
    cinemaMode: '9:16 短视频',
    exitCinema: '标准视图',
    resetView: '重置视角',
    soundOn: '音效开启',
    soundOff: '静音',
    dragHint: '拖动360°旋转 · 滚轮缩放',
    massLabel: '质量 (M)',
    spinLabel: '吸积盘转速',
    dopplerLabel: '多普勒频移',
    presets: { gargantua: '卡冈图雅', polar: '极地透镜', dive: '视界俯冲' },
    helicalToggle: '3D螺旋轨迹',
    flatToggle: '平面公转',
    solarMassLabel: '太阳质量',
    flightSpeedLabel: '银河航速',
    mergerTimeLabel: '宇宙时间 (十亿年)',
    mergerPhases: ['接近中', '首次掠过', '潮汐尾', '银河仙女合并'],
    mergerJumps: ['现在', '3.8 Gyr', '4.7 Gyr', '6.8 Gyr'],
    hudDistance: '观测距离',
    hudDilation: '此处1小时 =',
    hudOrbital: '轨道速度',
    hudHorizon: '事件视界',
    hudSunSpeed: '太阳银河速度',
    hudGalaxyLabel: '银河系 × 仙女座星系 (2,800恒星)',
    webglFallback: '当前浏览器不支持 WebGL 2。',
    notes: {
      blackhole: [
        '引力透镜使黑洞后方的吸积盘光线沿着弯曲时空从阴影上下方同时折回。',
        '相对论多普勒聚束使朝向镜头高速旋转的等离子体更亮偏蓝，远离侧偏暗偏红。',
        '越靠近事件视界，引力时间膨胀越显著。',
      ],
      helical: [
        '太阳正以约每秒220公里穿越银河系，行星在后方划出三维螺旋轨迹。',
        '调节太阳质量可实时观察开普勒轨道速度与半径变化。',
        '可一键在3D螺旋与平面公转视图间切换对比。',
      ],
      galaxy: [
        '约40亿年后，银河系与仙女座星系将迎来首次近距离交错。',
        '巨大潮汐力会拉出璀璨的恒星潮汐尾。',
        '约68亿年后双核融合形成巨型椭圆星系 Milkomeda。',
      ],
    },
  },
  fr: {
    modes: {
      blackhole: 'Trou Noir 3D',
      helical: 'Système Solaire Hélicoïdal',
      galaxy: 'Collision Galactique',
    },
    throwStar: 'Lancer une Étoile',
    autoOrbit: 'Orbite Auto',
    cinemaMode: '9:16 Shorts',
    exitCinema: 'Standard',
    resetView: 'Réinitialiser',
    soundOn: 'Audio Activé',
    soundOff: 'Muet',
    dragHint: 'Glisser pour pivoter · Molette pour zoomer',
    massLabel: 'Masse (M)',
    spinLabel: 'Rotation Disque',
    dopplerLabel: 'Effet Doppler',
    presets: { gargantua: 'Gargantua', polar: 'Lentille Polaire', dive: 'Plongée Horizon' },
    helicalToggle: 'Hélice 3D',
    flatToggle: 'Écliptique Plat',
    solarMassLabel: 'Masse Solaire',
    flightSpeedLabel: 'Vitesse Galactique',
    mergerTimeLabel: 'Temps Cosmique (Ga)',
    mergerPhases: ['Approche', 'Premier Passage', 'Queues de Marée', 'Milkomeda'],
    mergerJumps: ['Maintenant', '3.8 Ga', '4.7 Ga', '6.8 Ga'],
    hudDistance: 'Distance Caméra',
    hudDilation: '1 h ici =',
    hudOrbital: 'Vitesse Orbitale',
    hudHorizon: 'Horizon',
    hudSunSpeed: 'Vitesse Solaire',
    hudGalaxyLabel: '2 800 étoiles · Voie Lactée × Andromède',
    webglFallback: 'WebGL 2 indisponible sur ce navigateur.',
    notes: {
      blackhole: [
        'Lentille gravitationnelle : le disque arrière se courbe au-dessus et en dessous de l’ombre du trou noir.',
        'Effet Doppler relativiste : le plasma qui s’approche brille en bleu-blanc ; celui qui s’éloigne rougit.',
        'Dilatation du temps : plus vous approchez de l’horizon des événements, plus le temps ralentit.',
      ],
      helical: [
        'Le Soleil file à ~220 km/s dans la Voie Lactée ; les planètes tracent des hélices 3D lumineuses.',
        'Augmentez la masse solaire pour voir les vitesses képlériennes s’accélérer en direct.',
        'Basculez entre hélice 3D et écliptique plat pour comparer les deux visions.',
      ],
      galaxy: [
        'Dans ~4 milliards d’années, la Voie Lactée et Andromède effectueront leur premier passage rapproché.',
        'Les forces de marée étirent de gigantesques queues d’étoiles dans l’espace.',
        'Vers 6,8 Ga, les deux noyaux fusionnent pour former la galaxie elliptique Milkomeda.',
      ],
    },
  },
  es: {
    modes: {
      blackhole: 'Agujero Negro 3D',
      helical: 'Sistema Solar Helicoidal',
      galaxy: 'Colisión Galáctica',
    },
    throwStar: 'Lanzar Estrella',
    autoOrbit: 'Órbita Auto',
    cinemaMode: '9:16 Shorts',
    exitCinema: 'Estándar',
    resetView: 'Reiniciar Vista',
    soundOn: 'Audio Activo',
    soundOff: 'Silencio',
    dragHint: 'Arrastra para rotar 360° · Rueda para zoom',
    massLabel: 'Masa (M)',
    spinLabel: 'Giro del Disco',
    dopplerLabel: 'Efecto Doppler',
    presets: { gargantua: 'Gargantua', polar: 'Lente Polar', dive: 'Inmersión Horizonte' },
    helicalToggle: 'Hélice 3D',
    flatToggle: 'Eclíptica Plana',
    solarMassLabel: 'Masa Solar',
    flightSpeedLabel: 'Velocidad Galáctica',
    mergerTimeLabel: 'Tiempo Cósmico (Ga)',
    mergerPhases: ['Acercamiento', 'Primer Paso', 'Colas de Marea', 'Milkomeda'],
    mergerJumps: ['Ahora', '3.8 Ga', '4.7 Ga', '6.8 Ga'],
    hudDistance: 'Distancia Cámara',
    hudDilation: '1 h aquí =',
    hudOrbital: 'Velocidad Orbital',
    hudHorizon: 'Horizonte',
    hudSunSpeed: 'Velocidad Solar',
    hudGalaxyLabel: '2.800 estrellas · Vía Láctea × Andrómeda',
    webglFallback: 'WebGL 2 no está disponible en este navegador.',
    notes: {
      blackhole: [
        'Lente gravitacional: la luz detrás del agujero negro se curva por encima y debajo de la sombra.',
        'Efecto Doppler relativista: el plasma que se acerca brilla azul-blanco; el que se aleja se enrojece.',
        'Dilatación temporal: al acercarte al horizonte de sucesos el tiempo local se ralentiza.',
      ],
      helical: [
        'El Sol viaja a ~220 km/s por la Vía Láctea mientras los planetas trazan hélices 3D detrás.',
        'Aumenta la masa solar para observar cómo cambian las órbitas keplerianas en tiempo real.',
        'Alterna entre Hélice 3D y Eclíptica Plana para comparar ambos modelos.',
      ],
      galaxy: [
        'En ~4 mil millones de años la Vía Láctea y Andrómeda realizarán su primer paso cercano.',
        'Las fuerzas de marea extienden colas luminosas de estrellas por el espacio.',
        'Hacia 6,8 Ga ambos núcleos se fusionan en la galaxia elíptica Milkomeda.',
      ],
    },
  },
};

function useReducedMotionPref(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/** Lazy Web Audio synthesizer for subtle cosmic hum & tidal-disruption star chime (0 external audio files). */
function playCosmicChime(ctxRef: { current: AudioContext | null }, kind: 'star' | 'mode'): void {
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    if (!ctxRef.current) ctxRef.current = new Ctor();
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') void ctx.resume();

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'star' ? 'sine' : 'triangle';
    if (kind === 'star') {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 1.15);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
    } else {
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(330, now + 0.16);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.04, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    }
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (kind === 'star' ? 1.3 : 0.24));
  } catch {
    // Ignore blocked audio contexts cleanly.
  }
}

interface BgStar {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

function createBackdropStars(count = 220): BgStar[] {
  let s = 0x1337c0de;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return Array.from({ length: count }, () => ({
    x: rnd(),
    y: rnd(),
    r: 0.6 + rnd() * 1.4,
    alpha: 0.2 + rnd() * 0.65,
  }));
}

export default function EventHorizonLab({ locale }: EventHorizonLabProps) {
  const c = COPY[locale] ?? COPY.en;
  const reducedMotion = useReducedMotionPref();

  const [mode, setMode] = useState<CosmicMode>('blackhole');
  const [cinemaMode, setCinemaMode] = useState(false);

  // Support shareable deep links like ?mode=helical, ?mode=galaxy, ?cinema=1
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const qMode = sp.get('mode');
    if (qMode === 'blackhole' || qMode === 'helical' || qMode === 'galaxy') {
      setMode(qMode);
    }
    if (sp.get('cinema') === '1') {
      setCinemaMode(true);
    }
  }, []);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  // Mode 1: Black Hole controls
  const [massScale, setMassScale] = useState(1.15);
  const [spinSpeed, setSpinSpeed] = useState(1.1);
  const [doppler, setDoppler] = useState(1.0);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [camRs, setCamRs] = useState(10.6);

  // Mode 2: Helical Solar controls
  const [helicalMode, setHelicalMode] = useState(true);
  const [solarMass, setSolarMass] = useState(1.0);
  const [flightSpeed, setFlightSpeed] = useState(1.0);
  const [helicalPlaying, setHelicalPlaying] = useState(true);

  // Mode 3: Galaxy Merger controls
  const [mergerGyr, setMergerGyr] = useState(4.45);
  const [mergerPlaying, setMergerPlaying] = useState(true);

  const bhCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bhRendererRef = useRef<BlackHoleWebGlRenderer | null>(null);
  const cosmosCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const dragRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);
  const cosmosOrbitRef = useRef({ az: 0.55, el: 0.34, dist: 16.5 });
  const mergerGyrRef = useRef(mergerGyr);
  mergerGyrRef.current = mergerGyr;

  const galaxyStars = useMemo(() => buildGalaxyStars(1400), []);
  const backdropStars = useMemo(() => createBackdropStars(240), []);

  // Mount WebGL 2 Relativistic Black Hole Raymarcher when Mode 1 is active.
  useEffect(() => {
    if (mode !== 'blackhole') return;
    const canvas = bhCanvasRef.current;
    if (!canvas) return;
    const renderer = BlackHoleWebGlRenderer.create(canvas, {
      massScale,
      spinSpeed,
      doppler,
      autoOrbit,
      reducedMotion,
    });
    if (!renderer) {
      setWebglFailed(true);
      return;
    }
    setWebglFailed(false);
    bhRendererRef.current = renderer;
    const ro = new ResizeObserver(() => renderer.resize());
    ro.observe(canvas);
    const hudTimer = window.setInterval(() => {
      setCamRs(renderer.cameraDistanceInRs);
    }, 140);
    return () => {
      window.clearInterval(hudTimer);
      ro.disconnect();
      renderer.dispose();
      bhRendererRef.current = null;
    };
  }, [mode]);

  // Push live Black Hole shader uniforms whenever controls change.
  useEffect(() => {
    bhRendererRef.current?.setParams({
      massScale,
      spinSpeed,
      doppler,
      autoOrbit,
      reducedMotion,
    });
  }, [massScale, spinSpeed, doppler, autoOrbit, reducedMotion]);

  // Resize WebGL canvas cleanly when Cinema Mode toggles.
  useEffect(() => {
    const id = window.requestAnimationFrame(() => bhRendererRef.current?.resize());
    return () => window.cancelAnimationFrame(id);
  }, [cinemaMode]);

  // 3D Software-Projected Canvas Renderer for Mode 2 (Helical Solar System) & Mode 3 (Galaxy Merger).
  useEffect(() => {
    if (mode === 'blackhole') return;
    const canvas = cosmosCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const makeStarSprite = (inner: string, mid: string) => {
      const sp = document.createElement('canvas');
      sp.width = 24;
      sp.height = 24;
      const sctx = sp.getContext('2d');
      if (sctx) {
        const g = sctx.createRadialGradient(12, 12, 0.5, 12, 12, 12);
        g.addColorStop(0, inner);
        g.addColorStop(0.32, mid);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        sctx.fillStyle = g;
        sctx.fillRect(0, 0, 24, 24);
      }
      return sp;
    };
    const spriteGold = makeStarSprite('rgba(255,252,235,0.95)', 'rgba(253,210,128,0.45)');
    const spriteBlue = makeStarSprite('rgba(235,246,255,0.95)', 'rgba(125,185,255,0.42)');
    const spriteViolet = makeStarSprite('rgba(245,238,255,0.92)', 'rgba(186,162,255,0.40)');

    let raf = 0;
    let simTime = 0;
    let lastTs = performance.now();
    let lastHudSync = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(2, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(2, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const project = (x: number, y: number, z: number, w: number, h: number, fov: number) => {
      const { az, el, dist } = cosmosOrbitRef.current;
      const ca = Math.cos(az), sa = Math.sin(az);
      const ce = Math.cos(el), se = Math.sin(el);
      const x1 = x * ca - z * sa;
      const z1 = x * sa + z * ca;
      const y2 = y * ce - z1 * se;
      const z2 = y * se + z1 * ce + dist;
      if (z2 < 0.6) return null;
      const scale = fov / z2;
      return { sx: w * 0.5 + x1 * scale, sy: h * 0.5 - y2 * scale, scale, depth: z2 };
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const w = canvas.width;
      const h = canvas.height;
      const fov = Math.min(w, h) * 0.92;

      if (autoOrbit && !reducedMotion) {
        cosmosOrbitRef.current.az += dt * 0.14;
      }

      // Deep space gradient backdrop
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      bg.addColorStop(0, '#090e1c');
      bg.addColorStop(0.55, '#040711');
      bg.addColorStop(1, '#020308');
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle starfield
      for (let i = 0; i < backdropStars.length; i += 1) {
        const s = backdropStars[i];
        ctx.fillStyle = `rgba(215, 232, 255, ${s.alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r * (w > 900 ? 1.15 : 0.9), 0, Math.PI * 2);
        ctx.fill();
      }

      if (mode === 'helical') {
        if (helicalPlaying && !reducedMotion) simTime += dt;
        const drift = helicalMode ? 2.15 * flightSpeed : 0;

        // Draw Sun's forward galactic motion vector & glowing helix center beam
        if (helicalMode) {
          const beamStart = project(0, 0, -14, w, h, fov);
          const beamEnd = project(0, 0, 2.2, w, h, fov);
          if (beamStart && beamEnd) {
            const beamGrad = ctx.createLinearGradient(beamStart.sx, beamStart.sy, beamEnd.sx, beamEnd.sy);
            beamGrad.addColorStop(0, 'rgba(251, 191, 36, 0.0)');
            beamGrad.addColorStop(0.75, 'rgba(251, 191, 36, 0.25)');
            beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0.7)');
            ctx.strokeStyle = beamGrad;
            ctx.lineWidth = Math.max(1.5, w * 0.0022);
            ctx.beginPath();
            ctx.moveTo(beamStart.sx, beamStart.sy);
            ctx.lineTo(beamEnd.sx, beamEnd.sy);
            ctx.stroke();
          }
        }

        // Draw 3D corkscrew planetary trails (or flat orbital rings)
        const trailSteps = helicalMode ? 96 : 72;
        const trailSpan = helicalMode ? 6.2 : 4.4;
        for (let pIdx = 0; pIdx < HELICAL_PLANETS.length; pIdx += 1) {
          const planet = HELICAL_PLANETS[pIdx];
          ctx.lineWidth = Math.max(1.2, w * 0.0018);
          for (let s = 1; s < trailSteps; s += 1) {
            const frac0 = (s - 1) / trailSteps;
            const frac1 = s / trailSteps;
            const t0 = simTime - frac0 * trailSpan;
            const t1 = simTime - frac1 * trailSpan;
            const a = helicalPlanetPosition(planet, t0, helicalMode, solarMass);
            const b = helicalPlanetPosition(planet, t1, helicalMode, solarMass);
            const zA = helicalMode ? -frac0 * trailSpan * drift : a.z;
            const zB = helicalMode ? -frac1 * trailSpan * drift : b.z;
            const pA = project(a.x, a.y, zA, w, h, fov);
            const pB = project(b.x, b.y, zB, w, h, fov);
            if (!pA || !pB) continue;
            const alpha = Math.pow(1 - frac1, 1.35) * 0.78;
            ctx.strokeStyle = planet.color;
            ctx.globalAlpha = alpha;
            ctx.beginPath();
            ctx.moveTo(pA.sx, pA.sy);
            ctx.lineTo(pB.sx, pB.sy);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;

        // Collect Sun + Planets for painter's depth sort
        const bodies: Array<{ depth: number; draw: () => void }> = [];

        const sunProj = project(0, 0, 0, w, h, fov);
        if (sunProj) {
          bodies.push({
            depth: sunProj.depth,
            draw: () => {
              const r = Math.max(10, 0.85 * sunProj.scale);
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              const corona = ctx.createRadialGradient(sunProj.sx, sunProj.sy, r * 0.2, sunProj.sx, sunProj.sy, r * 3.8);
              corona.addColorStop(0, 'rgba(255, 252, 232, 1)');
              corona.addColorStop(0.25, 'rgba(253, 186, 60, 0.85)');
              corona.addColorStop(0.55, 'rgba(249, 115, 22, 0.28)');
              corona.addColorStop(1, 'rgba(249, 115, 22, 0)');
              ctx.fillStyle = corona;
              ctx.beginPath();
              ctx.arc(sunProj.sx, sunProj.sy, r * 3.8, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            },
          });
        }

        for (let pIdx = 0; pIdx < HELICAL_PLANETS.length; pIdx += 1) {
          const planet = HELICAL_PLANETS[pIdx];
          const pos = helicalPlanetPosition(planet, simTime, helicalMode, solarMass);
          const proj = project(pos.x, pos.y, helicalMode ? 0 : pos.z, w, h, fov);
          if (!proj) continue;
          bodies.push({
            depth: proj.depth,
            draw: () => {
              const r = Math.max(4, planet.size * proj.scale * 1.45);
              if (planet.hasRing) {
                ctx.save();
                ctx.strokeStyle = 'rgba(253, 230, 138, 0.7)';
                ctx.lineWidth = Math.max(1.5, r * 0.24);
                ctx.beginPath();
                ctx.ellipse(proj.sx, proj.sy, r * 2.35, r * 0.72, -0.32, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
              }
              const grad = ctx.createRadialGradient(proj.sx - r * 0.3, proj.sy - r * 0.3, r * 0.1, proj.sx, proj.sy, r);
              grad.addColorStop(0, '#ffffff');
              grad.addColorStop(0.35, planet.color);
              grad.addColorStop(1, '#0f172a');
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.arc(proj.sx, proj.sy, r, 0, Math.PI * 2);
              ctx.fill();

              // Crisp planet label
              ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
              ctx.font = `${Math.max(11, Math.round(w * 0.011))}px system-ui, sans-serif`;
              ctx.fillText(locale === 'ko' ? planet.name.ko : planet.name.en, proj.sx + r + 5, proj.sy + 4);
            },
          });
        }

        bodies.sort((a, b) => b.depth - a.depth);
        for (let i = 0; i < bodies.length; i += 1) bodies[i].draw();
      } else {
        // Mode 3: Milky Way × Andromeda 2,800-Star Gravitational Merger
        let gTime = mergerGyrRef.current;
        if (mergerPlaying && !reducedMotion) {
          gTime += dt * 0.42;
          if (gTime > 7.0) gTime = 0;
          mergerGyrRef.current = gTime;
          if (now - lastHudSync > 120) {
            lastHudSync = now;
            setMergerGyr(gTime);
          }
        }

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // Luminous galactic core halos
        const coreSamples = [
          { galaxy: 0 as const, color: 'rgba(251, 191, 36, 0.42)', label: locale === 'ko' ? '우리 은하' : 'Milky Way' },
          { galaxy: 1 as const, color: 'rgba(96, 165, 250, 0.42)', label: locale === 'ko' ? '안드로메다' : 'Andromeda' },
        ];
        for (let ci = 0; ci < coreSamples.length; ci += 1) {
          const cs = coreSamples[ci];
          const p3 = galaxyMergerStarPos(
            { galaxy: cs.galaxy, baseR: 0.01, baseAngle: 0, armOffset: 0, zJitter: 0, size: 1, temp: 0 },
            gTime,
          );
          const cp = project(p3.x, p3.y, p3.z, w, h, fov * 0.88);
          if (!cp) continue;
          const haloR = Math.max(26, cp.scale * 2.4);
          const halo = ctx.createRadialGradient(cp.sx, cp.sy, 0, cp.sx, cp.sy, haloR);
          halo.addColorStop(0, 'rgba(255, 248, 225, 0.88)');
          halo.addColorStop(0.28, cs.color);
          halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(cp.sx, cp.sy, haloR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Render all 2,800 stars as soft glowing Hubble-style point sprites
        for (let i = 0; i < galaxyStars.length; i += 1) {
          const st = galaxyStars[i];
          const p3 = galaxyMergerStarPos(st, gTime);
          const pr = project(p3.x, p3.y, p3.z, w, h, fov * 0.88);
          if (!pr) continue;
          const sz = Math.max(4.5, Math.min(13, st.size * pr.scale * 0.16));
          const sprite = st.temp < 0.44
            ? spriteGold
            : st.galaxy === 0
              ? spriteBlue
              : spriteViolet;
          ctx.drawImage(sprite, pr.sx - sz * 0.5, pr.sy - sz * 0.5, sz, sz);
        }
        ctx.restore();
      }

      raf = window.requestAnimationFrame(renderFrame);
    };

    raf = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [mode, helicalMode, solarMass, flightSpeed, helicalPlaying, mergerPlaying, autoOrbit, reducedMotion, galaxyStars, backdropStars, locale, cinemaMode]);

  const handleModeChange = (next: CosmicMode) => {
    setMode(next);
    if (soundEnabled) playCosmicChime(audioCtxRef, 'mode');
  };

  const handleThrowStar = () => {
    bhRendererRef.current?.throwStar();
    if (soundEnabled) playCosmicChime(audioCtxRef, 'star');
  };

  const handleResetView = () => {
    if (mode === 'blackhole') {
      bhRendererRef.current?.resetCamera();
    } else {
      cosmosOrbitRef.current = { az: 0.55, el: 0.34, dist: 16.5 };
    }
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
    if (autoOrbit) setAutoOrbit(false);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    if (mode === 'blackhole') {
      bhRendererRef.current?.orbit(-dx * 0.0065, dy * 0.0055);
    } else {
      cosmosOrbitRef.current.az += dx * 0.0065;
      cosmosOrbitRef.current.el = Math.max(-1.2, Math.min(1.2, cosmosOrbitRef.current.el + dy * 0.0055));
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.id === e.pointerId) {
      dragRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleWheel = (e: ReactWheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (mode === 'blackhole') {
      bhRendererRef.current?.zoom(e.deltaY * 0.01);
    } else {
      cosmosOrbitRef.current.dist = Math.max(7, Math.min(34, cosmosOrbitRef.current.dist + e.deltaY * 0.015));
    }
  };

  // Live astrophysics telemetry (Gargantua-class 100M solar masses × massScale)
  const effectiveSolarMasses = Math.round(100_000_000 * massScale);
  const rsKmMillions = (schwarzschildRadiusKm(effectiveSolarMasses) / 1_000_000).toFixed(0);
  const earthHours = earthHoursPerLocalHour(camRs);
  const dilationLabel = formatEarthTime(earthHours, locale);
  const orbitalPctC = Math.round(orbitalSpeedFractionC(camRs) * 100);

  const mergerPhaseIdx = mergerGyr < 3.4 ? 0 : mergerGyr < 4.3 ? 1 : mergerGyr < 5.9 ? 2 : 3;

  return (
    <section className="mx-auto w-full max-w-6xl px-3 sm:px-4">
      {/* Top Mode Switcher & Utility Actions */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Simulator Modes">
          {(['blackhole', 'helical', 'galaxy'] as const).map((m) => {
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleModeChange(m)}
                className={
                  active
                    ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors'
                    : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent'
                }
              >
                <Orbit className="h-4 w-4" aria-hidden="true" />
                {c.modes[m]}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            aria-label={soundEnabled ? c.soundOn : c.soundOff}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-muted-foreground" />}
            <span className="hidden sm:inline">{soundEnabled ? c.soundOn : c.soundOff}</span>
          </button>

          <button
            type="button"
            onClick={() => setCinemaMode((prev) => !prev)}
            className={
              cinemaMode
                ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors'
                : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent'
            }
          >
            <Clapperboard className="h-4 w-4" aria-hidden="true" />
            {cinemaMode ? c.exitCinema : c.cinemaMode}
          </button>

          <button
            type="button"
            onClick={handleResetView}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            aria-label={c.resetView}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{c.resetView}</span>
          </button>
        </div>
      </div>

      {/* Main Interactive Cosmic Viewport */}
      <div
        className={
          cinemaMode
            ? 'relative mx-auto h-160 w-full max-w-sm overflow-hidden rounded-2xl border border-border bg-foreground shadow-xl'
            : 'relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-foreground shadow-xl'
        }
      >
        {mode === 'blackhole' ? (
          webglFailed ? (
            <div className="flex h-full w-full items-center justify-center p-6 text-center text-sm text-primary-foreground">
              {c.webglFallback}
            </div>
          ) : (
            <canvas
              key="blackhole-webgl"
              ref={bhCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
              className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
              aria-label={c.modes.blackhole}
            />
          )
        ) : (
          <canvas
            key="cosmos-2d"
            ref={cosmosCanvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
            aria-label={c.modes[mode]}
          />
        )}

        {/* Top-Left Live Physics Telemetry HUD */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-2">
          {mode === 'blackhole' && (
            <>
              <div className="rounded-lg bg-background/80 px-2.5 py-1.5 backdrop-blur-md">
                <div className="text-xs text-muted-foreground">{c.hudDilation}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">{dilationLabel}</div>
              </div>
              <div className="rounded-lg bg-background/80 px-2.5 py-1.5 backdrop-blur-md">
                <div className="text-xs text-muted-foreground">{c.hudDistance}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">{camRs.toFixed(2)} r_s</div>
              </div>
              {!cinemaMode && (
                <>
                  <div className="hidden rounded-lg bg-background/80 px-2.5 py-1.5 backdrop-blur-md sm:block">
                    <div className="text-xs text-muted-foreground">{c.hudOrbital}</div>
                    <div className="text-sm font-bold tabular-nums text-foreground">{orbitalPctC}% c</div>
                  </div>
                  <div className="hidden rounded-lg bg-background/80 px-2.5 py-1.5 backdrop-blur-md md:block">
                    <div className="text-xs text-muted-foreground">{c.hudHorizon}</div>
                    <div className="text-sm font-bold tabular-nums text-foreground">{rsKmMillions}M km</div>
                  </div>
                </>
              )}
            </>
          )}

          {mode === 'helical' && (
            <>
              <div className="rounded-lg bg-background/80 px-2.5 py-1.5 backdrop-blur-md">
                <div className="text-xs text-muted-foreground">{c.hudSunSpeed}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">
                  {helicalMode ? `${Math.round(220 * flightSpeed)} km/s` : '0 km/s (Static)'}
                </div>
              </div>
              <div className="rounded-lg bg-background/80 px-2.5 py-1.5 backdrop-blur-md">
                <div className="text-xs text-muted-foreground">{c.solarMassLabel}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">{solarMass.toFixed(1)}× M☉</div>
              </div>
            </>
          )}

          {mode === 'galaxy' && (
            <>
              <div className="rounded-lg bg-background/80 px-2.5 py-1.5 backdrop-blur-md">
                <div className="text-xs text-muted-foreground">{c.mergerPhases[mergerPhaseIdx]}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">T + {mergerGyr.toFixed(1)} Gyr</div>
              </div>
              {!cinemaMode && (
                <div className="hidden rounded-lg bg-background/80 px-2.5 py-1.5 backdrop-blur-md sm:block">
                  <div className="text-xs text-muted-foreground">{c.modes.galaxy}</div>
                  <div className="text-sm font-semibold text-foreground">{c.hudGalaxyLabel}</div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom-Right Subtle Interaction Hint */}
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-background/75 px-3 py-1 text-xs font-medium text-foreground backdrop-blur-md">
          {c.dragHint}
        </div>
      </div>

      {/* Control Deck (Flat Single Surface — OIYO 결 No Card-in-Card) */}
      <div className="mt-4 rounded-xl border border-border bg-card p-4">
        {mode === 'blackhole' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleThrowStar}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:opacity-90"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {c.throwStar}
              </button>

              <button
                type="button"
                onClick={() => {
                  setAutoOrbit(false);
                  bhRendererRef.current?.setCamera(0.28, 0.14, 12.2);
                }}
                className="inline-flex h-11 items-center rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent"
              >
                {c.presets.gargantua}
              </button>

              <button
                type="button"
                onClick={() => {
                  setAutoOrbit(false);
                  bhRendererRef.current?.setCamera(0.6, 0.92, 13.5);
                }}
                className="inline-flex h-11 items-center rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent"
              >
                {c.presets.polar}
              </button>

              <button
                type="button"
                onClick={() => {
                  setAutoOrbit(false);
                  bhRendererRef.current?.setCamera(0.32, 0.08, 4.2);
                }}
                className="inline-flex h-11 items-center rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent"
              >
                {c.presets.dive}
              </button>

              <button
                type="button"
                onClick={() => setAutoOrbit((prev) => !prev)}
                className={
                  autoOrbit
                    ? 'ml-auto inline-flex h-11 items-center gap-1.5 rounded-lg bg-secondary px-3.5 text-sm font-semibold text-secondary-foreground'
                    : 'ml-auto inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent'
                }
              >
                {autoOrbit ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {c.autoOrbit}
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs font-medium text-foreground">
                  <span>{c.massLabel}</span>
                  <span className="tabular-nums text-muted-foreground">{massScale.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={0.65}
                  max={2.0}
                  step={0.05}
                  value={massScale}
                  onChange={(e) => setMassScale(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-primary"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs font-medium text-foreground">
                  <span>{c.spinLabel}</span>
                  <span className="tabular-nums text-muted-foreground">{spinSpeed.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2.4}
                  step={0.05}
                  value={spinSpeed}
                  onChange={(e) => setSpinSpeed(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-primary"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs font-medium text-foreground">
                  <span>{c.dopplerLabel}</span>
                  <span className="tabular-nums text-muted-foreground">{Math.round(doppler * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={doppler}
                  onChange={(e) => setDoppler(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-primary"
                />
              </label>
            </div>
          </div>
        )}

        {mode === 'helical' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setHelicalMode(true)}
                className={
                  helicalMode
                    ? 'inline-flex h-11 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground'
                    : 'inline-flex h-11 items-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-accent'
                }
              >
                {c.helicalToggle}
              </button>
              <button
                type="button"
                onClick={() => setHelicalMode(false)}
                className={
                  !helicalMode
                    ? 'inline-flex h-11 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground'
                    : 'inline-flex h-11 items-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-accent'
                }
              >
                {c.flatToggle}
              </button>
              <button
                type="button"
                onClick={() => setHelicalPlaying((p) => !p)}
                className="ml-auto inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-accent"
              >
                {helicalPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {helicalPlaying ? 'Pause' : 'Play'}
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs font-medium text-foreground">
                  <span>{c.solarMassLabel}</span>
                  <span className="tabular-nums text-muted-foreground">{solarMass.toFixed(2)}× M☉</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.5}
                  step={0.05}
                  value={solarMass}
                  onChange={(e) => setSolarMass(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-primary"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs font-medium text-foreground">
                  <span>{c.flightSpeedLabel}</span>
                  <span className="tabular-nums text-muted-foreground">{flightSpeed.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.05}
                  value={flightSpeed}
                  onChange={(e) => setFlightSpeed(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-primary"
                />
              </label>
            </div>
          </div>
        )}

        {mode === 'galaxy' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMergerPlaying((p) => !p)}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"
              >
                {mergerPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {mergerPlaying ? 'Pause' : 'Play'}
              </button>

              {([0.1, 3.8, 4.7, 6.8] as const).map((gyrVal, idx) => (
                <button
                  key={gyrVal}
                  type="button"
                  onClick={() => {
                    setMergerPlaying(false);
                    setMergerGyr(gyrVal);
                  }}
                  className="inline-flex h-11 items-center rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent"
                >
                  {c.mergerJumps[idx]}
                </button>
              ))}
            </div>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span>{c.mergerTimeLabel}</span>
                <span className="tabular-nums text-muted-foreground">
                  T + {mergerGyr.toFixed(2)} Gyr ({c.mergerPhases[mergerPhaseIdx]})
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={7.0}
                step={0.05}
                value={mergerGyr}
                onChange={(e) => {
                  setMergerPlaying(false);
                  setMergerGyr(Number(e.target.value));
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>
          </div>
        )}
      </div>

      {/* Concise Astrophysics Notes (Flat list, zero nested cards) */}
      <ul className="mt-5 grid gap-3 sm:grid-cols-3">
        {c.notes[mode].map((note, idx) => (
          <li key={idx} className="rounded-xl border border-border bg-card p-4 text-sm leading-relaxed text-muted-foreground">
            {note}
          </li>
        ))}
      </ul>
    </section>
  );
}
