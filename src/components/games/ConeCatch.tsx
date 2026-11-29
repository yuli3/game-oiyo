import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, RotateCcw, Volume2, VolumeX } from "lucide-react";
import StageBar from "./StageBar";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { RETRO_8BIT_CUES, createCuePlayer, readMutedPref, writeMutedPref, type CoreCue, type CuePlayer } from "../../lib/games/game-audio";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";
import { useRunRecord } from "../../lib/games/use-run-record";
import { finaleLabel, loadClearedStages, markStageCleared, nextOpenStage } from "../../lib/games/stage-progress";
import { normalizeGameLocale } from "../../lib/games/game-text";
import { drawParticles, drawSprite, spawnBurst, stepParticles, type PixelParticle } from "../../lib/games/pixel-kit";
import { CATCH_Y, CHILLI, CONE_SLUG, CONE_STAGES, DT, HEARTS, STAGE_COUNT, W, newParlour, starsFor, steer, step, type Parlour } from "../../lib/games/cone-catch";
import { CHILLI_ART, CONE_ART, SPOUT_ART, scoopArt } from "../../lib/games/cone-catch-art";
import type { Locale } from "../../lib/i18n";

type L = "ko" | "en" | "ja" | "zh" | "fr" | "es";

const COPY: Record<L, {
  stage: string; order: string; start: string; win: string; lose: string; dry: string; result: string; wrong: string; chilli: string;
  again: string; next: string; help: string; stages: string; full: string; exitFull: string; mute: string; unmute: string;
}> = {
  ko: {
    stage: "{0}단계",
    order: "주문 {0}/{1}",
    start: "누른 채로 끌어 콘을 옮겨요!",
    win: "주문한 아이스크림 완성!",
    lose: "하트가 다 떨어졌어요",
    dry: "기계가 다 비었어요",
    result: "{0}번 잘못 받았어요",
    wrong: "다른 맛이에요!",
    chilli: "앗, 고추!",
    help: "아이스크림 기계에서 여러 맛 아이스크림이 떨어져요. 화면을 누른 채 좌우로 끌면 콘이 손가락을 따라가요. 위 주문표에 적힌 맛을 순서대로 콘에 쌓으면 통과예요. 지금 필요한 맛이 아닌 아이스크림이나 고추를 받으면 하트가 하나 줄어요. 그냥 떨어뜨린 아이스크림은 괜찮아요. 기계가 비기 전에 주문을 채워야 해요. 잘못 받지 않을수록 별이 많아요. 요령은 다음 맛이 떨어지기 시작하면 바로 그 아래로 가 있는 것, 그리고 다른 맛이 지나갈 때는 콘을 잠깐 비켜 두는 것이에요. 키보드는 왼쪽·오른쪽 화살표를 누르고 있으면 콘이 움직여요.",
    again: "다시 하기",
    next: "다음 단계",
    stages: "단계 고르기",
    full: "전체화면",
    exitFull: "나가기",
    mute: "소리 끄기",
    unmute: "소리 켜기",
  },
  en: {
    stage: "Stage {0}",
    order: "Order {0}/{1}",
    start: "Hold and drag to move the cone!",
    win: "Order up!",
    lose: "Out of hearts",
    dry: "The machine ran dry",
    result: "{0} wrong catches",
    wrong: "Wrong flavour!",
    chilli: "Ouch, a chilli!",
    help: "Scoops of every flavour drop from the ice cream machine. Hold the screen and drag left or right, and the cone follows your finger. Stack the flavours on the order card at the top, in order, to pass. Catching a scoop the order doesn't want next, or a chilli, costs a heart; scoops you let fall are fine. Fill the order before the machine runs dry. The fewer wrong catches, the more stars. The knack is getting under the next flavour as soon as it starts to fall, and sliding out of the way while other flavours go past. Keys: hold the left or right arrow to move the cone.",
    again: "Try again",
    next: "Next stage",
    stages: "Choose a stage",
    full: "Fullscreen",
    exitFull: "Exit",
    mute: "Mute",
    unmute: "Unmute",
  },
  ja: {
    stage: "{0}面",
    order: "注文 {0}/{1}",
    start: "押したままドラッグしてコーンを動かそう！",
    win: "注文のアイスができた！",
    lose: "ハートがなくなった",
    dry: "マシンがからっぽになった",
    result: "{0}回まちがえて受けた",
    wrong: "ちがう味！",
    chilli: "あっ、とうがらし！",
    help: "アイスクリームマシンからいろいろな味のアイスが落ちてきます。画面を押したまま左右にドラッグすると、コーンが指についてきます。上の注文カードの味を順番にコーンに積めばクリア。いま必要な味ではないアイスやとうがらしを受けるとハートが1つ減ります。落としたアイスは大丈夫。マシンがからになる前に注文をそろえましょう。まちがえて受けないほど星が増えます。コツは、次の味が落ち始めたらすぐその下へ行っておくこと、ほかの味が通るときはコーンを少しよけておくこと。キーボードは左右の矢印を押している間コーンが動きます。",
    again: "もう一度",
    next: "次の面",
    stages: "ステージ選択",
    full: "全画面",
    exitFull: "戻る",
    mute: "ミュート",
    unmute: "音を出す",
  },
  zh: {
    stage: "第{0}关",
    order: "订单 {0}/{1}",
    start: "按住拖动来移动甜筒！",
    win: "订单完成！",
    lose: "红心用完了",
    dry: "机器空了",
    result: "接错 {0} 次",
    wrong: "口味不对！",
    chilli: "哎呀，辣椒！",
    help: "冰淇淋机里会掉下各种口味的冰淇淋球。按住屏幕左右拖动，甜筒就会跟着手指走。按顺序把上方订单卡上的口味叠到甜筒上即过关。接到现在不需要的口味或辣椒，就会少一颗红心；没接住掉下去的不要紧。要在机器空掉之前把订单填满。接错越少星越多。诀窍是下一个口味一开始掉落就赶到它下面，别的口味经过时把甜筒暂时挪开。键盘按住左右方向键移动甜筒。",
    again: "再来一次",
    next: "下一关",
    stages: "选择关卡",
    full: "全屏",
    exitFull: "退出",
    mute: "静音",
    unmute: "开启声音",
  },
  fr: {
    stage: "Niveau {0}",
    order: "Commande {0}/{1}",
    start: "Maintenez et glissez pour déplacer le cornet !",
    win: "Commande prête !",
    lose: "Plus de cœurs",
    dry: "La machine est vide",
    result: "{0} mauvaises prises",
    wrong: "Mauvais parfum !",
    chilli: "Aïe, un piment !",
    help: "Des boules de tous les parfums tombent de la machine à glaces. Maintenez l'écran et glissez à gauche ou à droite : le cornet suit votre doigt. Empilez les parfums de la carte de commande, en haut, dans l'ordre, pour réussir. Attraper une boule que la commande ne demande pas maintenant, ou un piment, coûte un cœur ; les boules qu'on laisse tomber ne comptent pas. Remplissez la commande avant que la machine soit vide. Moins de mauvaises prises, plus d'étoiles. L'astuce : se placer sous le parfum suivant dès qu'il commence à tomber, et s'écarter quand passent les autres. Touches : maintenez la flèche gauche ou droite pour déplacer le cornet.",
    again: "Réessayer",
    next: "Niveau suivant",
    stages: "Choisir un niveau",
    full: "Plein écran",
    exitFull: "Quitter",
    mute: "Couper le son",
    unmute: "Activer le son",
  },
  es: {
    stage: "Nivel {0}",
    order: "Pedido {0}/{1}",
    start: "¡Mantén y arrastra para mover el cucurucho!",
    win: "¡Pedido listo!",
    lose: "Sin corazones",
    dry: "La máquina se vació",
    result: "{0} capturas equivocadas",
    wrong: "¡Sabor equivocado!",
    chilli: "¡Ay, un chile!",
    help: "Bolas de todos los sabores caen de la máquina de helados. Mantén pulsada la pantalla y arrastra a izquierda o derecha, y el cucurucho sigue tu dedo. Apila en orden los sabores de la tarjeta del pedido, arriba, para superar el nivel. Atrapar una bola que el pedido no quiere ahora, o un chile, cuesta un corazón; las bolas que dejas caer no importan. Completa el pedido antes de que se vacíe la máquina. Cuantas menos capturas equivocadas, más estrellas. El truco es ponerte bajo el siguiente sabor en cuanto empieza a caer y apartarte cuando pasan los demás. Teclas: mantén la flecha izquierda o derecha para mover el cucurucho.",
    again: "Reintentar",
    next: "Siguiente nivel",
    stages: "Elegir nivel",
    full: "Pantalla completa",
    exitFull: "Salir",
    mute: "Silenciar",
    unmute: "Activar sonido",
  },
};

