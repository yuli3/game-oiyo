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
import { PETAL_SLUG, PETAL_STAGES, STAGE_COUNT, limitFor, newFlower, starsFor, tap, type Flower } from "../../lib/games/petal-rings";
import { BEE_ART, MIDDLE_ART, PETAL_COLORS } from "../../lib/games/petal-rings-art";
import type { Locale } from "../../lib/i18n";

type L = "ko" | "en" | "ja" | "zh" | "fr" | "es";

const COPY: Record<L, {
  stage: string; turns: string; left: string; start: string; win: string; lose: string; result: string;
  again: string; next: string; help: string; stages: string; full: string; exitFull: string; mute: string; unmute: string;
}> = {
  ko: {
    stage: "{0}단계",
    turns: "돌림 {0} · 목표 {1}",
    left: "남은 횟수 {0}",
    start: "고리를 눌러 꽃잎을 돌려요!",
    win: "꽃잎이 줄줄이 맞았어요!",
    lose: "돌릴 횟수를 다 썼어요",
    result: "{0}번 돌려 맞췄어요",
    help: "꽃이 가운데를 둘러싼 꽃잎 고리 여러 개로 되어 있어요. 고리를 누르면 꽃잎 한 칸만큼 시계 방향으로 돌아요. 리본으로 묶인 고리는 함께 돌고, 주황 리본으로 묶인 고리는 반대로 돌아요. 가운데에서 바깥으로 뻗은 모든 꽃잎 줄이 한 색이 되게 맞추면 통과예요. 목표 횟수에 가까울수록 별이 많고, 정해진 횟수를 넘기면 다시 해야 해요. 요령은 묶이지 않은 고리를 마지막에 맞추는 것, 그리고 반대로 도는 리본은 몇 번 더 돌려 상쇄하는 것이에요. 키보드는 위·아래로 고리를 고르고 Space로 돌려요.",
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
    turns: "Turns {0} · par {1}",
    left: "{0} turns left",
    start: "Tap a ring to turn its petals!",
    win: "Every line of petals matches!",
    lose: "Out of turns",
    result: "Lined up in {0} turns",
    help: "The flower is made of rings of petals around its middle. Tap a ring and it turns one petal clockwise. Rings tied to it with a ribbon turn with it; an orange ribbon turns its ring the other way. Line them up so every line of petals from the middle outward is a single colour to pass. The closer to par, the more stars, and running out of turns means trying again. The knack is leaving the untied rings for last, and undoing an opposite ribbon by turning a few more times. Keys: up and down choose a ring, Space turns it.",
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
    turns: "回した数 {0} · 目標 {1}",
    left: "残り {0}回",
    start: "輪をタップして花びらを回そう！",
    win: "花びらの列が全部そろった！",
    lose: "回せる回数がなくなった",
    result: "{0}回でそろえた",
    help: "花は真ん中をかこむ花びらの輪でできています。輪をタップすると花びら1枚ぶん時計回りに回ります。リボンでつながった輪はいっしょに回り、オレンジのリボンでつながった輪は逆に回ります。真ん中から外へのびる花びらの列がどれも1色になるようにそろえればクリア。目標の回数に近いほど星が増え、決められた回数をこえるとやり直しです。コツは、つながっていない輪を最後にそろえること、逆に回るリボンは何回か多く回して打ち消すこと。キーボードは上下で輪を選び、Spaceで回します。",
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
    turns: "转动 {0} · 目标 {1}",
    left: "还剩 {0} 次",
    start: "点一个圈，转动花瓣！",
    win: "每一列花瓣都对齐了！",
    lose: "转动次数用完了",
    result: "转 {0} 次对齐",
    help: "这朵花由围着花心的好几圈花瓣组成。点一个圈，它就顺时针转一片花瓣。用缎带连着的圈会一起转，橙色缎带连着的圈会反着转。让从花心向外的每一列花瓣都是同一种颜色即过关。越接近目标次数星越多，超过规定次数就得重来。诀窍是把没连着的圈留到最后再对，反着转的缎带就多转几次抵消。键盘用上下选圈，空格转动。",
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
    turns: "Tours {0} · par {1}",
    left: "{0} tours restants",
    start: "Touchez un anneau pour tourner ses pétales !",
    win: "Chaque rangée de pétales est assortie !",
    lose: "Plus de tours",
    result: "Aligné en {0} tours",
    help: "La fleur est faite d'anneaux de pétales autour de son cœur. Touchez un anneau et il tourne d'un pétale dans le sens horaire. Les anneaux liés par un ruban tournent avec lui ; un ruban orange fait tourner son anneau dans l'autre sens. Alignez-les pour que chaque rangée de pétales, du cœur vers l'extérieur, soit d'une seule couleur. Plus vous êtes près du par, plus vous gagnez d'étoiles, et sans tours restants il faut recommencer. L'astuce : garder les anneaux libres pour la fin, et compenser un ruban inverse en tournant quelques fois de plus. Touches : haut et bas choisissent un anneau, Espace le tourne.",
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
    turns: "Giros {0} · par {1}",
    left: "Quedan {0} giros",
    start: "¡Toca un anillo para girar sus pétalos!",
    win: "¡Cada fila de pétalos coincide!",
    lose: "Sin giros",
    result: "Alineada en {0} giros",
    help: "La flor está hecha de anillos de pétalos alrededor de su centro. Toca un anillo y gira un pétalo en el sentido de las agujas. Los anillos atados con una cinta giran con él; una cinta naranja hace girar su anillo al revés. Alinéalos para que cada fila de pétalos, del centro hacia fuera, sea de un solo color. Cuanto más cerca del par, más estrellas, y sin giros toca volver a empezar. El truco es dejar los anillos sueltos para el final y compensar una cinta inversa girando unas veces más. Teclas: arriba y abajo eligen un anillo, Espacio lo gira.",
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

const MUTE_KEY = "oiyo:petal-rings:muted";
const W = 360;
const H = 560;
const CX = 180;
const CY = 300;
const R0 = 34;

const ringW = (n: number) => Math.min(30, 136 / n);

export default function PetalRings({ locale: pageLocale }: { locale?: string }) {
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
  const flowerRef = useRef<Flower | null>(null);
  // the rings' turns as drawn: they ease toward the real (unwrapped) turn
  const shown = useRef<number[]>([]);
  const goal = useRef<number[]>([]);
  const cursor = useRef<{ r: number; shown: boolean }>({ r: 0, shown: false });
  const st = PETAL_STAGES[stage];

  useRunRecord(PETAL_SLUG, Boolean(over?.won), over?.stars ?? 0, "score", `stage-${stage + 1}`);

  const sfx = useCallback((cue: CoreCue) => {
    cues.current?.play(cue);
    const h: Record<CoreCue, Parameters<Haptics["fire"]>[0]> = { tap: "tap", place: "place", success: "success", fail: "fail", combo: "combo", win: "win", lose: "fail" };
    haptics.current?.fire(h[cue]);
  }, []);

  const start = useCallback((s: number) => {
    setStage(s);
    const f = newFlower(PETAL_STAGES[s]);
    flowerRef.current = f;
    shown.current = f.turn.slice();
    goal.current = f.turn.slice();
    cursor.current = { r: 0, shown: false };
    setMoves(0);
    parts.current = [];
    setOver(null);
    setTouched(false);
  }, []);

  useEffect(() => {
    const doneStages = loadClearedStages(PETAL_SLUG, STAGE_COUNT);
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
      const f = flowerRef.current;
      if (!f) {
        raf = requestAnimationFrame(loop);
        return;
      }
      stepParticles(parts.current, dt, 120);
      shown.current = shown.current.map((v, r) => v + (goal.current[r] - v) * Math.min(1, dt * 10));
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = "#ebfbee";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#d3f9d8";
        for (let y = 0; y < H; y += 24) for (let x = (y / 24) % 2 ? 0 : 24; x < W; x += 48) ctx.fillRect(x + 8, y + 8, 6, 6);
        const { k, pattern } = f.stage;
        const n = f.turn.length;
        const rw = ringW(n);
        const step = (Math.PI * 2) / k;
        for (let r = n - 1; r >= 0; r--) {
          const r0 = R0 + r * rw;
          const r1 = r0 + rw - 2;
          for (let a = 0; a < k; a++) {
            const mid = -Math.PI / 2 + (a + shown.current[r]) * step;
            ctx.fillStyle = PETAL_COLORS[pattern[a] % PETAL_COLORS.length];
            ctx.beginPath();
            ctx.arc(CX, CY, r1, mid - step / 2 + 0.04, mid + step / 2 - 0.04);
            ctx.arc(CX, CY, r0, mid + step / 2 - 0.04, mid - step / 2 + 0.04, true);
            ctx.closePath();
            ctx.fill();
          }
          if (cursor.current.shown && cursor.current.r === r) {
            ctx.strokeStyle = "#1c7ed6";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(CX, CY, r1 + 1, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        // ribbons: from each ring to the rings its tap drags along (orange when it drags them the other way)
        f.stage.links.forEach((row, r) => {
          row.forEach((d, j) => {
            if (j === r || !d) return;
            const ang = Math.PI * 0.75 + r * 0.22;
            const ra = R0 + (r + 0.5) * rw;
            const rb = R0 + (j + 0.5) * rw;
            ctx.strokeStyle = d > 0 ? "#2b8a3e" : "#e8590c";
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(CX + Math.cos(ang) * ra, CY + Math.sin(ang) * ra);
            ctx.lineTo(CX + Math.cos(ang) * rb, CY + Math.sin(ang) * rb);
            ctx.stroke();
            ctx.fillStyle = ctx.strokeStyle;
            ctx.beginPath();
            ctx.arc(CX + Math.cos(ang) * ra, CY + Math.sin(ang) * ra, 4, 0, Math.PI * 2);
            ctx.fill();
          });
        });
        drawSprite(ctx, MIDDLE_ART, CX, CY, { scale: Math.max(4, Math.floor(R0 / 4)) });
        drawSprite(ctx, BEE_ART, 300 + Math.sin(now / 600) * 10, 120 + Math.cos(now / 500) * 6, { scale: 3 });
        drawParticles(ctx, parts.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const turnRing = (r: number) => {
    const f = flowerRef.current;
    if (!f || f.over) return;
    setTouched(true);
    const row = f.stage.links[r];
    if (!tap(f, r)) return;
    goal.current = goal.current.map((v, j) => v + row[j]);
    setMoves(f.moves);
    sfx("tap");
    if (f.over) {
      setOver({ won: f.won, stars: starsFor(f), moves: f.moves });
      if (f.won) {
        setCleared(markStageCleared(PETAL_SLUG, f.stage.stage, STAGE_COUNT));
        spawnBurst(parts.current, CX, CY, ["#ffd43b", "#ff8787", "#fff"], 30, 140, 3);
        sfx("win");
      } else sfx("lose");
    }
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const f = flowerRef.current;
    if (!f) return;
    cursor.current.shown = false;
    const rc = e.currentTarget.getBoundingClientRect();
    const fx = ((e.clientX - rc.left) * W) / rc.width;
    const fy = ((e.clientY - rc.top) * H) / rc.height;
    const d = Math.hypot(fx - CX, fy - CY);
    const r = Math.floor((d - R0) / ringW(f.turn.length));
    if (r >= 0 && r < f.turn.length) turnRing(r);
  };
  const onKey = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const f = flowerRef.current;
    if (!f || f.over) return;
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Enter"].includes(e.key)) return;
    e.preventDefault();
    setTouched(true);
    const cur = cursor.current;
    if (!cur.shown) {
      cur.shown = true;
      if (e.key !== " " && e.key !== "Enter") return;
    }
    const n = f.turn.length;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") cur.r = (cur.r + 1) % n;
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") cur.r = (cur.r - 1 + n) % n;
    else turnRing(cur.r);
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
      data-game="petal-rings"
      className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overflow-y-auto overscroll-none bg-background p-3" : "mx-auto w-full max-w-md space-y-2"}
    >
      {/* room for two lines from the start, so a font swap that wraps the badges can't push the board down */}
      <div className="flex min-h-24 flex-wrap content-start items-center gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary">{fill(c.stage, stage + 1)}</Badge>
          <Badge variant="outline">{fill(c.turns, moves, st.par)}</Badge>
          <Badge variant="outline">{fill(c.left, limitFor(st) - moves)}</Badge>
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
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">{c.stages}</summary>
        <div className="pt-2">
          <StageBar count={STAGE_COUNT} current={stage} cleared={cleared} locale={locale} onSelect={(i) => start(i)} />
        </div>
      </details>
    </div>
  );
}
