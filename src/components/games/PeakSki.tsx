// 진짜 산 스키 / Real Peak Ski (2026-12-01).
// 세운이 가져온 "실제 몽블랑 지형 스키 시뮬레이터" 사례에서. 실제 고도 자료(몽블랑, 발왕산) 위에서
// 기문을 통과하며 내려와요. 그림은 peak-ski/scene.ts, 달리기 규칙은 peak-ski/engine.ts.
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Mountain, Pause, Play, RotateCcw, Timer, Volume2, VolumeX } from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { useAutoPause } from "../../lib/games/game-flow";
import { CORE_CUES, createCuePlayer, playFanfare, readMutedPref, writeMutedPref, type CuePlayer, type CueTable } from "../../lib/games/game-audio";
import { createTonePlayer, type TonePlayer } from "../../lib/games/tone";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";
import { getBestForConditions, recordBestForConditions } from "../../lib/games/records";
import { normalizeGameLocale } from "../../lib/games/game-text";
import { COURSES, STAGES_PER_COURSE, stageCourse, type Course, type CourseId } from "../../lib/games/peak-ski/course";
import { STAGE_LABEL, loadClearedStages, markStageCleared, nextOpenStage } from "../../lib/games/stage-progress";
import { freshVariant } from "../../lib/games/stage-variety";
import StageBar from "./StageBar";
import type { Cue, Engine, Hud, Phase, Result } from "./peak-ski/engine";
import { createSkiSound, type SkiSound } from "./peak-ski/sound";
import type { Locale } from "../../lib/i18n";

const SLUG = "peak-ski";
const MUTE_KEY = "oiyo:peak-ski:muted";

type CueName = keyof typeof CORE_CUES | "count" | "go" | "gate" | "miss" | "land" | "crash" | "air";
const SFX: CueTable<CueName> = {
  ...CORE_CUES,
  count: [[0, 440, 0.14, 0.05]],
  go: [[0, 880, 0.3, 0.06]],
  gate: [[0, 988, 0.07, 0.04], [55, 1319, 0.11, 0.04]],
  miss: [[0, 208, 0.2, 0.05], [90, 156, 0.22, 0.05]],
  land: [[0, 120, 0.1, 0.06]],
  crash: [[0, 92, 0.22, 0.07], [70, 70, 0.3, 0.06], [160, 55, 0.3, 0.05]],
  air: [[0, 660, 0.08, 0.025], [70, 880, 0.1, 0.025]],
};

interface CourseCopy { name: string; place: string; note: string }
interface Copy {
  tagline: string; pick: string; ride: string; loading: string; best: string; noBest: string;
  km: string; drop: string; top: string; gates: string; speed: string;
  courses: Record<CourseId, CourseCopy>;
  keys: string; touch: string; go: string; paused: string; resume: string; pause: string; again: string; menu: string; next: string;
  respawn: string; lost: string; missed: string; air: string;
  finished: string; newBest: string; time: string; penalty: string; topSpeed: string; airTime: string; falls: string;
  gold: string; silver: string; bronze: string; noMedal: string; target: string;
  mute: string; unmute: string; full: string; exitFull: string; error: string; credit: string; help: string;
}

