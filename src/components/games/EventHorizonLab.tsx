import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  Clapperboard,
  Cpu,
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
  earthHoursPerLocalHour,
  formatEarthTime,
  orbitalSpeedFractionC,
  schwarzschildRadiusKm,
  type CosmicMode,
  type CosmicScale,
} from '../../lib/games/event-horizon';
import { BlackHoleWebGlRenderer } from '../../lib/games/event-horizon-renderer';
import { CosmosWebGlRenderer } from '../../lib/games/cosmos-webgl-renderer';
import {
  detectDeviceHints,
  resolveQualityTier,
  type QualityPreference,
  type ResolvedQualityTier,
} from '../../lib/games/engine/quality-tier';

export interface EventHorizonLabProps {
  locale: Locale;
}

interface Copy {
  modes: Record<CosmicMode, string>;
  scales: Record<CosmicScale, string>;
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
  bobbingToggle: string;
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
  hudScaleInfo: Record<CosmicScale, { title: string; value: string }>;
  hudGalaxyLabel: string;
  webglFallback: string;
  notes: Record<CosmicMode, readonly [string, string, string]>;
}

const COPY: Record<Locale, Copy> = {
  ko: {
    modes: {
      blackhole: '블랙홀 시뮬레이터',
      helical: '우주 3단 중첩 이동',
      galaxy: '은하수 × 안드로메다',
    },
    scales: {
      solar: '① 행성 타원 나선 + 달 2중 나선',
      galactic: '② 은하면 상하 파동 공전',
      supercluster: '③ 은하수·라니아케아 600km/s',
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
    helicalToggle: '60° 타원 나선',
    flatToggle: '평면 공전',
    bobbingToggle: '은하면 상하 파동',
    solarMassLabel: '태양 질량',
    flightSpeedLabel: '우주 비행 속도',
    mergerTimeLabel: '우주 시간 (십억 년)',
    mergerPhases: ['접근 중', '1차 근접 통과', '조석 꼬리 분출', '밀코메다 병합'],
    mergerJumps: ['현재', '3.8B년', '4.7B년', '6.8B년'],
    hudDistance: '관측 거리',
    hudDilation: '1시간 체류 시',
    hudOrbital: '공전 속도',
    hudHorizon: '사건의 지평선',
    hudSunSpeed: '태양계 은하 비행',
    hudScaleInfo: {
      solar: { title: '케플러 타원 · 황도 경사', value: '60.2° + 달 2중 나선' },
      galactic: { title: '은하 중심 공전 · 상하 파동', value: '220 km/s · ±200광년' },
      supercluster: { title: '은하수 자체 이동 (라니아케아)', value: '600 km/s → 거대 인력체' },
    },
    hudGalaxyLabel: 'GPU 별 13,000개 실시간 중력 병합',
    webglFallback: '이 브라우저에서는 WebGL 2를 사용할 수 없습니다.',
    notes: {
      blackhole: [
        '중력 렌즈 효과: 블랙홀 뒤편의 강착원반 빛이 시공간의 휘어짐을 따라 위와 아래로 동시에 휘어져 보입니다.',
        '상대론적 도플러 비밍: 관측자 쪽으로 고속 회전해 오는 플라즈마는 더 밝고 푸르게, 멀어지는 쪽은 어둡고 붉게 편이됩니다.',
        '중력 시간 지연: 사건의 지평선(1 r_s)에 가까워질수록 국소 시간이 느려져, 같은 1시간 동안 지구에서는 훨씬 긴 시간이 흐릅니다.',
      ],
      helical: [
        '① 타원 나선 & 달 2중 나선: 행성들은 태양을 초점으로 한 케플러 타원(이심률 e, 핼리 혜성 e=0.66)을 60.2° 기울인 채 날아가고, 달은 지구 궤적 주위를 또 하나의 2중 나선으로 감아 돕니다.',
        '② 은하면 상하 파동(Galactic Bobbing): 태양계는 직선 비행이 아니라 은하수 중심을 2.3억 년 주기로 공전하면서, 은하 원반 위아래를 약 6,400만 년 주기의 거대한 사인파로 오르내립니다.',
        '③ 은하수 자체의 600 km/s 이동: 우리 은하수 역시 정지해 있지 않고 안드로메다·처녀자리 은하단과 함께 라니아케아 초은하단의 우주 거미줄을 따라 거대 인력체(Great Attractor)로 흘러갑니다.',
      ],
      galaxy: [
        '약 40억 년 뒤 우리 은하(Milky Way)와 안드로메다 은하(M31)는 초속 110km로 접근해 첫 근접 통과를 일으킵니다.',
        'GPU 포인트 스프라이트 13,000개 별이 조석력에 의해 길게 뻗어 나가는 장엄한 조석 꼬리를 실시간으로 그려냅니다.',
        '약 68억 년 뒤 두 은하의 중심핵이 합쳐져 거대한 타원은하 "밀코메다(Milkomeda)"가 탄생합니다.',
      ],
    },
  },
  en: {
    modes: {
      blackhole: 'Black Hole Raymarcher',
      helical: 'Nested Cosmic Motion',
      galaxy: 'Galaxy Collision',
    },
    scales: {
      solar: '① Elliptical Helix + Moon',
      galactic: '② Milky Way Bobbing Wave',
      supercluster: '③ Laniakea 600 km/s Flow',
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
    helicalToggle: '60° Elliptical Helix',
    flatToggle: 'Flat Ecliptic',
    bobbingToggle: 'Galactic Bobbing',
    solarMassLabel: 'Solar Mass',
    flightSpeedLabel: 'Cosmic Drift Speed',
    mergerTimeLabel: 'Cosmic Time (Gyr)',
    mergerPhases: ['Approaching', 'First Flyby', 'Tidal Tails', 'Milkomeda'],
    mergerJumps: ['Now', '3.8 Gyr', '4.7 Gyr', '6.8 Gyr'],
    hudDistance: 'Camera Orbit',
    hudDilation: '1 hr here =',
    hudOrbital: 'Orbital Speed',
    hudHorizon: 'Event Horizon',
    hudSunSpeed: 'Solar Velocity',
    hudScaleInfo: {
      solar: { title: 'Kepler Ellipses · Ecliptic Tilt', value: '60.2° + Moon Sub-Helix' },
      galactic: { title: 'Milky Way Orbit · Vertical Wave', value: '220 km/s · ±200 ly' },
      supercluster: { title: 'Milky Way Bulk Flow (Laniakea)', value: '600 km/s → Great Attractor' },
    },
    hudGalaxyLabel: '13,000 GPU Stars · Milky Way × Andromeda',
    webglFallback: 'WebGL 2 is unavailable in this browser.',
    notes: {
      blackhole: [
        'Gravitational Lensing: Light from the far side of the accretion disk bends over and under the black hole shadow along null geodesics.',
        'Relativistic Doppler Beaming: Plasma racing toward your camera appears brighter and blue-shifted; receding plasma dims into molten crimson.',
        'Time Dilation: Zooming toward the event horizon (1 r_s) slows local clocks relative to distant observers on Earth.',
      ],
      helical: [
        '① Elliptical Helices + Moon Sub-Helix: Planets sweep true Keplerian ellipses (including Halley’s e=0.66 comet) tilted 60.2° to our galactic trajectory while the Moon carves a nested double-helix around Earth.',
        '② Galactic Plane Bobbing: As the Sun orbits Sagittarius A* at 220 km/s, disk gravity pulls the entire Solar System UP and DOWN through the Milky Way midplane in a giant 64-Myr sine wave.',
        '③ Laniakea Bulk Flow (600 km/s): Even the Milky Way itself isn’t stationary—our entire galaxy streams along luminous Laniakea cosmic web filaments toward the Great Attractor.',
      ],
      galaxy: [
        'In ~4 billion years, the Milky Way and Andromeda (M31) will make their first dramatic close flyby.',
        '13,000 additive GPU stars trace luminous tidal tails stretched across intergalactic space.',
        'By ~6.8 Gyr, both galactic cores coalesce into a giant elliptical galaxy nicknamed Milkomeda.',
      ],
    },
  },
  ja: {
    modes: { blackhole: 'ブラックホール', helical: '3段階 宇宙多重運動', galaxy: '銀河衝突' },
    scales: {
      solar: '① 楕円らせん＋月の二重らせん',
      galactic: '② 銀河面の上下波動公転',
      supercluster: '③ 天の川・ラニアケア600km/s',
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
    presets: { gargantua: 'ガルガンチュア', polar: '極レンズ', dive: '地平線ダイブ' },
    helicalToggle: '60°楕円らせん',
    flatToggle: '平面公転',
    bobbingToggle: '銀河面上下波動',
    solarMassLabel: '太陽質量',
    flightSpeedLabel: '宇宙飛行速度',
    mergerTimeLabel: '宇宙時間 (十億年)',
    mergerPhases: ['接近中', '初回接近', '潮汐の尾', 'ミルコメダ合体'],
    mergerJumps: ['現在', '3.8 Gyr', '4.7 Gyr', '6.8 Gyr'],
    hudDistance: '観測距離',
    hudDilation: 'ここでの1時間 =',
    hudOrbital: '公転速度',
    hudHorizon: '事象の地平線',
    hudSunSpeed: '太陽系の銀河速度',
    hudScaleInfo: {
      solar: { title: 'ケプラー楕円・黄道傾斜', value: '60.2° + 月の二重らせん' },
      galactic: { title: '銀河中心公転・上下波動', value: '220 km/s · ±200光年' },
      supercluster: { title: '天の川銀河の移動 (ラニアケア)', value: '600 km/s → グレートアトラクター' },
    },
    hudGalaxyLabel: 'GPU星13,000個・天の川×アンドロメダ',
    webglFallback: 'WebGL 2を利用できません。',
    notes: {
      blackhole: [
        '重力レンズ効果により背面の降着円盤が影の上下に湾曲して見えます。',
        '相対論的ドップラー効果で近づく側は青白く、遠ざかる側は赤暗く輝きます。',
        '事象の地平線に近づくほど重力による時間の遅れが強まります。',
      ],
      helical: [
        '惑星は実際の離心率を持つケプラー楕円を描き、月は地球の周囲を二重らせんで追従します。',
        '太陽系は銀河中心を公転しながら銀河円盤の上下をサイン波状に波打って進みます。',
        '天の川銀河自体もラニアケア超銀河団の流れに乗り秒速600kmで移動しています。',
      ],
      galaxy: [
        '約40億年後、天の川銀河とアンドロメダ銀河が初回接近を起こします。',
        '13,000個のGPU星が壮大な潮汐の尾を描き出します。',
        '約68億年後には巨大楕円銀河「ミルコメダ」へ合体します。',
      ],
    },
  },
  zh: {
    modes: { blackhole: '黑洞光线追踪', helical: '宇宙三重嵌套运动', galaxy: '星系碰撞' },
    scales: {
      solar: '① 椭圆螺旋 + 月球双螺旋',
      galactic: '② 银盘上下波动公转',
      supercluster: '③ 银河·拉尼亚凯亚600km/s',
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
    helicalToggle: '60°椭圆螺旋',
    flatToggle: '平面公转',
    bobbingToggle: '银盘上下波动',
    solarMassLabel: '太阳质量',
    flightSpeedLabel: '航行速度',
    mergerTimeLabel: '宇宙时间 (十亿年)',
    mergerPhases: ['接近中', '首次掠过', '潮汐尾', '银河仙女合并'],
    mergerJumps: ['现在', '3.8 Gyr', '4.7 Gyr', '6.8 Gyr'],
    hudDistance: '观测距离',
    hudDilation: '此处1小时 =',
    hudOrbital: '轨道速度',
    hudHorizon: '事件视界',
    hudSunSpeed: '太阳系银心速度',
    hudScaleInfo: {
      solar: { title: '开普勒椭圆·黄道倾角', value: '60.2° + 月球双螺旋' },
      galactic: { title: '银心公转·上下起伏', value: '220 km/s · ±200光年' },
      supercluster: { title: '银河系整体奔流', value: '600 km/s → 巨引源' },
    },
    hudGalaxyLabel: '13,000颗GPU恒星实时并合',
    webglFallback: '当前浏览器不支持 WebGL 2。',
    notes: {
      blackhole: [
        '引力透镜使黑洞后方的吸积盘光线从阴影上下方同时折回。',
        '相对论多普勒聚束使逼近侧炽亮偏蓝，远离侧偏暗偏红。',
        '越靠近事件视界，引力时间膨胀越显著。',
      ],
      helical: [
        '行星沿真实偏心率开普勒椭圆以60.2°倾角螺旋前进，月球围绕地球划出次级双螺旋。',
        '太阳系绕银心公转的同时在银河盘面上下做周期性正弦波起伏。',
        '整个银河系也以每秒600公里沿拉尼亚凯亚超星系团纤维奔向巨引源。',
      ],
      galaxy: [
        '约40亿年后银河系与仙女座星系迎来首次近距离交错。',
        '13,000颗GPU恒星粒子拉出璀璨的潮汐尾。',
        '约68亿年后双核融合形成巨型椭圆星系 Milkomeda。',
      ],
    },
  },
  fr: {
    modes: { blackhole: 'Trou Noir 3D', helical: 'Mouvement Cosmique 3D', galaxy: 'Collision Galactique' },
    scales: {
      solar: '① Hélices Elliptiques + Lune',
      galactic: '② Onde Verticale Voie Lactée',
      supercluster: '③ Laniakea 600 km/s',
    },
    throwStar: 'Lancer Étoile',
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
    helicalToggle: 'Hélice Elliptique 60°',
    flatToggle: 'Écliptique Plat',
    bobbingToggle: 'Onde Galactique',
    solarMassLabel: 'Masse Solaire',
    flightSpeedLabel: 'Vitesse Cosmique',
    mergerTimeLabel: 'Temps Cosmique (Ga)',
    mergerPhases: ['Approche', 'Premier Passage', 'Queues de Marée', 'Milkomeda'],
    mergerJumps: ['Maintenant', '3.8 Ga', '4.7 Ga', '6.8 Ga'],
    hudDistance: 'Distance Caméra',
    hudDilation: '1 h ici =',
    hudOrbital: 'Vitesse Orbitale',
    hudHorizon: 'Horizon',
    hudSunSpeed: 'Vitesse Solaire',
    hudScaleInfo: {
      solar: { title: 'Ellipses de Kepler · Inclinaison', value: '60.2° + Sous-Hélice Lunaire' },
      galactic: { title: 'Orbite Galactique · Onde', value: '220 km/s · ±200 al' },
      supercluster: { title: 'Flux Laniakea (Voie Lactée)', value: '600 km/s → Grand Attracteur' },
    },
    hudGalaxyLabel: '13 000 étoiles GPU · Voie Lactée × Andromède',
    webglFallback: 'WebGL 2 indisponible.',
    notes: {
      blackhole: [
        'Le disque arrière se courbe au-dessus et en dessous de l’ombre du trou noir.',
        'L’effet Doppler relativiste illumine le bord approchant en bleu-blanc.',
        'Près de l’horizon des événements, la dilatation du temps s’intensifie.',
      ],
      helical: [
        'Les planètes tracent des ellipses de Kepler inclinées à 60,2° tandis que la Lune spirale autour de la Terre.',
        'Le Système solaire oscille verticalement de haut en bas à travers le disque galactique.',
        'La Voie Lactée elle-même file à 600 km/s dans Laniakea vers le Grand Attracteur.',
      ],
      galaxy: [
        'Dans ~4 Ga, la Voie Lactée et Andromède effectueront leur premier passage rapproché.',
        '13 000 étoiles GPU dessinent d’immenses queues de marée lumineuses.',
        'Vers 6,8 Ga naît la galaxie elliptique géante Milkomeda.',
      ],
    },
  },
  es: {
    modes: { blackhole: 'Agujero Negro 3D', helical: 'Movimiento Cósmico 3D', galaxy: 'Colisión Galáctica' },
    scales: {
      solar: '① Hélices Elípticas + Luna',
      galactic: '② Onda Vertical Vía Láctea',
      supercluster: '③ Laniakea 600 km/s',
    },
    throwStar: 'Lanzar Estrella',
    autoOrbit: 'Órbita Auto',
    cinemaMode: '9:16 Shorts',
    exitCinema: 'Standard',
    resetView: 'Reiniciar',
    soundOn: 'Audio Activo',
    soundOff: 'Silencio',
    dragHint: 'Arrastra para rotar 360° · Rueda para zoom',
    massLabel: 'Masa (M)',
    spinLabel: 'Giro del Disco',
    dopplerLabel: 'Efecto Doppler',
    presets: { gargantua: 'Gargantua', polar: 'Lente Polar', dive: 'Inmersión Horizon' },
    helicalToggle: 'Hélice Elíptica 60°',
    flatToggle: 'Eclíptica Plana',
    bobbingToggle: 'Onda Galáctica',
    solarMassLabel: 'Masa Solar',
    flightSpeedLabel: 'Velocidad Cósmica',
    mergerTimeLabel: 'Tiempo Cósmico (Ga)',
    mergerPhases: ['Acercamiento', 'Primer Paso', 'Colas de Marea', 'Milkomeda'],
    mergerJumps: ['Ahora', '3.8 Ga', '4.7 Ga', '6.8 Ga'],
    hudDistance: 'Distancia Cámara',
    hudDilation: '1 h aquí =',
    hudOrbital: 'Velocidad Orbital',
    hudHorizon: 'Horizonte',
    hudSunSpeed: 'Velocidad Solar',
    hudScaleInfo: {
      solar: { title: 'Elipses de Kepler · Inclinación', value: '60.2° + Sub-Hélice Lunar' },
      galactic: { title: 'Órbita Galáctica · Onda', value: '220 km/s · ±200 al' },
      supercluster: { title: 'Flujo Laniakea (Vía Láctea)', value: '600 km/s → Gran Atractor' },
    },
    hudGalaxyLabel: '13.000 estrellas GPU · Vía Láctea × Andrómeda',
    webglFallback: 'WebGL 2 no disponible.',
    notes: {
      blackhole: [
        'La luz detrás del agujero negro se curva por encima y debajo de su sombra.',
        'El efecto Doppler relativista ilumina el lado que se acerca.',
        'Cerca del horizonte de sucesos el tiempo se ralentiza drásticamente.',
      ],
      helical: [
        'Los planetas trazan elipses reales de Kepler inclinadas 60,2° mientras la Luna forma una doble hélice.',
        'El Sistema Solar sube y baja como una onda sinusoidal a través del disco galáctico.',
        'Toda la Vía Láctea viaja a 600 km/s por Laniakea hacia el Gran Atractor.',
      ],
      galaxy: [
        'En ~4 Ga la Vía Láctea y Andrómeda tendrán su primer encuentro cercano.',
        '13.000 estrellas GPU dibujan luminosas colas de marea.',
        'Hacia 6,8 Ga nacen los núcleos fusionados de Milkomeda.',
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

export default function EventHorizonLab({ locale }: EventHorizonLabProps) {
  const c = COPY[locale] ?? COPY.en;
  const reducedMotion = useReducedMotionPref();

  const [mode, setMode] = useState<CosmicMode>('blackhole');
  const [scale, setScale] = useState<CosmicScale>('solar');
  const [cinemaMode, setCinemaMode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [qualityPref, setQualityPref] = useState<QualityPreference>('auto');
  const [resolvedQuality, setResolvedQuality] = useState<ResolvedQualityTier>('high');
  const [webglFailed, setWebglFailed] = useState(false);

  // Mode 1: Black Hole controls
  const [massScale, setMassScale] = useState(1.15);
  const [spinSpeed, setSpinSpeed] = useState(1.1);
  const [doppler, setDoppler] = useState(1.0);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [camRs, setCamRs] = useState(10.6);

  // Mode 2: Nested Cosmic Motion controls
  const [helicalMode, setHelicalMode] = useState(true);
  const [bobbingMode, setBobbingMode] = useState(true);
  const [solarMass, setSolarMass] = useState(1.0);
  const [flightSpeed, setFlightSpeed] = useState(1.0);
  const [playing, setPlaying] = useState(true);

  // Mode 3: Galaxy Merger controls
  const [mergerGyr, setMergerGyr] = useState(4.45);

  const bhCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bhRendererRef = useRef<BlackHoleWebGlRenderer | null>(null);
  const cosmosCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cosmosRendererRef = useRef<CosmosWebGlRenderer | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const dragRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);

  // Support shareable deep links: ?mode=helical&scale=galactic&cinema=1
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const qMode = sp.get('mode');
    const qScale = sp.get('scale');
    if (qMode === 'blackhole' || qMode === 'helical' || qMode === 'galaxy') setMode(qMode);
    if (qScale === 'solar' || qScale === 'galactic' || qScale === 'supercluster') setScale(qScale);
    if (sp.get('cinema') === '1') setCinemaMode(true);
  }, []);

  // Resolve adaptive quality tier from device & mobile hints
  useEffect(() => {
    const next = resolveQualityTier(qualityPref, detectDeviceHints(null));
    setResolvedQuality(next);
  }, [qualityPref]);

  // Mount WebGL 2 Relativistic Black Hole Raymarcher when Mode 1 is active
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

  useEffect(() => {
    bhRendererRef.current?.setParams({
      massScale,
      spinSpeed,
      doppler,
      autoOrbit,
      reducedMotion,
    });
  }, [massScale, spinSpeed, doppler, autoOrbit, reducedMotion]);

  // Mount 100% WebGL 2 AAA Cosmic VFX Renderer for Mode 2 (3-Scale Nested Motion) & Mode 3 (13,000-Star Galaxy Merger)!
  useEffect(() => {
    if (mode === 'blackhole') return;
    const canvas = cosmosCanvasRef.current;
    if (!canvas) return;
    let lastUiTick = 0;
    const renderer = CosmosWebGlRenderer.create(
      canvas,
      {
        mode,
        scale,
        helical: helicalMode,
        bobbing: bobbingMode,
        solarMass,
        flightSpeed,
        mergerGyr,
        autoOrbit,
        playing,
        reducedMotion,
        quality: resolvedQuality,
      },
      (gyr) => {
        const now = performance.now();
        if (now - lastUiTick > 140) {
          lastUiTick = now;
          setMergerGyr(gyr);
        }
      },
    );
    if (!renderer) {
      setWebglFailed(true);
      return;
    }
    setWebglFailed(false);
    cosmosRendererRef.current = renderer;
    const ro = new ResizeObserver(() => renderer.resize());
    ro.observe(canvas);
    return () => {
      ro.disconnect();
      renderer.dispose();
      cosmosRendererRef.current = null;
    };
  }, [mode === 'blackhole']);

  // Push live parameters into WebGL 2 Cosmos VFX Renderer
  useEffect(() => {
    if (mode === 'blackhole') return;
    cosmosRendererRef.current?.setParams({
      mode,
      scale,
      helical: helicalMode,
      bobbing: bobbingMode,
      solarMass,
      flightSpeed,
      mergerGyr,
      autoOrbit,
      playing,
      reducedMotion,
      quality: resolvedQuality,
    });
    cosmosRendererRef.current?.resize();
  }, [mode, scale, helicalMode, bobbingMode, solarMass, flightSpeed, mergerGyr, autoOrbit, playing, reducedMotion, resolvedQuality]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      bhRendererRef.current?.resize();
      cosmosRendererRef.current?.resize();
    });
    return () => window.cancelAnimationFrame(id);
  }, [cinemaMode]);

  const handleModeChange = (next: CosmicMode) => {
    setMode(next);
    if (soundEnabled) playCosmicChime(audioCtxRef, 'mode');
  };

  const handleThrowStar = () => {
    bhRendererRef.current?.throwStar();
    if (soundEnabled) playCosmicChime(audioCtxRef, 'star');
  };

  const handleResetView = () => {
    if (mode === 'blackhole') bhRendererRef.current?.resetCamera();
    else cosmosRendererRef.current?.resetCamera();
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
      cosmosRendererRef.current?.orbit(-dx * 0.0065, dy * 0.0055);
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
    if (mode === 'blackhole') bhRendererRef.current?.zoom(e.deltaY * 0.01);
    else cosmosRendererRef.current?.zoom(e.deltaY * 0.02);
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
            onClick={cycleQuality}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <Cpu className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <span>{qualityLabel()}</span>
          </button>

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

      {/* Main Interactive WebGL 2 Cosmic Viewport */}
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
        ) : mode === 'blackhole' ? (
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
        ) : (
          <canvas
            key="cosmos-webgl"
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
              <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
                <div className="text-xs text-muted-foreground">{c.hudDilation}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">{dilationLabel}</div>
              </div>
              <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
                <div className="text-xs text-muted-foreground">{c.hudDistance}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">{camRs.toFixed(2)} r_s</div>
              </div>
              {!cinemaMode && (
                <>
                  <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md sm:block">
                    <div className="text-xs text-muted-foreground">{c.hudOrbital}</div>
                    <div className="text-sm font-bold tabular-nums text-foreground">{orbitalPctC}% c</div>
                  </div>
                  <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md md:block">
                    <div className="text-xs text-muted-foreground">{c.hudHorizon}</div>
                    <div className="text-sm font-bold tabular-nums text-foreground">{rsKmMillions}M km</div>
                  </div>
                </>
              )}
            </>
          )}

          {mode === 'helical' && (
            <>
              <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
                <div className="text-xs text-muted-foreground">{c.hudScaleInfo[scale].title}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">{c.hudScaleInfo[scale].value}</div>
              </div>
              {!cinemaMode && scale === 'solar' && (
                <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md sm:block">
                  <div className="text-xs text-muted-foreground">{c.hudSunSpeed}</div>
                  <div className="text-sm font-bold tabular-nums text-foreground">
                    {helicalMode ? `${Math.round(220 * flightSpeed)} km/s` : '0 km/s (Static)'}
                  </div>
                </div>
              )}
            </>
          )}

          {mode === 'galaxy' && (
            <>
              <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
                <div className="text-xs text-muted-foreground">{c.mergerPhases[mergerPhaseIdx]}</div>
                <div className="text-sm font-bold tabular-nums text-foreground">T + {mergerGyr.toFixed(1)} Gyr</div>
              </div>
              {!cinemaMode && (
                <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md sm:block">
                  <div className="text-xs text-muted-foreground">{c.modes.galaxy}</div>
                  <div className="text-sm font-semibold text-foreground">{c.hudGalaxyLabel}</div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom-Right Subtle Interaction Hint */}
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-background/80 px-3 py-1 text-xs font-medium text-foreground backdrop-blur-md">
          {c.dragHint}
        </div>
      </div>

      {/* Control Deck (Flat Single Surface — OIYO 결) */}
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
            {/* 3-Scale Nested Cosmic Motion Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              {(['solar', 'galactic', 'supercluster'] as const).map((sc) => {
                const active = scale === sc;
                return (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setScale(sc)}
                    className={
                      active
                        ? 'inline-flex h-11 items-center rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground shadow-sm'
                        : 'inline-flex h-11 items-center rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent'
                    }
                  >
                    {c.scales[sc]}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="ml-auto inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-accent"
              >
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {playing ? 'Pause' : 'Play'}
              </button>
            </div>

            {scale === 'solar' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHelicalMode(true)}
                  className={
                    helicalMode
                      ? 'inline-flex h-9 items-center rounded-lg bg-secondary px-3 text-xs font-semibold text-secondary-foreground'
                      : 'inline-flex h-9 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent'
                  }
                >
                  {c.helicalToggle}
                </button>
                <button
                  type="button"
                  onClick={() => setHelicalMode(false)}
                  className={
                    !helicalMode
                      ? 'inline-flex h-9 items-center rounded-lg bg-secondary px-3 text-xs font-semibold text-secondary-foreground'
                      : 'inline-flex h-9 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent'
                  }
                >
                  {c.flatToggle}
                </button>
                <button
                  type="button"
                  onClick={() => setBobbingMode((b) => !b)}
                  className={
                    bobbingMode
                      ? 'inline-flex h-9 items-center rounded-lg bg-secondary px-3 text-xs font-semibold text-secondary-foreground'
                      : 'inline-flex h-9 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent'
                  }
                >
                  {c.bobbingToggle}
                </button>
              </div>
            )}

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
                  disabled={scale !== 'solar'}
                  onChange={(e) => setSolarMass(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-primary disabled:opacity-40"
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
                onClick={() => setPlaying((p) => !p)}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"
              >
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {playing ? 'Pause' : 'Play'}
              </button>

              {([0.1, 3.8, 4.7, 6.8] as const).map((gyrVal, idx) => (
                <button
                  key={gyrVal}
                  type="button"
                  onClick={() => {
                    setPlaying(false);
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
                  setPlaying(false);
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
