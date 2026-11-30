import { useCallback, useEffect, useRef, useState } from "react";
import {
  Axe,
  Candy,
  Flame,
  Maximize2,
  Minimize2,
  Moon,
  MoveUpRight,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Timer,
  Volume2,
  VolumeX,
  Waves,
  X,
} from "lucide-react";
import type { Locale } from "../../lib/i18n";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import {
  BREAK_CHOICES,
  EMBER_TIDE_BEST_KEY,
  EMBER_TIDE_PREFS_KEY,
  FOCUS_CHOICES,
  POWDERS,
  POWDER_ORDER,
  addLog,
  burnFire,
  createFire,
  createMallow,
  createPomodoro,
  flameIntensity,
  formatClock,
  mallowStars,
  parsePrefs,
  powderMix,
  resetPomodoro,
  setPomodoroLengths,
  simulateStone,
  stoneAt,
  swash,
  throwFromSwipe,
  tickPomodoro,
  toastLevel,
  toastMallow,
  toastShade,
  type EmberTidePrefs,
  type PomodoroState,
  type PowderId,
  type SoundLayer,
  type StoneFlight,
  type Throw,
  type ToastLevel,
} from "../../lib/games/ember-tide";
import type { EmberTideAudio } from "../../lib/games/ember-tide-audio";
import type { EmberTideRenderer, FirePhoto, SkyPhoto } from "./EmberTideScene";

type Scene = "fire" | "sea";
type Sky = "sunset" | "night";

const FIRE_PHOTO: FirePhoto = { src: "/games/ember-tide/fire.webp", pit: [0.52, 0.315], width: 0.17 };

const SKIES: Record<Sky, SkyPhoto> = {
  sunset: {
    src: "/games/ember-tide/sky-sunset.webp",
    horizon: 10 / 620,
    span: [1.45, 1.45 * (610 / 1024)],
    light: [0, 0.034],
    lightColor: [1.0, 0.55, 0.28],
    ambient: [0.36, 0.25, 0.27],
    sand: [0.74, 0.58, 0.45],
    night: false,
  },
  night: {
    src: "/games/ember-tide/sky-night.webp",
    horizon: 10 / 822,
    span: [1.45, 1.45 * (812 / 1024)],
    light: [0.14, 0.19],
    lightColor: [0.62, 0.7, 0.86],
    ambient: [0.05, 0.075, 0.12],
    sand: [0.5, 0.48, 0.46],
    night: true,
  },
};

interface Copy {
  title: string;
  fire: string;
  sea: string;
  sunset: string;
  night: string;
  log: string;
  mallow: string;
  mallowHold: string;
  powder: string;
  stone: string;
  swipeHint: string;
  fireHint: string;
  soundOn: string;
  tapForSound: string;
  timer: string;
  focus: string;
  rest: string;
  start: string;
  pause: string;
  reset: string;
  minutes: string;
  rounds: (n: number) => string;
  mixer: string;
  layers: Record<SoundLayer, string>;
  mainFire: string;
  mainSea: string;
  close: string;
  skips: (n: number) => string;
  best: (n: number) => string;
  plop: string;
  logs: (n: number) => string;
  toast: Record<ToastLevel, string>;
  burning: string;
  powders: Record<PowderId, string>;
  loading: string;
  noGl: string;
  focusDone: string;
  breakDone: string;
  mute: string;
  unmute: string;
}