const COPY: Record<string, Copy> = {
  ko: {
    tagline: "진짜 산의 고도 자료 위를 달려요. 기문 사이를 지나 가장 빨리 내려오세요.",
    pick: "코스 고르기", ride: "출발", loading: "산을 불러오는 중", best: "내 기록", noBest: "기록 없음",
    km: "길이", drop: "표고차", top: "출발 고도", gates: "기문", speed: "km/h",
    courses: {
      "vallee-blanche": { name: "발레 블랑슈", place: "몽블랑 · 에귀유 뒤 미디 3,615m", note: "빙하 위 아침. 길고 넓어서 처음 타기 좋아요." },
      "north-face": { name: "몽블랑 북벽", place: "몽블랑 정상 4,721m에서 보송 빙하로", note: "해 뜰 무렵 3,000m를 떨어져요. 가파르고 빨라요." },
      rainbow: { name: "발왕산 레인보우", place: "강원 평창 · 발왕산 1,437m", note: "눈꽃 숲 사이 슬로프. 나무에 부딪히면 넘어져요." },
    },
    keys: "← → 방향 · ↓ 또는 스페이스 제동 · ↑ 웅크리기 · R 되돌리기", touch: "화면 왼쪽·오른쪽을 눌러 방향, 양쪽을 같이 누르면 제동. 가만히 있으면 웅크려서 빨라져요.",
    go: "출발!", paused: "잠시 멈춤", resume: "계속", pause: "멈춤", again: "다시 타기", menu: "코스 고르기", next: "다음 코스",
    respawn: "마지막 기문으로 (+5초)", lost: "코스를 벗어났어요", missed: "놓침 +3초", air: "공중",
    finished: "완주!", newBest: "새 기록!", time: "기록", penalty: "놓친 기문", topSpeed: "최고 속도", airTime: "최장 점프", falls: "넘어짐",
    gold: "금메달", silver: "은메달", bronze: "동메달", noMedal: "완주", target: "메달 기준",
    mute: "소리 끄기", unmute: "소리 켜기", full: "전체 화면", exitFull: "전체 화면 끝내기", error: "이 기기에서는 3D 화면을 열 수 없어요. 다른 브라우저로 열어 보세요.",
    credit: "지형 자료: Mapzen Terrain Tiles (AWS 공개 데이터), 실제 고도 약 30m 간격", help: "실제 산 지형 스키 게임 화면",
  },
  en: {
    tagline: "Ski real elevation data. Thread the gates and get down as fast as you can.",
    pick: "Pick a course", ride: "Drop in", loading: "Loading the mountain", best: "Your best", noBest: "No time yet",
    km: "Length", drop: "Vertical", top: "Start", gates: "Gates", speed: "km/h",
    courses: {
      "vallee-blanche": { name: "Vallée Blanche", place: "Mont Blanc · Aiguille du Midi 3,615 m", note: "Morning on the glacier. Long and wide: a good first run." },
      "north-face": { name: "Mont Blanc North Face", place: "From the 4,721 m summit to the Bossons glacier", note: "A 3,000 m plunge at sunrise. Steep and fast." },
      rainbow: { name: "Balwangsan Rainbow", place: "Pyeongchang, Korea · Balwangsan 1,437 m", note: "A piste through frosted forest. Hit a tree and you fall." },
    },
    keys: "← → steer · ↓ or Space brake · ↑ tuck · R reset", touch: "Hold the left or right side to steer, both to brake. Hands off and you tuck for speed.",
    go: "Go!", paused: "Paused", resume: "Resume", pause: "Pause", again: "Ride again", menu: "Courses", next: "Next course",
    respawn: "Back to last gate (+5 s)", lost: "You left the course", missed: "Missed +3 s", air: "Air",
    finished: "Finished!", newBest: "New best!", time: "Time", penalty: "Gates missed", topSpeed: "Top speed", airTime: "Longest jump", falls: "Falls",
    gold: "Gold", silver: "Silver", bronze: "Bronze", noMedal: "Finished", target: "Medal times",
    mute: "Mute", unmute: "Unmute", full: "Full screen", exitFull: "Exit full screen", error: "This device could not open the 3D view. Try another browser.",
    credit: "Terrain: Mapzen Terrain Tiles (AWS Open Data), real elevation at about 30 m spacing", help: "Real-terrain ski game view",
  },
  ja: {
    tagline: "本物の山の標高データを滑ります。旗門を抜けて、いちばん速く下りましょう。",
    pick: "コースを選ぶ", ride: "スタート", loading: "山を読み込み中", best: "自己ベスト", noBest: "記録なし",
    km: "距離", drop: "標高差", top: "スタート標高", gates: "旗門", speed: "km/h",
    courses: {
      "vallee-blanche": { name: "ヴァレ・ブランシュ", place: "モンブラン・エギーユ・デュ・ミディ 3,615m", note: "氷河の朝。長く広いので最初の一本におすすめ。" },
      "north-face": { name: "モンブラン北壁", place: "山頂4,721mからボソン氷河へ", note: "夜明けに3,000mを一気に。急で速い。" },
      rainbow: { name: "発旺山レインボー", place: "韓国・平昌 発旺山 1,437m", note: "樹氷の森を抜けるゲレンデ。木に当たると転びます。" },
    },
    keys: "← → 方向 · ↓ または スペース ブレーキ · ↑ クラウチング · R 戻る", touch: "画面の左右を押して方向、両方でブレーキ。何もしないとクラウチングで加速します。",
    go: "スタート！", paused: "一時停止", resume: "再開", pause: "一時停止", again: "もう一本", menu: "コース選択", next: "次のコース",
    respawn: "前の旗門へ戻る (+5秒)", lost: "コースを外れました", missed: "不通過 +3秒", air: "ジャンプ",
    finished: "ゴール！", newBest: "新記録！", time: "タイム", penalty: "不通過", topSpeed: "最高速度", airTime: "最長ジャンプ", falls: "転倒",
    gold: "金メダル", silver: "銀メダル", bronze: "銅メダル", noMedal: "完走", target: "メダル基準",
    mute: "消音", unmute: "音を出す", full: "全画面", exitFull: "全画面を終了", error: "この端末では3D画面を開けません。別のブラウザでお試しください。",
    credit: "地形データ: Mapzen Terrain Tiles (AWS Open Data)、実際の標高 約30m間隔", help: "実地形スキーゲームの画面",
  },
  zh: {
    tagline: "在真实山峰的高程数据上滑行。穿过旗门，用最快的速度滑到终点。",
    pick: "选择赛道", ride: "出发", loading: "正在加载山峰", best: "我的纪录", noBest: "暂无纪录",
    km: "长度", drop: "落差", top: "起点海拔", gates: "旗门", speed: "km/h",
    courses: {
      "vallee-blanche": { name: "白色山谷", place: "勃朗峰 · 南针峰 3,615米", note: "冰川上的清晨。又长又宽，适合第一次滑。" },
      "north-face": { name: "勃朗峰北壁", place: "从4,721米峰顶滑向博松冰川", note: "日出时直落3,000米。又陡又快。" },
      rainbow: { name: "发旺山彩虹道", place: "韩国平昌 · 发旺山 1,437米", note: "穿过雾凇森林的雪道。撞到树会摔倒。" },
    },
    keys: "← → 转向 · ↓ 或空格 刹车 · ↑ 蹲低 · R 重置", touch: "按住屏幕左侧或右侧转向，两侧同时按刹车。松手会自动蹲低加速。",
    go: "出发！", paused: "已暂停", resume: "继续", pause: "暂停", again: "再滑一次", menu: "选择赛道", next: "下一条赛道",
    respawn: "回到上一个旗门 (+5秒)", lost: "你偏离了赛道", missed: "漏门 +3秒", air: "腾空",
    finished: "完赛！", newBest: "新纪录！", time: "成绩", penalty: "漏过旗门", topSpeed: "最高速度", airTime: "最长腾空", falls: "摔倒",
    gold: "金牌", silver: "银牌", bronze: "铜牌", noMedal: "完赛", target: "奖牌标准",
    mute: "静音", unmute: "开启声音", full: "全屏", exitFull: "退出全屏", error: "此设备无法打开3D画面，请换一个浏览器试试。",
    credit: "地形数据：Mapzen Terrain Tiles (AWS Open Data)，真实高程约30米间距", help: "真实地形滑雪游戏画面",
  },
  fr: {
    tagline: "Skiez sur de vraies données d'altitude. Passez les portes et descendez le plus vite possible.",
    pick: "Choisir une piste", ride: "Départ", loading: "Chargement de la montagne", best: "Votre record", noBest: "Pas encore de temps",
    km: "Longueur", drop: "Dénivelé", top: "Départ", gates: "Portes", speed: "km/h",
    courses: {
      "vallee-blanche": { name: "Vallée Blanche", place: "Mont Blanc · Aiguille du Midi 3 615 m", note: "Matin sur le glacier. Longue et large : idéale pour commencer." },
      "north-face": { name: "Face nord du Mont Blanc", place: "Du sommet (4 721 m) au glacier des Bossons", note: "3 000 m de chute au lever du soleil. Raide et rapide." },
      rainbow: { name: "Balwangsan Rainbow", place: "Pyeongchang, Corée · Balwangsan 1 437 m", note: "Une piste dans la forêt givrée. Un arbre, et c'est la chute." },
    },
    keys: "← → tourner · ↓ ou Espace freiner · ↑ position de recherche de vitesse · R revenir", touch: "Appuyez à gauche ou à droite pour tourner, des deux côtés pour freiner. Sans toucher, vous vous regroupez et accélérez.",
    go: "Partez !", paused: "En pause", resume: "Reprendre", pause: "Pause", again: "Recommencer", menu: "Pistes", next: "Piste suivante",
    respawn: "Retour à la dernière porte (+5 s)", lost: "Vous avez quitté la piste", missed: "Manquée +3 s", air: "Saut",
    finished: "Arrivée !", newBest: "Nouveau record !", time: "Temps", penalty: "Portes manquées", topSpeed: "Vitesse max", airTime: "Plus long saut", falls: "Chutes",
    gold: "Or", silver: "Argent", bronze: "Bronze", noMedal: "Terminé", target: "Temps des médailles",
    mute: "Couper le son", unmute: "Activer le son", full: "Plein écran", exitFull: "Quitter le plein écran", error: "Cet appareil n'a pas pu ouvrir la vue 3D. Essayez un autre navigateur.",
    credit: "Relief : Mapzen Terrain Tiles (AWS Open Data), altitudes réelles tous les 30 m environ", help: "Vue du jeu de ski sur relief réel",
  },
  es: {
    tagline: "Esquía sobre datos reales de altitud. Pasa las puertas y baja lo más rápido que puedas.",
    pick: "Elige una pista", ride: "Salir", loading: "Cargando la montaña", best: "Tu récord", noBest: "Aún sin tiempo",
    km: "Longitud", drop: "Desnivel", top: "Salida", gates: "Puertas", speed: "km/h",
    courses: {
      "vallee-blanche": { name: "Vallée Blanche", place: "Mont Blanc · Aiguille du Midi 3.615 m", note: "Mañana en el glaciar. Larga y ancha: ideal para empezar." },
      "north-face": { name: "Cara norte del Mont Blanc", place: "De la cima (4.721 m) al glaciar de Bossons", note: "3.000 m de caída al amanecer. Empinada y rápida." },
      rainbow: { name: "Balwangsan Rainbow", place: "Pyeongchang, Corea · Balwangsan 1.437 m", note: "Una pista entre bosque helado. Si chocas con un árbol, te caes." },
    },
    keys: "← → girar · ↓ o Espacio frenar · ↑ agacharse · R volver", touch: "Mantén pulsado el lado izquierdo o derecho para girar, ambos para frenar. Si sueltas, te agachas y aceleras.",
    go: "¡Ya!", paused: "En pausa", resume: "Seguir", pause: "Pausa", again: "Otra bajada", menu: "Pistas", next: "Siguiente pista",
    respawn: "Volver a la última puerta (+5 s)", lost: "Te has salido de la pista", missed: "Fallada +3 s", air: "Salto",
    finished: "¡Meta!", newBest: "¡Nuevo récord!", time: "Tiempo", penalty: "Puertas falladas", topSpeed: "Velocidad máxima", airTime: "Salto más largo", falls: "Caídas",
    gold: "Oro", silver: "Plata", bronze: "Bronce", noMedal: "Completado", target: "Tiempos de medalla",
    mute: "Silenciar", unmute: "Activar sonido", full: "Pantalla completa", exitFull: "Salir de pantalla completa", error: "Este dispositivo no pudo abrir la vista 3D. Prueba con otro navegador.",
    credit: "Relieve: Mapzen Terrain Tiles (AWS Open Data), altitud real cada 30 m aproximadamente", help: "Vista del juego de esquí en relieve real",
  },
};

