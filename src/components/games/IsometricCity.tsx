import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { Building2, CloudSun, Maximize2, Minimize2, Route, Sparkles, Users, Share2, Check } from "lucide-react";
import { useThrottle } from "../../hooks/_oiyo-shared/useThrottle";
import { hasWebGL } from "../../lib/games/webgl";
import type { Locale } from "../../lib/i18n";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import {
  createShareCardCanvas,
  copyShareCardToClipboard,
  downloadShareCard,
} from "../../lib/games/share-card";
import { useCardTiltPro, MobileHapticsPro } from "../../lib/games/engine-suite-unified";
import { ISOMETRIC_CITY_UI_SPRITES } from "../../lib/games/sprites";
import type { IsometricCitySceneCopy } from "./IsometricCityScene";
import { pickText } from "../../lib/games/pick-text";

function TiltCityButton({
  children,
  onClick,
  className = "",
  disabled = false,
  title,
  ariaLabel,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();

  return (
    <button
      type="button"
      title={title}
      aria-label={ariaLabel || title}
      onClick={() => {
        triggerPop(0.12);
        onClick?.();
      }}
      disabled={disabled}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={`transition-all duration-150 transform-(--card-tilt) will-change-transform ${className}`}
      style={{ "--card-tilt": transformCss || "none" } as React.CSSProperties}
    >
      {children}
    </button>
  );
}

const Scene = lazy(() => import("./IsometricCityScene"));

interface Copy {
  eyebrow: string;
  title: string;
  subtitle: string;
  start: string;
  loading: string;
  unavailable: string;
  localOnly: string;
  features: Array<{ title: string; body: string }>;
  scene: IsometricCitySceneCopy;
}

const COPY: Record<Locale, Copy> = {
  ko: {
    eyebrow: "CITY SYSTEMS / ORIGINAL 3D BROWSER GAME",
    title: "Isometric City",
    subtitle: "도로를 잇고 주거·상업·공원을 배치해 작은 도시를 살아 있는 대도시로 키우세요. 시민, 전력, 일자리와 교통 흐름이 실시간으로 맞물려요.",
    start: "도시 계획 시작",
    loading: "도시 지형과 교통망을 준비하는 중…",
    unavailable: "이 브라우저에서는 WebGL을 사용할 수 없어 3D 도시를 시작할 수 없습니다.",
    localOnly: "계정 없이 플레이 · 도시는 이 브라우저에만 자동 저장",
    features: [
      { title: "정밀한 격자 건설", body: "실시간 배치 미리보기, 도로 인접 규칙, 업그레이드와 철거" },
      { title: "살아 있는 이동망", body: "A* 도로 경로를 따라 움직이는 고밀도 차량·보행자" },
      { title: "시간과 날씨", body: "낮과 밤, 비와 안개, 가로등과 창문 네온 조명" },
    ],
    scene: {
      cityName: "ISOMETRIC CITY", funds: "예산", population: "인구", jobs: "일자리", power: "전력", happiness: "행복도",
      day: "DAY", clear: "맑음", rain: "비", fog: "안개", saved: "자동 저장", reset: "새 도시", resetConfirm: "현재 도시를 지우고 다시 시작할까요?",
      tools: { road: "도로", residential: "주거", commercial: "상업", park: "공원", civic: "공공", power: "전력", bulldoze: "철거" },
      descriptions: {
        road: "구역을 연결하고 이동 흐름을 만듭니다.", residential: "시민이 살 집과 인구 수용력을 만듭니다.", commercial: "일자리와 세수를 만듭니다.",
        park: "행복도를 높이고 빗물을 흡수합니다.", civic: "공공 서비스와 일자리를 제공합니다.", power: "도시 전체에 전력을 공급합니다.", bulldoze: "건물 또는 도로를 철거하고 일부 비용을 돌려받습니다.",
      },
      place: "배치", rotate: "드래그 회전 · 휠 확대", needsRoad: "건물은 도로 옆에 배치하세요.", occupied: "이미 사용 중인 칸입니다.", empty: "철거할 대상이 없어요.",
      insufficient: "예산이 부족합니다.", built: "건설 완료", demolished: "철거 완료", selected: "선택한 구역", level: "레벨", upgrade: "업그레이드",
      maxLevel: "최고 레벨", noSelection: "도시를 클릭해 구역을 살펴보세요.", connected: "연결 도로", congestion: "혼잡도", balance: "시간당 수지",
      citizens: "시민", capacity: "수용", pause: "일시정지", play: "재생", fast: "빠르게", night: "밤으로", dayTime: "낮으로", tiltShift: "틸트시프트", sound: "소리",
    },
  },
  en: {
    eyebrow: "CITY SYSTEMS / ORIGINAL 3D BROWSER GAME",
    title: "Isometric City",
    subtitle: "Connect roads and place homes, commerce and parks to grow a pocket town into a living metropolis. Citizens, power, jobs and traffic respond in real time.",
    start: "Start city planning",
    loading: "Preparing terrain and transport networks…",
    unavailable: "WebGL is unavailable in this browser, so the 3D city cannot start.",
    localOnly: "No account · your city auto-saves only in this browser",
    features: [
      { title: "Precise grid building", body: "Live placement preview, road frontage, upgrades and demolition" },
      { title: "Living mobility", body: "Dense vehicle and pedestrian flows following A* road routes" },
      { title: "Time and weather", body: "Day, night, rain and fog with streetlights and neon windows" },
    ],
    scene: {
      cityName: "ISOMETRIC CITY", funds: "Funds", population: "Population", jobs: "Jobs", power: "Power", happiness: "Happiness",
      day: "DAY", clear: "Clear", rain: "Rain", fog: "Fog", saved: "Auto-saved", reset: "New city", resetConfirm: "Erase this city and begin again?",
      tools: { road: "Road", residential: "Homes", commercial: "Commerce", park: "Park", civic: "Civic", power: "Power", bulldoze: "Bulldoze" },
      descriptions: {
        road: "Connect districts and carry movement.", residential: "Create homes and population capacity.", commercial: "Create jobs and tax revenue.",
        park: "Lift happiness and absorb stormwater.", civic: "Provide public services and jobs.", power: "Supply electricity to the whole city.", bulldoze: "Remove a building or road and recover part of its cost.",
      },
      place: "Place", rotate: "Drag to rotate · wheel to zoom", needsRoad: "Buildings need road frontage.", occupied: "That tile is already occupied.", empty: "There is nothing to demolish.",
      insufficient: "Not enough funds.", built: "Construction complete", demolished: "Demolition complete", selected: "Selected district", level: "Level", upgrade: "Upgrade",
      maxLevel: "Max level", noSelection: "Select a city tile to inspect it.", connected: "Road network", congestion: "Congestion", balance: "Hourly balance",
      citizens: "citizens", capacity: "capacity", pause: "Pause", play: "Play", fast: "Fast", night: "Jump to night", dayTime: "Jump to day", tiltShift: "Tilt-shift", sound: "Sound",
    },
  },
  ja: {
    eyebrow: "CITY SYSTEMS / ORIGINAL 3D BROWSER GAME",
    title: "Isometric City",
    subtitle: "道路をつなぎ、住宅・商業・公園を配置して、小さな町を生きた大都市へ。市民、電力、雇用、交通がリアルタイムで連動します。",
    start: "都市計画を始める",
    loading: "地形と交通網を準備中…",
    unavailable: "このブラウザではWebGLを利用できないため、3D都市を開始できません。",
    localOnly: "アカウント不要 · 都市はこのブラウザだけに自動保存",
    features: [
      { title: "精密なグリッド建設", body: "リアルタイムプレビュー、道路隣接、アップグレードと撤去" },
      { title: "生きた移動網", body: "A*道路経路を進む高密度の車両と歩行者" },
      { title: "時間と天候", body: "昼夜、雨、霧、街灯とネオン窓の夜景" },
    ],
    scene: {
      cityName: "ISOMETRIC CITY", funds: "予算", population: "人口", jobs: "雇用", power: "電力", happiness: "幸福度",
      day: "DAY", clear: "晴れ", rain: "雨", fog: "霧", saved: "自動保存", reset: "新しい都市", resetConfirm: "現在の都市を消して最初から始めますか？",
      tools: { road: "道路", residential: "住宅", commercial: "商業", park: "公園", civic: "公共", power: "電力", bulldoze: "撤去" },
      descriptions: {
        road: "地区を接続し、移動の流れを作ります。", residential: "住まいと人口容量を作ります。", commercial: "雇用と税収を作ります。",
        park: "幸福度を高め、雨水を吸収します。", civic: "公共サービスと雇用を提供します。", power: "都市全体に電力を供給します。", bulldoze: "建物や道路を撤去し、費用の一部を回収します。",
      },
      place: "配置", rotate: "ドラッグ回転 · ホイールズーム", needsRoad: "建物は道路沿いに配置してください。", occupied: "すでに使用中のマスです。", empty: "撤去対象がありません。",
      insufficient: "予算が足りません。", built: "建設完了", demolished: "撤去完了", selected: "選択地区", level: "レベル", upgrade: "アップグレード",
      maxLevel: "最高レベル", noSelection: "都市のマスを選んで確認できます。", connected: "接続道路", congestion: "混雑度", balance: "時間収支",
      citizens: "市民", capacity: "収容", pause: "一時停止", play: "再生", fast: "高速", night: "夜へ", dayTime: "昼へ", tiltShift: "チルトシフト", sound: "サウンド",
    },
  },
  zh: {
    eyebrow: "CITY SYSTEMS / ORIGINAL 3D BROWSER GAME",
    title: "Isometric City",
    subtitle: "连接道路，布置住宅、商业与公园，把袖珍小镇发展成鲜活都市。市民、电力、岗位和交通会实时联动。",
    start: "开始城市规划",
    loading: "正在准备地形与交通网络…",
    unavailable: "此浏览器无法使用 WebGL，不能启动3D城市。",
    localOnly: "无需账号 · 城市仅自动保存在本浏览器",
    features: [
      { title: "精准网格建造", body: "实时预览、临路规则、升级与拆除" },
      { title: "鲜活交通网络", body: "沿A*道路路径移动的高密度车辆与行人" },
      { title: "时间与天气", body: "昼夜、雨雾、路灯与霓虹窗夜景" },
    ],
    scene: {
      cityName: "ISOMETRIC CITY", funds: "资金", population: "人口", jobs: "岗位", power: "电力", happiness: "幸福度",
      day: "DAY", clear: "晴朗", rain: "雨", fog: "雾", saved: "自动保存", reset: "新城市", resetConfirm: "要清除当前城市并重新开始吗？",
      tools: { road: "道路", residential: "住宅", commercial: "商业", park: "公园", civic: "公共", power: "电力", bulldoze: "拆除" },
      descriptions: {
        road: "连接街区并承载出行。", residential: "提供住房和人口容量。", commercial: "创造岗位与税收。",
        park: "提升幸福度并吸收雨水。", civic: "提供公共服务与岗位。", power: "为整座城市供应电力。", bulldoze: "拆除建筑或道路并回收部分费用。",
      },
      place: "建造", rotate: "拖动旋转 · 滚轮缩放", needsRoad: "建筑必须临近道路。", occupied: "该地块已被占用。", empty: "没有可拆除的对象。",
      insufficient: "资金不足。", built: "建造完成", demolished: "拆除完成", selected: "选中街区", level: "等级", upgrade: "升级",
      maxLevel: "最高等级", noSelection: "选择城市地块查看详情。", connected: "道路网络", congestion: "拥堵度", balance: "每小时收支",
      citizens: "市民", capacity: "容量", pause: "暂停", play: "播放", fast: "加速", night: "跳到夜晚", dayTime: "跳到白天", tiltShift: "移轴", sound: "声音",
    },
  },
  fr: {
    eyebrow: "CITY SYSTEMS / ORIGINAL 3D BROWSER GAME",
    title: "Isometric City",
    subtitle: "Reliez les routes et placez logements, commerces et parcs pour transformer une petite ville en métropole vivante. Habitants, énergie, emplois et trafic réagissent en temps réel.",
    start: "Commencer l'urbanisme",
    loading: "Préparation du terrain et des réseaux…",
    unavailable: "WebGL n'est pas disponible dans ce navigateur : la ville 3D ne peut pas démarrer.",
    localOnly: "Sans compte · votre ville est sauvegardée seulement dans ce navigateur",
    features: [
      { title: "Construction précise", body: "Aperçu direct, façade sur rue, améliorations et démolition" },
      { title: "Mobilité vivante", body: "Flux denses de véhicules et piétons sur des itinéraires A*" },
      { title: "Temps et météo", body: "Jour, nuit, pluie et brouillard avec lampadaires et fenêtres néon" },
    ],
    scene: {
      cityName: "ISOMETRIC CITY", funds: "Budget", population: "Population", jobs: "Emplois", power: "Énergie", happiness: "Bonheur",
      day: "JOUR", clear: "Clair", rain: "Pluie", fog: "Brouillard", saved: "Sauvegarde auto", reset: "Nouvelle ville", resetConfirm: "Effacer cette ville et recommencer ?",
      tools: { road: "Route", residential: "Logements", commercial: "Commerce", park: "Parc", civic: "Public", power: "Énergie", bulldoze: "Démolir" },
      descriptions: {
        road: "Relie les quartiers et porte les déplacements.", residential: "Crée des logements et de la capacité.", commercial: "Crée des emplois et des recettes.",
        park: "Améliore le bonheur et absorbe la pluie.", civic: "Fournit services publics et emplois.", power: "Alimente toute la ville en électricité.", bulldoze: "Retire un bâtiment ou une route et rembourse une partie du coût.",
      },
      place: "Placer", rotate: "Glisser pour tourner · molette pour zoomer", needsRoad: "Les bâtiments doivent border une route.", occupied: "Cette case est déjà occupée.", empty: "Rien à démolir.",
      insufficient: "Budget insuffisant.", built: "Construction terminée", demolished: "Démolition terminée", selected: "Quartier sélectionné", level: "Niveau", upgrade: "Améliorer",
      maxLevel: "Niveau maximal", noSelection: "Sélectionnez une case pour l'inspecter.", connected: "Réseau routier", congestion: "Congestion", balance: "Solde horaire",
      citizens: "habitants", capacity: "capacité", pause: "Pause", play: "Lecture", fast: "Rapide", night: "Passer à la nuit", dayTime: "Passer au jour", tiltShift: "Bascule-décentrement", sound: "Son",
    },
  },
  es: {
    eyebrow: "CITY SYSTEMS / ORIGINAL 3D BROWSER GAME",
    title: "Isometric City",
    subtitle: "Conecta carreteras y coloca viviendas, comercios y parques para convertir una villa de bolsillo en una metrópolis viva. Ciudadanía, energía, empleo y tráfico reaccionan en tiempo real.",
    start: "Empezar a planificar",
    loading: "Preparando terreno y redes de transporte…",
    unavailable: "WebGL no está disponible en este navegador; la ciudad 3D no puede empezar.",
    localOnly: "Sin cuenta · tu ciudad se guarda solo en este navegador",
    features: [
      { title: "Construcción precisa", body: "Vista previa, acceso vial, mejoras y demolición" },
      { title: "Movilidad viva", body: "Flujos densos de vehículos y peatones por rutas A*" },
      { title: "Tiempo y clima", body: "Día, noche, lluvia y niebla con farolas y ventanas de neón" },
    ],
    scene: {
      cityName: "ISOMETRIC CITY", funds: "Fondos", population: "Población", jobs: "Empleos", power: "Energía", happiness: "Felicidad",
      day: "DÍA", clear: "Despejado", rain: "Lluvia", fog: "Niebla", saved: "Guardado auto", reset: "Nueva ciudad", resetConfirm: "¿Borrar esta ciudad y empezar de nuevo?",
      tools: { road: "Carretera", residential: "Viviendas", commercial: "Comercio", park: "Parque", civic: "Cívico", power: "Energía", bulldoze: "Demoler" },
      descriptions: {
        road: "Conecta barrios y soporta los desplazamientos.", residential: "Crea hogares y capacidad de población.", commercial: "Crea empleos e ingresos fiscales.",
        park: "Mejora la felicidad y absorbe la lluvia.", civic: "Ofrece servicios públicos y empleo.", power: "Suministra electricidad a toda la ciudad.", bulldoze: "Retira un edificio o carretera y recupera parte del coste.",
      },
      place: "Colocar", rotate: "Arrastra para girar · rueda para zoom", needsRoad: "Los edificios necesitan acceso a carretera.", occupied: "Esa casilla ya está ocupada.", empty: "No hay nada que demoler.",
      insufficient: "Fondos insuficientes.", built: "Construcción terminada", demolished: "Demolición terminada", selected: "Distrito seleccionado", level: "Nivel", upgrade: "Mejorar",
      maxLevel: "Nivel máximo", noSelection: "Selecciona una casilla para inspeccionarla.", connected: "Red vial", congestion: "Congestión", balance: "Balance horario",
      citizens: "habitantes", capacity: "capacidad", pause: "Pausa", play: "Jugar", fast: "Rápido", night: "Ir a la noche", dayTime: "Ir al día", tiltShift: "Desenfoque tilt-shift", sound: "Sonido",
    },
  },
};

function PreviewCity() {
  return (
    <div className="relative h-44 overflow-hidden rounded-[2rem] border border-border bg-muted shadow-2xl sm:h-80">
      <img src="/games/isometric-city-social.png" alt="" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-muted to-transparent" />
      <span className="absolute right-5 top-5 rounded-full border border-border bg-card/85 px-3 py-1 text-[10px] font-black tracking-[.2em] text-foreground backdrop-blur">LIVE CITY SYSTEMS</span>
    </div>
  );
}

export default function IsometricCity({ locale }: { locale: Locale }) {
  const copy = COPY[locale] ?? COPY.en;
  const [phase, setPhase] = useState<"briefing" | "loading" | "playing">("briefing");
  const [unsupported, setUnsupported] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({
    locale: (locale as any) || "ko",
  });

  const handleShareScore = useCallback(async () => {
    MobileHapticsPro.mediumImpact();
    try {
      const canvas = await createShareCardCanvas({
        title: copy.title,
        slug: "isometric-city",
        score: "Metropolis 3D",
        subtitle: copy.subtitle.slice(0, 45) + "...",
      });
      const copied = await copyShareCardToClipboard(canvas);
      if (copied) {
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
      } else {
        downloadShareCard(canvas, "isometric-city.png");
      }
    } catch {
      // fallback
    }
  }, [copy.title, copy.subtitle]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        togglePortal();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [togglePortal]);

  const begin = useCallback(() => {
    if (!hasWebGL()) {
      setUnsupported(true);
      return;
    }
    MobileHapticsPro.successPattern();
    setUnsupported(false);
    setPhase("loading");
    window.setTimeout(() => setPhase("playing"), 160);
  }, []);
  // The briefing is taller than the city on phones, so bring the city's top back into view when it appears.
  useEffect(() => {
    if (phase !== "playing" || isImmersive) return;
    const top = containerRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) containerRef.current?.scrollIntoView({ block: "start" });
  }, [phase]);
  const [beginCity, isStarting] = useThrottle(begin, 650);

  return (
    <section
      ref={containerRef}
      data-game-surface
      className={`relative scroll-mt-20 select-none ${
        isImmersive
          ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col overflow-y-auto overscroll-none bg-background p-2"
          : "overflow-hidden rounded-[2rem] border border-border bg-card shadow-xl"
      }`}
    >
      <div className="absolute right-4 top-4 z-40 flex items-center gap-2">
        {/* the running city has its own share button */}
        {phase !== "playing" && (
          <TiltCityButton
            onClick={handleShareScore}
            title={pickText(locale, { ko: "도시 공유", en: "Share City", ja: "街をシェア", zh: "分享城市", fr: "Partager la ville", es: "Compartir ciudad" })}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card/85 text-foreground shadow-sm backdrop-blur transition hover:bg-muted"
          >
            {isCopied ? <Check size={16} className="text-primary" /> : <Share2 size={16} />}
          </TiltCityButton>
        )}
        <TiltCityButton
          onClick={togglePortal}
          title={isImmersive ? portalLabels.exit : portalLabels.enter}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card/85 text-foreground shadow-sm backdrop-blur transition hover:bg-muted"
          ariaLabel={isImmersive ? portalLabels.exit : portalLabels.enter}
        >
          {isImmersive ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </TiltCityButton>
      </div>

      {phase === "playing" ? (
        <Suspense fallback={<LoadingState label={copy.loading} />}>
          <Scene copy={copy.scene} locale={locale} />
        </Suspense>
      ) : (
        <div className="grid gap-5 p-5 sm:gap-8 sm:p-8 lg:grid-cols-[1.02fr_.98fr] lg:items-center lg:p-10">
          <div className="order-2 lg:order-1">
            <div className="mb-3 hidden items-center gap-3 sm:flex">
              <img src={ISOMETRIC_CITY_UI_SPRITES.building} alt="City Skyscraper" className="w-14 h-14 object-contain drop-shadow-md" />
              <img src={ISOMETRIC_CITY_UI_SPRITES.park} alt="Green Park" className="w-14 h-14 object-contain drop-shadow-md" />
              <img src={ISOMETRIC_CITY_UI_SPRITES.hall} alt="City Hall" className="w-14 h-14 object-contain drop-shadow-md" />
            </div>
            <p className="text-[10px] font-black tracking-[.24em] text-primary">{copy.eyebrow}</p>
            <h2 className="mt-3 text-4xl font-black tracking-[-.04em] text-foreground sm:text-6xl">{copy.title}</h2>
            <p className="mt-4 max-w-xl text-sm leading-7 text-muted-foreground sm:text-base">{copy.subtitle}</p>
            <div className="mt-7 flex items-center gap-4">
              <TiltCityButton
                disabled={phase === "loading" || isStarting}
                onClick={() => beginCity()}
                className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-black text-primary-foreground shadow-lg transition hover:-translate-y-0.5 hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
              >
                <Sparkles size={17} aria-hidden="true" />
                {phase === "loading" ? copy.loading : copy.start}
              </TiltCityButton>
              <img src={ISOMETRIC_CITY_UI_SPRITES.trophy} alt="Mayor Trophy" className="w-10 h-10 object-contain drop-shadow-md animate-bounce" />
            </div>
            <p className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
              <Users size={14} aria-hidden="true" /> {copy.localOnly}
            </p>
            {unsupported && <p role="alert" className="mt-3 text-sm font-bold text-destructive">{copy.unavailable}</p>}
            <div className="mt-7 grid gap-3 sm:grid-cols-3">
              {[Building2, Route, CloudSun].map((Icon, index) => (
                <div key={copy.features[index].title} className="rounded-2xl border border-border bg-card/75 p-4">
                  <Icon size={18} className="text-primary" aria-hidden="true" />
                  <h3 className="mt-3 text-xs font-black text-foreground">{copy.features[index].title}</h3>
                  <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{copy.features[index].body}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="order-1 lg:order-2"><PreviewCity /></div>
        </div>
      )}
    </section>
  );
}

function LoadingState({ label }: { label: string }) {
  return (
    <div className="flex min-h-[680px] items-center justify-center rounded-[2rem] border border-border bg-muted/40">
      <div className="text-center">
        <span className="mx-auto block h-9 w-9 animate-spin rounded-full border-4 border-muted-foreground/30 border-t-primary" />
        <p className="mt-4 text-sm font-bold text-foreground">{label}</p>
      </div>
    </div>
  );
}