const COPY: Record<Locale, Copy> = {
  ko: {
    title: "모닥불과 밤바다",
    fire: "모닥불",
    sea: "바다",
    sunset: "노을",
    night: "달밤",
    log: "장작 넣기",
    mallow: "마시멜로",
    mallowHold: "꾹 누르고 있으면 구워져요",
    powder: "불꽃 가루",
    stone: "돌 던지기",
    swipeHint: "화면을 위로 휙 밀어 물수제비를 떠 보세요",
    fireHint: "불을 톡 건드리면 불티가 튀어요",
    soundOn: "소리 켜고 시작",
    tapForSound: "탭하면 소리가 나와요",
    timer: "뽀모도로",
    focus: "집중",
    rest: "휴식",
    start: "시작",
    pause: "멈춤",
    reset: "처음부터",
    minutes: "분",
    rounds: (n) => `오늘 집중 ${n}회`,
    mixer: "소리 섞기",
    layers: { main: "장면 소리", crickets: "풀벌레", rain: "빗소리", wind: "바람" },
    mainFire: "타닥타닥 모닥불",
    mainSea: "철썩이는 파도",
    close: "닫기",
    skips: (n) => `${n}번 통통!`,
    best: (n) => `최고 ${n}번`,
    plop: "퐁당… 다시 던져 봐요",
    logs: (n) => `장작 ${n}개`,
    toast: { raw: "아직 하얘요, 조금 더!", warm: "살짝 따뜻해요", golden: "완벽한 황금빛! ★★★", brown: "진한 갈색, 고소해요", charred: "까맣게 탔어요…" },
    burning: "불붙었어요! 후~ 불어서 냠",
    powders: { copper: "청록 (구리)", lithium: "진홍 (리튬)", potassium: "보라 (칼륨)", boron: "연두 (붕소)", sodium: "노랑 (나트륨)" },
    loading: "불 피우는 중…",
    noGl: "이 브라우저에서는 3D 그래픽(WebGL)을 쓸 수 없어요.",
    focusDone: "집중 끝! 잠깐 쉬어요",
    breakDone: "휴식 끝, 다시 집중해요",
    mute: "소리 끄기",
    unmute: "소리 켜기",
  },
  en: {
    title: "Ember & Tide",
    fire: "Campfire",
    sea: "Shore",
    sunset: "Sunset",
    night: "Moonlight",
    log: "Add a log",
    mallow: "Marshmallow",
    mallowHold: "Hold to toast it",
    powder: "Flame powder",
    stone: "Skip a stone",
    swipeHint: "Flick up on the screen to skip a stone",
    fireHint: "Poke the fire to send up sparks",
    soundOn: "Start with sound",
    tapForSound: "Tap for sound",
    timer: "Pomodoro",
    focus: "Focus",
    rest: "Break",
    start: "Start",
    pause: "Pause",
    reset: "Reset",
    minutes: "min",
    rounds: (n) => `${n} focus round${n === 1 ? "" : "s"} today`,
    mixer: "Sound mix",
    layers: { main: "Scene sound", crickets: "Crickets", rain: "Rain", wind: "Wind" },
    mainFire: "Crackling fire",
    mainSea: "Rolling waves",
    close: "Close",
    skips: (n) => `${n} skip${n === 1 ? "" : "s"}!`,
    best: (n) => `Best ${n}`,
    plop: "Plop… try again",
    logs: (n) => `${n} log${n === 1 ? "" : "s"}`,
    toast: { raw: "Still white, a bit more!", warm: "Just warm", golden: "Perfect golden brown! ★★★", brown: "Deep brown and nutty", charred: "Burnt to a crisp…" },
    burning: "It caught fire! Blow it out and eat",
    powders: { copper: "Teal (copper)", lithium: "Crimson (lithium)", potassium: "Violet (potassium)", boron: "Lime (boron)", sodium: "Yellow (sodium)" },
    loading: "Lighting the fire…",
    noGl: "3D graphics (WebGL) are not available in this browser.",
    focusDone: "Focus done, take a break",
    breakDone: "Break over, back to focus",
    mute: "Mute",
    unmute: "Unmute",
  },
  ja: {
    title: "焚き火と夜の海",
    fire: "焚き火",
    sea: "海辺",
    sunset: "夕焼け",
    night: "月夜",
    log: "薪をくべる",
    mallow: "マシュマロ",
    mallowHold: "長押しで焼けます",
    powder: "炎色パウダー",
    stone: "石を投げる",
    swipeHint: "画面を上にさっとはじいて水切りしよう",
    fireHint: "火をつつくと火の粉が舞います",
    soundOn: "音ありで始める",
    tapForSound: "タップで音が出ます",
    timer: "ポモドーロ",
    focus: "集中",
    rest: "休憩",
    start: "開始",
    pause: "一時停止",
    reset: "リセット",
    minutes: "分",
    rounds: (n) => `今日の集中 ${n}回`,
    mixer: "サウンドミックス",
    layers: { main: "シーンの音", crickets: "虫の声", rain: "雨音", wind: "風" },
    mainFire: "パチパチ焚き火",
    mainSea: "寄せては返す波",
    close: "閉じる",
    skips: (n) => `${n}回ピョン！`,
    best: (n) => `最高 ${n}回`,
    plop: "ポチャン…もう一度",
    logs: (n) => `薪 ${n}本`,
    toast: { raw: "まだ白いよ、もう少し！", warm: "ほんのり温か", golden: "完璧なきつね色！★★★", brown: "こんがり香ばしい", charred: "真っ黒こげ…" },
    burning: "燃えちゃった！ふーっと消して、ぱくっ",
    powders: { copper: "青緑（銅）", lithium: "深紅（リチウム）", potassium: "紫（カリウム）", boron: "黄緑（ホウ素）", sodium: "黄（ナトリウム）" },
    loading: "火をおこしています…",
    noGl: "このブラウザでは3Dグラフィックス（WebGL）を使えません。",
    focusDone: "集中終了！ひと休み",
    breakDone: "休憩終了、また集中",
    mute: "消音",
    unmute: "音声オン",
  },
  zh: {
    title: "篝火与夜海",
    fire: "篝火",
    sea: "海边",
    sunset: "晚霞",
    night: "月夜",
    log: "添柴",
    mallow: "棉花糖",
    mallowHold: "按住就能烤",
    powder: "焰色粉",
    stone: "打水漂",
    swipeHint: "在屏幕上快速向上一划来打水漂",
    fireHint: "轻点火堆会溅起火星",
    soundOn: "开启声音",
    tapForSound: "点一下开启声音",
    timer: "番茄钟",
    focus: "专注",
    rest: "休息",
    start: "开始",
    pause: "暂停",
    reset: "重来",
    minutes: "分钟",
    rounds: (n) => `今天专注 ${n} 次`,
    mixer: "混音",
    layers: { main: "场景声音", crickets: "虫鸣", rain: "雨声", wind: "风声" },
    mainFire: "噼啪篝火",
    mainSea: "拍岸海浪",
    close: "关闭",
    skips: (n) => `跳了 ${n} 下！`,
    best: (n) => `最佳 ${n} 下`,
    plop: "扑通…再试一次",
    logs: (n) => `木柴 ${n} 根`,
    toast: { raw: "还是白的，再烤一会！", warm: "微微温热", golden: "完美金黄！★★★", brown: "焦褐喷香", charred: "烤焦了…" },
    burning: "着火了！吹灭再吃",
    powders: { copper: "青绿（铜）", lithium: "深红（锂）", potassium: "紫色（钾）", boron: "黄绿（硼）", sodium: "黄色（钠）" },
    loading: "正在生火…",
    noGl: "此浏览器无法使用 3D 图形（WebGL）。",
    focusDone: "专注结束，休息一下",
    breakDone: "休息结束，继续专注",
    mute: "静音",
    unmute: "开启声音",
  },
  fr: {
    title: "Braise & Marée",
    fire: "Feu de camp",
    sea: "Rivage",
    sunset: "Couchant",
    night: "Clair de lune",
    log: "Ajouter une bûche",
    mallow: "Guimauve",
    mallowHold: "Maintenez pour la griller",
    powder: "Poudre colorée",
    stone: "Lancer un galet",
    swipeHint: "Balayez vers le haut pour faire des ricochets",
    fireHint: "Touchez le feu pour faire voler des étincelles",
    soundOn: "Commencer avec le son",
    tapForSound: "Touchez pour le son",
    timer: "Pomodoro",
    focus: "Concentration",
    rest: "Pause",
    start: "Démarrer",
    pause: "Pause",
    reset: "Réinitialiser",
    minutes: "min",
    rounds: (n) => `${n} session${n > 1 ? "s" : ""} aujourd'hui`,
    mixer: "Mixage",
    layers: { main: "Son de la scène", crickets: "Grillons", rain: "Pluie", wind: "Vent" },
    mainFire: "Feu qui crépite",
    mainSea: "Vagues",
    close: "Fermer",
    skips: (n) => `${n} ricochet${n > 1 ? "s" : ""} !`,
    best: (n) => `Record ${n}`,
    plop: "Plouf… encore une fois",
    logs: (n) => `${n} bûche${n > 1 ? "s" : ""}`,
    toast: { raw: "Encore blanche, un peu plus !", warm: "Juste tiède", golden: "Dorée à la perfection ! ★★★", brown: "Bien brune et gourmande", charred: "Carbonisée…" },
    burning: "Elle a pris feu ! Soufflez et croquez",
    powders: { copper: "Turquoise (cuivre)", lithium: "Carmin (lithium)", potassium: "Violet (potassium)", boron: "Vert (bore)", sodium: "Jaune (sodium)" },
    loading: "Allumage du feu…",
    noGl: "Les graphismes 3D (WebGL) ne sont pas disponibles dans ce navigateur.",
    focusDone: "Fin de la concentration, faites une pause",
    breakDone: "Pause terminée, on s'y remet",
    mute: "Couper le son",
    unmute: "Activer le son",
  },
  es: {
    title: "Brasa y Marea",
    fire: "Fogata",
    sea: "Orilla",
    sunset: "Atardecer",
    night: "Luna",
    log: "Echar un leño",
    mallow: "Malvavisco",
    mallowHold: "Mantén pulsado para tostarlo",
    powder: "Polvo de colores",
    stone: "Lanzar una piedra",
    swipeHint: "Desliza hacia arriba para hacer patitos en el agua",
    fireHint: "Toca el fuego para soltar chispas",
    soundOn: "Empezar con sonido",
    tapForSound: "Toca para oír",
    timer: "Pomodoro",
    focus: "Enfoque",
    rest: "Descanso",
    start: "Iniciar",
    pause: "Pausa",
    reset: "Reiniciar",
    minutes: "min",
    rounds: (n) => `${n} ronda${n === 1 ? "" : "s"} hoy`,
    mixer: "Mezcla de sonido",
    layers: { main: "Sonido de la escena", crickets: "Grillos", rain: "Lluvia", wind: "Viento" },
    mainFire: "Fuego crepitante",
    mainSea: "Olas",
    close: "Cerrar",
    skips: (n) => `¡${n} rebote${n === 1 ? "" : "s"}!`,
    best: (n) => `Récord ${n}`,
    plop: "Plaf… inténtalo otra vez",
    logs: (n) => `${n} leño${n === 1 ? "" : "s"}`,
    toast: { raw: "Aún blanco, ¡un poco más!", warm: "Apenas tibio", golden: "¡Dorado perfecto! ★★★", brown: "Bien tostado", charred: "Quemado…" },
    burning: "¡Se prendió! Sóplalo y a comer",
    powders: { copper: "Turquesa (cobre)", lithium: "Carmesí (litio)", potassium: "Violeta (potasio)", boron: "Lima (boro)", sodium: "Amarillo (sodio)" },
    loading: "Encendiendo el fuego…",
    noGl: "Los gráficos 3D (WebGL) no están disponibles en este navegador.",
    focusDone: "Fin del enfoque, toma un descanso",
    breakDone: "Fin del descanso, a enfocarse",
    mute: "Silenciar",
    unmute: "Activar sonido",
  },
};

