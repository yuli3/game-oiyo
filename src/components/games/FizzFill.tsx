import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, RotateCcw, Volume2, VolumeX } from "lucide-react";
import StageBar from "./StageBar";
import StageCount from "./StageCount";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { RETRO_8BIT_CUES, createCuePlayer, readMutedPref, writeMutedPref, type CoreCue, type CuePlayer } from "../../lib/games/game-audio";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";
import { useRunRecord } from "../../lib/games/use-run-record";
import { finaleLabel, loadClearedStages, markStageCleared, nextOpenStage } from "../../lib/games/stage-progress";
import { normalizeGameLocale } from "../../lib/games/game-text";
import { drawParticles, drawSprite, spawnBurst, stepParticles, type PixelParticle } from "../../lib/games/pixel-kit";
import { DRINKS, DT, FIZZ_SLUG, FIZZ_STAGES, buildStage, HEARTS, SLIDE, STAGE_COUNT, flowing, newBar, press, starsFor, step, type Bar } from "../../lib/games/fizz-fill";
import { BUBBLE_ART, STRAW_ART, TAP_ART } from "../../lib/games/fizz-fill-art";
import type { Locale } from "../../lib/i18n";
import { rollStage } from "../../lib/games/stage-variety";

type L = "ko" | "en" | "ja" | "zh" | "fr" | "es";

