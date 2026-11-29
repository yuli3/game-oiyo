import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, RotateCcw, Undo2, Volume2, VolumeX } from "lucide-react";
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
import { STAGE_COUNT, TEN_SLUG, TEN_STAGES, allPairs, canPair, layout, newGrid, pair, starsFor, undo, type Grid } from "../../lib/games/ten-pairs";
import { DIGIT_INK, PENCIL_ART, TILE } from "../../lib/games/ten-pairs-art";
import type { Locale } from "../../lib/i18n";

type L = "ko" | "en" | "ja" | "zh" | "fr" | "es";

const COPY: Record<L, {
  stage: string; left: string; undos: string; start: string; stuck: string; win: string; result: string;
  undo: string; again: string; next: string; help: string; stages: string; full: string; exitFull: string; mute: string; unmute: string;
}> = {
  ko: {
    stage: "{0}단계",
    left: "남은 숫자 {0}",
    undos: "되돌리기 {0}",
    start: "같거나 합이 10인 두 숫자를 눌러요!",
    stuck: "지울 짝이 없어요. 되돌려 봐요!",
    win: "판을 깨끗이 비웠어요!",
    result: "{0}번 되돌리고 다 지웠어요",
    undo: "되돌리기",
    help: "숫자판에서 같은 숫자 둘, 또는 더해서 10이 되는 숫자 둘을 차례로 누르면 함께 지워져요. 두 숫자 사이가 가로·세로·대각선으로 비어 있거나(지운 칸만 있거나), 읽는 순서로 바로 다음 숫자일 때(줄 끝에서 다음 줄 처음으로 이어져요)만 짝지을 수 있어요. 한 줄이 다 지워지면 그 줄은 사라지고 아래 줄이 올라와요. 판을 모두 비우면 통과예요. 막히면 되돌리기로 몇 수 물러나 다른 짝을 골라요. 되돌리기를 적게 쓸수록 별이 많아요. 요령은 바로 옆 짝부터 서두르지 말고, 하나밖에 없는 짝의 상대를 남겨 두는 것이에요. 키보드는 화살표로 숫자를 고르고 Space로 누르고 U로 되돌려요.",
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
    left: "{0} left",
    undos: "Undos {0}",
    start: "Tap two numbers that match or make 10!",
    stuck: "No pairs left. Try undoing!",
    win: "The grid is clear!",
    result: "Cleared with {0} undos",
    undo: "Undo",
    help: "Tap two numbers that are the same, or that add up to 10, and both are crossed out. They can only be paired if nothing but crossed-out squares lies between them along a row, a column or a diagonal, or if one comes straight after the other in reading order (a row's end runs on to the next row's start). A row crossed out completely is taken away and the rows below move up. Clear the whole grid to pass. If you get stuck, undo a few moves and pick other pairs; the fewer undos, the more stars. The knack is not rushing the obvious neighbours, and keeping the partner of a digit that has only one. Keys: arrows choose a number, Space taps it, U undoes.",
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
    left: "残り {0}",
    undos: "戻す {0}",
    start: "同じか、足して10になる数を2つタップ！",
    stuck: "消せる組がない。戻してみよう！",
    win: "盤がきれいになった！",
    result: "{0}回戻して全部消した",
    undo: "戻す",
    help: "同じ数どうし、または足して10になる数を2つ続けてタップすると、いっしょに消えます。2つの数のあいだが横・縦・ななめで空いている（消したマスだけ）か、読む順で次の数（行の終わりから次の行の始めへつながる）のときだけ組にできます。1行が全部消えるとその行はなくなり、下の行が上がります。盤を全部消せばクリア。行きづまったら「戻す」で何手か戻り、ほかの組を選びます。戻す回数が少ないほど星が増えます。コツは、となりの組を急がないこと、相手がひとつしかない数の相手を残しておくこと。キーボードは矢印で数を選び、Spaceでタップ、Uで戻します。",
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
    left: "还剩 {0}",
    undos: "撤销 {0}",
    start: "点两个相同或相加为10的数字！",
    stuck: "没有可消的组了，试试撤销！",
    win: "盘面清空啦！",
    result: "撤销 {0} 次后全部消除",
    undo: "撤销",
    help: "依次点两个相同的数字，或相加等于10的两个数字，它们就会一起消掉。只有两个数字之间沿横、竖或斜线是空的（只有已消的格子），或者按阅读顺序紧挨着（行尾接到下一行开头）时才能配对。一整行都消掉后，这一行会去掉，下面的行往上移。把整个盘面消光即过关。卡住时用撤销退几步，换别的组。撤销越少星越多。诀窍是别急着消明显挨着的那对，并给只有一个搭档的数字留好搭档。键盘用方向键选数字，空格点选，U 撤销。",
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
    left: "{0} restants",
    undos: "Annulations {0}",
    start: "Touchez deux nombres égaux ou qui font 10 !",
    stuck: "Plus de paire. Essayez d'annuler !",
    win: "La grille est vide !",
    result: "Vidée avec {0} annulations",
    undo: "Annuler",
    help: "Touchez deux nombres égaux, ou qui font 10 ensemble, et ils sont barrés tous les deux. On ne peut les associer que si rien d'autre que des cases barrées ne les sépare sur une ligne, une colonne ou une diagonale, ou si l'un suit l'autre dans le sens de lecture (la fin d'une ligne continue au début de la suivante). Une ligne entièrement barrée disparaît et les lignes du dessous remontent. Videz toute la grille pour réussir. Si vous êtes bloqué, annulez quelques coups et choisissez d'autres paires ; moins d'annulations, plus d'étoiles. L'astuce : ne pas se précipiter sur les voisins évidents, et garder le partenaire d'un chiffre qui n'en a qu'un. Touches : les flèches choisissent un nombre, Espace le touche, U annule.",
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
    left: "Quedan {0}",
    undos: "Deshacer {0}",
    start: "¡Toca dos números iguales o que sumen 10!",
    stuck: "No quedan parejas. ¡Prueba a deshacer!",
    win: "¡La cuadrícula está vacía!",
    result: "Vaciada deshaciendo {0} veces",
    undo: "Deshacer",
    help: "Toca dos números iguales, o que sumen 10, y se tachan los dos. Solo se pueden emparejar si entre ellos no hay más que casillas tachadas en una fila, una columna o una diagonal, o si uno va justo después del otro en orden de lectura (el final de una fila sigue en el principio de la siguiente). Una fila tachada entera desaparece y las de abajo suben. Vacía toda la cuadrícula para superar el nivel. Si te atascas, deshaz unos movimientos y elige otras parejas; cuantas menos veces deshagas, más estrellas. El truco es no correr con las parejas vecinas obvias y guardar la pareja de un número que solo tiene una. Teclas: las flechas eligen un número, Espacio lo toca, U deshace.",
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

const MUTE_KEY = "oiyo:ten-pairs:muted";
const W = 360;
const H = 560;
const TOP = 90;
const AREA = 420;

function geom(g: Grid) {
  const at = layout(g);
  const rows = Math.max(1, ...at.map((p) => (p ? p[0] + 1 : 0)));
  const w = g.stage.w;
  const allRows = Math.ceil(g.stage.digits.length / w);
  const cell = Math.floor(Math.min(340 / w, AREA / allRows));
  return { at, rows, cell, ox: Math.round((W - w * cell) / 2), oy: TOP };
}

export default function TenPairs({ locale: pageLocale }: { locale?: string }) {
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
  const [over, setOver] = useState<null | { stars: number; undos: number }>(null);
  const [hud, setHud] = useState({ left: 0, undos: 0, stuck: false });
  const gridRef = useRef<Grid | null>(null);
  const picked = useRef(-1);
  const cursor = useRef<{ i: number; shown: boolean }>({ i: 0, shown: false });
  const st = TEN_STAGES[stage];

  useRunRecord(TEN_SLUG, Boolean(over), over?.stars ?? 0, "score", `stage-${stage + 1}`);

  const sfx = useCallback((cue: CoreCue) => {
    cues.current?.play(cue);
    const h: Record<CoreCue, Parameters<Haptics["fire"]>[0]> = { tap: "tap", place: "place", success: "success", fail: "fail", combo: "combo", win: "win", lose: "fail" };
    haptics.current?.fire(h[cue]);
  }, []);

  const sync = (g: Grid) => setHud({ left: g.gone.filter((x) => !x).length, undos: g.undos, stuck: !g.won && allPairs(g).length === 0 });

  const start = useCallback((s: number) => {
    setStage(s);
    const g = newGrid(TEN_STAGES[s]);
    gridRef.current = g;
    picked.current = -1;
    cursor.current = { i: 0, shown: false };
    setHud({ left: g.stage.digits.length, undos: 0, stuck: false });
    parts.current = [];
    setOver(null);
    setTouched(false);
  }, []);

  useEffect(() => {
    const doneStages = loadClearedStages(TEN_SLUG, STAGE_COUNT);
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
      const g = gridRef.current;
      if (!g) {
        raf = requestAnimationFrame(loop);
        return;
      }
      stepParticles(parts.current, dt, 140);
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        // a sheet of squared paper
        ctx.fillStyle = "#f8f9fa";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#e7f5ff";
        for (let x = 0; x < W; x += 20) ctx.fillRect(x, 0, 1, H);
        for (let y = 0; y < H; y += 20) ctx.fillRect(0, y, W, 1);
        const { at, cell, ox, oy } = geom(g);
        const sel = picked.current;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `bold ${Math.round(cell * 0.56)}px system-ui, sans-serif`;
        g.stage.digits.forEach((d, i) => {
          const p = at[i];
          if (!p) return;
          const x = ox + p[1] * cell;
          const y = oy + p[0] * cell;
          const gone = g.gone[i];
          ctx.fillStyle = gone ? TILE.gone : i === sel ? TILE.pick : sel >= 0 && canPair(g, sel, i, at) ? TILE.hint : TILE.face;
          ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
          ctx.strokeStyle = gone ? TILE.goneInk : TILE.edge;
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 2, y + 2, cell - 4, cell - 4);
          ctx.fillStyle = gone ? TILE.goneInk : DIGIT_INK[d];
          ctx.fillText(String(d), x + cell / 2, y + cell / 2 + 1);
          if (gone) {
            ctx.strokeStyle = TILE.goneInk;
            ctx.beginPath();
            ctx.moveTo(x + 8, y + cell - 8);
            ctx.lineTo(x + cell - 8, y + 8);
            ctx.stroke();
          }
        });
        if (cursor.current.shown) {
          const p = at[cursor.current.i];
          if (p) {
            ctx.strokeStyle = "#1c7ed6";
            ctx.lineWidth = 3;
            ctx.strokeRect(ox + p[1] * cell + 1, oy + p[0] * cell + 1, cell - 2, cell - 2);
          }
        }
        drawSprite(ctx, PENCIL_ART, W - 34, 50, { scale: 4 });
        drawParticles(ctx, parts.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const tapCell = (i: number) => {
    const g = gridRef.current;
    if (!g || g.won || g.gone[i]) return;
    setTouched(true);
    const sel = picked.current;
    if (sel < 0 || sel === i) {
      picked.current = sel === i ? -1 : i;
      sfx("tap");
      return;
    }
    // where the second number sits now, for the sparkle (its row may be taken away once the pair goes)
    const { at, cell, ox, oy } = geom(g);
    const p = at[i];
    if (pair(g, sel, i)) {
      picked.current = -1;
      sfx("place");
      if (p) spawnBurst(parts.current, ox + p[1] * cell + cell / 2, oy + p[0] * cell + cell / 2, ["#ffd43b", "#74c0fc", "#fff"], 8, 80, g.moves);
      sync(g);
      if (g.won) {
        setOver({ stars: starsFor(g), undos: g.undos });
        setCleared(markStageCleared(TEN_SLUG, g.stage.stage, STAGE_COUNT));
        spawnBurst(parts.current, W / 2, 260, ["#ffd43b", "#69db7c", "#fff"], 30, 140, 3);
        sfx("win");
      }
    } else {
      picked.current = i;
      sfx("fail");
    }
  };
  const doUndo = () => {
    const g = gridRef.current;
    if (!g || !undo(g)) return;
    picked.current = -1;
    sfx("tap");
    sync(g);
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = gridRef.current;
    if (!g) return;
    cursor.current.shown = false;
    const r = e.currentTarget.getBoundingClientRect();
    const fx = ((e.clientX - r.left) * W) / r.width;
    const fy = ((e.clientY - r.top) * H) / r.height;
    const { at, cell, ox, oy } = geom(g);
    const i = at.findIndex((p) => p && fx >= ox + p[1] * cell && fx < ox + (p[1] + 1) * cell && fy >= oy + p[0] * cell && fy < oy + (p[0] + 1) * cell);
    if (i >= 0) tapCell(i);
  };
  const onKey = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const g = gridRef.current;
    if (!g || g.won) return;
    if (e.key === "u" || e.key === "U" || e.key === "Backspace") {
      e.preventDefault();
      doUndo();
      return;
    }
    const d: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
    if (!(e.key in d) && e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    setTouched(true);
    const cur = cursor.current;
    const { at } = geom(g);
    if (!cur.shown) {
      cur.shown = true;
      const first = at.findIndex((p, i) => p && !g.gone[i]);
      cur.i = Math.max(0, first);
      if (e.key in d) return;
    }
    if (e.key in d) {
      const p = at[cur.i];
      if (!p) return;
      const want: [number, number] = [p[0] + d[e.key][0], p[1] + d[e.key][1]];
      const j = at.findIndex((q) => q && q[0] === want[0] && q[1] === want[1]);
      if (j >= 0) cur.i = j;
    } else tapCell(cur.i);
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
      data-game="ten-pairs"
      className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overflow-y-auto overscroll-none bg-background p-3" : "mx-auto w-full max-w-md space-y-2"}
    >
      {/* room for two lines from the start, so a font swap that wraps the badges can't push the board down */}
      <div className="flex min-h-24 flex-wrap content-start items-center gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary">{fill(c.stage, stage + 1)}</Badge>
          <Badge variant="outline">{fill(c.left, hud.left)}</Badge>
          <Badge variant="outline">{fill(c.undos, hud.undos)}</Badge>
        </div>
        <div className="ml-auto flex shrink-0 gap-1">
          <Button variant="ghost" size="icon" className="size-11" onClick={doUndo} aria-label={c.undo}>
            <Undo2 className="size-5" />
          </Button>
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
        {hud.stuck && !over ? (
          <div className="pointer-events-none absolute inset-x-4 top-3 text-center" aria-live="polite">
            <span className="inline-block rounded-2xl bg-background/85 px-3 py-1 text-sm font-bold shadow">{c.stuck}</span>
          </div>
        ) : null}
        {!touched && !over ? (
          <div className="pointer-events-none absolute inset-x-4 bottom-6 text-center" aria-hidden="true">
            <span className="inline-block rounded-2xl bg-background/85 px-4 py-2 text-base font-bold shadow">{c.start}</span>
          </div>
        ) : null}
        {over ? (
          <div className="absolute inset-x-4 top-1/4 space-y-2 rounded-lg border border-primary/40 bg-background/90 p-3 text-center" role="status">
            <p className="text-lg font-bold">{c.win}</p>
            <p className="text-sm text-muted-foreground">{fill(c.result, over.undos)}</p>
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
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">{c.stages}</summary>
        <div className="pt-2">
          <StageBar count={STAGE_COUNT} current={stage} cleared={cleared} locale={locale} onSelect={(i) => start(i)} />
        </div>
      </details>
    </div>
  );
}
