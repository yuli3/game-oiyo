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
import { COG_SLUG, COG_STAGES, buildStage, Peg, STAGE_COUNT, hands, newClock, starsFor, tap, type Clock } from "../../lib/games/cog-clock";
import { BOLT_ART, GEAR_COLORS, HAND_ART, KEY_ART } from "../../lib/games/cog-clock-art";
import type { Locale } from "../../lib/i18n";
import { rollStage } from "../../lib/games/stage-variety";

type L = "ko" | "en" | "ja" | "zh" | "fr" | "es";

const COPY: Record<L, {
  stage: string; tray: string; hands: string; start: string; win: string; jam: string; result: string;
  again: string; next: string; help: string; stages: string; full: string; exitFull: string; mute: string; unmute: string;
}> = {
  ko: {
    stage: "{0}단계",
    tray: "톱니 {0}개 남음",
    hands: "바늘 {0}/{1}",
    start: "빈 못을 눌러 톱니를 끼워요!",
    win: "시계가 다시 째깍째깍!",
    jam: "톱니 셋이 맞물려 꽉 끼었어요!",
    result: "톱니 {0}개로 돌렸어요",
    help: "멈춘 시계 뒤판에 육각형으로 못이 박혀 있어요. 빨간 태엽 톱니는 시계 방향으로 돌고, 파란 바늘 톱니는 저마다 화살표 방향으로 돌아야 해요. 빈 못을 누르면 톱니를 끼우고, 끼운 톱니를 다시 누르면 빼요. 이웃한 못의 톱니끼리 맞물리고, 맞물린 톱니는 서로 반대로 돌아요. 세 톱니가 서로 다 맞닿으면 꽉 끼어서 기차 전체가 멈춰요. 모든 바늘을 제 방향으로 돌리면 통과, 톱니를 적게 쓸수록 별이 많아요. 방향이 틀리면 한 칸 돌아가는 길로 바꿔 보세요. 키보드는 화살표로 못을 고르고 Space로 끼우거나 빼요.",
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
    tray: "{0} gears left",
    hands: "Hands {0}/{1}",
    start: "Tap an empty peg to fit a gear!",
    win: "The clock's ticking again!",
    jam: "Three gears touching: jammed!",
    result: "Turned with {0} gears",
    help: "The back of a stopped clock is a board of hexagonal pegs. The red spring gear turns clockwise; each blue hand gear has to turn the way its arrow shows. Tap an empty peg to fit a gear, and tap one of yours to take it off. Gears on neighbouring pegs mesh, and meshed gears turn opposite ways. Three gears that all touch one another jam, and a jam stops the whole train. Get every hand turning its own way to pass; the fewer gears, the more stars. If a hand turns the wrong way, take a route one peg longer. Keys: arrows choose a peg, Space fits or removes a gear.",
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
    tray: "歯車 残り{0}",
    hands: "針 {0}/{1}",
    start: "空いたピンをタップして歯車をはめよう！",
    win: "時計がまたチクタク動き出した！",
    jam: "3つの歯車がふれあって動かない！",
    result: "歯車{0}個で回した",
    help: "止まった時計の裏板に、六角形にピンが並んでいます。赤いぜんまい歯車は時計回りに回り、青い針の歯車はそれぞれ矢印の向きに回さなければなりません。空いたピンをタップすると歯車をはめ、はめた歯車をもう一度タップすると外します。となりのピンの歯車どうしはかみ合い、かみ合った歯車は逆向きに回ります。3つの歯車がたがいに全部ふれると固まって、歯車の列ごと止まります。すべての針を正しい向きに回せばクリア、少ない歯車ほど星が増えます。向きがちがうときは、ひとつ遠回りの道にしてみましょう。キーボードは矢印でピンを選び、Spaceではめたり外したりします。",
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
    tray: "还剩 {0} 个齿轮",
    hands: "指针 {0}/{1}",
    start: "点空钉子装上齿轮！",
    win: "时钟又滴答走起来了！",
    jam: "三个齿轮互相碰到，卡住了！",
    result: "用 {0} 个齿轮转起来了",
    help: "停走的时钟背板上钉着一排排六角形的钉子。红色发条齿轮顺时针转，蓝色指针齿轮各自要按箭头方向转。点空钉子装上齿轮，再点自己装的齿轮就拆下来。相邻钉子上的齿轮会咬合，咬合的齿轮转向相反。三个齿轮彼此都碰到就会卡死，整串齿轮都停下。让每根指针都按自己的方向转即过关，齿轮用得越少星越多。方向不对时，换一条多绕一格的路试试。键盘用方向键选钉子，空格装上或拆下。",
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
    tray: "{0} engrenages restants",
    hands: "Aiguilles {0}/{1}",
    start: "Touchez une cheville libre pour poser un engrenage !",
    win: "L'horloge refait tic-tac !",
    jam: "Trois engrenages qui se touchent : bloqué !",
    result: "Tourné avec {0} engrenages",
    help: "Le dos d'une horloge arrêtée est un plateau de chevilles hexagonales. L'engrenage rouge du ressort tourne dans le sens horaire ; chaque engrenage bleu d'aiguille doit tourner dans le sens de sa flèche. Touchez une cheville libre pour poser un engrenage, et touchez l'un des vôtres pour le retirer. Les engrenages de chevilles voisines s'engrènent et tournent en sens inverse. Trois engrenages qui se touchent tous se bloquent, et tout le train s'arrête. Faites tourner chaque aiguille dans son sens pour réussir ; moins d'engrenages, plus d'étoiles. Si une aiguille tourne à l'envers, faites un détour d'une cheville. Touches : les flèches choisissent une cheville, Espace pose ou retire un engrenage.",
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
    tray: "Quedan {0} engranajes",
    hands: "Agujas {0}/{1}",
    start: "¡Toca un clavo libre para poner un engranaje!",
    win: "¡El reloj vuelve a hacer tictac!",
    jam: "Tres engranajes que se tocan: ¡atascado!",
    result: "Girado con {0} engranajes",
    help: "La parte trasera de un reloj parado es un tablero de clavos hexagonales. El engranaje rojo del resorte gira en el sentido de las agujas; cada engranaje azul de aguja tiene que girar hacia donde marca su flecha. Toca un clavo libre para poner un engranaje y toca uno tuyo para quitarlo. Los engranajes de clavos vecinos encajan y giran en sentidos opuestos. Tres engranajes que se tocan entre sí se atascan, y todo el tren se para. Haz que cada aguja gire en su sentido para superar el nivel; cuantos menos engranajes, más estrellas. Si una aguja gira al revés, prueba un camino un clavo más largo. Teclas: las flechas eligen un clavo, Espacio pone o quita un engranaje.",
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

const MUTE_KEY = "oiyo:cog-clock:muted";
const W = 360;
const H = 560;
const TOP = 70;
const AREA = 440;
const ROW = Math.sqrt(3) / 2;

function cogLayout(w: number, h: number) {
  const cell = Math.floor(Math.min(340 / (w + 0.5), AREA / ((h - 1) * ROW + 1)));
  const bw = (w + 0.5) * cell;
  const bh = ((h - 1) * ROW + 1) * cell;
  return { cell, ox: Math.round((W - bw) / 2), oy: Math.round(TOP + (AREA - bh) / 2) };
}

function centre(w: number, i: number, cell: number, ox: number, oy: number): [number, number] {
  const x = i % w;
  const y = Math.floor(i / w);
  return [ox + (x + (y % 2 ? 0.5 : 0) + 0.5) * cell, oy + (y * ROW + 0.5) * cell];
}

function drawGear(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number, fill: string, dark: string): void {
  const teeth = 10;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let k = 0; k < teeth * 2; k++) {
    const a = (k / (teeth * 2)) * Math.PI * 2;
    const rr = k % 2 ? r * 0.78 : r;
    ctx.lineTo(Math.cos(a - 0.12) * rr, Math.sin(a - 0.12) * rr);
    ctx.lineTo(Math.cos(a + 0.12) * rr, Math.sin(a + 0.12) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-r * 0.06, -r * 0.7, r * 0.12, r * 0.4);
  ctx.restore();
}

export default function CogClock({ locale: pageLocale }: { locale?: string }) {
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
  const [over, setOver] = useState<null | { stars: number; used: number }>(null);
  const [hud, setHud] = useState({ used: 0, right: 0, jammed: false });
  const clockRef = useRef<Clock | null>(null);
  const cursor = useRef<{ i: number; shown: boolean }>({ i: 0, shown: false });
  const [board, setBoard] = useState<(typeof COG_STAGES)[number]>(COG_STAGES[0]);
  const st = board;
  useRunRecord(COG_SLUG, Boolean(over), over?.stars ?? 0, "score", `stage-${stage + 1}`);

  const sfx = useCallback((cue: CoreCue) => {
    cues.current?.play(cue);
    const h: Record<CoreCue, Parameters<Haptics["fire"]>[0]> = { tap: "tap", place: "place", success: "success", fail: "fail", combo: "combo", win: "win", lose: "fail" };
    haptics.current?.fire(h[cue]);
  }, []);

  const start = useCallback((s: number) => {
    const fresh = rollStage(buildStage, s);
    setBoard(fresh);
    setStage(s);
    clockRef.current = newClock(fresh);
    cursor.current = { i: 0, shown: false };
    setHud({ used: 0, right: 0, jammed: false });
    parts.current = [];
    setOver(null);
    setTouched(false);
  }, []);

  useEffect(() => {
    const doneStages = loadClearedStages(COG_SLUG, STAGE_COUNT);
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
    let angle = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      angle += dt * 1.6;
      const k = clockRef.current;
      if (!k) {
        raf = requestAnimationFrame(loop);
        return;
      }
      stepParticles(parts.current, dt, 120);
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        const { w, h, pegs } = k.stage;
        const { cell, ox, oy } = cogLayout(w, h);
        // the clock's wooden back
        ctx.fillStyle = "#7c4a2d";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#8d5a3b";
        for (let y = 0; y < H; y += 16) ctx.fillRect(0, y, W, 6);
        const hs = hands(k.stage);
        const r = cell * 0.52;
        for (let i = 0; i < pegs.length; i++) {
          const [x, y] = centre(w, i, cell, ox, oy);
          if (pegs[i] === Peg.Blocked) continue;
          ctx.fillStyle = "#5c3a24";
          ctx.beginPath();
          ctx.arc(x, y, Math.max(3, cell * 0.1), 0, Math.PI * 2);
          ctx.fill();
          const gear = k.placed[i] || pegs[i] !== Peg.Empty;
          if (!gear) continue;
          const s = k.spin[i];
          // jammed gears shiver; still ones don't turn
          const a = s === 0 ? angle : s === 1 ? -angle + Math.PI / 10 : s === -2 ? Math.sin(now / 40) * 0.05 : 0;
          const col = pegs[i] === Peg.Spring ? GEAR_COLORS.spring : pegs[i] === Peg.Hand ? GEAR_COLORS.hand : pegs[i] === Peg.Fixed ? GEAR_COLORS.fixed : s === -2 ? GEAR_COLORS.jam : GEAR_COLORS.brass;
          drawGear(ctx, x, y, r, a + ((i * 0.7) % 1), col, "#3b2414");
          const scale = Math.max(2, Math.floor(cell / 16));
          if (pegs[i] === Peg.Spring) drawSprite(ctx, KEY_ART, x, y, { scale });
          if (pegs[i] === Peg.Fixed) drawSprite(ctx, BOLT_ART, x, y, { scale });
          if (pegs[i] === Peg.Hand) {
            const kk = hs.indexOf(i);
            const want = k.stage.want[kk];
            drawSprite(ctx, HAND_ART, x, y, { scale, rotate: a });
            // the way it must turn: an arc arrow, green once it does
            const okHand = s === want;
            ctx.strokeStyle = okHand ? "#40c057" : "#fff";
            ctx.lineWidth = 3;
            ctx.beginPath();
            const a0 = -Math.PI * 0.85;
            const a1 = -Math.PI * 0.15;
            ctx.arc(x, y, r * 1.08, a0, a1);
            ctx.stroke();
            const tip = want === 0 ? a1 : a0;
            const tx = x + Math.cos(tip) * r * 1.08;
            const ty = y + Math.sin(tip) * r * 1.08;
            const dir = want === 0 ? 1 : -1;
            ctx.fillStyle = okHand ? "#40c057" : "#fff";
            ctx.beginPath();
            ctx.moveTo(tx + dir * 7, ty);
            ctx.lineTo(tx - dir * 2, ty - 6);
            ctx.lineTo(tx - dir * 2, ty + 6);
            ctx.closePath();
            ctx.fill();
          }
        }
        if (cursor.current.shown) {
          const [x, y] = centre(w, cursor.current.i, cell, ox, oy);
          ctx.strokeStyle = "#ffd43b";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
          ctx.stroke();
        }
        drawParticles(ctx, parts.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const act = (i: number) => {
    const k = clockRef.current;
    if (!k || k.won) return;
    setTouched(true);
    const wasJam = k.jammed;
    if (!tap(k, i)) {
      sfx("fail");
      return;
    }
    const hs = hands(k.stage);
    setHud({ used: k.used, right: hs.filter((g, n) => k.spin[g] === k.stage.want[n]).length, jammed: k.jammed });
    if (k.jammed && !wasJam) sfx("fail");
    else sfx(k.placed[i] ? "place" : "tap");
    if (k.won) {
      setOver({ stars: starsFor(k), used: k.used });
      setCleared(markStageCleared(COG_SLUG, k.stage.stage, STAGE_COUNT));
      spawnBurst(parts.current, W / 2, 280, ["#ffd43b", "#f59f00", "#fff"], 30, 140, 3);
      sfx("win");
    }
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const k = clockRef.current;
    if (!k) return;
    cursor.current.shown = false;
    const rc = e.currentTarget.getBoundingClientRect();
    const fx = ((e.clientX - rc.left) * W) / rc.width;
    const fy = ((e.clientY - rc.top) * H) / rc.height;
    const { cell, ox, oy } = cogLayout(k.stage.w, k.stage.h);
    let best = -1;
    let bd = cell * 0.55;
    for (let i = 0; i < k.stage.pegs.length; i++) {
      const [x, y] = centre(k.stage.w, i, cell, ox, oy);
      const d = Math.hypot(fx - x, fy - y);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best >= 0) act(best);
  };
  const onKey = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const k = clockRef.current;
    if (!k || k.won) return;
    const { w, h } = k.stage;
    const cur = cursor.current;
    const d: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (!(e.key in d) && e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    setTouched(true);
    if (!cur.shown) {
      cur.shown = true;
      if (e.key in d) return;
    }
    if (e.key in d) {
      const x = Math.max(0, Math.min(w - 1, (cur.i % w) + d[e.key][0]));
      const y = Math.max(0, Math.min(h - 1, Math.floor(cur.i / w) + d[e.key][1]));
      cur.i = y * w + x;
    } else act(cur.i);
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
      data-game="cog-clock"
      className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overflow-y-auto overscroll-none bg-background p-3" : "mx-auto w-full max-w-md space-y-2"}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary">{fill(c.stage, stage + 1)}</Badge>
        <Badge variant="outline">{fill(c.hands, hud.right, st.want.length)}</Badge>
        <Badge variant="outline">{fill(c.tray, st.tray - hud.used)}</Badge>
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
          onKeyDown={onKey}
          className="pixelated mx-auto block h-auto w-full max-w-sm touch-none select-none rounded-2xl border-4 border-border"
          aria-label={c.help}
        />
        {hud.jammed && !over ? (
          <div className="pointer-events-none absolute inset-x-4 top-3 text-center" aria-live="polite">
            <span className="inline-block rounded-2xl bg-background/85 px-3 py-1 text-sm font-bold shadow">{c.jam}</span>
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
            <p className="text-sm text-muted-foreground">{fill(c.result, over.used)}</p>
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
