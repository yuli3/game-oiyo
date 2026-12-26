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
import { CX, CY, HEARTS, SLICE_SLUG, SLICE_STAGES, buildStage, STAGE_COUNT, cut, newBoard, pieces, points, splitShare, starsFor, type Board, type Pt } from "../../lib/games/fair-slice";
import { CHERRY_ART, FOOD_COLORS, KNIFE_ART } from "../../lib/games/fair-slice-art";
import type { Locale } from "../../lib/i18n";
import { rollStage } from "../../lib/games/stage-variety";

type L = "ko" | "en" | "ja" | "zh" | "fr" | "es";

const COPY: Record<L, {
  stage: string; round: string; aim: string; start: string; win: string; lose: string; result: string; off: string; cherry: string; good: string;
  again: string; next: string; help: string; stages: string; full: string; exitFull: string; mute: string; unmute: string;
}> = {
  ko: {
    stage: "{0}단계",
    round: "{0}/{1}번째",
    aim: "목표 {0}",
    start: "한 번에 쭉 밀어서 똑바로 잘라요!",
    win: "모두 공평하게 잘랐어요!",
    lose: "하트가 다 떨어졌어요",
    result: "{0}번 빗나갔어요",
    off: "{0}% · 아쉬워요!",
    cherry: "체리를 잘랐어요!",
    good: "{0}% · 딱 좋아요!",
    help: "토스트·피자·치즈·케이크가 하나씩 도마에 올라와요. 화면을 한 번에 쭉 밀면 그 방향으로 곧게 잘려요. 위에 적힌 비율대로 나눠야 해요. 처음에는 반반이고, 나중에는 1:2(3분의 1)나 1:3(4분의 1)도 나와요. 작은 쪽의 비율이 목표에 충분히 가까우면 통과, 너무 빗나가거나 위에 올린 체리를 자르면 하트가 하나 줄고 그 음식을 다시 잘라요. 빗나가지 않을수록 별이 많아요. 요령은 모양의 무게중심을 떠올려 그곳을 지나게 자르는 것, 그리고 길쭉한 모양은 짧은 쪽으로 자르는 것이에요. 키보드는 화살표 왼쪽·오른쪽으로 칼선을 옮기고, 위·아래로 돌리고, Space로 잘라요.",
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
    round: "{0} of {1}",
    aim: "Aim {0}",
    start: "One swipe, straight through!",
    win: "Every piece cut fair!",
    lose: "Out of hearts",
    result: "{0} misses",
    off: "{0}% · so close!",
    cherry: "You cut a cherry!",
    good: "{0}% · just right!",
    help: "Toast, pizza, cheese and cake come to the board one at a time. Swipe once across the screen and it's cut straight along that line. Split it in the share shown at the top: half and half at first, and later 1:2 (a third) or 1:3 (a quarter). If the smaller side is close enough to the share you pass; too far off, or through a cherry on top, costs a heart and that piece comes back. The fewer misses, the more stars. The knack is picturing where the shape balances and cutting through there, and cutting long shapes across their short side. Keys: left and right move the cut line, up and down turn it, Space cuts.",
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
    round: "{0}/{1}個目",
    aim: "目標 {0}",
    start: "ひと振りでまっすぐ切ろう！",
    win: "全部きっちり切り分けた！",
    lose: "ハートがなくなった",
    result: "{0}回はずれた",
    off: "{0}% · おしい！",
    cherry: "さくらんぼを切っちゃった！",
    good: "{0}% · ぴったり！",
    help: "トースト・ピザ・チーズ・ケーキがひとつずつまな板に来ます。画面をひと振りでスワイプすると、その線でまっすぐ切れます。上に書かれた割合に分けましょう。最初は半分ずつ、あとで1:2（3分の1）や1:3（4分の1）も出ます。小さい方の割合が目標に十分近ければクリア、大きくはずれるか上のさくらんぼを切るとハートが1つ減り、その食べ物をもう一度切ります。はずれが少ないほど星が増えます。コツは形の重心を思い浮かべてそこを通るように切ること、細長い形は短い方向に切ること。キーボードは矢印の左右で切り線を動かし、上下で回し、Spaceで切ります。",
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
    round: "第{0}/{1}个",
    aim: "目标 {0}",
    start: "一刀划过去，切得笔直！",
    win: "每一块都切得很公平！",
    lose: "红心用完了",
    result: "失手 {0} 次",
    off: "{0}% · 差一点！",
    cherry: "切到樱桃了！",
    good: "{0}% · 刚刚好！",
    help: "吐司、披萨、奶酪、蛋糕一个个来到砧板上。在屏幕上一口气划过去，就会沿那条线笔直切开。按上方写的比例来分：一开始是一半一半，之后还有 1:2（三分之一）和 1:3（四分之一）。小的那块比例足够接近目标就过关；偏太多，或切到上面的樱桃，就少一颗红心，这块重新切。失手越少星越多。诀窍是想象形状的重心，从那里切过去；细长的形状横着短边切。键盘用左右方向键移动刀线，上下旋转，空格切。",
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
    round: "{0} sur {1}",
    aim: "Visez {0}",
    start: "Un seul geste, bien droit !",
    win: "Tout est coupé équitablement !",
    lose: "Plus de cœurs",
    result: "{0} ratés",
    off: "{0} % · presque !",
    cherry: "Vous avez coupé une cerise !",
    good: "{0} % · parfait !",
    help: "Toast, pizza, fromage et gâteau arrivent un par un sur la planche. Glissez d'un seul geste sur l'écran et c'est coupé droit le long de ce trait. Partagez selon la part indiquée en haut : moitié-moitié au début, puis 1:2 (un tiers) ou 1:3 (un quart). Si le petit côté est assez proche de la part, c'est gagné ; trop loin, ou à travers une cerise, vous perdez un cœur et la pièce revient. Moins de ratés, plus d'étoiles. L'astuce : imaginer le point d'équilibre de la forme et couper par là, et couper les formes allongées dans leur largeur. Touches : gauche et droite déplacent le trait, haut et bas le tournent, Espace coupe.",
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
    round: "{0} de {1}",
    aim: "Objetivo {0}",
    start: "¡Un solo gesto, bien recto!",
    win: "¡Todo cortado a partes justas!",
    lose: "Sin corazones",
    result: "{0} fallos",
    off: "{0} % · ¡casi!",
    cherry: "¡Cortaste una cereza!",
    good: "{0} % · ¡perfecto!",
    help: "Tostada, pizza, queso y tarta llegan a la tabla de uno en uno. Desliza de una vez por la pantalla y se corta recto por esa línea. Divide según la proporción de arriba: mitad y mitad al principio, y luego 1:2 (un tercio) o 1:3 (un cuarto). Si el lado pequeño se acerca lo bastante, superas el corte; si te alejas demasiado o cortas una cereza, pierdes un corazón y la pieza vuelve. Cuantos menos fallos, más estrellas. El truco es imaginar el punto de equilibrio de la forma y cortar por ahí, y cortar las formas alargadas por su lado corto. Teclas: izquierda y derecha mueven la línea, arriba y abajo la giran, Espacio corta.",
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

const shareLabel = (s: number) => (s > 0.45 ? "1 : 1" : s > 0.3 ? "1 : 2" : "1 : 3");

const MUTE_KEY = "oiyo:fair-slice:muted";
const W = 360;
const H = 560;

function fillPoly(ctx: CanvasRenderingContext2D, pts: Pt[], dx = 0, dy = 0): void {
  if (pts.length < 3) return;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
  ctx.closePath();
}

export default function FairSlice({ locale: pageLocale }: { locale?: string }) {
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
  const [over, setOver] = useState<null | { won: boolean; stars: number; misses: number }>(null);
  const [hud, setHud] = useState({ round: 0, hearts: HEARTS, note: "" });
  const boardRef = useRef<Board | null>(null);
  // the last cut, shown for a moment: the two pieces drift apart
  const shown = useRef<{ round: number; a: Pt; b: Pt; t: number } | null>(null);
  const drag = useRef<{ a: Pt; b: Pt; id: number } | null>(null);
  // keyboard: a guide line through the board's middle, moved and turned
  const guide = useRef<{ off: number; th: number; on: boolean }>({ off: 0, th: Math.PI / 2, on: false });
  const [board, setBoard] = useState<(typeof SLICE_STAGES)[number]>(SLICE_STAGES[0]);
  const st = board;
  useRunRecord(SLICE_SLUG, Boolean(over?.won), over?.stars ?? 0, "score", `stage-${stage + 1}`);

  const sfx = useCallback((cue: CoreCue) => {
    cues.current?.play(cue);
    const h: Record<CoreCue, Parameters<Haptics["fire"]>[0]> = { tap: "tap", place: "place", success: "success", fail: "fail", combo: "combo", win: "win", lose: "fail" };
    haptics.current?.fire(h[cue]);
  }, []);

  const start = useCallback((s: number) => {
    const fresh = rollStage(buildStage, s);
    setBoard(fresh);
    setStage(s);
    boardRef.current = newBoard(fresh);
    shown.current = null;
    guide.current = { off: 0, th: Math.PI / 2, on: false };
    setHud({ round: 0, hearts: HEARTS, note: "" });
    parts.current = [];
    setOver(null);
    setTouched(false);
  }, []);

  useEffect(() => {
    const doneStages = loadClearedStages(SLICE_SLUG, STAGE_COUNT);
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
      const bd = boardRef.current;
      if (!bd) {
        raf = requestAnimationFrame(loop);
        return;
      }
      stepParticles(parts.current, dt, 160);
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        // a wooden board on a checked cloth
        ctx.fillStyle = "#fff5f5";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#ffe3e3";
        for (let y = 0; y < H; y += 30) for (let x = (y / 30) % 2 ? 0 : 30; x < W; x += 60) ctx.fillRect(x, y, 30, 30);
        ctx.fillStyle = "#d9a35a";
        ctx.fillRect(28, 140, 304, 320);
        ctx.fillStyle = "#c98b3e";
        for (let y = 150; y < 460; y += 22) ctx.fillRect(28, y, 304, 3);
        const sh = shown.current;
        if (sh) sh.t += dt;
        const showing = sh && sh.t < 0.9;
        const r = bd.stage.rounds[Math.min(showing ? sh.round : bd.round, bd.stage.rounds.length - 1)];
        const [fillC, rim, speck] = FOOD_COLORS[r.food % FOOD_COLORS.length];
        const paint = (pts: Pt[], dx: number, dy: number) => {
          fillPoly(ctx, pts, dx, dy);
          ctx.fillStyle = fillC;
          ctx.fill();
          ctx.lineWidth = 6;
          ctx.strokeStyle = rim;
          ctx.stroke();
        };
        if (showing && sh) {
          const [p, q] = pieces(r.shape, sh.a, sh.b);
          const len = Math.hypot(sh.b[0] - sh.a[0], sh.b[1] - sh.a[1]) || 1;
          const nx = -(sh.b[1] - sh.a[1]) / len;
          const ny = (sh.b[0] - sh.a[0]) / len;
          const s = Math.min(1, sh.t * 4) * 10;
          paint(p, nx * s, ny * s);
          paint(q, -nx * s, -ny * s);
        } else if (!bd.over) {
          paint(points(r.shape), 0, 0);
          // a few speckles, so the food reads as food
          ctx.fillStyle = speck;
          for (let k = 0; k < 14; k++) {
            const x = CX + (((k * 53) % 160) - 80);
            const y = CY + (((k * 97) % 160) - 80);
            if (splitShare(r.shape, [x, y], [x + 1, y]) > 0.08 && splitShare(r.shape, [x, y], [x, y + 1]) > 0.08) ctx.fillRect(x - 3, y - 3, 6, 6);
          }
        }
        if (!bd.over || showing) for (let i = 0; i < r.toppings.length; i += 3) drawSprite(ctx, CHERRY_ART, r.toppings[i], r.toppings[i + 1], { scale: 3 });
        // the cut being drawn, or the keyboard's guide line
        const line = (a: Pt, b: Pt, col: string, dash: number[]) => {
          ctx.save();
          ctx.setLineDash(dash);
          ctx.strokeStyle = col;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
          ctx.restore();
        };
        if (drag.current) line(drag.current.a, drag.current.b, "#212529", [8, 6]);
        else if (guide.current.on && !bd.over) {
          const g = guide.current;
          const px = CX - Math.sin(g.th) * g.off;
          const py = CY + Math.cos(g.th) * g.off;
          line([px - Math.cos(g.th) * 220, py - Math.sin(g.th) * 220], [px + Math.cos(g.th) * 220, py + Math.sin(g.th) * 220], "#1c7ed6", [6, 6]);
        }
        drawSprite(ctx, KNIFE_ART, 318, 110, { scale: 4 });
        // the share to cut, big at the top
        ctx.fillStyle = "#212529";
        ctx.font = "bold 30px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(shareLabel(r.share), CX, 110);
        drawParticles(ctx, parts.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const doCut = (a: Pt, b: Pt) => {
    const bd = boardRef.current;
    if (!bd || bd.over) return;
    const round = bd.round;
    const share = splitShare(bd.stage.rounds[round].shape, a, b);
    if (!cut(bd, a, b)) return;
    shown.current = { round, a, b, t: 0 };
    const pct = Math.round(share * 1000) / 10;
    const note = bd.last === "cherry" ? c.cherry : bd.last === "good" ? fill(c.good, pct) : fill(c.off, pct);
    setHud({ round: bd.round, hearts: bd.hearts, note });
    if (bd.last === "good") {
      sfx("success");
      spawnBurst(parts.current, CX, CY, ["#fff", "#ffd43b", "#ff8787"], 16, 110, round + 1);
    } else sfx("fail");
    if (bd.over) {
      setOver({ won: bd.won, stars: starsFor(bd), misses: bd.misses });
      if (bd.won) {
        setCleared(markStageCleared(SLICE_SLUG, bd.stage.stage, STAGE_COUNT));
        sfx("win");
      } else sfx("lose");
    }
  };

  const toField = (e: React.PointerEvent<HTMLCanvasElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height];
  };
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setTouched(true);
    guide.current.on = false;
    const p = toField(e);
    drag.current = { a: p, b: p, id: e.pointerId };
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drag.current && drag.current.id === e.pointerId) drag.current.b = toField(e);
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    const b = toField(e);
    if (Math.hypot(b[0] - d.a[0], b[1] - d.a[1]) < 30) return;
    doCut(d.a, b);
  };
  const onKey = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const g = guide.current;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "Enter"].includes(e.key)) return;
    e.preventDefault();
    setTouched(true);
    if (!g.on) {
      g.on = true;
      return;
    }
    if (e.key === "ArrowLeft") g.off -= 3;
    else if (e.key === "ArrowRight") g.off += 3;
    else if (e.key === "ArrowUp") g.th -= Math.PI / 60;
    else if (e.key === "ArrowDown") g.th += Math.PI / 60;
    else {
      const px = CX - Math.sin(g.th) * g.off;
      const py = CY + Math.cos(g.th) * g.off;
      doCut([px, py], [px + Math.cos(g.th), py + Math.sin(g.th)]);
    }
  };

  const toggleMute = () => {
    const nx = !muted;
    setMuted(nx);
    cues.current?.setMuted(nx);
    writeMutedPref(MUTE_KEY, nx);
  };

  const cur = st.rounds[Math.min(hud.round, st.rounds.length - 1)];
  return (
    <div
      ref={containerRef}
      data-game="fair-slice"
      className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overflow-y-auto overscroll-none bg-background p-3" : "mx-auto w-full max-w-md space-y-2"}
    >
      {/* room for two lines from the start, so a font swap that wraps the badges can't push the board down */}
      <div className="flex min-h-24 flex-wrap content-start items-center gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary">{fill(c.stage, stage + 1)}</Badge>
          <Badge variant="outline">{fill(c.round, Math.min(hud.round + 1, st.rounds.length), st.rounds.length)}</Badge>
          <Badge variant="outline">{fill(c.aim, shareLabel(cur.share))}</Badge>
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
          onPointerCancel={() => (drag.current = null)}
          onKeyDown={onKey}
          className="pixelated mx-auto block h-auto w-full max-w-sm touch-none select-none rounded-2xl border-4 border-border"
          aria-label={c.help}
        />
        {hud.note && !over ? (
          <div className="pointer-events-none absolute inset-x-4 top-3 text-center" aria-live="polite">
            <span className="inline-block rounded-2xl bg-background/85 px-3 py-1 text-sm font-bold shadow">{hud.note}</span>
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
            {over.won ? <p className="text-sm text-muted-foreground">{fill(c.result, over.misses)}</p> : null}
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
