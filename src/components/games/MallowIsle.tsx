import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { BookOpen, CloudSun, Lightbulb, PawPrint, Sparkles, Sprout, Maximize2, Minimize2, Camera, Check } from "lucide-react";
import { hasWebGL } from "../../lib/games/webgl";
import type { Locale } from "../../lib/i18n";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { useCardTiltPro, MobileHapticsPro } from "../../lib/games/engine-suite-unified";
import { MALLOW_ISLE_UI_SPRITES } from "../../lib/games/sprites";
import { isleGoalText } from "../../lib/games/mallow-isle-goals";
import { ISLANDS, QUEST_STEPS, loadIdle } from "../../lib/games/mallow-isle-idle";
import { readMallowMuted, writeMallowMuted } from "../../lib/games/mallow-isle-sfx";
import { createShareCardCanvas, copyShareCardToClipboard, downloadShareCard } from "../../lib/games/share-card";
import { MALLOW_ART } from "../../lib/games/mallow-isle-art";
import { loadIdleText, type IdleText } from "../../lib/games/mallow-isle-text";
import type { MallowSceneCopy } from "./MallowIsleScene";

const Scene = lazy(() => import("./MallowIsleScene"));

function TiltMallowButton({ children, className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { transformCss, onPointerMove, onPointerLeave } = useCardTiltPro();
  return (
    <button
      style={{ '--card-tilt': transformCss } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={`transform-(--card-tilt) will-change-transform ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

interface Copy {
  eyebrow: string;
  title: string;
  subtitle: string;
  start: string;
  loading: string;
  unavailable: string;
  localOnly: string;
  /** Progress on the title card: lighthouses lit so far. */
  lights: (n: number, of: number) => string;
  features: Array<{ title: string; body: string }>;
  scene: MallowSceneCopy;
}

const COPY: Record<Locale, Copy> = {
  ko: {
    eyebrow: "SOFT ISLAND LIFE / ORIGINAL 3D BROWSER GAME",
    title: "Mallow Isle",
    subtitle: "안개에 불이 꺼진 여덟 섬의 등대를 하나씩 켜 보세요. 섬은 자리를 비운 사이에도 자라고, 이웃들은 의뢰와 편지를 들고 기다려요.",
    start: "섬으로 가기",
    loading: "구름과 풀바람을 불러오는 중…",
    unavailable: "이 브라우저에서는 WebGL을 쓸 수 없어서 3D 섬을 열 수 없어요.",
    localOnly: "가입 없이 바로 · 진행은 이 브라우저에 저장돼요",
    lights: (n, of) => `등대 ${n}/${of}`,
    features: [
      { title: "자리를 비워도 자라는 섬", body: "당근부터 무지개 잼까지 24가지를 키워요. 돌아오면 이웃들이 모아 둔 것을 받아요." },
      { title: "여덟 섬의 이야기", body: "의뢰 48개를 들어주며 등대를 켜고, 할머니가 남긴 쪽지를 따라가요." },
      { title: "모으는 재미 56가지", body: "나비, 조개, 깃털, 보석을 모아 도감을 채워요. 꽃과 나무로 첫 섬을 직접 꾸밀 수도 있어요." },
    ],
    scene: {
      islandName: "MALLOW ISLE", cozy: "포근함", day: "DAY", breeze: "산들바람", saved: "자동 저장", soundOn: "소리 켜기", soundOff: "소리 끄기",
      reset: "새 섬", resetConfirm: "현재 섬 꾸미기를 지우고 처음 모습으로 돌아갈까요?",
      walkHint: "WASD/화살표로 걷고, 드래그로 둘러보고, 휠로 가까이 보세요.",
      sculptHint: "섬 표면을 누르거나 드래그해 선택한 도구를 사용하세요.",
      tools: { roam: "산책", raise: "올리기", lower: "내리기", tree: "나무", flowers: "꽃", bench: "벤치", erase: "치우기" },
      descriptions: {
        roam: "낮은 3인칭 카메라로 토끼와 함께 섬을 산책해요.",
        raise: "둥근 브러시로 땅을 포근하게 들어 올려요.",
        lower: "땅을 부드럽게 눌러 오솔길과 낮은 터를 만들어요.",
        tree: "바람에 흔들리는 파스텔 나무를 심어요.",
        flowers: "색색의 작은 들꽃 무리를 심어요.",
        bench: "동물 이웃이 쉬어 갈 아늑한 벤치를 놓아요.",
        erase: "가장 가까운 장식을 조심스럽게 치워요.",
      },
      notices: { shaped: "섬이 말랑하게 빚어졌어요", placed: "포근함이 한 조각 늘었어요", erased: "장식을 정리했어요", crowded: "조금 더 넓은 자리를 골라주세요", shoreline: "물가는 그대로 두어 파도를 지켜요", full: "섬이 가득 찼어요" },
    },
  },
  en: {
    eyebrow: "SOFT ISLAND LIFE / ORIGINAL 3D BROWSER GAME",
    title: "Mallow Isle",
    subtitle: "Light the lighthouses of eight foggy islands, one by one. The islands keep growing while you're away, and the neighbours wait with requests and letters.",
    start: "Go to the island",
    loading: "Calling in clouds and meadow breezes…",
    unavailable: "WebGL is unavailable in this browser, so the 3D island cannot start.",
    localOnly: "No sign-up · progress is saved in this browser",
    lights: (n, of) => `Lighthouses ${n}/${of}`,
    features: [
      { title: "Islands that grow without you", body: "Raise 24 goods, from carrots to rainbow jam, and collect what the neighbours gathered when you come back." },
      { title: "A story across eight islands", body: "Help with 48 requests, light the lighthouses and follow the notes Grandma left behind." },
      { title: "56 things to find", body: "Fill the book with butterflies, shells, feathers and gems. You can also decorate the first island by hand." },
    ],
    scene: {
      islandName: "MALLOW ISLE", cozy: "Cozy", day: "DAY", breeze: "Breeze", saved: "Auto-saved", soundOn: "Turn sound on", soundOff: "Turn sound off",
      reset: "New island", resetConfirm: "Erase your island changes and return to the original little island?",
      walkHint: "Walk with WASD/arrows, drag to look around, and use the wheel to come closer.",
      sculptHint: "Press or drag across the island surface to use your selected tool.",
      tools: { roam: "Roam", raise: "Raise", lower: "Lower", tree: "Tree", flowers: "Flowers", bench: "Bench", erase: "Tidy" },
      descriptions: {
        roam: "Walk the island with your rabbit in a low third-person view.",
        raise: "Lift the ground with a soft, round sculpting brush.",
        lower: "Press the earth down gently to make paths and little clearings.",
        tree: "Plant a pastel tree that sways in the sea breeze.",
        flowers: "Tuck a small cluster of colorful meadow flowers into the grass.",
        bench: "Place a cozy resting spot for your animal neighbors.",
        erase: "Carefully remove the decoration closest to your pointer.",
      },
      notices: { shaped: "The island feels a little softer", placed: "One more cozy detail", erased: "That spot is tidy again", crowded: "Choose a roomier patch of grass", shoreline: "The shoreline stays gentle for the waves", full: "The island is full" },
    },
  },
  ja: {
    eyebrow: "SOFT ISLAND LIFE / ORIGINAL 3D BROWSER GAME",
    title: "Mallow Isle",
    subtitle: "霧の中で明かりの消えた八つの島の灯台を、ひとつずつともしましょう。留守のあいだも島は育ち、住民たちが依頼や手紙を持って待っています。",
    start: "島へ行く",
    loading: "雲と草原の風を呼んでいます…",
    unavailable: "このブラウザではWebGLを利用できないため、3Dの島を開始できません。",
    localOnly: "登録なしですぐ遊べます · 進み具合はこのブラウザに保存",
    lights: (n, of) => `灯台 ${n}/${of}`,
    features: [
      { title: "留守のあいだも育つ島", body: "ニンジンから虹のジャムまで24種類を育てます。戻ってきたら、住民たちが集めておいた分を受け取りましょう。" },
      { title: "八つの島の物語", body: "48の依頼に応えて灯台をともし、おばあちゃんが残したメモをたどります。" },
      { title: "集める楽しみ56種類", body: "チョウ、貝、羽根、宝石で図鑑を埋めましょう。最初の島は花や木で自由に飾れます。" },
    ],
    scene: {
      islandName: "MALLOW ISLE", cozy: "居心地", day: "DAY", breeze: "そよ風", saved: "自動保存", soundOn: "サウンドをオン", soundOff: "サウンドをオフ",
      reset: "新しい島", resetConfirm: "島の飾り付けを消して、最初の小島に戻しますか？",
      walkHint: "WASD/矢印で歩き、ドラッグで見回し、ホイールで近づけます。",
      sculptHint: "島の表面を押すかドラッグして、選んだ道具を使います。",
      tools: { roam: "散歩", raise: "盛る", lower: "下げる", tree: "木", flowers: "花", bench: "ベンチ", erase: "片付け" },
      descriptions: {
        roam: "低い三人称視点で子うさぎと島を散歩します。",
        raise: "丸く柔らかなブラシで地面を持ち上げます。",
        lower: "地面をやさしく下げて小道や広場を作ります。",
        tree: "潮風に揺れるパステルの木を植えます。",
        flowers: "色とりどりの小さな野花を植えます。",
        bench: "動物の隣人が休めるベンチを置きます。",
        erase: "ポインターに一番近い飾りを丁寧に片付けます。",
      },
      notices: { shaped: "島が少しふんわりしました", placed: "心地よさがひとつ増えました", erased: "きれいに片付きました", crowded: "もう少し広い草地を選んでください", shoreline: "波のために水辺はそのままにします", full: "島がいっぱいです" },
    },
  },
  zh: {
    eyebrow: "SOFT ISLAND LIFE / ORIGINAL 3D BROWSER GAME",
    title: "Mallow Isle",
    subtitle: "八座小岛的灯塔在雾中熄灭了，把它们一座座点亮吧。你不在的时候，岛上的东西也会继续生长，邻居们会带着委托和信等你回来。",
    start: "去岛上",
    loading: "正在唤来云朵与草甸微风…",
    unavailable: "此浏览器无法使用 WebGL，不能启动3D岛屿。",
    localOnly: "无需注册 · 进度保存在本浏览器中",
    lights: (n, of) => `灯塔 ${n}/${of}`,
    features: [
      { title: "你不在也会生长的小岛", body: "从胡萝卜到彩虹果酱，共有24种东西可以种养。回来时，领取邻居们替你收好的收获。" },
      { title: "八座小岛的故事", body: "完成48个委托，点亮灯塔，跟着奶奶留下的字条一路找下去。" },
      { title: "56种收集乐趣", body: "收集蝴蝶、贝壳、羽毛和宝石，填满图鉴。第一座小岛还可以用花和树亲手布置。" },
    ],
    scene: {
      islandName: "MALLOW ISLE", cozy: "温馨", day: "DAY", breeze: "微风", saved: "已自动保存", soundOn: "开启声音", soundOff: "关闭声音",
      reset: "新岛屿", resetConfirm: "要清除岛屿布置并回到最初的小岛吗？",
      walkHint: "用WASD/方向键行走，拖动环顾四周，滚轮拉近视角。",
      sculptHint: "按住或拖过岛屿表面，使用当前选择的工具。",
      tools: { roam: "散步", raise: "抬高", lower: "压低", tree: "树木", flowers: "鲜花", bench: "长椅", erase: "整理" },
      descriptions: {
        roam: "用低位第三人称视角陪小兔漫步岛屿。",
        raise: "用柔软圆形笔刷抬高地面。",
        lower: "轻轻压低土地，做出小路与空地。",
        tree: "种下会随海风摇摆的粉彩树木。",
        flowers: "在草地里种一小簇缤纷野花。",
        bench: "为动物邻居放置舒适的休息长椅。",
        erase: "小心移除离指针最近的装饰。",
      },
      notices: { shaped: "岛屿又柔软了一点", placed: "又多了一处温馨细节", erased: "这里整理好了", crowded: "请选择更宽敞的草地", shoreline: "让海岸保持柔和，留给浪花", full: "小岛已经放满了" },
    },
  },
  fr: {
    eyebrow: "SOFT ISLAND LIFE / ORIGINAL 3D BROWSER GAME",
    title: "Mallow Isle",
    subtitle: "Rallumez un à un les phares de huit îles perdues dans la brume. Les îles poussent même en votre absence, et les voisins vous attendent avec des demandes et des lettres.",
    start: "Aller sur l'île",
    loading: "Les nuages et la brise arrivent…",
    unavailable: "WebGL n'est pas disponible dans ce navigateur : l'île 3D ne peut pas démarrer.",
    localOnly: "Sans inscription · la partie est gardée dans ce navigateur",
    lights: (n, of) => `Phares ${n}/${of}`,
    features: [
      { title: "Des îles qui poussent sans vous", body: "Faites pousser 24 produits, des carottes à la confiture d'arc-en-ciel, et récupérez à votre retour ce que les voisins ont ramassé." },
      { title: "Une histoire sur huit îles", body: "Répondez à 48 demandes, rallumez les phares et suivez les mots laissés par Mamie." },
      { title: "56 trouvailles à réunir", body: "Remplissez l'album de papillons, coquillages, plumes et pierres. La première île se décore aussi à la main." },
    ],
    scene: {
      islandName: "MALLOW ISLE", cozy: "Douceur", day: "JOUR", breeze: "Brise", saved: "Sauvegardé", soundOn: "Activer le son", soundOff: "Couper le son",
      reset: "Nouvelle île", resetConfirm: "Effacer vos changements et retrouver le petit îlot d'origine ?",
      walkHint: "Marchez avec ZQSD/flèches, glissez pour regarder et utilisez la molette pour vous rapprocher.",
      sculptHint: "Appuyez ou glissez sur la surface de l'île pour utiliser l'outil sélectionné.",
      tools: { roam: "Flâner", raise: "Monter", lower: "Baisser", tree: "Arbre", flowers: "Fleurs", bench: "Banc", erase: "Ranger" },
      descriptions: {
        roam: "Promenez votre lapin avec une caméra basse à la troisième personne.",
        raise: "Soulevez le terrain avec une brosse ronde et douce.",
        lower: "Abaissez délicatement la terre pour tracer chemins et clairières.",
        tree: "Plantez un arbre pastel qui oscille dans la brise marine.",
        flowers: "Installez une petite touffe de fleurs sauvages colorées.",
        bench: "Créez une halte confortable pour vos voisins animaux.",
        erase: "Retirez avec soin la décoration la plus proche du pointeur.",
      },
      notices: { shaped: "L'île est encore plus moelleuse", placed: "Un détail douillet de plus", erased: "Cet endroit est rangé", crowded: "Choisissez un coin d'herbe plus spacieux", shoreline: "Le rivage reste doux pour les vagues", full: "L'île est pleine" },
    },
  },
  es: {
    eyebrow: "SOFT ISLAND LIFE / ORIGINAL 3D BROWSER GAME",
    title: "Mallow Isle",
    subtitle: "Enciende uno a uno los faros de ocho islas perdidas en la niebla. Las islas siguen creciendo cuando no estás, y los vecinos te esperan con encargos y cartas.",
    start: "Ir a la isla",
    loading: "Llamando a las nubes y la brisa…",
    unavailable: "WebGL no está disponible en este navegador, así que la isla 3D no puede empezar.",
    localOnly: "Sin registro · la partida se guarda en este navegador",
    lights: (n, of) => `Faros ${n}/${of}`,
    features: [
      { title: "Islas que crecen sin ti", body: "Cultiva 24 productos, de zanahorias a mermelada de arcoíris, y recoge al volver lo que han guardado los vecinos." },
      { title: "Una historia en ocho islas", body: "Atiende 48 encargos, enciende los faros y sigue las notas que dejó la abuela." },
      { title: "56 hallazgos por reunir", body: "Llena el álbum de mariposas, conchas, plumas y gemas. La primera isla también se decora a mano." },
    ],
    scene: {
      islandName: "MALLOW ISLE", cozy: "Calidez", day: "DÍA", breeze: "Brisa", saved: "Guardado automático", soundOn: "Activar sonido", soundOff: "Desactivar sonido",
      reset: "Nueva isla", resetConfirm: "¿Borrar tus cambios y volver a la pequeña isla original?",
      walkHint: "Camina con WASD/flechas, arrastra para mirar y usa la rueda para acercarte.",
      sculptHint: "Pulsa o arrastra sobre la superficie de la isla para usar la herramienta elegida.",
      tools: { roam: "Pasear", raise: "Elevar", lower: "Bajar", tree: "Árbol", flowers: "Flores", bench: "Banco", erase: "Ordenar" },
      descriptions: {
        roam: "Recorre la isla con tu conejo desde una cámara baja en tercera persona.",
        raise: "Eleva el terreno con un pincel redondo y suave.",
        lower: "Baja la tierra con cuidado para crear caminos y claros.",
        tree: "Planta un árbol pastel que se mece con la brisa marina.",
        flowers: "Añade un pequeño grupo de flores silvestres de colores.",
        bench: "Coloca un rincón de descanso para tus vecinos animales.",
        erase: "Retira con cuidado la decoración más cercana al puntero.",
      },
      notices: { shaped: "La isla está un poco más mullida", placed: "Un detalle acogedor más", erased: "Este rincón vuelve a estar ordenado", crowded: "Elige una zona de hierba más amplia", shoreline: "La costa se queda suave para las olas", full: "La isla está llena" },
    },
  },
};

export default function MallowIsle({ locale }: { locale: Locale }) {
  const copy = COPY[locale] ?? COPY.en;
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: (locale as any) || 'en' });
  const words = isleGoalText(locale);
  // The island scene (three.js) mounts at the first press, so the page does not pay for it on load.
  // Until then the board shows the island poster with the title state over it (indie bar 4).
  const [started, setStarted] = useState(false);
  const [idleText, setIdleText] = useState<IdleText | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  // Sound is on but quiet by default; a mute is remembered and also silences the ambience.
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [lightsLit, setLightsLit] = useState(0);
  const [shareCardCopied, setShareCardCopied] = useState(false);

  useEffect(() => {
    setAudioEnabled(!readMallowMuted());
    setLightsLit(Math.floor(loadIdle(Date.now(), 1).quest / QUEST_STEPS));
  }, []);

  const handleShareCard = useCallback(async () => {
    try {
      const canvas = createShareCardCanvas({
        title: "Mallow Isle",
        subtitle: copy.start,
        score: "COZY ISLAND",
        slug: "mallow-isle",
        customStats: [
          { label: "Island", value: "Mallow Isle" },
          { label: "Lighthouses", value: `${lightsLit}/${ISLANDS.length}` },
        ],
      });
      const ok = await copyShareCardToClipboard(canvas);
      if (ok) {
        setShareCardCopied(true);
        setTimeout(() => setShareCardCopied(false), 2000);
      } else {
        downloadShareCard(canvas, "mallow-isle.png");
      }
    } catch {}
  }, [copy.start, lightsLit]);

  const begin = useCallback(() => {
    if (!hasWebGL()) {
      setUnsupported(true);
      MobileHapticsPro.error();
      return;
    }
    MobileHapticsPro.success();
    setStarted(true);
    // The words come with the scene; if the network drops them, the poster stays and can be pressed again.
    loadIdleText(locale).then(setIdleText, () => setStarted(false));
    // On a laptop the tools sit below the fold: bring the whole board into view.
    if (!isImmersive) containerRef.current?.scrollIntoView({ block: "start" });
  }, [containerRef, isImmersive, locale]);

  const toggleAudio = useCallback(() => {
    MobileHapticsPro.click();
    setAudioEnabled((value) => {
      writeMallowMuted(value);
      return !value;
    });
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <section
        ref={containerRef}
        className={`relative scroll-mt-20 overflow-hidden border border-border bg-card shadow-xl select-none ${
          isImmersive ? "fixed inset-0 z-50 w-screen h-dvh p-2 sm:p-4 flex flex-col justify-between m-0 rounded-none border-none" : "rounded-2xl"
        }`}
      >
        <div className="flex items-center justify-between p-1.5 sm:p-2 border-b border-border/50 bg-background/80 backdrop-blur-sm">
          <div className="flex items-center gap-2 pl-1">
            <PawPrint className="size-4 text-primary" />
            <span className="text-xs font-black tracking-wide text-foreground">{copy.title}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleShareCard}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-bold text-foreground hover:bg-muted transition"
              aria-label={shareCardCopied ? words.copied : words.share}
              title={words.share}
            >
              {shareCardCopied ? <Check className="size-4 text-primary" /> : <Camera className="size-4" />}
              <span className="hidden sm:inline">{shareCardCopied ? words.copied : words.share}</span>
            </button>
            <button
              type="button"
              onClick={togglePortal}
              aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
              title={`${isImmersive ? portalLabels.exit : portalLabels.enter} (F)`}
              className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-border bg-card text-foreground hover:bg-muted transition"
            >
              {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </button>
          </div>
        </div>
        <div className={isImmersive ? "relative flex-1 min-h-0 w-full" : "relative h-[calc(100dvh-11rem)] min-h-125 max-h-230 w-full sm:h-[min(78vh,calc(100dvh-9.5rem))] sm:min-h-120"}>
          {started && idleText ? (
            <Suspense
              fallback={(
                <div className="grid h-full place-items-center bg-muted/60 px-6 text-center text-foreground">
                  <div>
                    <Sparkles className="mx-auto size-8 motion-safe:animate-pulse text-primary" aria-hidden="true" />
                    <p className="mt-4 text-xs font-black uppercase tracking-widest">{copy.loading}</p>
                  </div>
                </div>
              )}
            >
              <Scene idleText={idleText} copy={copy.scene} locale={locale} audioEnabled={audioEnabled} onToggleAudio={toggleAudio} />
            </Suspense>
          ) : (
            <div className="absolute inset-0" data-mallow-title>
              <img
                src="/games/mallow-isle-social.png"
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
                width="1200"
                height="630"
                loading="eager"
              />
              <button
                type="button"
                onClick={begin}
                className="absolute inset-0 cursor-pointer bg-linear-to-b from-card/10 via-transparent to-foreground/25"
                aria-label={copy.start}
                tabIndex={-1}
              />
              <div className="pointer-events-none absolute inset-x-3 top-3 flex justify-center sm:top-8">
                <div
                  className="pointer-events-auto w-full max-w-md rounded-2xl border-2 border-(--mi-blush) bg-(--mi-cream)/95 p-4 text-(--mi-ink) shadow-xl backdrop-blur-md sm:p-6"
                  style={{
                    "--mi-cream": MALLOW_ART.palette.cream,
                    "--mi-ink": MALLOW_ART.palette.ink,
                    "--mi-moss": MALLOW_ART.palette.moss,
                    "--mi-sage": MALLOW_ART.palette.sage,
                    "--mi-sage-edge": MALLOW_ART.palette.sageEdge,
                    "--mi-blush": MALLOW_ART.palette.blush,
                  } as React.CSSProperties}
                >
                  <div className="flex items-center gap-2">
                    <img src={MALLOW_ISLE_UI_SPRITES.mallow} alt="" className="size-10 object-contain drop-shadow" />
                    <p className="text-xs font-black uppercase tracking-widest text-(--mi-moss)">{copy.lights(lightsLit, ISLANDS.length)}</p>
                  </div>
                  <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">{copy.title}</h2>
                  <p className="mt-2 text-sm leading-6 text-(--mi-moss)">{copy.subtitle}</p>
                  <TiltMallowButton
                    type="button"
                    onClick={begin}
                    className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-(--mi-sage-edge) bg-(--mi-sage) px-6 py-3 text-sm font-black text-(--mi-ink) shadow-lg transition hover:opacity-90 active:scale-95 sm:w-auto"
                  >
                    <PawPrint className="size-4" aria-hidden="true" />
                    <span>{copy.start}</span>
                  </TiltMallowButton>
                  <p className="mt-3 text-xs font-semibold text-(--mi-moss)">{copy.localOnly}</p>
                  {unsupported && (
                    <p role="alert" className="mt-3 border-l-4 border-destructive bg-destructive/10 px-3 py-2 text-sm font-bold text-destructive">
                      {copy.unavailable}
                    </p>
                  )}
                </div>
              </div>
              <div className="pointer-events-none absolute bottom-3 left-3 hidden items-center gap-2 rounded-xl border border-border bg-card/85 px-3 py-2 text-xs font-black text-foreground shadow-lg backdrop-blur-md sm:flex">
                <CloudSun className="size-4 text-warning" aria-hidden="true" />
                <span>soft-painted · procedural · local-first</span>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="grid overflow-hidden rounded-2xl border border-border bg-card sm:grid-cols-3">
        {copy.features.map((feature, index) => {
          const Icon = [Sprout, Lightbulb, BookOpen][index] ?? Sprout;
          return (
            <article
              key={feature.title}
              className={`p-5 sm:p-6 ${index > 0 ? "border-t border-border sm:border-l sm:border-t-0" : ""}`}
            >
              <Icon className="size-5 text-primary" strokeWidth={2} aria-hidden="true" />
              <h3 className="mt-3 text-sm font-black text-foreground">{feature.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{feature.body}</p>
            </article>
          );
        })}
      </div>
    </div>
  );
}