export function formatRunTime(seconds: number): string {
  const total = Math.max(0, seconds), m = Math.floor(total / 60), s = total - m * 60;
  return `${m}:${s < 10 ? "0" : ""}${s.toFixed(2)}`;
}

// Stage runs roll new gates every time, so each stage keeps its own best (the old fixed-gate bests stay stored as they were).
const conditions = (id: CourseId, level: number) => ({ seed: `${id}:stage-${level + 1}`, difficulty: "gates", assist: "none" as const });
const stageSlug = (id: CourseId) => `${SLUG}-${id}`;

export default function PeakSki({ locale }: { locale: string }) {
  const c = COPY[normalizeGameLocale(locale)] ?? COPY.en;
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale: locale as Locale });
  const [courseId, setCourseId] = useState<CourseId>("vallee-blanche");
  const [stage, setStage] = useState<"menu" | "loading" | "play" | "error">("menu");
  const [phase, setPhase] = useState<Phase>("loading");
  const [progress, setProgress] = useState(0);
  const [hud, setHud] = useState<Hud | null>(null);
  const [result, setResult] = useState<(Result & { best: boolean }) | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [bests, setBests] = useState<Partial<Record<CourseId, number>>>({});
  const [flash, setFlash] = useState<"miss" | "air" | null>(null);
  const [levels, setLevels] = useState<Partial<Record<CourseId, number>>>({});
  const [cleared, setCleared] = useState<Partial<Record<CourseId, number[]>>>({});
  const [runCourse, setRunCourse] = useState<Course | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const speedRef = useRef<HTMLSpanElement | null>(null);
  const timeRef = useRef<HTMLSpanElement | null>(null);
  const engine = useRef<Engine | null>(null);
  const cues = useRef<CuePlayer<CueName> | null>(null);
  const tone = useRef<TonePlayer | null>(null);
  const sound = useRef<SkiSound | null>(null);
  const haptics = useRef<Haptics | null>(null);
  const mutedRef = useRef(false);
  const token = useRef(0);
  const flashTimer = useRef(0);
  const pointers = useRef(new Map<number, number>());
  const keys = useRef({ left: false, right: false });
  const course = runCourse ?? (COURSES.find((x) => x.id === courseId) as Course);
  const levelsRef = useRef(levels);
  levelsRef.current = levels;
  const levelOf = useCallback((id: CourseId) => levels[id] ?? 0, [levels]);

  const readBests = useCallback(() => {
    const next: Partial<Record<CourseId, number>> = {};
    const done: Partial<Record<CourseId, number[]>> = {};
    const lv: Partial<Record<CourseId, number>> = {};
    for (const x of COURSES) {
      done[x.id] = loadClearedStages(stageSlug(x.id), STAGES_PER_COURSE);
      lv[x.id] = nextOpenStage(done[x.id] ?? [], STAGES_PER_COURSE);
    }
    const merged = { ...lv, ...levelsRef.current };
    for (const x of COURSES) { const b = getBestForConditions(SLUG, conditions(x.id, merged[x.id] ?? 0)); if (b) next[x.id] = b.value; }
    setCleared(done);
    setLevels(merged);
    setBests(next);
  }, []);

  useEffect(() => {
    const mu = readMutedPref(MUTE_KEY);
    mutedRef.current = mu; setMuted(mu);
    cues.current = createCuePlayer({ cues: SFX, muted: mu });
    tone.current = createTonePlayer();
    sound.current = createSkiSound(mu);
    haptics.current = createHaptics({ enabled: readHapticsEnabled() });
    readBests();
    return () => { token.current++; engine.current?.dispose(); engine.current = null; cues.current?.close(); tone.current?.close(); sound.current?.close(); window.clearTimeout(flashTimer.current); };
  }, [readBests]);

  const show = useCallback((kind: "miss" | "air") => {
    setFlash(kind);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 900);
  }, []);

  const onCue = useCallback((cue: Cue, step: number) => {
    const play = cues.current, buzz = haptics.current;
    if (cue === "count") play?.play("count");
    else if (cue === "go") { play?.play("go"); buzz?.fire("tap"); }
    else if (cue === "gate") { play?.play("gate", { step: Math.min(7, step) }); buzz?.fire("tap"); }
    else if (cue === "miss") { play?.play("miss"); buzz?.fire("fail"); show("miss"); }
    else if (cue === "takeoff") { play?.play("air"); show("air"); }
    else if (cue === "land") { play?.play("land"); buzz?.fire("place"); }
    else if (cue === "hardLand") { play?.play("land"); buzz?.fire("combo"); }
    else if (cue === "crash") { play?.play("crash"); buzz?.fire("fail"); }
    else if (cue === "respawn") play?.play("place");
    else if (cue === "finish") { playFanfare(tone.current, "triumph", { muted: mutedRef.current }); buzz?.fire("win"); }
  }, [show]);

  const begin = useCallback(async (id: CourseId, level: number) => {
    const mine = ++token.current;
    engine.current?.dispose(); engine.current = null;
    setCourseId(id); setLevels((prev) => ({ ...prev, [id]: level })); setStage("loading"); setProgress(0); setResult(null); setHud(null); setPaused(false); setPhase("loading");
    sound.current?.resume();
    // The course list is taller than the run view: bring the stage back to the top of the screen.
    requestAnimationFrame(() => containerRef.current?.scrollIntoView({ block: "start" }));
    const canvas = canvasRef.current, base = COURSES.find((x) => x.id === id);
    if (!canvas || !base) return;
    // the same mountain, but the gates are rolled fresh for every run of this stage
    const picked = stageCourse(base, level, freshVariant());
    setRunCourse(picked);
    try {
      const { createEngine } = await import("./peak-ski/engine");
      const params = new URLSearchParams(window.location.search);
      const coarse = window.matchMedia?.("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
      const quality = params.get("quality") === "low" || (params.get("quality") !== "high" && coarse) ? "low" : "high";
      const made = await createEngine({
        canvas, course: picked, quality, autopilot: params.get("auto") === "1",
        reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true,
        onProgress: (share) => { if (mine === token.current) setProgress(share); },
        onPhase: (next) => { if (mine === token.current) setPhase(next); },
        onHud: (next) => { if (mine === token.current) setHud(next); },
        onFrame: (kmh, seconds) => {
          if (speedRef.current) speedRef.current.textContent = String(Math.round(kmh));
          if (timeRef.current) timeRef.current.textContent = formatRunTime(seconds);
        },
        onCue,
        onResult: (r) => {
          if (mine !== token.current) return;
          const before = getBestForConditions(SLUG, conditions(id, level));
          recordBestForConditions(SLUG, Math.round(r.seconds * 100) / 100, "seconds", conditions(id, level), r.medal);
          if (r.medal !== "none") markStageCleared(stageSlug(id), level, STAGES_PER_COURSE);
          setResult({ ...r, best: !before || r.seconds < before.value });
          readBests();
        },
        onMotion: (speed, slip, onSnow, braking) => sound.current?.update(speed, slip, onSnow, braking),
      });
      if (mine !== token.current) { made.dispose(); return; }
      engine.current = made;
      setStage("play");
      requestAnimationFrame(() => made.resize());
    } catch {
      if (mine === token.current) setStage("error");
    }
  }, [containerRef, onCue, readBests]);

  const toMenu = useCallback(() => {
    token.current++;
    engine.current?.dispose(); engine.current = null;
    sound.current?.update(0, 0, false, false);
    setStage("menu"); setResult(null); setHud(null); setPaused(false);
  }, []);

  const again = useCallback(() => { setResult(null); setPaused(false); engine.current?.setPaused(false); engine.current?.restart(); }, []);

  const pause = useCallback((next: boolean) => {
    if (!engine.current || result) return;
    setPaused(next); engine.current.setPaused(next);
    if (next) sound.current?.update(0, 0, false, false);
  }, [result]);
  useAutoPause(stage === "play" && !paused && !result, () => pause(true));

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next; setMuted(next); writeMutedPref(MUTE_KEY, next);
    cues.current?.setMuted(next); sound.current?.setMuted(next);
  }, []);

  // Keyboard.
  useEffect(() => {
    if (stage !== "play") return;
    const apply = () => engine.current?.steer((keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0));
    const handle = (e: KeyboardEvent, down: boolean) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === "arrowleft" || k === "a") keys.current.left = down;
      else if (k === "arrowright" || k === "d") keys.current.right = down;
      else if (k === "arrowdown" || k === "s" || k === " ") engine.current?.brake(down);
      else if (k === "arrowup" || k === "w") engine.current?.tuck(down);
      else if (k === "r" && down) engine.current?.respawn();
      else if ((k === "p" || k === "escape") && down && !e.repeat) { setPaused((p) => { engine.current?.setPaused(!p); return !p; }); return; }
      else return;
      e.preventDefault();
      apply();
    };
    const down = (e: KeyboardEvent) => handle(e, true), up = (e: KeyboardEvent) => handle(e, false);
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); keys.current.left = false; keys.current.right = false; };
  }, [stage]);

  // Touch: hold a side to steer, both sides to brake.
  const applyPointers = useCallback(() => {
    let left = false, right = false;
    for (const side of pointers.current.values()) { if (side < 0) left = true; else right = true; }
    engine.current?.brake(left && right);
    engine.current?.steer(left && right ? 0 : right ? 1 : left ? -1 : 0);
  }, []);
  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (stage !== "play" || (e.target as HTMLElement).closest("button")) return;
    const box = e.currentTarget.getBoundingClientRect();
    pointers.current.set(e.pointerId, e.clientX - box.left < box.width / 2 ? -1 : 1);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    sound.current?.resume();
    applyPointers();
  }, [applyPointers, stage]);
  const onPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(e.pointerId)) return;
    applyPointers();
  }, [applyPointers]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => engine.current?.resize());
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const medalName = (m: Result["medal"]) => (m === "gold" ? c.gold : m === "silver" ? c.silver : m === "bronze" ? c.bronze : c.noMedal);
  const runLevel = levelOf(courseId);
  const lastStage = runLevel >= STAGES_PER_COURSE - 1;
  const nextCourse = COURSES[(COURSES.findIndex((x) => x.id === courseId) + 1) % COURSES.length];
  const goNext = () => (lastStage ? void begin(nextCourse.id, levelOf(nextCourse.id)) : void begin(courseId, runLevel + 1));
  const stageWord = STAGE_LABEL[normalizeGameLocale(locale)] ?? STAGE_LABEL.en;
  const playing = stage === "play";
  const info = c.courses[courseId];

  return (
    <div
      ref={containerRef}
      data-game={SLUG}
      className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overscroll-none bg-background p-2" : "mx-auto flex w-full max-w-5xl flex-col gap-2"}
    >
      <div className="flex min-h-12 w-full flex-wrap items-center gap-1.5">
        <Badge variant="secondary">
          <span className="flex items-center gap-1"><Mountain className="size-3.5" aria-hidden="true" /><span>{stage === "menu" ? c.pick : `${info.name} · ${stageWord} ${runLevel + 1}/${STAGES_PER_COURSE}`}</span></span>
        </Badge>
        {playing && hud ? <Badge variant="outline">{c.gates} {Math.min(hud.gate, hud.gates)}/{hud.gates}</Badge> : null}
        {playing && hud && hud.missed > 0 ? <Badge variant="destructive">{c.missed} × {hud.missed}</Badge> : null}
        <div className="ml-auto flex shrink-0 gap-1">
          {playing ? (
            <>
              <Button variant="ghost" size="icon" className="size-11" onClick={() => pause(!paused)} disabled={Boolean(result)} aria-label={paused ? c.resume : c.pause}>
                {paused ? <Play className="size-5" /> : <Pause className="size-5" />}
              </Button>
              <Button variant="ghost" size="icon" className="size-11" onClick={again} aria-label={c.again}><RotateCcw className="size-5" /></Button>
            </>
          ) : null}
          <Button variant="ghost" size="icon" className="size-11" onClick={toggleMute} aria-label={muted ? c.unmute : c.mute}>
            {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </Button>
          <Button variant="ghost" size="icon" className="size-11" onClick={togglePortal} aria-label={isImmersive ? c.exitFull : c.full}>
            {isImmersive ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}
          </Button>
        </div>
      </div>

      <div
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={`peak-ski-stage relative w-full touch-none select-none overflow-hidden rounded-2xl border border-border bg-muted ${stage === "menu" ? "peak-ski-stage-menu" : ""} ${isImmersive ? "peak-ski-stage-full" : ""}`}
      >
        <canvas ref={canvasRef} className={`absolute inset-0 size-full ${playing ? "" : "invisible"}`} aria-label={c.help} />

        {stage === "menu" ? (
          <div className="relative flex flex-col gap-3 p-3 sm:p-5">
            <img src="/games/peak-ski-keyart.webp" alt="" width={1200} height={630} className="absolute inset-0 size-full object-cover opacity-35" loading="eager" decoding="async" />
            <p className="relative text-base font-semibold sm:text-lg">{c.tagline}</p>
            <div className="relative grid gap-3 md:grid-cols-3">
              {COURSES.map((x) => {
                const t = c.courses[x.id], best = bests[x.id], lv = levelOf(x.id);
                const preview = stageCourse(x, lv, 1);
                return (
                  <div key={x.id} className="flex flex-col overflow-hidden rounded-xl border border-border bg-card/90 text-card-foreground shadow-sm backdrop-blur">
                    <img src={`/games/peak-ski/thumb-${x.id}.webp`} alt="" width={640} height={360} className="aspect-video w-full object-cover" loading="lazy" decoding="async" />
                    <div className="flex flex-1 flex-col gap-2 p-3">
                      <div>
                        <h3 className="text-lg font-bold">{t.name}</h3>
                        <p className="text-sm text-muted-foreground">{t.place}</p>
                      </div>
                      <p className="text-sm">{t.note}</p>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="outline">{c.km} {(x.lengthM / 1000).toFixed(1)}km</Badge>
                        <Badge variant="outline">{c.drop} {x.dropM.toLocaleString()}m</Badge>
                        <Badge variant="outline">{c.gates} ~{preview.gates.length}</Badge>
                      </div>
                      <p className="flex items-center gap-1 text-sm text-muted-foreground">
                        <Timer className="size-4" aria-hidden="true" />
                        <span>{c.best}: {best ? formatRunTime(best) : c.noBest}</span>
                      </p>
                      <StageBar
                        count={STAGES_PER_COURSE}
                        current={lv}
                        cleared={cleared[x.id] ?? []}
                        locale={locale}
                        onSelect={(i) => {
                          setLevels((prev) => ({ ...prev, [x.id]: i }));
                          const b = getBestForConditions(SLUG, conditions(x.id, i));
                          setBests((prev) => ({ ...prev, [x.id]: b?.value }));
                        }}
                      />
                      <Button className="mt-auto min-h-12" onClick={() => void begin(x.id, lv)}>
                        <Play className="size-4" />
                        <span>{c.ride} · {stageWord} {lv + 1}</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="relative hidden text-sm text-muted-foreground sm:block">{c.keys}</p>
            <p className="relative text-sm text-muted-foreground sm:hidden">{c.touch}</p>
          </div>
        ) : null}

        {stage === "loading" ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/80 p-6 text-center" role="status">
            <Mountain className="size-10 animate-pulse text-primary" aria-hidden="true" />
            <p className="text-lg font-bold">{info.name}</p>
            <p className="text-sm text-muted-foreground">{c.loading} {Math.round(progress * 100)}%</p>
            <progress className="h-2 w-56 max-w-full overflow-hidden rounded-full" value={progress} max={1} />
          </div>
        ) : null}

        {stage === "error" ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background p-6 text-center">
            <p className="text-base font-semibold">{c.error}</p>
            <Button className="min-h-12" onClick={toMenu}>{c.menu}</Button>
          </div>
        ) : null}

        {playing ? (
          <>
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2 sm:p-3">
              <div className="rounded-xl bg-background/75 px-3 py-1.5 shadow backdrop-blur">
                <span ref={timeRef} className="font-mono text-2xl font-bold tabular-nums sm:text-3xl">0:00.00</span>
              </div>
              {hud ? (
                <div className="rounded-xl bg-background/75 px-3 py-1.5 text-right text-sm font-semibold shadow backdrop-blur">
                  <div className="tabular-nums">{Math.round(hud.altitude).toLocaleString()} m</div>
                  <progress className="mt-1 h-1.5 w-24 overflow-hidden rounded-full" value={hud.progress} max={1} />
                </div>
              ) : null}
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-start p-2 sm:p-3">
              <div className="rounded-2xl bg-background/75 px-4 py-1.5 text-center shadow backdrop-blur">
                <span ref={speedRef} className="font-mono text-4xl font-black tabular-nums sm:text-5xl">0</span>
                <span className="ml-1 text-sm font-semibold text-muted-foreground">{c.speed}</span>
              </div>
            </div>
            {hud && phase === "run" && hud.aim < -0.55 ? <ChevronLeft className="pointer-events-none absolute left-2 top-1/2 size-14 -translate-y-1/2 animate-pulse text-primary drop-shadow" aria-hidden="true" /> : null}
            {hud && phase === "run" && hud.aim > 0.55 ? <ChevronRight className="pointer-events-none absolute right-2 top-1/2 size-14 -translate-y-1/2 animate-pulse text-primary drop-shadow" aria-hidden="true" /> : null}
            {flash && phase === "run" ? (
              <div className="pointer-events-none absolute inset-x-0 top-1/4 text-center">
                <span className={`inline-block rounded-full px-4 py-1.5 text-lg font-bold shadow ${flash === "miss" ? "bg-destructive text-primary-foreground" : "bg-primary text-primary-foreground"}`}>{flash === "miss" ? c.missed : c.air}</span>
              </div>
            ) : null}
            {phase === "countdown" && hud ? (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4 p-4 text-center">
                <span className="rounded-3xl bg-background/75 px-8 py-3 font-mono text-7xl font-black tabular-nums shadow backdrop-blur">{hud.count > 0 ? hud.count : c.go}</span>
                <span className="hidden rounded-xl bg-background/75 px-3 py-1.5 text-sm font-medium shadow backdrop-blur sm:block">{c.keys}</span>
                <span className="rounded-xl bg-background/75 px-3 py-1.5 text-sm font-medium shadow backdrop-blur sm:hidden">{c.touch}</span>
              </div>
            ) : null}
            {hud?.offCourse && phase === "run" && !paused ? (
              <div className="absolute inset-x-0 bottom-24 flex flex-col items-center gap-2 p-2">
                <span className="rounded-full bg-background/85 px-3 py-1 text-sm font-semibold shadow">{c.lost}</span>
                <Button className="min-h-12" onClick={() => engine.current?.respawn()}>{c.respawn}</Button>
              </div>
            ) : null}
            {paused && !result ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/60 backdrop-blur-sm">
                <p className="text-2xl font-bold">{c.paused}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button className="min-h-12" onClick={() => pause(false)}><Play className="size-4" /><span>{c.resume}</span></Button>
                  <Button variant="outline" className="min-h-12" onClick={toMenu}>{c.menu}</Button>
                </div>
              </div>
            ) : null}
            {result ? (
              <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-background/45 p-3" role="dialog" aria-label={c.finished}>
                <div className="flex w-full max-w-sm flex-col gap-3 rounded-2xl border border-border bg-card/95 p-4 text-card-foreground shadow-lg backdrop-blur">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xl font-bold">{c.finished}</p>
                    <div className="flex gap-1.5">
                      {result.best ? <Badge>{c.newBest}</Badge> : null}
                      <Badge variant={result.medal === "none" ? "outline" : "secondary"}>{medalName(result.medal)}</Badge>
                    </div>
                  </div>
                  <p className="text-center font-mono text-5xl font-black tabular-nums">{formatRunTime(result.seconds)}</p>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                    <dt className="text-muted-foreground">{c.penalty}</dt><dd className="text-right font-semibold tabular-nums">{result.missed} (+{result.missed * 3}s)</dd>
                    <dt className="text-muted-foreground">{c.topSpeed}</dt><dd className="text-right font-semibold tabular-nums">{Math.round(result.topKmh)} km/h</dd>
                    <dt className="text-muted-foreground">{c.airTime}</dt><dd className="text-right font-semibold tabular-nums">{result.air.toFixed(1)}s</dd>
                    <dt className="text-muted-foreground">{c.falls}</dt><dd className="text-right font-semibold tabular-nums">{result.falls}</dd>
                    <dt className="text-muted-foreground">{c.target}</dt>
                    <dd className="text-right text-xs tabular-nums text-muted-foreground">{formatRunTime(course.par)} · {formatRunTime(course.par * 1.18)} · {formatRunTime(course.par * 1.45)}</dd>
                  </dl>
                  <div className="grid grid-cols-2 gap-2">
                    <Button className="min-h-12" onClick={again}><RotateCcw className="size-4" /><span>{c.again}</span></Button>
                    <Button variant="outline" className="min-h-12" onClick={goNext}>{lastStage ? c.next : `${stageWord} ${runLevel + 2}`}</Button>
                    <Button variant="ghost" className="col-span-2 min-h-11" onClick={toMenu}>{c.menu}</Button>
                  </div>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{c.credit}</p>
    </div>
  );
}
