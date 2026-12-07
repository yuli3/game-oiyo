import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { shareCardLabel } from "../../lib/games/share-labels";
import { CloudSun, Gauge, Headphones, Maximize2, Minimize2, Mountain, Plane, Volume2, VolumeX, Wind, Share2, Check } from "lucide-react";
import type { Locale } from "../../lib/i18n";
import { getBest, recordAchievementEvent, recordBest } from "../../lib/games/records";
import { hasWebGL } from "../../lib/games/webgl";
import { reviewSkywardFlight } from "../../lib/games/skyward-atlas";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { celebrate } from "../../lib/games/celebration";
import { useCardTiltPro, MobileHapticsPro } from "../../lib/games/engine-suite-unified";
import { getSpriteUrl } from "../../lib/games/sprites";
import { createShareCardCanvas, copyShareCardToClipboard, downloadShareCard } from "../../lib/games/share-card";
import type { FlightResult, SkywardSceneCopy } from "./SkywardAtlasScene";

const REVIEW: Record<Locale, Record<"gates" | "distance" | "complete", string>> = {
  ko: { gates: "다음 비행: 첫 게이트 진입선을 먼저 잡으세요.", distance: "다음 비행: 자세를 안정시켜 항속 거리를 늘리세요.", complete: "게이트와 항속 모두 안정적입니다." },
  en: { gates: "Next flight: establish the first gate line.", distance: "Next flight: stabilize attitude and extend range.", complete: "Gate reading and range were both stable." },
  ja: { gates: "次の飛行：最初のゲートへの進入線を作る。", distance: "次の飛行：姿勢を安定させ航続距離を伸ばす。", complete: "ゲートと航続距離の両方が安定。" },
  zh: { gates: "下次飞行：先建立第一道航门的进场线。", distance: "下次飞行：稳定姿态并延长航程。", complete: "航门判断和航程都很稳定。" },
  fr: { gates: "Prochain vol : alignez la première porte.", distance: "Prochain vol : stabilisez l'assiette et prolongez la distance.", complete: "Portes et distance étaient stables." },
  es: { gates: "Próximo vuelo: alinea la primera puerta.", distance: "Próximo vuelo: estabiliza la actitud y amplía la distancia.", complete: "Puertas y distancia fueron estables." },
};

const Scene = lazy(() => import("./SkywardAtlasScene"));
const GAME_KEY = "skyward-atlas";
type Phase = "briefing" | "loading" | "playing" | "result" | "unavailable";

interface Copy {
  title: string; subtitle: string; start: string; again: string; loading: string;
  unavailable: string; best: string; score: string; result: string; controls: string;
  keys: string; touch: string; disclaimer: string;
  features: Array<{ title: string; body: string }>;
  scene: SkywardSceneCopy;
}

