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
import { MOBILE_SLUG, MOBILE_STAGES, buildStage, STAGE_COUNT, hang, newMobile, pick, starsFor, torque, type Mobile } from "../../lib/games/candy-mobile";
import { STAR_ART, candyArt } from "../../lib/games/candy-mobile-art";
import type { Locale } from "../../lib/i18n";
import { rollStage } from "../../lib/games/stage-variety";

type L = "ko" | "en" | "ja" | "zh" | "fr" | "es";

const COPY: Record<L, {
  stage: string; moves: string; left: string; start: string; win: string; result: string;
  again: string; next: string; help: string; stages: string; full: string; exitFull: string; mute: string; unmute: string;
}> = {
  ko: {
    stage: "{0}단계",
    moves: "이동 {0}",
    left: "남은 사탕 {0}",
    start: "사탕을 누르고, 고리를 눌러 매달아요!",
    win: "모빌이 반듯하게 균형을 잡았어요!",
    result: "{0}번 만에 균형을 잡았어요",
    help: "아기 침대 위 모빌에 아래 쟁반의 사탕을 모두 매달아 모든 막대가 수평이 되게 해요. 사탕을 눌러 집고, 막대의 고리를 눌러 매달아요. 매단 사탕의 고리를 다시 누르면 쟁반으로 돌아와요. 막대마다 '무게 × 줄에서 떨어진 거리'를 양쪽에서 더한 값이 같아야 수평이 되고, 고리에 매달린 작은 막대는 그 아래 사탕 무게를 모두 합친 무게로 쳐요. 사탕의 점 개수가 무게예요. 막대는 무거운 쪽으로 기울어서 힌트가 돼요. 적은 이동으로 끝낼수록 별이 많아요. 키보드는 화살표로 사탕과 고리를 고르고 Space로 집거나 매달아요.",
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
    moves: "Moves {0}",
    left: "{0} candies left",
    start: "Tap a candy, then a hook to hang it!",
    win: "The mobile hangs perfectly level!",
    result: "Levelled in {0} moves",
    help: "Hang every candy from the tray on the mobile over the cot so that every stick hangs level. Tap a candy to pick it up and tap a hook on a stick to hang it; tap a hung candy's hook again to put it back in the tray. A stick is level when weight × distance from its string adds up the same on both sides, and a small stick hanging from a hook counts as all the candy below it. A candy's dots are its weight. Sticks tip toward the heavier side, which is your hint. The fewer moves, the more stars. Keys: arrows choose a candy or hook, Space picks up or hangs.",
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
    moves: "手数 {0}",
    left: "残りのキャンディ {0}",
    start: "キャンディをタップして、フックにつるそう！",
    win: "モビールがまっすぐつり合った！",
    result: "{0}手でつり合った",
    help: "ベビーベッドの上のモビールに、下のトレーのキャンディを全部つるして、どの棒も水平にします。キャンディをタップして持ち、棒のフックをタップしてつるします。つるしたキャンディのフックをもう一度タップするとトレーに戻ります。棒ごとに「重さ×ひもからの距離」を左右で足した値が同じになれば水平で、フックにつるした小さな棒は、その下のキャンディの重さを全部足した重さになります。キャンディの点の数が重さです。棒は重い方にかたむくのでヒントになります。少ない手数で終えるほど星が増えます。キーボードは矢印でキャンディとフックを選び、Spaceで持ったりつるしたりします。",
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
    moves: "步数 {0}",
    left: "还剩 {0} 颗糖",
    start: "点一颗糖，再点挂钩挂上去！",
    win: "吊饰稳稳地平衡了！",
    result: "{0} 步达到平衡",
    help: "把下方托盘里的糖全部挂到婴儿床上方的吊饰上，让每根横杆都保持水平。点一颗糖拿起来，再点横杆上的挂钩挂上；再点已挂糖的挂钩，糖就回到托盘。每根横杆两边“重量×离吊绳的距离”的和相等时才水平，挂在钩上的小横杆按它下面所有糖的总重量计算。糖上的点数就是重量。横杆会向重的一边倾斜，可以当作提示。步数越少星越多。键盘用方向键选糖和挂钩，空格拿起或挂上。",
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
    moves: "Coups {0}",
    left: "{0} bonbons restants",
    start: "Touchez un bonbon, puis un crochet pour l'accrocher !",
    win: "Le mobile est parfaitement à l'horizontale !",
    result: "Équilibré en {0} coups",
    help: "Accrochez tous les bonbons du plateau au mobile au-dessus du berceau pour que chaque tige soit horizontale. Touchez un bonbon pour le prendre, puis un crochet d'une tige pour l'y suspendre ; touchez à nouveau le crochet d'un bonbon suspendu pour le remettre sur le plateau. Une tige est horizontale quand poids × distance au fil donne la même somme des deux côtés, et une petite tige suspendue à un crochet compte comme tous les bonbons en dessous. Les points d'un bonbon sont son poids. Les tiges penchent du côté le plus lourd : c'est votre indice. Moins de coups, plus d'étoiles. Touches : les flèches choisissent un bonbon ou un crochet, Espace prend ou accroche.",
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
    moves: "Movimientos {0}",
    left: "Quedan {0} caramelos",
    start: "¡Toca un caramelo y luego un gancho para colgarlo!",
    win: "¡El móvil cuelga perfectamente nivelado!",
    result: "Equilibrado en {0} movimientos",
    help: "Cuelga todos los caramelos de la bandeja en el móvil sobre la cuna para que cada varilla quede horizontal. Toca un caramelo para cogerlo y toca un gancho de una varilla para colgarlo; vuelve a tocar el gancho de un caramelo colgado para devolverlo a la bandeja. Una varilla queda horizontal cuando peso × distancia al hilo suma lo mismo a cada lado, y una varilla pequeña colgada de un gancho cuenta como todos los caramelos que tiene debajo. Los puntos de un caramelo son su peso. Las varillas se inclinan hacia el lado más pesado: esa es tu pista. Cuantos menos movimientos, más estrellas. Teclas: las flechas eligen un caramelo o un gancho, Espacio coge o cuelga.",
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

const MUTE_KEY = "oiyo:candy-mobile:muted";
const W = 360;
const H = 560;
const MAIN_Y = 140;
const SUB_DROP = 130;
const CANDY_DROP = 46;
const TRAY_Y = 500;

/** Where everything hangs, with each stick tipped by `tilt` (radians, positive = right side down). */
function layout(m: Mobile, tilt: number[]) {
  const st = m.stage;
  const reach = Math.max(...st.sticks[0].hooks.map(Math.abs));
  const units = st.sticks.map((_, k) => (k === 0 ? Math.min(40, 150 / reach) : 24));
  const pivots: Array<[number, number]> = st.sticks.map(() => [0, 0]);
  const hookAt: Array<[number, number]> = m.hooks.map(() => [0, 0]);
  const place = (k: number, px: number, py: number) => {
    pivots[k] = [px, py];
    m.hooks.forEach((h, i) => {
      if (h.stick !== k) return;
      const dx = h.d * units[k];
      hookAt[i] = [px + Math.cos(tilt[k]) * dx, py + Math.sin(tilt[k]) * dx];
      if (h.child >= 0) place(h.child, hookAt[i][0], hookAt[i][1] + SUB_DROP);
    });
  };
  place(0, 180, MAIN_Y);
  const n = st.tray.length;
  const gap = Math.min(40, 340 / Math.max(1, n));
  const slots: Array<[number, number]> = st.tray.map((_, i) => [180 + (i - (n - 1) / 2) * gap, TRAY_Y]);
  return { pivots, hookAt, units, slots };
}

export default function CandyMobile({ locale: pageLocale }: { locale?: string }) {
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
  const [over, setOver] = useState<null | { stars: number; moves: number }>(null);
  const [hud, setHud] = useState({ moves: 0, left: 0 });
  const mobRef = useRef<Mobile | null>(null);
  const tilt = useRef<number[]>([]);
  // keyboard: walk over the tray slots, then the hooks
  const cursor = useRef<{ i: number; shown: boolean }>({ i: 0, shown: false });
  const [board, setBoard] = useState<(typeof MOBILE_STAGES)[number]>(MOBILE_STAGES[0]);
  const st = board;
  useRunRecord(MOBILE_SLUG, Boolean(over), over?.stars ?? 0, "score", `stage-${stage + 1}`);

  const sfx = useCallback((cue: CoreCue) => {
    cues.current?.play(cue);
    const h: Record<CoreCue, Parameters<Haptics["fire"]>[0]> = { tap: "tap", place: "place", success: "success", fail: "fail", combo: "combo", win: "win", lose: "fail" };
    haptics.current?.fire(h[cue]);
  }, []);

  const start = useCallback((s: number) => {
    const fresh = rollStage(buildStage, s);
    setBoard(fresh);
    setStage(s);
    const m = newMobile(fresh);
    mobRef.current = m;
    tilt.current = m.stage.sticks.map(() => 0);
    cursor.current = { i: 0, shown: false };
    setHud({ moves: 0, left: m.stage.tray.length });
    parts.current = [];
    setOver(null);
    setTouched(false);
  }, []);

  useEffect(() => {
    const doneStages = loadClearedStages(MOBILE_SLUG, STAGE_COUNT);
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
      const m = mobRef.current;
      if (!m) {
        raf = requestAnimationFrame(loop);
        return;
      }
      stepParticles(parts.current, dt, 120);
      // each stick eases toward the tilt its weights give it
      m.stage.sticks.forEach((_, k) => {
        const want = Math.max(-0.32, Math.min(0.32, torque(m, k) * 0.03));
        tilt.current[k] += (want - tilt.current[k]) * Math.min(1, dt * 5);
      });
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        const L = layout(m, tilt.current);
        // a nursery wall with a cot rail at the bottom
        ctx.fillStyle = "#e7f5ff";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#d0ebff";
        for (let y = 0; y < 460; y += 28) for (let x = (y / 28) % 2 ? 0 : 28; x < W; x += 56) ctx.fillRect(x + 10, y + 10, 8, 8);
        ctx.fillStyle = "#ffe8cc";
        ctx.fillRect(0, 462, W, 98);
        ctx.fillStyle = "#e8b36a";
        ctx.fillRect(0, 462, W, 8);
        for (let x = 8; x < W; x += 30) ctx.fillRect(x, 470, 6, 20);
        ctx.strokeStyle = "#868e96";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(180, 40);
        ctx.lineTo(180, MAIN_Y);
        ctx.stroke();
        drawSprite(ctx, STAR_ART, 180, 36, { scale: 3 });
        m.stage.sticks.forEach((s, k) => {
          const [px, py] = L.pivots[k];
          const r = Math.max(...s.hooks.map(Math.abs)) * L.units[k] + 10;
          ctx.strokeStyle = "#a0662a";
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(px - Math.cos(tilt.current[k]) * r, py - Math.sin(tilt.current[k]) * r);
          ctx.lineTo(px + Math.cos(tilt.current[k]) * r, py + Math.sin(tilt.current[k]) * r);
          ctx.stroke();
          ctx.fillStyle = "#495057";
          ctx.fillRect(px - 3, py - 3, 6, 6);
        });
        const held = m.held;
        m.hooks.forEach((h, i) => {
          const [x, y] = L.hookAt[i];
          ctx.strokeStyle = "#868e96";
          ctx.lineWidth = 1.5;
          if (h.child >= 0) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(L.pivots[h.child][0], L.pivots[h.child][1]);
            ctx.stroke();
            return;
          }
          ctx.fillStyle = held >= 0 && !m.on[i] ? "#f76707" : "#495057";
          ctx.beginPath();
          ctx.arc(x, y + 4, 4, 0, Math.PI * 2);
          ctx.fill();
          if (m.on[i]) {
            ctx.beginPath();
            ctx.moveTo(x, y + 4);
            ctx.lineTo(x, y + CANDY_DROP - 10);
            ctx.stroke();
            const fixed = m.stage.fixed.some(([f]) => f === i);
            drawSprite(ctx, candyArt(m.on[i]), x, y + CANDY_DROP, { scale: 2 + Math.floor(m.on[i] / 2), alpha: fixed ? 0.8 : 1 });
            if (fixed) {
              ctx.fillStyle = "#495057";
              ctx.fillRect(x - 2, y + CANDY_DROP - 16, 4, 4);
            }
          }
        });
        m.stage.tray.forEach((w, i) => {
          if (m.used[i]) return;
          const [x, y] = L.slots[i];
          if (i === held) {
            ctx.fillStyle = "#ffd43b";
            ctx.fillRect(x - 17, y - 17, 34, 34);
          }
          drawSprite(ctx, candyArt(w), x, y - (i === held ? 6 : 0), { scale: 2 + Math.floor(w / 2) });
        });
        if (cursor.current.shown) {
          const n = m.stage.tray.length;
          const i = cursor.current.i;
          const [x, y] = i < n ? L.slots[i] : L.hookAt[i - n];
          ctx.strokeStyle = "#1c7ed6";
          ctx.lineWidth = 3;
          ctx.strokeRect(x - 18, y - 18 + (i < n ? 0 : CANDY_DROP / 2), 36, 36);
        }
        drawParticles(ctx, parts.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const after = (m: Mobile) => {
    setHud({ moves: m.moves, left: m.used.filter((u) => !u).length });
    if (m.won) {
      setOver({ stars: starsFor(m), moves: m.moves });
      setCleared(markStageCleared(MOBILE_SLUG, m.stage.stage, STAGE_COUNT));
      spawnBurst(parts.current, 180, 200, ["#ffd43b", "#ff8787", "#fff"], 30, 140, 3);
      sfx("win");
    }
  };
  const tapSlot = (m: Mobile, i: number) => {
    if (pick(m, i)) sfx("tap");
  };
  const tapHook = (m: Mobile, i: number) => {
    if (hang(m, i)) {
      sfx("place");
      after(m);
    } else sfx("fail");
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const m = mobRef.current;
    if (!m || m.won) return;
    setTouched(true);
    cursor.current.shown = false;
    const r = e.currentTarget.getBoundingClientRect();
    const fx = ((e.clientX - r.left) * W) / r.width;
    const fy = ((e.clientY - r.top) * H) / r.height;
    const L = layout(m, tilt.current);
    let best = -1;
    let bd = 26;
    let kind = 0;
    L.slots.forEach(([x, y], i) => {
      const d = Math.hypot(fx - x, fy - y);
      if (!m.used[i] && d < bd) {
        bd = d;
        best = i;
        kind = 0;
      }
    });
    L.hookAt.forEach(([x, y], i) => {
      if (m.hooks[i].child >= 0) return;
      // the hook itself, or the candy hanging from it
      const d = Math.min(Math.hypot(fx - x, fy - y - 4), Math.hypot(fx - x, fy - y - CANDY_DROP));
      if (d < bd) {
        bd = d;
        best = i;
        kind = 1;
      }
    });
    if (best < 0) return;
    if (kind === 0) tapSlot(m, best);
    else tapHook(m, best);
  };
  const onKey = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const m = mobRef.current;
    if (!m || m.won) return;
    const n = m.stage.tray.length;
    const targets = [...m.stage.tray.map((_, i) => i), ...m.hooks.map((h, i) => (h.child < 0 ? n + i : -1)).filter((i) => i >= 0)];
    const cur = cursor.current;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "Enter"].includes(e.key)) return;
    e.preventDefault();
    setTouched(true);
    if (!cur.shown) {
      cur.shown = true;
      if (e.key !== " " && e.key !== "Enter") return;
    }
    const at = Math.max(0, targets.indexOf(cur.i));
    if (e.key === "ArrowRight" || e.key === "ArrowDown") cur.i = targets[(at + 1) % targets.length];
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") cur.i = targets[(at - 1 + targets.length) % targets.length];
    else if (cur.i < n) tapSlot(m, cur.i);
    else tapHook(m, cur.i - n);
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
      data-game="candy-mobile"
      className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overflow-y-auto overscroll-none bg-background p-3" : "mx-auto w-full max-w-md space-y-2"}
    >
      {/* room for two lines from the start, so a font swap that wraps the badges can't push the board down */}
      <div className="flex min-h-24 flex-wrap content-start items-center gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary">{fill(c.stage, stage + 1)}</Badge>
          <Badge variant="outline">{fill(c.left, hud.left)}</Badge>
          <Badge variant="outline">{fill(c.moves, hud.moves)}</Badge>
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
          <div className="pointer-events-none absolute inset-x-4 top-1/2 text-center" aria-hidden="true">
            <span className="inline-block rounded-2xl bg-background/85 px-4 py-2 text-base font-bold shadow">{c.start}</span>
          </div>
        ) : null}
        {over ? (
          <div className="absolute inset-x-4 top-1/4 space-y-2 rounded-lg border border-primary/40 bg-background/90 p-3 text-center" role="status">
            <p className="text-lg font-bold">{c.win}</p>
            <p className="text-sm text-muted-foreground">{fill(c.result, over.moves)}</p>
            <p className="text-2xl tracking-widest text-warning" aria-label={`${over.stars}/3`}>{"★".repeat(over.stars)}{"☆".repeat(3 - over.stars)}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="min-h-12" onClick={() => start(stage)}>
                <RotateCcw className="size-4" />
                <span>{c.again}</span>
              </Button>
              <Button className="min-h-12" onClick={() => start(stage >= STAGE_COUNT - 1 ? 0 : stage + 1)}>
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
