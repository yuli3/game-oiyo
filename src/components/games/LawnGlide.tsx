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
import { LAWN_SLUG, LAWN_STAGES, buildStage, STAGE_COUNT, battery, glide, glidePath, newLawn, starsFor, type Dir, type Lawn } from "../../lib/games/lawn-glide";
import { BED_ART, GRASS, HEDGE_ART, MOWER_ART } from "../../lib/games/lawn-glide-art";
import type { Locale } from "../../lib/i18n";
import { rollStage } from "../../lib/games/stage-variety";

type L = "ko" | "en" | "ja" | "zh" | "fr" | "es";

const COPY: Record<L, {
  stage: string; battery: string; moves: string; start: string; win: string; lose: string; result: string;
  again: string; next: string; help: string; stages: string; full: string; exitFull: string; mute: string; unmute: string;
}> = {
  ko: {
    stage: "{0}단계",
    battery: "배터리 {0}",
    moves: "이동 {0} · 목표 {1}",
    start: "밀어서 잔디깎이를 보내요!",
    win: "잔디를 줄무늬로 다 깎았어요!",
    lose: "배터리가 다 됐어요",
    result: "{0}번 만에 다 깎았어요",
    help: "잔디깎이 로봇은 한 번 밀면 울타리나 화단에 부딪힐 때까지 쭉 미끄러지며 지나간 칸의 잔디를 깎아요. 화면을 위·아래·왼쪽·오른쪽으로 밀어 방향을 정하고, 배터리가 떨어지기 전에 잔디밭의 모든 칸을 깎으면 통과예요. 목표 이동 수에 가까울수록 별이 많아요. 요령은 막다른 구석부터 깎는 것, 그리고 한 번 지나간 긴 줄은 되도록 다시 지나지 않는 것이에요. 키보드는 화살표 키로 움직여요.",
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
    battery: "Battery {0}",
    moves: "Glides {0} · par {1}",
    start: "Swipe to send the mower off!",
    win: "Every stripe of the lawn is mowed!",
    lose: "The battery ran out",
    result: "Mowed it all in {0} glides",
    help: "Push the robot mower once and it glides until a hedge or a flower bed stops it, mowing every square it crosses. Swipe up, down, left or right to choose the way, and mow every square of the lawn before the battery runs out. The closer to par, the more stars. The knack is mowing the dead-end corners first, and not crossing a long stripe you've already cut if you can help it. Keys: the arrow keys glide the mower.",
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
    battery: "バッテリー {0}",
    moves: "移動 {0} · 目標 {1}",
    start: "スワイプで芝刈り機を発進！",
    win: "芝生をしましまに全部刈ったよ！",
    lose: "バッテリーが切れた",
    result: "{0}回で全部刈れた",
    help: "芝刈りロボットはひと押しすると、垣根か花壇にぶつかるまでまっすぐすべり、通ったマスの芝を刈ります。上・下・左・右にスワイプして向きを決め、バッテリーが切れる前に芝生のすべてのマスを刈ればクリア。目標の移動数に近いほど星が増えます。コツは行き止まりの角から刈ること、そして一度通った長い列はなるべくもう一度通らないこと。キーボードは矢印キーで動かします。",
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
    battery: "电量 {0}",
    moves: "滑行 {0} · 目标 {1}",
    start: "滑动屏幕，派出割草机！",
    win: "整片草坪都割成条纹啦！",
    lose: "电量用完了",
    result: "{0} 次滑行全部割完",
    help: "割草机器人推一下就会一直滑，直到撞上树篱或花坛才停，经过的格子都会割好。向上、下、左、右滑动来选方向，在电量用完前割完草坪的每一格即过关，越接近目标次数星越多。诀窍是先割死角，已经割过的长条尽量别再走。键盘用方向键移动。",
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
    battery: "Batterie {0}",
    moves: "Glissades {0} · par {1}",
    start: "Glissez pour lancer la tondeuse !",
    win: "Toute la pelouse est tondue en rayures !",
    lose: "La batterie est à plat",
    result: "Tout tondu en {0} glissades",
    help: "Poussez la tondeuse robot une fois et elle glisse jusqu'à ce qu'une haie ou un massif l'arrête, en tondant chaque case traversée. Glissez vers le haut, le bas, la gauche ou la droite pour choisir la direction, et tondez toute la pelouse avant que la batterie lâche. Plus vous êtes près du par, plus vous gagnez d'étoiles. L'astuce : tondre d'abord les coins en cul-de-sac, et éviter de repasser sur une longue rayure déjà coupée. Touches : les flèches font glisser la tondeuse.",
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
    battery: "Batería {0}",
    moves: "Deslices {0} · par {1}",
    start: "¡Desliza para lanzar el cortacésped!",
    win: "¡Todo el césped cortado a rayas!",
    lose: "Se acabó la batería",
    result: "Todo cortado en {0} deslices",
    help: "Empuja una vez el cortacésped robot y se desliza hasta que un seto o un parterre lo para, cortando cada casilla por la que pasa. Desliza hacia arriba, abajo, izquierda o derecha para elegir la dirección y corta todo el césped antes de que se agote la batería. Cuanto más cerca del par, más estrellas. El truco es cortar primero los rincones sin salida y no volver a pasar por una franja larga ya cortada si puedes evitarlo. Teclas: las flechas deslizan el cortacésped.",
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

const MUTE_KEY = "oiyo:lawn-glide:muted";
const W = 360;
const H = 560;
const TOP = 70;
const AREA = 440;
const SPEED = 18; // squares a second, as drawn

function layout(w: number, h: number) {
  const cell = Math.floor(Math.min(340 / w, AREA / h));
  return { cell, ox: Math.round((W - w * cell) / 2), oy: Math.round(TOP + (AREA - h * cell) / 2) };
}

export default function LawnGlide({ locale: pageLocale }: { locale?: string }) {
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
  const [over, setOver] = useState<null | { won: boolean; stars: number; moves: number }>(null);
  const [moves, setMoves] = useState(0);
  const lawnRef = useRef<Lawn | null>(null);
  // the mower as drawn: it slides along the squares of its last glide
  const drawn = useRef<{ path: number[]; from: number; t: number }>({ path: [], from: 0, t: 0 });
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const [board, setBoard] = useState<(typeof LAWN_STAGES)[number]>(LAWN_STAGES[0]);
  const st = board;
  useRunRecord(LAWN_SLUG, Boolean(over?.won), over?.stars ?? 0, "score", `stage-${stage + 1}`);

  const sfx = useCallback((cue: CoreCue) => {
    cues.current?.play(cue);
    const h: Record<CoreCue, Parameters<Haptics["fire"]>[0]> = { tap: "tap", place: "place", success: "success", fail: "fail", combo: "combo", win: "win", lose: "fail" };
    haptics.current?.fire(h[cue]);
  }, []);

  const start = useCallback((s: number) => {
    const fresh = rollStage(buildStage, s);
    setBoard(fresh);
    setStage(s);
    lawnRef.current = newLawn(fresh);
    drawn.current = { path: [], from: fresh.start, t: 0 };
    setMoves(0);
    parts.current = [];
    setOver(null);
    setTouched(false);
  }, []);

  useEffect(() => {
    const doneStages = loadClearedStages(LAWN_SLUG, STAGE_COUNT);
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
      const l = lawnRef.current;
      if (!l) {
        raf = requestAnimationFrame(loop);
        return;
      }
      stepParticles(parts.current, dt, 120);
      const d = drawn.current;
      d.t = Math.min(d.path.length, d.t + dt * SPEED);
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        const { w, h } = l.stage;
        const { cell, ox, oy } = layout(w, h);
        ctx.fillStyle = "#2b8a3e";
        ctx.fillRect(0, 0, W, H);
        // the squares behind the drawn mower are mowed; the ones ahead wait for it to get there
        const ahead = new Set(d.path.slice(Math.floor(d.t)));
        const scale = Math.max(2, Math.floor(cell / 8));
        for (let i = 0; i < w * h; i++) {
          const x = ox + (i % w) * cell;
          const y = oy + Math.floor(i / w) * cell;
          if (l.stage.walls[i]) {
            drawSprite(ctx, (i * 7) % 5 === 0 ? BED_ART : HEDGE_ART, x, y, { scale, center: false });
            continue;
          }
          const cut = l.mowed[i] && !ahead.has(i);
          ctx.fillStyle = cut ? (Math.floor(i / w) % 2 ? GRASS.cut : GRASS.cutStripe) : (i + Math.floor(i / w)) % 2 ? GRASS.tall : GRASS.tallDark;
          ctx.fillRect(x, y, cell, cell);
          if (!cut) {
            // tufts of tall grass
            ctx.fillStyle = "#40c057";
            for (let k = 0; k < 3; k++) ctx.fillRect(x + 4 + ((k * 11 + i * 5) % Math.max(1, cell - 10)), y + 5 + ((k * 7 + i * 3) % Math.max(1, cell - 12)), 2, 5);
          }
        }
        // the mower: between two squares of its path
        const k = Math.floor(d.t);
        const a = k === 0 ? d.from : d.path[k - 1];
        const b = k < d.path.length ? d.path[k] : a;
        const f = d.t - k;
        const cx = ox + ((a % w) + ((b % w) - (a % w)) * f + 0.5) * cell;
        const cy = oy + (Math.floor(a / w) + (Math.floor(b / w) - Math.floor(a / w)) * f + 0.5) * cell;
        drawSprite(ctx, MOWER_ART, cx, cy, { scale: Math.max(2, Math.floor(cell / 9)) });
        drawParticles(ctx, parts.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const go = (d: Dir) => {
    const l = lawnRef.current;
    if (!l || l.over) return;
    setTouched(true);
    const from = l.at;
    const path = glidePath(l.stage, from, d);
    const fresh = glide(l, d);
    if (fresh < 0) {
      sfx("fail");
      return;
    }
    drawn.current = { path, from, t: 0 };
    setMoves(l.moves);
    sfx(fresh > 0 ? "place" : "tap");
    if (l.over) {
      setOver({ won: l.won, stars: starsFor(l), moves: l.moves });
      if (l.won) {
        setCleared(markStageCleared(LAWN_SLUG, l.stage.stage, STAGE_COUNT));
        spawnBurst(parts.current, W / 2, 280, ["#ffd43b", "#69db7c", "#fff"], 30, 140, 3);
        sfx("win");
      } else sfx("lose");
    }
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.hypot(dx, dy) < 18) return;
    go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
  };
  const onKey = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const k: Record<string, Dir> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
    if (!(e.key in k)) return;
    e.preventDefault();
    go(k[e.key]);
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
      data-game="lawn-glide"
      className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overflow-y-auto overscroll-none bg-background p-3" : "mx-auto w-full max-w-md space-y-2"}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary">{fill(c.stage, stage + 1)}</Badge>
        <Badge variant="outline">{fill(c.moves, moves, st.par)}</Badge>
        <Badge variant="outline">{fill(c.battery, battery(st) - moves)}</Badge>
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
          onPointerUp={onUp}
          onPointerCancel={() => (swipe.current = null)}
          onKeyDown={onKey}
          className="pixelated mx-auto block h-auto w-full max-w-sm touch-none select-none rounded-2xl border-4 border-border"
          aria-label={c.help}
        />
        {!touched && !over ? (
          <div className="pointer-events-none absolute inset-x-4 bottom-6 text-center" aria-hidden="true">
            <span className="inline-block rounded-2xl bg-background/85 px-4 py-2 text-base font-bold shadow">{c.start}</span>
          </div>
        ) : null}
        {over ? (
          <div className="absolute inset-x-4 top-1/4 space-y-2 rounded-lg border border-primary/40 bg-background/90 p-3 text-center" role="status">
            <p className="text-lg font-bold">{over.won ? c.win : c.lose}</p>
            {over.won ? <p className="text-sm text-muted-foreground">{fill(c.result, over.moves)}</p> : null}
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
