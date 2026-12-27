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
import { DT, EDGE, FALL, HEARTS, PERFECT, STAGE_COUNT, STRETCH_SLUG, STRETCH_STAGES, buildStage, WALK, newRun, press, starsFor, step, towerLeft, type Run } from "../../lib/games/stretch-bridge";
import { BISCUIT, HAMSTER_ART } from "../../lib/games/stretch-bridge-art";
import type { Locale } from "../../lib/i18n";
import { rollStage } from "../../lib/games/stage-variety";

type L = "ko" | "en" | "ja" | "zh" | "fr" | "es";

const COPY: Record<L, {
  stage: string; gap: string; perfects: string; start: string; win: string; lose: string; result: string; short: string; long: string; perfect: string;
  again: string; next: string; help: string; stages: string; full: string; exitFull: string; mute: string; unmute: string;
}> = {
  ko: {
    stage: "{0}단계",
    gap: "다리 {0}/{1}",
    perfects: "딱 가운데 {0}",
    start: "꾹 누르면 막대가 쭉쭉 자라요!",
    win: "햄스터가 모든 탑을 건넜어요!",
    lose: "하트가 다 떨어졌어요",
    result: "{0}번 떨어졌어요",
    short: "모자라요!",
    long: "너무 길어요!",
    perfect: "딱 가운데!",
    help: "햄스터가 과자 탑 위에서 빼빼로 막대를 들고 있어요. 화면을 꾹 누르고 있으면 막대가 위로 쭉쭉 자라고, 손을 떼면 앞으로 쓰러져요. 막대 끝이 다음 탑 위에 닿으면 햄스터가 건너가고, 모자라거나 너무 길면 떨어져서 하트가 하나 줄고 그 탑을 다시 건너요. 탑 꼭대기의 빨간 띠에 막대 끝이 닿으면 '딱 가운데'예요. 뒤로 갈수록 탑이 좁아지고, 왔다 갔다 움직이는 탑도 나와요. 움직이는 탑은 막대가 쓰러질 때 어디 있을지 생각해서 손을 떼요. 떨어지지 않을수록 별이 많아요. 키보드는 Space를 누르고 있으면 막대가 자라요.",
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
    gap: "Bridge {0}/{1}",
    perfects: "Perfects {0}",
    start: "Hold and the stick grows!",
    win: "The hamster crossed every tower!",
    lose: "Out of hearts",
    result: "{0} falls",
    short: "Too short!",
    long: "Too long!",
    perfect: "Perfect!",
    help: "A hamster stands on a tower of biscuits holding a breadstick. Hold the screen and the stick grows upward; let go and it tips over forward. If its tip lands on the next tower, the hamster scurries across; too short or too long and it tumbles, costing a heart, and that tower is tried again. Landing on the red strip on top is a perfect. Later the towers get narrower, and some slide back and forth: for those, let go thinking about where the tower will be when the stick lands. The fewer falls, the more stars. Keys: hold Space to grow the stick.",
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
    gap: "橋 {0}/{1}",
    perfects: "ど真ん中 {0}",
    start: "長押しで棒がぐんぐんのびるよ！",
    win: "ハムスターが全部の塔をわたった！",
    lose: "ハートがなくなった",
    result: "{0}回落ちた",
    short: "足りない！",
    long: "長すぎ！",
    perfect: "ど真ん中！",
    help: "ハムスターがビスケットの塔の上でプレッツェルの棒を持っています。画面を長押しすると棒が上にのび、離すと前に倒れます。棒の先が次の塔にのればハムスターがわたり、足りないか長すぎると落ちてハートが1つ減り、その塔をもう一度わたります。塔のてっぺんの赤い帯にのれば「ど真ん中」。後半は塔がせまくなり、行ったり来たりする塔も出ます。動く塔は、棒が倒れたときにどこにいるかを考えて離しましょう。落ちないほど星が増えます。キーボードはSpaceを押している間、棒がのびます。",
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
    gap: "桥 {0}/{1}",
    perfects: "正中 {0}",
    start: "按住，棒子就会变长！",
    win: "仓鼠走过了所有的塔！",
    lose: "红心用完了",
    result: "掉下 {0} 次",
    short: "太短了！",
    long: "太长了！",
    perfect: "正中！",
    help: "仓鼠站在饼干塔上，手里拿着一根饼干棒。按住屏幕，棒子就向上变长；松手，它就向前倒下。棒子尖搭到下一座塔上，仓鼠就跑过去；太短或太长就会掉下去，少一颗红心，这座塔重新走。棒子尖落在塔顶的红色色带上就是“正中”。越往后塔越窄，还有来回移动的塔：对移动的塔，要想好棒子倒下时塔会在哪里再松手。掉得越少星越多。键盘按住空格，棒子就会变长。",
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
    gap: "Pont {0}/{1}",
    perfects: "En plein milieu {0}",
    start: "Maintenez et le bâton pousse !",
    win: "Le hamster a franchi toutes les tours !",
    lose: "Plus de cœurs",
    result: "{0} chutes",
    short: "Trop court !",
    long: "Trop long !",
    perfect: "En plein milieu !",
    help: "Un hamster se tient sur une tour de biscuits, un gressin dans les pattes. Maintenez l'écran et le bâton pousse vers le haut ; lâchez et il bascule en avant. Si son bout tombe sur la tour suivante, le hamster traverse ; trop court ou trop long, il chute, vous perdez un cœur et la tour est retentée. Toucher la bande rouge au sommet, c'est en plein milieu. Plus loin, les tours rétrécissent et certaines glissent d'avant en arrière : lâchez en pensant à l'endroit où sera la tour quand le bâton tombera. Moins de chutes, plus d'étoiles. Touches : maintenez Espace pour faire pousser le bâton.",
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
    gap: "Puente {0}/{1}",
    perfects: "En el centro {0}",
    start: "¡Mantén pulsado y el palito crece!",
    win: "¡El hámster cruzó todas las torres!",
    lose: "Sin corazones",
    result: "{0} caídas",
    short: "¡Muy corto!",
    long: "¡Muy largo!",
    perfect: "¡En el centro!",
    help: "Un hámster está sobre una torre de galletas con un palito de pan. Mantén pulsada la pantalla y el palito crece hacia arriba; suelta y cae hacia delante. Si la punta cae sobre la siguiente torre, el hámster cruza; si es muy corto o muy largo, se cae, pierdes un corazón y se repite esa torre. Caer sobre la franja roja de arriba es acertar en el centro. Más adelante las torres son más estrechas y algunas se deslizan de un lado a otro: suelta pensando en dónde estará la torre cuando caiga el palito. Cuantas menos caídas, más estrellas. Teclas: mantén Espacio para que crezca el palito.",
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

const MUTE_KEY = "oiyo:stretch-bridge:muted";
const W = 360;
const H = 560;
const GROUND = 400; // the towers' tops
const HOME_W = 60;

function biscuit(ctx: CanvasRenderingContext2D, x: number, w: number): void {
  ctx.fillStyle = BISCUIT.side;
  ctx.fillRect(x, GROUND, w, H - GROUND);
  ctx.fillStyle = BISCUIT.top;
  for (let y = GROUND; y < H; y += 26) ctx.fillRect(x, y, w, 18);
  ctx.fillStyle = BISCUIT.line;
  for (let y = GROUND + 6; y < H; y += 26) for (let k = x + 6; k < x + w - 4; k += 12) ctx.fillRect(k, y, 4, 4);
}

export default function StretchBridge({ locale: pageLocale }: { locale?: string }) {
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
  const [over, setOver] = useState<null | { won: boolean; stars: number; falls: number }>(null);
  const [hud, setHud] = useState({ gap: 0, hearts: HEARTS, perfects: 0, note: "" });
  const runRef = useRef<Run | null>(null);
  const acc = useRef(0);
  const [board, setBoard] = useState<(typeof STRETCH_STAGES)[number]>(STRETCH_STAGES[0]);
  const st = board;
  useRunRecord(STRETCH_SLUG, Boolean(over?.won), over?.stars ?? 0, "score", `stage-${stage + 1}`);

  const sfx = useCallback((cue: CoreCue) => {
    cues.current?.play(cue);
    const h: Record<CoreCue, Parameters<Haptics["fire"]>[0]> = { tap: "tap", place: "place", success: "success", fail: "fail", combo: "combo", win: "win", lose: "fail" };
    haptics.current?.fire(h[cue]);
  }, []);

  const start = useCallback((s: number) => {
    const fresh = rollStage(buildStage, s);
    setBoard(fresh);
    setStage(s);
    runRef.current = newRun(fresh);
    acc.current = 0;
    setHud({ gap: 0, hearts: HEARTS, perfects: 0, note: "" });
    parts.current = [];
    setOver(null);
    setTouched(false);
  }, []);

  useEffect(() => {
    const doneStages = loadClearedStages(STRETCH_SLUG, STAGE_COUNT);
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
      const r = runRef.current;
      if (!r) {
        raf = requestAnimationFrame(loop);
        return;
      }
      if (!r.over) {
        acc.current += dt;
        while (acc.current >= DT && !r.over) {
          acc.current -= DT;
          const before = r.phase;
          step(r);
          if (before === "fall" && r.phase !== "fall") {
            const note = r.last === "short" ? c.short : r.last === "long" ? c.long : r.last === "perfect" ? c.perfect : "";
            setHud({ gap: r.gap, hearts: r.hearts, perfects: r.perfects, note });
            sfx(r.last === "short" || r.last === "long" ? "fail" : r.last === "perfect" ? "combo" : "place");
          }
          if ((before === "walk" || before === "tumble") && r.phase !== before) setHud((h) => ({ ...h, gap: r.gap, hearts: r.hearts, note: "" }));
        }
        if (r.over) {
          setOver({ won: r.won, stars: starsFor(r), falls: r.falls });
          if (r.won) {
            setCleared(markStageCleared(STRETCH_SLUG, r.stage.stage, STAGE_COUNT));
            spawnBurst(parts.current, W / 2, 260, ["#ffd43b", "#ff8787", "#fff"], 30, 140, 3);
            sfx("win");
          } else sfx("lose");
        }
      }
      stepParticles(parts.current, dt, 160);
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        // a sunset sky with soft clouds
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, "#ffd8a8");
        sky.addColorStop(1, "#ffe3e3");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#fff4e6";
        for (const [x, y] of [[60, 110], [240, 80], [300, 170]]) ctx.fillRect(x, y, 70, 14);
        const g = r.stage.gaps[Math.min(r.gap, r.stage.gaps.length - 1)];
        // the home tower, and the next one (sliding, if it does)
        biscuit(ctx, EDGE - HOME_W, HOME_W);
        if (!r.won) {
          const left = EDGE + towerLeft(g, r.readyTick);
          biscuit(ctx, left, g.width);
          ctx.fillStyle = BISCUIT.perfect;
          ctx.fillRect(left + g.width / 2 - PERFECT, GROUND, PERFECT * 2, 5);
        }
        // the breadstick: upright while it grows, tipping as it falls, flat once down
        let ang = 0;
        if (r.phase === "fall") ang = Math.min(1, r.tick / FALL) * (Math.PI / 2);
        else if (r.phase === "walk" || r.phase === "tumble") ang = Math.PI / 2;
        if (r.phase === "tumble") ang = Math.PI / 2 + Math.min(1, r.tick / 20) * (Math.PI / 2);
        if (r.stick > 0 && r.phase !== "ready") {
          ctx.save();
          ctx.translate(EDGE, GROUND);
          ctx.rotate(ang);
          ctx.fillStyle = BISCUIT.stick;
          ctx.fillRect(-3, -r.stick, 6, r.stick);
          ctx.fillStyle = BISCUIT.stickTip;
          for (let y = 8; y < r.stick; y += 14) ctx.fillRect(-3, -y, 6, 3);
          ctx.restore();
        }
        // the hamster: waits at the edge, scurries along the stick, or tumbles off its end
        let hx = EDGE - 14;
        let hy = GROUND - 12;
        if (r.phase === "walk") hx = EDGE - 14 + Math.min(1, r.tick / (WALK * 0.8)) * r.stick;
        if (r.phase === "tumble") {
          const k = Math.min(1, r.tick / WALK);
          hx = EDGE - 14 + Math.min(1, k * 3) * Math.max(0, r.stick);
          hy = GROUND - 12 + Math.max(0, k * 3 - 1) * 120;
        }
        drawSprite(ctx, HAMSTER_ART, hx, hy, { scale: 3 });
        drawParticles(ctx, parts.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [sfx, c]);

  const hold = (down: boolean) => {
    const r = runRef.current;
    if (!r || r.over) return;
    if (down) setTouched(true);
    const was = r.phase;
    press(r, down);
    if (down && was === "ready" && r.phase === "grow") sfx("tap");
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

  return (
    <div
      ref={containerRef}
      data-game="stretch-bridge"
      className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overflow-y-auto overscroll-none bg-background p-3" : "mx-auto w-full max-w-md space-y-2"}
    >
      {/* room for two lines from the start, so a font swap that wraps the badges can't push the board down */}
      <div className="flex min-h-24 flex-wrap content-start items-center gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary">{fill(c.stage, stage + 1)}</Badge>
          <Badge variant="outline">{fill(c.gap, Math.min(hud.gap + 1, st.gaps.length), st.gaps.length)}</Badge>
          <Badge variant="outline" aria-label={`${hud.hearts}/${HEARTS}`}>{"♥".repeat(Math.max(0, hud.hearts))}{"♡".repeat(Math.max(0, HEARTS - hud.hearts))}</Badge>
          <Badge variant="outline">{fill(c.perfects, hud.perfects)}</Badge>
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
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            hold(true);
          }}
          onPointerUp={() => hold(false)}
          onPointerCancel={() => hold(false)}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
          className="pixelated mx-auto block h-auto w-full max-w-sm touch-none select-none rounded-2xl border-4 border-border"
          aria-label={c.help}
        />
        {hud.note && !over ? (
          <div className="pointer-events-none absolute inset-x-4 top-3 text-center" aria-live="polite">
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
            <p className="text-lg font-bold">{over.won ? c.win : c.lose}</p>
            {over.won ? <p className="text-sm text-muted-foreground">{fill(c.result, over.falls)}</p> : null}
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