const sceneEn: SkywardSceneCopy = {
  altitude: "ALT", speed: "IAS", verticalSpeed: "V/S", heading: "HDG", throttle: "THR",
  fuel: "FUEL", gate: "GATES", cockpit: "COCKPIT", chase: "CHASE", soundOn: "AUDIO ON",
  soundOff: "AUDIO OFF", stall: "STALL — LOWER NOSE", terrain: "TERRAIN", time: "TIME",
  end: "END FLIGHT", cameraHint: "C changes view · drag to look around",
  tutorialThrottle: "Adjust throttle once with ↑/↓ or the on-screen lever.", tutorialControl: "Move pitch or roll with W/S or A/D.", tutorialGate: "Hold a steady line through the first gold gate.",
};
const localScenes: Partial<Record<Locale, SkywardSceneCopy>> = {
  ko: { ...sceneEn, altitude: "고도", speed: "대기속도", verticalSpeed: "승강률", heading: "방위", throttle: "출력", fuel: "연료", gate: "게이트", cockpit: "조종석", chase: "추적", soundOn: "오디오 켜짐", soundOff: "오디오 꺼짐", stall: "실속 — 기수를 내리세요", terrain: "지형", time: "시간", end: "비행 종료", cameraHint: "C 시점 전환 · 드래그로 둘러보기", tutorialThrottle: "↑/↓ 또는 화면 레버로 출력을 한 번 조절하세요.", tutorialControl: "W/S 또는 A/D로 기수나 롤을 움직이세요.", tutorialGate: "첫 금빛 게이트를 향해 자세를 유지하세요." },
  ja: { ...sceneEn, altitude: "高度", speed: "対気速度", verticalSpeed: "昇降率", heading: "方位", throttle: "出力", fuel: "燃料", gate: "ゲート", cockpit: "操縦席", chase: "追跡", soundOn: "音声 ON", soundOff: "音声 OFF", stall: "失速 — 機首を下げて", terrain: "地形", time: "時間", end: "飛行終了", cameraHint: "C 視点切替 · ドラッグで見回す", tutorialThrottle: "↑/↓または画面レバーで出力を一度調整。", tutorialControl: "W/SまたはA/Dでピッチかロールを動かす。", tutorialGate: "最初の金色ゲートへ姿勢を保つ。" },
  zh: { ...sceneEn, altitude: "高度", speed: "空速", verticalSpeed: "升降率", heading: "航向", throttle: "推力", fuel: "燃油", gate: "航门", cockpit: "驾驶舱", chase: "追随", soundOn: "音效开启", soundOff: "音效关闭", stall: "失速 — 压低机头", terrain: "地形", time: "时间", end: "结束飞行", cameraHint: "C 切换视角 · 拖动环顾", tutorialThrottle: "用↑/↓或屏幕推杆调一次推力。", tutorialControl: "用W/S或A/D改变俯仰或横滚。", tutorialGate: "保持姿态穿过第一个金色航门。" },
  fr: { ...sceneEn, altitude: "ALT", speed: "VITESSE", verticalSpeed: "V/S", heading: "CAP", throttle: "GAZ", fuel: "CARB", gate: "PORTES", cockpit: "COCKPIT", chase: "SUIVI", soundOn: "AUDIO ON", soundOff: "AUDIO OFF", stall: "DÉCROCHAGE — PIQUEZ", terrain: "RELIEF", time: "TEMPS", end: "FIN DU VOL", cameraHint: "C change la vue · glisser pour regarder", tutorialThrottle: "Réglez une fois les gaz avec ↑/↓ ou le levier.", tutorialControl: "Modifiez tangage ou roulis avec Z/S ou Q/D.", tutorialGate: "Gardez une trajectoire stable vers la première porte dorée." },
  es: { ...sceneEn, altitude: "ALT", speed: "VELOCIDAD", verticalSpeed: "V/S", heading: "RUMBO", throttle: "POT", fuel: "COMB", gate: "PUERTAS", cockpit: "CABINA", chase: "SEGUIMIENTO", soundOn: "AUDIO SÍ", soundOff: "AUDIO NO", stall: "PÉRDIDA — BAJA EL MORRO", terrain: "TERRENO", time: "TIEMPO", end: "FIN DEL VUELO", cameraHint: "C cambia vista · arrastra para mirar", tutorialThrottle: "Ajusta una vez la potencia con ↑/↓ o la palanca.", tutorialControl: "Mueve cabeceo o alabeo con W/S o A/D.", tutorialGate: "Mantén la línea hacia la primera puerta dorada." },
};