function fill(text: string, ...args: Array<string | number>): string {
  return text.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? ""));
}

const MUTE_KEY = "oiyo:cone-catch:muted";
const H = 560;
const CONE_TOP = CATCH_Y + 6;

export default function ConeCatch({ locale: pageLocale }: { locale?: string }) {
  const locale = normalizeGameLocale(pageLocale) as L;
  const c = COPY[locale] ?? COPY.en;
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale: locale as Locale });

  const [stage, setStage] = useState(0);
  const [cleared, setCleared] = useState<number[]>([]);
  const [muted, setMuted] = useState(false);
  const [touched, setTouched] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const parts = useRef<PixelParticle[]>([]);
  const cues = useRef<CuePlayer<CoreCue> | null>(null);
  const haptics = useRef<Haptics | null>(null);
  const [over, setOver] = useState<null | { won: boolean; stars: number; lost: number; dry: boolean }>(null);
  const [hud, setHud] = useState({ got: 0, hearts: HEARTS, note: "" });
  const parlourRef = useRef<Parlour | null>(null);
  const acc = useRef(0);
  const keys = useRef({ left: false, right: false });
  const st = CONE_STAGES[stage];

  useRunRecord(CONE_SLUG, Boolean(over?.won), over?.stars ?? 0, "score", `stage-${stage + 1}`);

  const sfx = useCallback((cue: CoreCue) => {
    cues.current?.play(cue);
    const h: Record<CoreCue, Parameters<Haptics["fire"]>[0]> = { tap: "tap", place: "place", success: "success", fail: "fail", combo: "combo", win: "win", lose: "fail" };
    haptics.current?.fire(h[cue]);
  }, []);

  const start = useCallback((s: number) => {
    setStage(s);
    parlourRef.current = newParlour(CONE_STAGES[s]);
    acc.current = 0;
    setHud({ got: 0, hearts: HEARTS, note: "" });
    parts.current = [];
    setOver(null);
    setTouched(false);
  }, []);

  useEffect(() => {
    const doneStages = loadClearedStages(CONE_SLUG, STAGE_COUNT);
    setCleared(doneStages);
    start(nextOpenStage(doneStages, STAGE_COUNT));
    const mu = readMutedPref(MUTE_KEY);
    setMuted(mu);
    cues.current = createCuePlayer({ cues: RETRO_8BIT_CUES, muted: mu });
    haptics.current = createHaptics({ enabled: readHapticsEnabled() });
    return () => cues.current?.close();
  }, [start]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = parlourRef.current;
      if (!p) {
        raf = requestAnimationFrame(loop);
        return;
      }
      // the arrow keys hold the finger off to one side
      if (keys.current.left !== keys.current.right) steer(p, keys.current.left ? -1000 : 1000);
      if (!p.over && touched) {
        acc.current += dt;
        while (acc.current >= DT && !p.over) {
          acc.current -= DT;
          const before = `${p.got}:${p.lost}`;
          step(p);
          if (`${p.got}:${p.lost}` !== before) {
            setHud({ got: p.got, hearts: p.hearts, note: p.last === "wrong" ? c.wrong : p.last === "chilli" ? c.chilli : "" });
            if (p.last === "good") {
              sfx("place");
              spawnBurst(parts.current, p.x, CONE_TOP - 8, ["#fff", "#ffd43b", "#ff8fab"], 10, 90, p.got);
            } else sfx("fail");
          }
        }
        if (p.over) {
          setOver({ won: p.won, stars: starsFor(p), lost: p.lost, dry: p.hearts > 0 && !p.won });
          if (p.won) {
            setCleared(markStageCleared(CONE_SLUG, p.stage.stage, STAGE_COUNT));
            spawnBurst(parts.current, W / 2, 260, ["#ffd43b", "#ff8fab", "#fff"], 30, 140, 3);
            sfx("win");
          } else sfx("lose");
        }
      }
      stepParticles(parts.current, dt, 160);
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        // a parlour wall, the machine on top and the counter below
        ctx.fillStyle = "#fff0f6";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#ffdeeb";
        for (let x = 0; x < W; x += 30) ctx.fillRect(x, 0, 14, H);
        ctx.fillStyle = "#dee2e6";
        ctx.fillRect(0, 0, W, 64);
        ctx.fillStyle = "#adb5bd";
        ctx.fillRect(0, 60, W, 6);
        for (let x = 40; x < W; x += 70) drawSprite(ctx, SPOUT_ART, x, 76, { scale: 3 });
        ctx.fillStyle = "#c08457";
        ctx.fillRect(0, CONE_TOP + 52, W, H - CONE_TOP - 52);
        // the order card: done scoops dimmed, the next one ringed
        p.stage.order.forEach((f, i) => {
          const x = 16 + i * 30;
          drawSprite(ctx, scoopArt(f), x + 12, 30, { scale: 3, alpha: i < p.got ? 0.35 : 1 });
          if (i === p.got) {
            ctx.strokeStyle = "#1c7ed6";
            ctx.lineWidth = 2;
            ctx.strokeRect(x, 16, 26, 28);
          }
        });
        for (const s of p.falling) drawSprite(ctx, s.f === CHILLI ? CHILLI_ART : scoopArt(s.f), s.x, s.y, { scale: 4 });
        // the cone with its stack
        for (let i = 0; i < p.got; i++) drawSprite(ctx, scoopArt(p.stage.order[i]), p.x, CONE_TOP - 10 - i * 14, { scale: 4 });
        drawSprite(ctx, CONE_ART, p.x, CONE_TOP + 20, { scale: 4 });
        drawParticles(ctx, parts.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [sfx, c, touched]);

  const fieldX = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return ((e.clientX - r.left) * W) / r.width;
  };
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setTouched(true);
    const p = parlourRef.current;
    if (p) steer(p, fieldX(e));
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = parlourRef.current;
    if (p && p.target !== null && e.buttons) steer(p, fieldX(e));
  };
  const onUp = () => {
    const p = parlourRef.current;
    if (p) steer(p, null);
  };
  const onKey = (down: boolean) => (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    if (down) setTouched(true);
    if (e.key === "ArrowLeft") keys.current.left = down;
    else keys.current.right = down;
    const p = parlourRef.current;
    if (p && !keys.current.left && !keys.current.right) steer(p, null);
  };

  const toggleMute = () => {
    const nx = !muted;
    setMuted(nx);
    cues.current?.setMuted(nx);
    writeMutedPref(MUTE_KEY, nx);
  };

  return (
    <div
      ref={containerRef}
      data-game="cone-catch"
      className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overflow-y-auto overscroll-none bg-background p-3" : "mx-auto w-full max-w-md space-y-2"}
    >
      {/* room for two lines from the start, so a font swap that wraps the badges can't push the board down */}
      <div className="flex min-h-24 flex-wrap content-start items-center gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary">{fill(c.stage, stage + 1)}</Badge>
          <Badge variant="outline">{fill(c.order, hud.got, st.order.length)}</Badge>
          <Badge variant="outline" aria-label={`${hud.hearts}/${HEARTS}`}>{"♥".repeat(Math.max(0, hud.hearts))}{"♡".repeat(Math.max(0, HEARTS - hud.hearts))}</Badge>
        </div>
        <div className="ml-auto flex shrink-0 gap-1">
          <Button variant="ghost" size="icon" className="size-11" onClick={() => start(stage)} aria-label={c.again}>
            <RotateCcw className="size-5" />
          </Button>
          <Button variant="ghost" size="icon" className="size-11" onClick={toggleMute} aria-label={muted ? c.unmute : c.mute}>
            {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </Button>
          <Button variant="ghost" size="icon" className="size-11" onClick={togglePortal} aria-label={isImmersive ? c.exitFull : c.full}>
            {isImmersive ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}
          </Button>
        </div>
      </div>

      <div className="relative">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          tabIndex={0}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onKeyDown={onKey(true)}
          onKeyUp={onKey(false)}
          className="pixelated mx-auto block h-auto w-full max-w-sm touch-none select-none rounded-2xl border-4 border-border"
          aria-label={c.help}
        />
        {hud.note && !over ? (
          <div className="pointer-events-none absolute inset-x-4 top-16 text-center" aria-live="polite">
            <span className="inline-block rounded-2xl bg-background/85 px-3 py-1 text-sm font-bold shadow">{hud.note}</span>
          </div>
        ) : null}
        {!touched && !over ? (
          <div className="pointer-events-none absolute inset-x-4 top-1/3 text-center" aria-hidden="true">
            <span className="inline-block rounded-2xl bg-background/85 px-4 py-2 text-base font-bold shadow">{c.start}</span>
          </div>
        ) : null}
        {over ? (
          <div className="absolute inset-x-4 top-1/4 space-y-2 rounded-lg border border-primary/40 bg-background/90 p-3 text-center" role="status">
            <p className="text-lg font-bold">{over.won ? c.win : over.dry ? c.dry : c.lose}</p>
            {over.won ? <p className="text-sm text-muted-foreground">{fill(c.result, over.lost)}</p> : null}
            {over.won ? <p className="text-2xl tracking-widest text-warning" aria-label={`${over.stars}/3`}>{"★".repeat(over.stars)}{"☆".repeat(3 - over.stars)}</p> : null}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="min-h-12" onClick={() => start(stage)}>
                <RotateCcw className="size-4" />
                <span>{c.again}</span>
              </Button>
              <Button className="min-h-12" disabled={!over.won} onClick={() => start(stage >= STAGE_COUNT - 1 ? 0 : stage + 1)}>
                <span>{stage >= STAGE_COUNT - 1 ? finaleLabel(locale) : c.next}</span>
              </Button>
            </div>
          </div>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{c.help}</p>

      <details className="rounded-lg border border-border p-2">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">{c.stages}</summary>
        <div className="pt-2">
          <StageBar count={STAGE_COUNT} current={stage} cleared={cleared} locale={locale} onSelect={(i) => start(i)} />
        </div>
      </details>
    </div>
  );
}