const COPY: Record<L, {
  stage: string; glass: string; start: string; win: string; lose: string; result: string; spill: string; over: string; good: string;
  again: string; next: string; help: string; stages: string; full: string; exitFull: string; mute: string; unmute: string;
}> = {
  ko: {
    stage: "{0}단계",
    glass: "잔 {0}/{1}",
    start: "꾹 누르면 따르고, 떼면 멈춰요!",
    win: "모든 잔을 선에 딱 맞췄어요!",
    lose: "하트가 다 떨어졌어요",
    result: "{0}번 넘쳤어요",
    spill: "거품이 넘쳤어요!",
    over: "선보다 많아요!",
    good: "딱 좋아요!",
    help: "잔이 하나씩 탭 아래로 들어와요. 화면을 꾹 누르고 있으면 탄산음료가 나오고, 손을 떼면 멈춰요. 탄산은 거품과 함께 나왔다가 거품이 가라앉으며 음료가 조금 더 차오르고, 손을 뗀 뒤에도 탭에서 잠깐 더 흘러나와서 선보다 조금 일찍 멈춰야 해요. 거품이 잔을 넘치거나 음료가 선 위 띠를 넘으면 하트가 하나 줄고 그 잔을 다시 따라요. 모자라면 얼마든지 더 따라도 괜찮아요. 아주 탄산이 센 잔은 반쯤 따르고 거품이 가라앉길 기다렸다가 다시 따라요. 넘치지 않을수록 별이 많아요. 키보드는 Space를 누르고 있으면 따라요.",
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
    glass: "Glass {0}/{1}",
    start: "Hold to pour, let go to stop!",
    win: "Every glass right on the line!",
    lose: "Out of hearts",
    result: "{0} spills",
    spill: "The foam spilled over!",
    over: "Over the line!",
    good: "Just right!",
    help: "Glasses slide under the tap one at a time. Hold the screen to pour the soda and let go to stop. Fizzy drinks pour with foam that settles back and lifts the drink a little more, and the tap drips on for a moment after you let go, so stop a little before the line. If the foam spills over the rim, or the drink settles above the band around the line, you lose a heart and pour that glass again; a glass that's short can always be topped up. Pour the fizziest glasses halfway, let the foam settle, then pour again. The fewer spills, the more stars. Keys: hold Space to pour.",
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
    glass: "グラス {0}/{1}",
    start: "長押しで注いで、離すと止まるよ！",
    win: "全部のグラスが線にぴったり！",
    lose: "ハートがなくなった",
    result: "{0}回あふれた",
    spill: "泡があふれた！",
    over: "線より多い！",
    good: "ぴったり！",
    help: "グラスがひとつずつ蛇口の下に来ます。画面を長押しするとソーダが出て、離すと止まります。炭酸は泡といっしょに出て、泡が落ち着くと飲み物が少し増えます。離したあとも蛇口から少し流れるので、線より少し早めに止めましょう。泡がグラスからあふれるか、飲み物が線の帯より上になるとハートが1つ減り、そのグラスを注ぎ直します。足りないときはいくらでも足して大丈夫。とても泡の多いグラスは半分ほど注ぎ、泡が落ち着くのを待ってからもう一度注ぎます。あふれさせないほど星が増えます。キーボードはSpaceを押している間注ぎます。",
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
    glass: "杯 {0}/{1}",
    start: "按住倒饮料，松手就停！",
    win: "每一杯都正好到线！",
    lose: "红心用完了",
    result: "溢出 {0} 次",
    spill: "泡沫溢出来了！",
    over: "超过线了！",
    good: "刚刚好！",
    help: "杯子一个一个滑到龙头下面。按住屏幕就出汽水，松手就停。汽水会带着泡沫出来，泡沫消下去时饮料还会再涨一点，而且松手后龙头还会再滴一会儿，所以要比线早一点停。泡沫溢出杯口，或者饮料停在线旁的色带之上，就会少一颗红心并重倒这杯。不够的话随时可以再补。特别多泡的杯子先倒一半，等泡沫消了再倒。溢出越少星越多。键盘按住空格就倒。",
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
    glass: "Verre {0}/{1}",
    start: "Maintenez pour verser, lâchez pour arrêter !",
    win: "Chaque verre pile sur la ligne !",
    lose: "Plus de cœurs",
    result: "{0} débordements",
    spill: "La mousse a débordé !",
    over: "Au-dessus de la ligne !",
    good: "Parfait !",
    help: "Les verres glissent sous le robinet l'un après l'autre. Maintenez l'écran pour verser le soda et lâchez pour arrêter. Les boissons pétillantes sortent avec de la mousse qui retombe et fait encore monter la boisson, et le robinet goutte encore un instant après avoir lâché : arrêtez-vous un peu avant la ligne. Si la mousse déborde, ou si la boisson se pose au-dessus de la bande autour de la ligne, vous perdez un cœur et versez ce verre à nouveau ; un verre trop court se complète toujours. Versez les verres les plus pétillants à moitié, laissez la mousse retomber, puis reversez. Moins de débordements, plus d'étoiles. Touches : maintenez Espace pour verser.",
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
    glass: "Vaso {0}/{1}",
    start: "¡Mantén para servir, suelta para parar!",
    win: "¡Cada vaso justo en la línea!",
    lose: "Sin corazones",
    result: "{0} derrames",
    spill: "¡La espuma se derramó!",
    over: "¡Por encima de la línea!",
    good: "¡Perfecto!",
    help: "Los vasos llegan bajo el grifo uno a uno. Mantén pulsada la pantalla para servir el refresco y suelta para parar. Las bebidas con gas salen con espuma que baja y hace subir un poco más la bebida, y el grifo gotea un momento después de soltar, así que para un poco antes de la línea. Si la espuma se derrama o la bebida se queda por encima de la franja de la línea, pierdes un corazón y vuelves a servir ese vaso; si falta, siempre puedes añadir más. Los vasos con más gas se sirven hasta la mitad, se espera a que baje la espuma y se vuelve a servir. Cuantos menos derrames, más estrellas. Teclas: mantén Espacio para servir.",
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

const MUTE_KEY = "oiyo:fizz-fill:muted";
const W = 360;
const H = 560;
// the glass, as drawn
const GX = 112;
const GW = 136;
const GTOP = 190;
const GBOT = 470;
const GH = GBOT - GTOP;

export default function FizzFill({ locale: pageLocale }: { locale?: string }) {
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
  const [over, setOver] = useState<null | { won: boolean; stars: number; spills: number }>(null);
  const [hud, setHud] = useState({ cup: 0, hearts: HEARTS, note: "" as "" | "spill" | "over" | "good" });
  const barRef = useRef<Bar | null>(null);
  const acc = useRef(0);
  const [board, setBoard] = useState<(typeof FIZZ_STAGES)[number]>(FIZZ_STAGES[0]);
  const st = board;
  useRunRecord(FIZZ_SLUG, Boolean(over?.won), over?.stars ?? 0, "score", `stage-${stage + 1}`);

  const sfx = useCallback((cue: CoreCue) => {
    cues.current?.play(cue);
    const h: Record<CoreCue, Parameters<Haptics["fire"]>[0]> = { tap: "tap", place: "place", success: "success", fail: "fail", combo: "combo", win: "win", lose: "fail" };
    haptics.current?.fire(h[cue]);
  }, []);

  const start = useCallback((s: number) => {
    const fresh = rollStage(buildStage, s);
    setBoard(fresh);
    setStage(s);
    barRef.current = newBar(fresh);
    acc.current = 0;
    setHud({ cup: 0, hearts: HEARTS, note: "" });
    parts.current = [];
    setOver(null);
    setTouched(false);
  }, []);

  useEffect(() => {
    const doneStages = loadClearedStages(FIZZ_SLUG, STAGE_COUNT);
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
      const b = barRef.current;
      if (!b) {
        raf = requestAnimationFrame(loop);
        return;
      }
      // the rules run on fixed 1/120 s ticks
      if (!b.over) {
        acc.current += dt;
        while (acc.current >= DT && !b.over) {
          acc.current -= DT;
          const before = `${b.cup}:${b.spills}:${b.last}:${b.phase}`;
          step(b);
          if (`${b.cup}:${b.spills}:${b.last}:${b.phase}` !== before) {
            setHud({ cup: Math.min(b.cup, b.stage.cups.length - 1), hearts: b.hearts, note: b.last });
            if (b.last === "good" && b.phase === "serve" && b.tick === 0) {
              sfx("success");
              spawnBurst(parts.current, GX + GW / 2, GTOP + 10, ["#fff", "#ffd43b", DRINKS[b.stage.cups[b.cup].drink].liquid], 18, 110, b.cup + 1);
            } else if (b.last === "spill" || b.last === "over") sfx("fail");
          }
        }
        if (b.over) {
          setOver({ won: b.won, stars: starsFor(b), spills: b.spills });
          if (b.won) {
            setCleared(markStageCleared(FIZZ_SLUG, b.stage.stage, STAGE_COUNT));
            spawnBurst(parts.current, W / 2, 260, ["#ffd43b", "#69db7c", "#fff"], 30, 140, 3);
            sfx("win");
          } else sfx("lose");
        }
      }
      stepParticles(parts.current, dt, 120);
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        // a café counter
        ctx.fillStyle = "#fff4e6";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#ffe8cc";
        for (let y = 0; y < 480; y += 24) for (let x = (y / 24) % 2 ? 0 : 24; x < W; x += 48) ctx.fillRect(x, y, 24, 24);
        ctx.fillStyle = "#c08457";
        ctx.fillRect(0, GBOT, W, H - GBOT);
        ctx.fillStyle = "#a9673f";
        ctx.fillRect(0, GBOT, W, 8);
        const cup = b.stage.cups[Math.min(b.cup, b.stage.cups.length - 1)];
        const drink = DRINKS[cup.drink];
        // the glass slides in from the right, and out to the left once served
        let off = 0;
        if (b.phase === "slide") off = (1 - b.tick / SLIDE) * 260;
        if (b.phase === "serve") off = -(b.tick / 48) * 260;
        const gx = GX + off;
        drawSprite(ctx, TAP_ART, W / 2, 120, { scale: 8 });
        if (flowing(b) && b.phase === "ready") {
          ctx.fillStyle = drink.liquid;
          const top = 152;
          const bottom = GBOT - b.liquid * GH;
          ctx.fillRect(W / 2 - 4, top, 8, Math.max(0, bottom - top));
        }
        if (b.phase !== "done") {
          // the drink, the foam on top, the line and its band
          const lv = Math.min(1, b.liquid);
          const fv = Math.min(1 - lv, b.foam);
          ctx.fillStyle = "rgba(231,245,255,0.55)";
          ctx.fillRect(gx, GTOP, GW, GH);
          ctx.fillStyle = drink.liquid;
          ctx.fillRect(gx + 6, GBOT - lv * GH, GW - 12, lv * GH);
          ctx.fillStyle = drink.foam;
          ctx.fillRect(gx + 6, GBOT - (lv + fv) * GH, GW - 12, fv * GH);
          for (let k = 0; k < 6; k++) {
            const by = GBOT - ((now / 900 + k / 6) % 1) * lv * GH;
            if (lv > 0.05) drawSprite(ctx, BUBBLE_ART, gx + 18 + ((k * 37) % (GW - 36)), by, { scale: 2 });
          }
          ctx.fillStyle = "rgba(255,212,59,0.35)";
          ctx.fillRect(gx - 10, GBOT - (cup.line + cup.tol) * GH, GW + 20, cup.tol * 2 * GH);
          ctx.fillStyle = "#e8590c";
          ctx.fillRect(gx - 14, GBOT - cup.line * GH - 2, GW + 28, 4);
          ctx.strokeStyle = "#868e96";
          ctx.lineWidth = 4;
          ctx.strokeRect(gx, GTOP, GW, GH);
          if (b.phase === "serve") drawSprite(ctx, STRAW_ART, gx + GW - 24, GTOP - 10, { scale: 4 });
        }
        drawParticles(ctx, parts.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [sfx]);

  const hold = (down: boolean) => {
    const b = barRef.current;
    if (!b || b.over) return;
    if (down) setTouched(true);
    const was = b.holding;
    press(b, down);
    if (down && b.holding && !was) sfx("tap");
  };
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    hold(true);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (!e.repeat) hold(true);
  };
  const onKeyUp = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    hold(false);
  };

  const toggleMute = () => {
    const nx = !muted;
    setMuted(nx);
    cues.current?.setMuted(nx);
    writeMutedPref(MUTE_KEY, nx);
  };

  const note = hud.note === "spill" ? c.spill : hud.note === "over" ? c.over : hud.note === "good" ? c.good : "";
  return (
    <div
      ref={containerRef}
      data-game="fizz-fill"
      className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overflow-y-auto overscroll-none bg-background p-3" : "mx-auto w-full max-w-md space-y-2"}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary">{fill(c.stage, stage + 1)}</Badge>
        <Badge variant="outline">{fill(c.glass, hud.cup + 1, st.cups.length)}</Badge>
        <Badge variant="outline" aria-label={`${hud.hearts}/${HEARTS}`}>{"♥".repeat(Math.max(0, hud.hearts))}{"♡".repeat(Math.max(0, HEARTS - hud.hearts))}</Badge>
        <div className="ml-auto flex gap-1">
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
          onPointerUp={() => hold(false)}
          onPointerCancel={() => hold(false)}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
          className="pixelated mx-auto block h-auto w-full max-w-sm touch-none select-none rounded-2xl border-4 border-border"
          aria-label={c.help}
        />
        {note && !over ? (
          <div className="pointer-events-none absolute inset-x-4 top-3 text-center" aria-live="polite">
            <span className="inline-block rounded-2xl bg-background/85 px-3 py-1 text-sm font-bold shadow">{note}</span>
          </div>
        ) : null}
        {!touched && !over ? (
          <div className="pointer-events-none absolute inset-x-4 bottom-6 text-center" aria-hidden="true">
            <span className="inline-block rounded-2xl bg-background/85 px-4 py-2 text-base font-bold shadow">{c.start}</span>
          </div>
        ) : null}
        {over ? (
          <div className="absolute inset-x-4 top-1/4 space-y-2 rounded-lg border border-primary/40 bg-background/90 p-3 text-center" role="status">
            <p className="text-lg font-bold">{over.won ? c.win : c.lose}</p>
            {over.won ? <p className="text-sm text-muted-foreground">{fill(c.result, over.spills)}</p> : null}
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
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">{c.stages}<StageCount count={STAGE_COUNT} current={stage} cleared={cleared} /></summary>
        <div className="pt-2">
          <StageBar count={STAGE_COUNT} current={stage} cleared={cleared} locale={locale} onSelect={(i) => start(i)} />
        </div>
      </details>
    </div>
  );
}