const COPY: Record<Locale, Copy> = {
  en: {
    title: "Skyward Atlas", subtitle: "Fly a responsive twin-prop through a living alpine atmosphere. Read the wind, skim cloud banks and thread mountain gates as daylight turns to night.",
    start: "Start engine", again: "Fly again", loading: "Building atmosphere and terrain…", unavailable: "WebGL is unavailable in this browser.",
    best: "Best flight", score: "Flight score", result: "Flight log", controls: "Flight controls",
    keys: "W/S pitch · A/D roll · Q/E yaw · ↑/↓ throttle · C view · drag camera",
    touch: "Use the on-screen yoke, rudder and throttle controls.",
    disclaimer: "Original browser entertainment — not for real flight training or navigation.",
    features: [
      { title: "Aerodynamic flight", body: "Lift, drag, density, stalls, coordinated bank turns and wind drift" },
      { title: "Living atmosphere", body: "Layered volumetric cloud shader, distance fog and a complete day–night cycle" },
      { title: "Procedural world", body: "Heightmap mountains, lakes, forests, runway lights and changing sun shadows" },
    ], scene: sceneEn,
  },
  ko: {} as Copy, ja: {} as Copy, zh: {} as Copy, fr: {} as Copy, es: {} as Copy,
};

const translated: Record<Exclude<Locale, "en">, Pick<Copy, "subtitle"|"start"|"again"|"loading"|"unavailable"|"best"|"score"|"result"|"controls"|"keys"|"touch"|"disclaimer"|"features">> = {
  ko: { subtitle: "반응성 좋은 쌍발 프로펠러기로 살아 움직이는 알프스 대기를 비행하세요. 바람을 읽고 구름층을 스치며 낮이 밤으로 바뀌는 산악 게이트를 통과하세요.", start: "엔진 시동", again: "다시 비행", loading: "대기와 지형을 생성하는 중…", unavailable: "이 브라우저에서는 WebGL을 사용할 수 없습니다.", best: "최고 비행", score: "비행 점수", result: "비행 일지", controls: "비행 조작", keys: "W/S 피치 · A/D 롤 · Q/E 요 · ↑/↓ 출력 · C 시점 · 드래그 카메라", touch: "화면의 조종간·러더·스로틀을 사용하세요.", disclaimer: "오리지널 브라우저 엔터테인먼트이며 실제 비행 훈련·항법용이 아니에요.", features: [{ title: "공기역학 비행", body: "양력·항력·대기 밀도·실속·선회·바람 편류" }, { title: "살아 있는 대기", body: "다층 볼류메트릭 구름 셰이더·거리 안개·낮밤 순환" }, { title: "절차형 세계", body: "높이맵 산맥·호수·숲·활주로 조명·태양 그림자" }] },
  ja: { subtitle: "反応性に優れた双発プロペラ機で、生きたアルプスの大気を飛行。風を読み、雲をかすめ、昼から夜へ変わる山岳ゲートを抜けよう。", start: "エンジン始動", again: "もう一度飛ぶ", loading: "大気と地形を生成中…", unavailable: "このブラウザではWebGLを利用できません。", best: "ベストフライト", score: "飛行スコア", result: "フライトログ", controls: "操縦方法", keys: "W/S ピッチ · A/D ロール · Q/E ヨー · ↑/↓ 出力 · C 視点", touch: "画面の操縦桿・ラダー・スロットルを使用。", disclaimer: "オリジナルのブラウザ娯楽作品。実際の飛行訓練・航法には使用できません。", features: [{ title: "空力飛行", body: "揚力・抗力・大気密度・失速・旋回・風偏流" }, { title: "生きた大気", body: "多層雲シェーダー、遠景霧、昼夜サイクル" }, { title: "生成世界", body: "山岳ハイトマップ、湖、森林、滑走路灯、太陽影" }] },
  zh: { subtitle: "驾驶灵敏的双发螺旋桨飞机穿越鲜活的高山大气。研判风向，掠过云层，在昼夜交替中穿越山间航门。", start: "启动引擎", again: "再次飞行", loading: "正在生成大气与地形…", unavailable: "此浏览器无法使用 WebGL。", best: "最佳飞行", score: "飞行得分", result: "飞行日志", controls: "飞行操作", keys: "W/S俯仰 · A/D横滚 · Q/E偏航 · ↑/↓推力 · C视角", touch: "使用屏幕操纵杆、方向舵和油门。", disclaimer: "原创浏览器娱乐作品，不可用于真实飞行训练或导航。", features: [{ title: "空气动力飞行", body: "升力、阻力、密度、失速、协调转弯与风偏" }, { title: "鲜活大气", body: "多层体积云着色器、远景雾与昼夜循环" }, { title: "程序世界", body: "高度图山脉、湖泊、森林、跑道灯与日照阴影" }] },
  fr: { subtitle: "Pilotez un bimoteur réactif dans une atmosphère alpine vivante. Lisez le vent, frôlez les nuages et traversez les portes tandis que le jour devient nuit.", start: "Démarrer", again: "Revoler", loading: "Création de l'atmosphère et du relief…", unavailable: "WebGL n'est pas disponible.", best: "Meilleur vol", score: "Score", result: "Journal de vol", controls: "Commandes", keys: "Z/S tangage · Q/D roulis · A/E lacet · ↑/↓ gaz · C vue", touch: "Utilisez le manche, le palonnier et les gaz à l'écran.", disclaimer: "Divertissement original — pas destiné à la formation ou navigation réelle.", features: [{ title: "Vol aérodynamique", body: "Portance, traînée, densité, décrochage, virages et dérive" }, { title: "Atmosphère vivante", body: "Nuages multicouches, brume et cycle jour-nuit" }, { title: "Monde procédural", body: "Montagnes, lacs, forêts, piste éclairée et ombres solaires" }] },
  es: { subtitle: "Pilota un bimotor de hélice por una atmósfera alpina viva. Lee el viento, roza las nubes y atraviesa puertas mientras el día se convierte en noche.", start: "Arrancar motor", again: "Volar de nuevo", loading: "Creando atmósfera y terreno…", unavailable: "WebGL no está disponible.", best: "Mejor vuelo", score: "Puntuación", result: "Registro de vuelo", controls: "Controles", keys: "W/S cabeceo · A/D alabeo · Q/E guiñada · ↑/↓ potencia · C vista", touch: "Usa la palanca, el timón y el acelerador en pantalla.", disclaimer: "Entretenimiento original; no sirve para entrenamiento ni navegación real.", features: [{ title: "Vuelo aerodinámico", body: "Sustentación, resistencia, densidad, pérdida, virajes y deriva" }, { title: "Atmósfera viva", body: "Nubes multicapa, niebla y ciclo día-noche" }, { title: "Mundo procedural", body: "Montañas, lagos, bosques, pista iluminada y sombras solares" }] },
};
for (const locale of ["ko", "ja", "zh", "fr", "es"] as const) {
  COPY[locale] = { ...COPY.en, ...translated[locale], title: "Skyward Atlas", scene: localScenes[locale] ?? sceneEn };
}