const LOG_DROP = 0.75;
const GLASS = "rounded-full border border-night-foreground/15 bg-night/55 text-night-foreground backdrop-blur-md";
const CHIP = `${GLASS} inline-flex min-h-11 items-center gap-1.5 px-3 text-sm font-medium whitespace-nowrap transition active:scale-95 disabled:opacity-50`;
const ICON_CHIP = `${GLASS} inline-flex size-11 items-center justify-center transition active:scale-95`;

function readBest(): number {
  try {
    const v = Number(localStorage.getItem(EMBER_TIDE_BEST_KEY));
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  } catch {
    return 0;
  }
}

function readPrefs(): EmberTidePrefs {
  try {
    return parsePrefs(localStorage.getItem(EMBER_TIDE_PREFS_KEY));
  } catch {
    return parsePrefs(null);
  }
}

interface Ripple {
  x: number;
  z: number;
  t: number;
  strength: number;
}

export default function EmberTide({ locale = "ko" }: { locale?: Locale }) {
  const c = COPY[locale] ?? COPY.en;
  const { isImmersive, containerRef, togglePortal, labels: portal } = useArcadePortal({ locale });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<EmberTideRenderer | null>(null);
  const audioRef = useRef<EmberTideAudio | null>(null);
  const t0 = useRef(typeof performance !== "undefined" ? performance.now() : 0);

  const [prefs, setPrefs] = useState<EmberTidePrefs>(() => parsePrefs(null));
  const [ready, setReady] = useState(false);
  const [glError, setGlError] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [panel, setPanel] = useState<"none" | "timer" | "mixer">("none");
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [logs, setLogs] = useState(0);
  const [holding, setHolding] = useState(false);
  const [mallowLevel, setMallowLevel] = useState<ToastLevel | null>(null);
  const [powderId, setPowderId] = useState<PowderId | null>(null);
  const [best, setBest] = useState(0);
  const [pomo, setPomo] = useState<PomodoroState>(() => createPomodoro());
  const [hint, setHint] = useState(true);

  // Mutable scene state read by the frame loop.
  const live = useRef({
    fire: createFire(),
    mallow: createMallow(),
    mallowIn: 0,
    holding: false,
    powder: null as PowderId | null,
    powderAt: -100,
    flare: 0,
    logAt: -100,
    logLanded: true,
    flight: null as StoneFlight | null,
    flightAt: 0,
    bouncesDone: 0,
    ripples: [] as Ripple[],
    scene: "fire" as Scene,
    lastWall: 0,
  });

  const now = useCallback(() => performance.now() / 1000 - t0.current, []);

  const flash = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const id = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(id);
  }, [toastMsg]);

  // Load saved preferences once on the client.
  useEffect(() => {
    const p = readPrefs();
    setPrefs(p);
    setPomo(createPomodoro(p.focusMin, p.breakMin));
    setBest(readBest());
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(EMBER_TIDE_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // storage may be unavailable
    }
    live.current.scene = prefs.scene;
    rendererRef.current?.setMode(prefs.scene);
    rendererRef.current?.setSky(SKIES[prefs.sky]);
    audioRef.current?.setScene(prefs.scene);
    for (const k of Object.keys(prefs.volumes) as SoundLayer[]) audioRef.current?.setVolume(k, prefs.volumes[k]);
  }, [prefs]);

  // Renderer + frame loop.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;
    let alive = true;
    let last = performance.now();
    let ro: ResizeObserver | null = null;
    void import("./EmberTideScene")
      .then(({ EmberTideRenderer }) => {
        if (!alive) return;
        let r: EmberTideRenderer;
        try {
          r = new EmberTideRenderer(canvas, FIRE_PHOTO);
        } catch {
          setGlError(true);
          return;
        }
        rendererRef.current = r;
        r.preload(SKIES.sunset.src);
        r.preload(SKIES.night.src);
        const p = readPrefs();
        r.setMode(p.scene);
        r.setSky(SKIES[p.sky]);
        r.resize();
        ro = new ResizeObserver(() => r.resize());
        ro.observe(canvas);
        live.current.lastWall = Date.now();
        setReady(true);
        const frame = (ms: number) => {
          if (!alive) return;
          const dtMs = ms - last;
          last = ms;
          const dt = Math.min(0.1, dtMs / 1000);
          const t = now();
          const L = live.current;
          // Fuel burns on the wall clock so a hidden tab still burns down.
          const wall = Date.now();
          L.fire = burnFire(L.fire, Math.min(600, (wall - L.lastWall) / 1000));
          L.lastWall = wall;
          L.flare = Math.max(0, L.flare - dt * 0.9);
          if (!L.logLanded && t - L.logAt >= LOG_DROP) {
            L.logLanded = true;
            L.fire = addLog(L.fire);
            L.flare = 1;
            setLogs(L.fire.logs);
            audioRef.current?.setFuel(L.fire.fuel);
          }
          const intensity = flameIntensity(L.fire.fuel);
          L.mallowIn = Math.max(0, Math.min(1, L.mallowIn + (L.holding ? 1.6 : -2.2) * dt));
          if (L.holding && L.mallowIn > 0.95) L.mallow = toastMallow(L.mallow, dt, intensity);
          if (!L.holding && L.mallowIn === 0 && L.mallow.toast > 0) L.mallow = createMallow();
          const powderElapsed = t - L.powderAt;
          const mix = L.powder ? powderMix(powderElapsed) : 0;
          const tint = L.powder ? POWDERS[L.powder].rgb : ([1, 1, 1] as const);
          const logK = Math.min(1, (t - L.logAt) / LOG_DROP);
          const logVis = L.logLanded ? Math.max(0, 1 - (t - L.logAt - LOG_DROP) / 0.6) : 1;

          let stone: [number, number, number, number] = [0, 0, 0, 0];
          if (L.flight) {
            const ft = t - L.flightAt;
            const f = L.flight;
            while (L.bouncesDone < f.bounces.length && f.bounces[L.bouncesDone].t <= ft) {
              const b = f.bounces[L.bouncesDone];
              L.ripples.push({ x: b.x, z: b.z, t: L.flightAt + b.t, strength: b.sink ? 1.3 : 0.8 });
              if (L.ripples.length > 12) L.ripples.shift();
              L.bouncesDone++;
            }
            const pos = stoneAt(f, ft);
            if (pos) {
              const scr = r.project(pos[0], pos[1], pos[2]);
              if (scr) stone = [scr[0], scr[1], Math.max(0.003, 0.045 * r.sizeAt(pos[2]) * 2), 1];
            } else {
              const skips = f.skips;
              L.flight = null;
              if (skips > 0) {
                const prev = readBest();
                if (skips > prev) {
                  try {
                    localStorage.setItem(EMBER_TIDE_BEST_KEY, String(skips));
                  } catch {
                    // ignore
                  }
                  setBest(skips);
                }
              }
            }
          }
          const sw = swash(t);
          r.render(
            t,
            dtMs,
            {
              intensity,
              tint: [tint[0], tint[1], tint[2]],
              tintMix: mix,
              flare: L.flare,
              mallow: [L.mallowIn, toastShade(L.mallow.toast), L.mallow.burning ? 1 : 0],
              log: [logK, L.logAt > 0 ? logVis : 0],
            },
            { reach: sw.reach, phase: sw.phase, ripples: L.ripples, stone },
          );
          raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
      })
      .catch(() => setGlError(true));
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, [now]);

  // Live marshmallow label while holding.
  useEffect(() => {
    if (!holding) return;
    const id = setInterval(() => setMallowLevel(toastLevel(live.current.mallow.toast)), 250);
    return () => clearInterval(id);
  }, [holding]);

  // Pomodoro clock (wall time, so throttled background tabs stay right).
  useEffect(() => {
    if (!pomo.running) return;
    let last = Date.now();
    const id = setInterval(() => {
      const n = Date.now();
      const dt = (n - last) / 1000;
      last = n;
      setPomo((p) => {
        const tick = tickPomodoro(p, dt);
        if (tick.switched) {
          audioRef.current?.bell(tick.switched === "break" ? 2 : 1);
          setToastMsg(tick.switched === "break" ? c.focusDone : c.breakDone);
        }
        return tick.state;
      });
    }, 250);
    return () => clearInterval(id);
  }, [pomo.running, c.focusDone, c.breakDone]);

  // Show the timer in the tab title while it runs.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const base = document.title.replace(/^⏱ \d\d:\d\d [^·]+· /, "");
    if (pomo.running) document.title = `⏱ ${formatClock(pomo.left)} ${pomo.mode === "focus" ? c.focus : c.rest} · ${base}`;
    else document.title = base;
  }, [pomo.running, pomo.left, pomo.mode, c.focus, c.rest]);

  useEffect(() => () => audioRef.current?.dispose(), []);

  const ensureSound = useCallback(async () => {
    if (audioRef.current) {
      audioRef.current.start(now());
      return audioRef.current;
    }
    const { EmberTideAudio } = await import("../../lib/games/ember-tide-audio");
    const a = new EmberTideAudio();
    audioRef.current = a;
    a.setScene(live.current.scene);
    a.setFuel(live.current.fire.fuel);
    for (const k of Object.keys(prefs.volumes) as SoundLayer[]) a.setVolume(k, prefs.volumes[k]);
    a.start(now());
    a.setMuted(muted);
    setSoundOn(true);
    return a;
  }, [now, prefs.volumes, muted]);

  const setScene = (scene: Scene) => {
    setPrefs((p) => ({ ...p, scene }));
    setHint(true);
    void ensureSound();
  };

  const onLog = () => {
    const L = live.current;
    if (!L.logLanded) return;
    L.logAt = now();
    L.logLanded = false;
    void ensureSound().then((a) => setTimeout(() => a.log(), LOG_DROP * 1000 - 40));
  };

  const onPowder = () => {
    const L = live.current;
    const idx = L.powder ? POWDER_ORDER.indexOf(L.powder) : -1;
    const next = POWDER_ORDER[(idx + 1) % POWDER_ORDER.length];
    L.powder = next;
    L.powderAt = now();
    L.flare = Math.max(L.flare, 0.5);
    setPowderId(next);
    flash(c.powders[next]);
    void ensureSound().then((a) => a.powder());
  };

  const startMallow = () => {
    live.current.holding = true;
    setHolding(true);
    setMallowLevel("raw");
    void ensureSound();
  };

  const endMallow = () => {
    const L = live.current;
    if (!L.holding) return;
    L.holding = false;
    setHolding(false);
    setMallowLevel(null);
    if (L.mallowIn > 0.9 && L.mallow.toast > 0.3) {
      flash(L.mallow.burning ? c.burning : c.toast[toastLevel(L.mallow.toast)]);
      if (mallowStars(L.mallow.toast) === 3) L.flare = Math.max(L.flare, 0.3);
    }
  };

  const throwStone = (th: Throw) => {
    const L = live.current;
    if (L.flight) return;
    const f = simulateStone(th);
    L.flight = f;
    L.flightAt = now();
    L.bouncesDone = 0;
    setHint(false);
    void ensureSound().then((a) => {
      for (const b of f.bounces) a.stone(b.sink ? "plop" : "skip", b.t, b.z);
    });
    setTimeout(() => flash(f.skips > 0 ? c.skips(f.skips) : c.plop), f.duration * 1000 + 150);
  };

  // Recent pointer samples: the throw uses the flick at release, not how long the finger was down.
  const swipe = useRef<{ id: number; pts: { x: number; y: number; t: number }[] } | null>(null);
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    swipe.current = { id: e.pointerId, pts: [{ x: e.clientX, y: e.clientY, t: performance.now() }] };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = swipe.current;
    if (!s || s.id !== e.pointerId) return;
    s.pts.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (s.pts.length > 24) s.pts.shift();
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || s.id !== e.pointerId) return;
    const h = e.currentTarget.clientHeight || 1;
    const end = { x: e.clientX, y: e.clientY, t: performance.now() };
    const first = s.pts[0];
    const from = s.pts.find((p) => end.t - p.t <= 140) ?? s.pts[s.pts.length - 1];
    const totalUp = (first.y - end.y) / h;
    const dx = (end.x - from.x) / h;
    const dy = (end.y - from.y) / h;
    const ms = Math.max(16, end.t - from.t);
    if (live.current.scene === "sea") {
      if (totalUp > 0.05) throwStone(throwFromSwipe(dx, Math.min(dy, -0.02), ms));
      else void ensureSound();
    } else {
      live.current.flare = Math.max(live.current.flare, 0.45);
      setHint(false);
      void ensureSound().then((a) => a.poke());
    }
  };

  const quickThrow = () => {
    const r = Math.random();
    throwStone(throwFromSwipe((r - 0.5) * 0.12, -0.25 - r * 0.2, 110 + r * 120));
  };

  const setVolume = (layer: SoundLayer, v: number) => {
    setPrefs((p) => ({ ...p, volumes: { ...p.volumes, [layer]: v } }));
    void ensureSound();
  };

  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    audioRef.current?.setMuted(m);
    if (!m) void ensureSound();
  };

  const setLengths = (focusMin: number, breakMin: number) => {
    setPrefs((p) => ({ ...p, focusMin, breakMin }));
    setPomo((p) => setPomodoroLengths(p, focusMin, breakMin));
  };

  const scene = prefs.scene;

  return (
    <div
      ref={containerRef}
      className={
        isImmersive
          ? "fixed inset-0 z-50 overflow-hidden bg-night"
          : "ember-stage relative overflow-hidden bg-night sm:rounded-2xl"
      }
      data-game="ember-tide"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block size-full touch-none select-none"
        aria-label={`${c.title} — ${scene === "fire" ? c.mainFire : c.mainSea}`}
        role="img"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (swipe.current = null)}
      />

      {!ready && !glError && (
        <div className="absolute inset-0 grid place-items-center text-night-foreground/80">
          <span className="animate-pulse text-sm">{c.loading}</span>
        </div>
      )}
      {glError && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center text-night-foreground">
          <p className="max-w-xs text-sm">{c.noGl}</p>
        </div>
      )}

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 sm:p-4">
        <div className={`pointer-events-auto flex p-1 ${GLASS}`} role="tablist" aria-label={c.title}>
          {(["fire", "sea"] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={scene === s}
              onClick={() => setScene(s)}
              aria-label={s === "fire" ? c.fire : c.sea}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-semibold whitespace-nowrap transition sm:px-3 ${scene === s ? "bg-night-foreground text-night" : "text-night-foreground/80"}`}
            >
              {s === "fire" ? <Flame className="size-4" aria-hidden /> : <Waves className="size-4" aria-hidden />}
              <span className="hidden sm:inline">{s === "fire" ? c.fire : c.sea}</span>
            </button>
          ))}
        </div>
        <div className="pointer-events-auto flex justify-end gap-1.5 sm:gap-2">
          <button
            type="button"
            className={CHIP}
            onClick={() => setPanel(panel === "timer" ? "none" : "timer")}
            aria-expanded={panel === "timer"}
            aria-label={c.timer}
          >
            <Timer className="size-4" aria-hidden />
            <span className="tabular-nums">{formatClock(pomo.left)}</span>
            {pomo.running && <span className="size-1.5 animate-pulse rounded-full bg-ember" aria-hidden />}
          </button>
          <button
            type="button"
            className={ICON_CHIP}
            onClick={() => setPanel(panel === "mixer" ? "none" : "mixer")}
            aria-expanded={panel === "mixer"}
            aria-label={c.mixer}
          >
            <SlidersHorizontal className="size-5" aria-hidden />
          </button>
          <button type="button" className={ICON_CHIP} onClick={toggleMute} aria-label={muted ? c.unmute : c.mute} aria-pressed={muted}>
            {muted ? <VolumeX className="size-5" aria-hidden /> : <Volume2 className="size-5" aria-hidden />}
          </button>
          <button
            type="button"
            className={ICON_CHIP}
            onClick={togglePortal}
            aria-pressed={isImmersive}
            aria-label={isImmersive ? portal.exit : portal.enter}
          >
            {isImmersive ? <Minimize2 className="size-5" aria-hidden /> : <Maximize2 className="size-5" aria-hidden />}
          </button>
        </div>
      </div>

      {/* Panels */}
      {panel !== "none" && (
        <div className="absolute inset-x-3 top-20 z-10 ml-auto max-w-sm rounded-2xl border border-night-foreground/15 bg-night/80 p-4 text-night-foreground backdrop-blur-xl sm:right-4 sm:left-auto sm:w-80">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-semibold">{panel === "timer" ? c.timer : c.mixer}</h3>
            <button type="button" className="inline-flex size-11 items-center justify-center rounded-full" onClick={() => setPanel("none")} aria-label={c.close}>
              <X className="size-5" aria-hidden />
            </button>
          </div>
          {panel === "timer" ? (
            <div className="space-y-4">
              <div className="text-center">
                <div className="text-sm text-night-foreground/70">{pomo.mode === "focus" ? c.focus : c.rest}</div>
                <div className="font-mono text-5xl font-semibold tabular-nums">{formatClock(pomo.left)}</div>
                <div className="mt-1 text-xs text-night-foreground/60">{c.rounds(pomo.rounds)}</div>
              </div>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-ember px-4 text-sm font-semibold whitespace-nowrap text-night transition active:scale-95"
                  onClick={() => {
                    setPomo((p) => ({ ...p, running: !p.running }));
                    void ensureSound();
                  }}
                >
                  {pomo.running ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                  <span>{pomo.running ? c.pause : c.start}</span>
                </button>
                <button type="button" className={CHIP} onClick={() => setPomo((p) => resetPomodoro(p))}>
                  <RotateCcw className="size-4" aria-hidden />
                  <span>{c.reset}</span>
                </button>
              </div>
              <fieldset>
                <legend className="mb-1 text-xs text-night-foreground/70">
                  {c.focus} ({c.minutes})
                </legend>
                <div className="grid grid-cols-4 gap-1.5">
                  {FOCUS_CHOICES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={prefs.focusMin === m}
                      onClick={() => setLengths(m, prefs.breakMin)}
                      className={`min-h-11 rounded-xl border text-sm tabular-nums ${prefs.focusMin === m ? "border-ember bg-ember/20" : "border-night-foreground/15"}`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-1 text-xs text-night-foreground/70">
                  {c.rest} ({c.minutes})
                </legend>
                <div className="grid grid-cols-3 gap-1.5">
                  {BREAK_CHOICES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={prefs.breakMin === m}
                      onClick={() => setLengths(prefs.focusMin, m)}
                      className={`min-h-11 rounded-xl border text-sm tabular-nums ${prefs.breakMin === m ? "border-ember bg-ember/20" : "border-night-foreground/15"}`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          ) : (
            <div className="space-y-3">
              {(["main", "crickets", "rain", "wind"] as SoundLayer[]).map((layer) => (
                <label key={layer} className="block">
                  <span className="mb-1 flex justify-between text-sm">
                    <span>{layer === "main" ? (scene === "fire" ? c.mainFire : c.mainSea) : c.layers[layer]}</span>
                    <span className="tabular-nums text-night-foreground/60">{Math.round(prefs.volumes[layer] * 100)}</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={prefs.volumes[layer]}
                    onChange={(e) => setVolume(layer, Number(e.target.value))}
                    className="h-11 w-full accent-ember"
                  />
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Messages */}
      <div className="pointer-events-none absolute inset-x-4 top-1/4 text-center" aria-live="polite">
        {toastMsg && <span className={`${GLASS} inline-block px-4 py-2 text-base font-semibold`}>{toastMsg}</span>}
        {!toastMsg && holding && mallowLevel && <span className={`${GLASS} inline-block px-4 py-2 text-sm`}>{c.toast[mallowLevel]}</span>}
      </div>

      {/* Sound start */}
      {ready && !soundOn && !muted && (
        <div className="absolute inset-x-0 bottom-28 flex justify-center sm:bottom-32">
          <button type="button" className={`${CHIP} animate-pulse`} onClick={() => void ensureSound()}>
            <Volume2 className="size-4" aria-hidden />
            <span>{c.soundOn}</span>
          </button>
        </div>
      )}

      {/* Bottom actions */}
      <div className="absolute inset-x-0 bottom-0 space-y-2 p-3 sm:p-4">
        {hint && soundOn && (
          <p className="text-center text-xs text-night-foreground/75">{scene === "fire" ? c.fireHint : c.swipeHint}</p>
        )}
        {scene === "fire" ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" className={CHIP} onClick={onLog}>
              <Axe className="size-4" aria-hidden />
              <span>{c.log}</span>
              {logs > 0 && <span className="text-xs text-night-foreground/60">{c.logs(logs)}</span>}
            </button>
            <button
              type="button"
              className={holding ? "inline-flex min-h-11 touch-none items-center gap-1.5 rounded-full bg-ember px-3 text-sm font-medium whitespace-nowrap text-night select-none" : `${CHIP} touch-none select-none`}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                startMallow();
              }}
              onPointerUp={endMallow}
              onPointerCancel={endMallow}
              onKeyDown={(e) => {
                if ((e.key === " " || e.key === "Enter") && !e.repeat) startMallow();
              }}
              onKeyUp={(e) => {
                if (e.key === " " || e.key === "Enter") endMallow();
              }}
              onContextMenu={(e) => e.preventDefault()}
              aria-label={`${c.mallow} — ${c.mallowHold}`}
            >
              <Candy className="size-4" aria-hidden />
              <span>{c.mallow}</span>
            </button>
            <button type="button" className={CHIP} onClick={onPowder}>
              <Sparkles className="size-4" aria-hidden />
              <span>{c.powder}</span>
              {powderId && <span className="text-xs text-night-foreground/60">{c.powders[powderId].split(" ")[0]}</span>}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className={`flex p-1 ${GLASS}`}>
              {(["sunset", "night"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={prefs.sky === s}
                  onClick={() => setPrefs((p) => ({ ...p, sky: s }))}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm whitespace-nowrap ${prefs.sky === s ? "bg-night-foreground text-night" : "text-night-foreground/80"}`}
                >
                  {s === "sunset" ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
                  <span>{s === "sunset" ? c.sunset : c.night}</span>
                </button>
              ))}
            </div>
            <button type="button" className={CHIP} onClick={quickThrow}>
              <MoveUpRight className="size-4" aria-hidden />
              <span>{c.stone}</span>
              {best > 0 && <span className="text-xs text-night-foreground/60">{c.best(best)}</span>}
            </button>
          </div>
        )}
        {!soundOn && <span className="sr-only">{c.tapForSound}</span>}
      </div>
    </div>
  );
}