const FALLBACK_COPY: Record<Locale, { title: string; body: string; retry: string }> = {
  ko: { title: "3D 비행을 시작할 수 없습니다", body: "이 기기에서는 WebGL을 확인하지 못했습니다. 3D 장면은 내려받지 않았습니다. 그래픽 가속을 켠 뒤 다시 확인해 주세요.", retry: "다시 확인" },
  en: { title: "3D flight cannot start", body: "WebGL was not detected on this device, so the 3D scene was not downloaded. Enable graphics acceleration and try again.", retry: "Check again" },
  ja: { title: "3D飛行を開始できません", body: "WebGLを確認できないため、3Dシーンはダウンロードしていません。グラフィックアクセラレーションを有効にして再確認してください。", retry: "再確認" },
  zh: { title: "无法启动3D飞行", body: "此设备未检测到WebGL，因此没有下载3D场景。请开启图形加速后重试。", retry: "重新检查" },
  fr: { title: "Le vol 3D ne peut pas démarrer", body: "WebGL n’a pas été détecté; la scène 3D n’a donc pas été téléchargée. Activez l’accélération graphique puis réessayez.", retry: "Vérifier à nouveau" },
  es: { title: "No se puede iniciar el vuelo 3D", body: "No se detectó WebGL; la escena 3D no se descargó. Activa la aceleración gráfica y vuelve a intentarlo.", retry: "Comprobar de nuevo" },
};

const SOUND_KEY = "skyward_atlas_sound_muted";

export default function SkywardAtlas({ locale }: { locale: Locale }) {
  const copy = COPY[locale] ?? COPY.en;
  const fallback = FALLBACK_COPY[locale] ?? FALLBACK_COPY.en;
  const [phase, setPhase] = useState<Phase>("briefing");
  const [best, setBest] = useState(0);
  const [result, setResult] = useState<FlightResult | null>(null);
  const [audio, setAudio] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      return localStorage.getItem(SOUND_KEY) !== "true";
    } catch {
      return true;
    }
  });
  const audioRef = useRef<AudioContext | null>(null);
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({
    locale: (locale as any) || "ko",
  });

  const toggleAudio = useCallback(() => {
    setAudio((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_KEY, String(!next));
      } catch {
        // storage unavailable in hardened contexts
      }
      return next;
    });
  }, []);

  useEffect(() => { setBest(getBest(GAME_KEY)?.value ?? 0); }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        togglePortal();
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        toggleAudio();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [togglePortal, toggleAudio]);

  const start = useCallback(() => {
    MobileHapticsPro.selection();
    if (!hasWebGL()) { setPhase("unavailable"); return; }
    setPhase("loading");
    window.setTimeout(() => setPhase("playing"), 80);
  }, []);
  const [shareCardCopied, setShareCardCopied] = useState(false);

  const finish = useCallback((next: FlightResult) => {
    MobileHapticsPro.success();
    const previous = getBest(GAME_KEY)?.value ?? 0;
    const beat = next.score > previous;
    recordBest(GAME_KEY, next.score, "score", undefined, { trackPlay: false });
    recordAchievementEvent(GAME_KEY, "played");
    if (beat && next.score > 0) recordAchievementEvent(GAME_KEY, "personal-best");
    setResult(next); setBest(Math.max(previous, next.score)); setPhase("result");
    if (containerRef.current) celebrate(containerRef.current, { preset: "stardust" });
  }, [containerRef]);

  const handleShareCard = useCallback(async () => {
    if (!result) return;
    const canvas = createShareCardCanvas({
      title: "Skyward Atlas",
      subtitle: "Alpine Flight Simulator",
      score: `${result.score.toLocaleString()} PTS`,
      slug: "skyward-atlas",
      customStats: [
        { label: "Gates Cleared", value: `${result.gates}` },
        { label: "Flight Distance", value: `${Math.round(result.distance / 1000)} km` },
        { label: "High Score", value: `${best.toLocaleString()}` },
      ],
    });
    const ok = await copyShareCardToClipboard(canvas);
    if (ok) {
      setShareCardCopied(true);
      setTimeout(() => setShareCardCopied(false), 2000);
    } else {
      downloadShareCard(canvas, `skyward-atlas-${result.score}pts.png`);
    }
  }, [result, best]);
  return (
    <section
      ref={containerRef}
      data-game-surface
      className={`relative overflow-hidden select-none ${
        isImmersive
          ? "fixed inset-0 z-50 flex h-dvh w-screen flex-col items-center justify-center overflow-y-auto bg-background p-2"
          : "rounded-[2rem] border border-border bg-card shadow-xl"
      }`}
    >
      <div className="absolute right-4 top-4 z-40 flex items-center gap-2">
        <button
          type="button"
          onClick={toggleAudio}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card/85 text-foreground shadow-sm backdrop-blur transition hover:bg-muted"
          aria-label={audio ? copy.scene.soundOn : copy.scene.soundOff}
        >
          {audio ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </button>
        <button
          type="button"
          onClick={togglePortal}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card/85 text-foreground shadow-sm backdrop-blur transition hover:bg-muted"
          aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
        >
          {isImmersive ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>

      {phase === "playing" ? (
        <Suspense fallback={<div className="grid min-h-[70vh] place-items-center">{copy.loading}</div>}>
          <Scene copy={copy.scene} audioEnabled={audio} onToggleAudio={toggleAudio} onFinish={finish} audioRef={audioRef} />
        </Suspense>
      ) : (
        <div className="relative isolate min-h-[680px] overflow-hidden p-6 sm:p-12">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_75%_12%,#fff_0,transparent_35%),linear-gradient(145deg,#d8e8e6,#f6f0e1_55%,#c8b68f)]" />
          <div className="mx-auto max-w-5xl">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-foreground/15 bg-white/70 px-4 py-2 text-xs font-bold tracking-[.18em]"><Plane size={16}/> ALPINE FLIGHT / ORIGINAL</div>
            <h2 className="max-w-3xl text-5xl font-black tracking-[-.05em] text-foreground sm:text-7xl">{copy.title}</h2>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-foreground/80">{copy.subtitle}</p>
            {phase === "unavailable" && <div role="alert" className="mt-6 max-w-2xl rounded-2xl border border-warning bg-warning/10 p-4 text-warning-foreground"><p className="font-black">{fallback.title}</p><p className="mt-1 text-sm leading-6">{fallback.body}</p></div>}
            <div className="mt-8 flex flex-wrap gap-3">
              <button onClick={start} className="rounded-full bg-primary px-7 py-4 font-bold text-primary-foreground shadow-lg hover:bg-primary/90 transition-colors">{phase === "result" ? copy.again : phase === "unavailable" ? fallback.retry : copy.start}</button>
              <div className="rounded-full border border-border bg-card/70 px-6 py-4 font-semibold">{copy.best}: {best.toLocaleString()}</div>
            </div>
            {result && (
              <div role="status" aria-live="polite" className="mt-6 max-w-md rounded-3xl bg-white/75 p-6 backdrop-blur space-y-3">
                <div className="flex items-center gap-3">
                  <img
                    src={getSpriteUrl("trophy", 64)}
                    alt="Flight result"
                    className="size-12 animate-bounce drop-shadow"
                  />
                  <div>
                    <div className="text-sm font-bold uppercase tracking-widest text-muted-foreground">{copy.result}</div>
                    <div className="text-4xl font-black text-foreground">{result.score.toLocaleString()}</div>
                  </div>
                </div>
                <div className="text-sm text-muted-foreground">{result.gates} gates · {Math.round(result.distance / 1000)} km</div>
                <p className="text-sm font-bold text-primary">{REVIEW[locale][reviewSkywardFlight(result)]}</p>
                <button
                  type="button"
                  onClick={handleShareCard}
                  className="flex min-h-11 items-center gap-1.5 rounded-full border border-primary/50 bg-primary/20 px-5 text-sm font-bold text-primary shadow-xs hover:bg-primary/30 transition-colors"
                  title={shareCardLabel(locale, shareCardCopied)}
                >
                  {shareCardCopied ? <Check className="size-4" /> : <Share2 className="size-4" />}
                  <span>{shareCardLabel(locale, shareCardCopied)}</span>
                </button>
              </div>
            )}
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {[Gauge, CloudSun, Mountain].map((Icon, index) => <article key={copy.features[index].title} className="rounded-3xl border border-white bg-white/60 p-6 backdrop-blur"><Icon className="mb-5" /><h2 className="font-black">{copy.features[index].title}</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{copy.features[index].body}</p></article>)}
            </div>
            <div className="mt-8 grid gap-4 rounded-3xl bg-foreground p-6 text-background sm:grid-cols-[1fr_auto]">
              <div><h2 className="flex items-center gap-2 font-bold"><Wind size={18}/>{copy.controls}</h2><p className="mt-2 text-sm text-background/80">{copy.keys}</p><p className="mt-1 text-sm text-background/70">{copy.touch}</p></div>
              <Headphones className="self-center text-background/70"/>
            </div>
            <p className="mt-5 text-xs text-muted-foreground">{copy.disclaimer}</p>
          </div>
        </div>
      )}
    </section>
  );
}
