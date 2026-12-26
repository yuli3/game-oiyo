// WHY 2026-12-19: Art-First 게임 파이프라인 1호 'Snowy Slide(눈송이 빙판 슬라이드)' React + Canvas 구현.
// 4장 인게임 푸티지(경로 미리보기·슬라이드 타격감·9:16 모바일 D-pad·물 빠짐 즉시 Undo)를 그대로 옮기고
// shadcn 시맨틱 토큰과 공용 훅(useAudioContext, useClipboardShare, GameStatTile)을 준수해요.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, Share2, Undo2, Volume2, VolumeX } from "lucide-react";
import { GameContainer } from "../ui/game/GamePrimitives";
import { GameStatTile } from "../ui/game/GameStatTile";
import { useAudioContext } from "../../lib/games/use-audio-context";
import { useClipboardShare } from "../../lib/games/use-clipboard-share";
import { recordResult } from "../../lib/games/records";
import type { Locale } from "../../lib/i18n";
import {
  SNOWY_BOARD_SIZE,
  SNOWY_STAGES,
  applySnowySlide,
  computeSnowyStars,
  createSnowySlideState,
  snowyStateFrom,
  previewSlidePath,
  undoSnowySlide,
  type GridPos,
  type SnowyDir,
  type SnowySlideState,
} from "../../lib/games/snowy-slide";
import { freshVariant } from "../../lib/games/stage-variety";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface SlideAnim {
  path: GridPos[];
  progress: number;
  hitRockAt: GridPos | null;
}

const COPY: Record<
  Locale,
  {
    title: string;
    subtitle: string;
    stage: string;
    moves: string;
    par: string;
    stars: string;
    undo: string;
    reset: string;
    nextStage: string;
    share: string;
    copied: string;
    swipeHint: string;
    splashedMsg: string;
    clearedMsg: string;
    allClearedMsg: string;
  }
> = {
  ko: {
    title: "눈송이 빙판 슬라이드",
    subtitle: "북극곰을 미끄러뜨려 황금 물고기를 잡으세요 — 바위에 멈추고, 얇은 얼음은 조심!",
    stage: "스테이지",
    moves: "이동",
    par: "목표",
    stars: "별점",
    undo: "1수 되돌리기",
    reset: "다시하기",
    nextStage: "다음 스테이지",
    share: "기록 공유",
    copied: "복사됨!",
    swipeHint: "스와이프 · 방향키 · 아래 버튼으로 미끄러지세요",
    splashedMsg: "풍덩! 우상단 되돌리기(Z)로 바로 1수 복구하세요",
    clearedMsg: "황금 물고기 획득! 스테이지 클리어!",
    allClearedMsg: "전체 30스테이지 정복 완료!",
  },
  en: {
    title: "Snowy Slide",
    subtitle: "Slide the polar bear to the golden fish — stop on rocks and watch out for thin ice!",
    stage: "Stage",
    moves: "Moves",
    par: "Par",
    stars: "Stars",
    undo: "Undo",
    reset: "Reset",
    nextStage: "Next Stage",
    share: "Share",
    copied: "Copied!",
    swipeHint: "Swipe, arrow keys, or tap D-pad to slide",
    splashedMsg: "Splash! Tap Undo (Z) to rewind one move instantly",
    clearedMsg: "Golden fish caught! Stage Clear!",
    allClearedMsg: "All 30 Glacier Stages Cleared!",
  },
  ja: {
    title: "スノーウィー・スライド",
    subtitle: "シロクマを氷の上で滑らせて金の魚をゲット！岩で止まり、薄い氷に注意。",
    stage: "ステージ",
    moves: "手数",
    par: "目標",
    stars: "スター",
    undo: "1手戻す",
    reset: "リセット",
    nextStage: "次のステージ",
    share: "結果を共有",
    copied: "コピー完了!",
    swipeHint: "スワイプ・矢印キー・Dパッドでスライド",
    splashedMsg: "ドボン！戻す(Z)ボタンで1手前に戻れます",
    clearedMsg: "金の魚をゲット！ステージクリア！",
    allClearedMsg: "全30ステージ制覇！",
  },
  zh: {
    title: "雪球冰面滑行",
    subtitle: "滑动北极熊抓住金色小鱼——撞岩石停下，小心薄冰裂缝！",
    stage: "关卡",
    moves: "步数",
    par: "目标",
    stars: "星级",
    undo: "撤回一步",
    reset: "重置",
    nextStage: "下一关",
    share: "分享成绩",
    copied: "已复制!",
    swipeHint: "滑动屏幕、方向键或下方按钮移动",
    splashedMsg: "扑通！点击撤回(Z)立刻回到上一步",
    clearedMsg: "抓住金色小鱼！关卡通过！",
    allClearedMsg: "全部30关完美通关！",
  },
  fr: {
    title: "Glissade Polaire",
    subtitle: "Faites glisser l'ours polaire jusqu'au poisson d'or — méfiez-vous de la glace fine !",
    stage: "Niveau",
    moves: "Coups",
    par: "Par",
    stars: "Étoiles",
    undo: "Annuler",
    reset: "Recommencer",
    nextStage: "Niveau suivant",
    share: "Partager",
    copied: "Copié !",
    swipeHint: "Glissez, utilisez les flèches ou le pavé directionnel",
    splashedMsg: "Plouf ! Appuyez sur Annuler (Z) pour revenir en arrière",
    clearedMsg: "Poisson d'or attrapé ! Niveau terminé !",
    allClearedMsg: "Les 30 niveaux de glacier sont terminés !",
  },
  es: {
    title: "Desliz Polar",
    subtitle: "Desliza al oso polar hasta el pez dorado: frena en rocas y cuidado con el hielo fino.",
    stage: "Nivel",
    moves: "Movs",
    par: "Par",
    stars: "Estrellas",
    undo: "Deshacer",
    reset: "Reiniciar",
    nextStage: "Siguiente",
    share: "Compartir",
    copied: "¡Copiado!",
    swipeHint: "Desliza, usa flechas o el pad para moverte",
    splashedMsg: "¡Chof! Pulsa Deshacer (Z) para retroceder un paso",
    clearedMsg: "¡Pez dorado atrapado! ¡Nivel superado!",
    allClearedMsg: "¡Los 30 niveles de glaciar completados!",
  },
};

export default function SnowySlide({ locale = "ko" }: { locale?: string }) {
  const loc: Locale = locale in COPY ? (locale as Locale) : "en";
  const t = COPY[loc];

  const [state, setState] = useState<SnowySlideState>(() => createSnowySlideState(0));
  // the server renders the fixed first board; the browser then rolls this play's own board
  useEffect(() => setState(createSnowySlideState(0, freshVariant())), []);
  const [previewDir, setPreviewDir] = useState<SnowyDir>("right");
  const [muted, setMuted] = useState(false);
  const [clearedStars, setClearedStars] = useState<Record<number, number>>({});

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef<SlideAnim | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const ringRef = useRef<{ x: number; y: number; radius: number; alpha: number } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const getAudioCtx = useAudioContext();
  const { copied, shareText } = useClipboardShare();

  const playSfx = useCallback(
    (kind: "slide" | "bump" | "crack" | "splash" | "win") => {
      if (muted) return;
      const ctx = getAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (kind === "slide") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (kind === "bump") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(70, now + 0.08);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.1);
      } else if (kind === "crack") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(480, now);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.12);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.start(now);
        osc.stop(now + 0.14);
      } else if (kind === "splash") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(360, now);
        osc.frequency.exponentialRampToValueAtTime(120, now + 0.22);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.25);
      } else {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.08);
        osc.frequency.setValueAtTime(783.99, now + 0.16);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.start(now);
        osc.stop(now + 0.35);
      }
    },
    [getAudioCtx, muted],
  );

  const spawnBurst = useCallback((col: number, row: number, color: string, count: number) => {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 0.04 + Math.random() * 0.08;
      particlesRef.current.push({
        x: col + 0.5,
        y: row + 0.5,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 1,
        size: 3 + Math.random() * 4,
        color,
      });
    }
  }, []);

  const handleMove = useCallback(
    (dir: SnowyDir) => {
      setPreviewDir(dir);
      setState((prev) => {
        if (prev.status !== "playing") return prev;
        const next = applySnowySlide(prev, dir);
        if (next.moves === prev.moves) {
          playSfx("bump");
          return next;
        }
        const step = next.lastStep;
        if (step && step.path.length > 1) {
          animRef.current = { path: step.path, progress: 0, hitRockAt: step.hitRockAt };
          playSfx("slide");
          for (const cracked of step.shattered) {
            spawnBurst(cracked.col, cracked.row, "#fb923c", 10);
            playSfx("crack");
          }
          if (step.hitRockAt) {
            const end = step.path[step.path.length - 1];
            ringRef.current = { x: end.col + 0.5, y: end.row + 0.5, radius: 0.1, alpha: 0.9 };
            spawnBurst(end.col, end.row, "#ffffff", 8);
            playSfx("bump");
          }
          if (next.status === "splashed") {
            spawnBurst(next.bear.col, next.bear.row, "#38bdf8", 14);
            playSfx("splash");
          } else if (next.status === "cleared") {
            spawnBurst(next.bear.col, next.bear.row, "#fbbf24", 18);
            playSfx("win");
            const earned = computeSnowyStars(next.moves, next.par);
            setClearedStars((old) => ({ ...old, [next.stageIndex]: Math.max(old[next.stageIndex] ?? 0, earned) }));
            try {
              recordResult("snowy-slide", "w");
            } catch {
              /* best-effort */
            }
          }
        }
        return next;
      });
    },
    [playSfx, spawnBurst],
  );

  const handleUndo = useCallback(() => {
    animRef.current = null;
    setState((prev) => undoSnowySlide(prev));
  }, []);

  const handleReset = useCallback(() => {
    animRef.current = null;
    setState((prev) => snowyStateFrom(prev.stageIndex, prev.layout, prev.par));
  }, []);

  const handleSelectStage = useCallback((idx: number) => {
    animRef.current = null;
    setState(createSnowySlideState(idx, freshVariant()));
  }, []);

  const handleNextStage = useCallback(() => {
    animRef.current = null;
    setState((prev) => createSnowySlideState((prev.stageIndex + 1) % SNOWY_STAGES.length, freshVariant()));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        e.preventDefault();
        handleMove("up");
      } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
        e.preventDefault();
        handleMove("down");
      } else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        e.preventDefault();
        handleMove("left");
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        e.preventDefault();
        handleMove("right");
      } else if (e.key === "z" || e.key === "Z" || e.key === "Backspace") {
        e.preventDefault();
        handleUndo();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        handleReset();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleMove, handleReset, handleUndo]);

  const previewStep = useMemo(
    () => (state.status === "playing" ? previewSlidePath(state, previewDir) : null),
    [previewDir, state],
  );

  // Canvas render loop faithfully reproducing our 4 In-Game Footage frames.
  useEffect(() => {
    let rafId = 0;
    const render = (timeMs: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const cssSize = canvas.clientWidth || 420;
          const targetPx = Math.round(cssSize * dpr);
          if (canvas.width !== targetPx || canvas.height !== targetPx) {
            canvas.width = targetPx;
            canvas.height = targetPx;
          }
          ctx.save();
          ctx.scale(dpr, dpr);

          const pad = 14;
          const boardPx = cssSize - pad * 2;
          const cell = boardPx / SNOWY_BOARD_SIZE;

          // Deep arctic sea backdrop
          ctx.fillStyle = "#0f2942";
          ctx.fillRect(0, 0, cssSize, cssSize);

          // Draw 7x7 glacier grid
          for (let r = 0; r < SNOWY_BOARD_SIZE; r++) {
            for (let c = 0; c < SNOWY_BOARD_SIZE; c++) {
              const tile = state.grid[r][c];
              const x = pad + c * cell;
              const y = pad + r * cell;

              if (tile === "water") {
                ctx.fillStyle = "#0b3a5b";
                ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
                ctx.strokeStyle = "rgba(125, 211, 252, 0.35)";
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(x + cell * 0.5, y + cell * 0.5, cell * (0.2 + 0.04 * Math.sin(timeMs / 320 + r + c)), 0, Math.PI * 2);
                ctx.stroke();
                continue;
              }

              // Base crisp cyan ice tile
              ctx.fillStyle = (r + c) % 2 === 0 ? "#dff6ff" : "#cfeffc";
              ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
              ctx.strokeStyle = "rgba(56, 189, 248, 0.3)";
              ctx.lineWidth = 1;
              ctx.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3);

              if (tile === "rock") {
                // Dark slate stone boulder + white snow cap
                ctx.fillStyle = "#334155";
                ctx.beginPath();
                ctx.roundRect(x + cell * 0.12, y + cell * 0.16, cell * 0.76, cell * 0.72, 10);
                ctx.fill();
                ctx.fillStyle = "#f8fafc";
                ctx.beginPath();
                ctx.roundRect(x + cell * 0.16, y + cell * 0.12, cell * 0.68, cell * 0.3, 8);
                ctx.fill();
              } else if (tile === "cracked") {
                // Orange-tinted fragile thin ice with crisp crack lines
                ctx.fillStyle = "#ffedd5";
                ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
                ctx.strokeStyle = "#ea580c";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(x + cell * 0.2, y + cell * 0.25);
                ctx.lineTo(x + cell * 0.52, y + cell * 0.48);
                ctx.lineTo(x + cell * 0.8, y + cell * 0.3);
                ctx.moveTo(x + cell * 0.52, y + cell * 0.48);
                ctx.lineTo(x + cell * 0.42, y + cell * 0.82);
                ctx.stroke();
              } else if (tile.startsWith("boost-")) {
                // Teal directional chevron boost pad
                ctx.fillStyle = "#0d9488";
                ctx.beginPath();
                ctx.roundRect(x + cell * 0.16, y + cell * 0.16, cell * 0.68, cell * 0.68, 8);
                ctx.fill();
                ctx.strokeStyle = "#ffffff";
                ctx.lineWidth = 3;
                ctx.lineCap = "round";
                ctx.lineJoin = "round";
                ctx.save();
                ctx.translate(x + cell * 0.5, y + cell * 0.5);
                const rot =
                  tile === "boost-right" ? 0 : tile === "boost-down" ? Math.PI / 2 : tile === "boost-left" ? Math.PI : -Math.PI / 2;
                ctx.rotate(rot);
                ctx.beginPath();
                ctx.moveTo(-cell * 0.14, -cell * 0.16);
                ctx.lineTo(cell * 0.12, 0);
                ctx.lineTo(-cell * 0.14, cell * 0.16);
                ctx.stroke();
                ctx.restore();
              } else if (tile === "goal") {
                // Glowing golden fish treat
                const bob = Math.sin(timeMs / 240) * 2.5;
                const cx = x + cell * 0.5;
                const cy = y + cell * 0.5 + bob;
                ctx.fillStyle = "rgba(251, 191, 36, 0.28)";
                ctx.beginPath();
                ctx.arc(cx, cy, cell * 0.36, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "#f59e0b";
                ctx.beginPath();
                ctx.ellipse(cx - 2, cy, cell * 0.22, cell * 0.14, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.beginPath();
                ctx.moveTo(cx + cell * 0.14, cy);
                ctx.lineTo(cx + cell * 0.29, cy - cell * 0.12);
                ctx.lineTo(cx + cell * 0.29, cy + cell * 0.12);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = "#1e293b";
                ctx.beginPath();
                ctx.arc(cx - cell * 0.1, cy - 2, 2.2, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }

          // Dotted white trajectory preview line (In-Game Footage #1)
          if (previewStep && previewStep.path.length > 1 && !animRef.current) {
            ctx.save();
            ctx.strokeStyle = previewStep.outcome === "water" ? "rgba(248, 113, 113, 0.85)" : "rgba(255, 255, 255, 0.92)";
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            previewStep.path.forEach((pt, idx) => {
              const px = pad + (pt.col + 0.5) * cell;
              const py = pad + (pt.row + 0.5) * cell;
              if (idx === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            });
            ctx.stroke();
            ctx.restore();
          }

          // Compute interpolated bear position + squash-and-stretch during slide (In-Game Footage #2)
          let bearCol = state.bear.col;
          let bearRow = state.bear.row;
          let scaleX = 1;
          let scaleY = 1;

          const anim = animRef.current;
          if (anim && anim.path.length > 1) {
            anim.progress = Math.min(1, anim.progress + 0.16);
            const totalSegs = anim.path.length - 1;
            const exact = anim.progress * totalSegs;
            const segIdx = Math.min(totalSegs - 1, Math.floor(exact));
            const frac = exact - segIdx;
            const a = anim.path[segIdx];
            const b = anim.path[segIdx + 1];
            bearCol = a.col + (b.col - a.col) * frac;
            bearRow = a.row + (b.row - a.row) * frac;
            const horiz = Math.abs(b.col - a.col) > Math.abs(b.row - a.row);
            scaleX = horiz ? 1.18 : 0.88;
            scaleY = horiz ? 0.88 : 1.18;

            // Speed streak trail
            ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
            ctx.lineWidth = cell * 0.24;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(pad + (a.col + 0.5) * cell, pad + (a.row + 0.5) * cell);
            ctx.lineTo(pad + (bearCol + 0.5) * cell, pad + (bearRow + 0.5) * cell);
            ctx.stroke();

            if (anim.progress >= 1) animRef.current = null;
          }

          // Impact shockwave ring
          if (ringRef.current) {
            ringRef.current.radius += 0.05;
            ringRef.current.alpha -= 0.08;
            if (ringRef.current.alpha <= 0) {
              ringRef.current = null;
            } else {
              ctx.strokeStyle = `rgba(255, 255, 255, ${ringRef.current.alpha})`;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(pad + ringRef.current.x * cell, pad + ringRef.current.y * cell, ringRef.current.radius * cell, 0, Math.PI * 2);
              ctx.stroke();
            }
          }

          // Draw cute Polar Bear sprite with sky-blue scarf (or dizzy bobbing head if splashed!)
          const bx = pad + (bearCol + 0.5) * cell;
          const by = pad + (bearRow + 0.5) * cell + (state.status === "splashed" ? Math.sin(timeMs / 180) * 3 : 0);
          ctx.save();
          ctx.translate(bx, by);
          ctx.scale(scaleX, scaleY);

          if (state.status === "splashed") {
            // Concentric water rings
            ctx.strokeStyle = "rgba(186, 230, 253, 0.8)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(0, cell * 0.14, cell * 0.38, cell * 0.14, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Bear ears
          ctx.fillStyle = "#ffffff";
          ctx.strokeStyle = "#1e3a5f";
          ctx.lineWidth = 2;
          for (const ex of [-cell * 0.2, cell * 0.2]) {
            ctx.beginPath();
            ctx.arc(ex, -cell * 0.22, cell * 0.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          // Bear round head/body
          ctx.beginPath();
          ctx.arc(0, 0, cell * 0.29, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Sky-blue knit scarf
          ctx.fillStyle = "#38bdf8";
          ctx.beginPath();
          ctx.roundRect(-cell * 0.24, cell * 0.12, cell * 0.48, cell * 0.13, 6);
          ctx.fill();
          ctx.stroke();

          // Eyes (dizzy X_X when splashed, sparkly dots otherwise)
          ctx.fillStyle = "#0f172a";
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 2;
          if (state.status === "splashed") {
            for (const ex of [-cell * 0.1, cell * 0.1]) {
              ctx.beginPath();
              ctx.moveTo(ex - 3, -5);
              ctx.lineTo(ex + 3, 1);
              ctx.moveTo(ex + 3, -5);
              ctx.lineTo(ex - 3, 1);
              ctx.stroke();
            }
          } else {
            ctx.beginPath();
            ctx.arc(-cell * 0.1, -cell * 0.04, 2.8, 0, Math.PI * 2);
            ctx.arc(cell * 0.1, -cell * 0.04, 2.8, 0, Math.PI * 2);
            ctx.fill();
            // Rosy cheeks
            ctx.fillStyle = "rgba(251, 113, 133, 0.55)";
            ctx.beginPath();
            ctx.arc(-cell * 0.17, cell * 0.04, 3.5, 0, Math.PI * 2);
            ctx.arc(cell * 0.17, cell * 0.04, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();

          // Update & draw particles
          particlesRef.current = particlesRef.current.filter((p) => p.life > 0.05);
          for (const p of particlesRef.current) {
            p.x += p.vx;
            p.y += p.vy;
            p.life -= 0.05;
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(pad + p.x * cell, pad + p.y * cell, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          ctx.restore();
        }
      }
      rafId = window.requestAnimationFrame(render);
    };
    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [previewStep, state]);

  const currentStage = SNOWY_STAGES[state.stageIndex];
  const totalStars = Object.values(clearedStars).reduce((sum, s) => sum + s, 0);
  const currentStars = state.status === "cleared" ? computeSnowyStars(state.moves, state.par) : 0;

  const handleShare = () => {
    const text = `🐻‍❄️ ${t.title} — ${t.stage} ${currentStage.id} (${state.moves}/${state.par} · ${"★".repeat(currentStars || 3)})\nhttps://game.oiyo.net/${loc}/snowy-slide/`;
    void shareText(text);
  };

  return (
    <GameContainer title={t.title} subtitle={t.subtitle} resetLabel={t.reset} onReset={handleReset}>
      <div className="mx-auto max-w-lg space-y-3">
        {/* Top telemetry strip using semantic GameStatTile */}
        <div className="grid grid-cols-3 gap-2">
          <GameStatTile label={t.stage} value={`${currentStage.id} / ${SNOWY_STAGES.length}`} icon="🧊" />
          <GameStatTile label={t.moves} value={`${state.moves} / ${state.par}`} icon="🐾" highlight={state.moves <= state.par} />
          <GameStatTile label={t.stars} value={`${totalStars} / ${SNOWY_STAGES.length * 3}`} icon="⭐" />
        </div>

        {/* Stage selector + action bar (Undo pulses brightly when splashed — In-Game Footage #4) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2">
          <div className="flex flex-wrap items-center gap-1">
            {SNOWY_STAGES.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => handleSelectStage(idx)}
                className={`h-7 w-7 rounded-lg border text-xs font-bold transition ${
                  idx === state.stageIndex
                    ? "border-primary bg-primary text-primary-foreground"
                    : clearedStars[idx]
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground hover:bg-muted"
                }`}
              >
                {st.id}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={state.history.length === 0}
              aria-label={t.undo}
              title={t.undo}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
                state.status === "splashed"
                  ? "animate-pulse border-primary bg-primary text-primary-foreground ring-2 ring-primary"
                  : "border-border bg-background text-foreground hover:bg-muted"
              }`}
            >
              <Undo2 className="size-3.5" />
              <span>{t.undo}</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label={t.reset}
              title={t.reset}
              className="rounded-lg border border-border bg-background p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <RotateCcw className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setMuted((v) => !v)}
              aria-label={muted ? "Unmute" : "Mute"}
              className="rounded-lg border border-border bg-background p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
          </div>
        </div>

        {/* Status feedback banner (zero blocking modal on splash) */}
        {state.status === "splashed" && (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-center text-xs font-semibold text-destructive" role="status">
            {t.splashedMsg}
          </div>
        )}
        {state.status === "cleared" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary" role="status">
            <span>
              {state.stageIndex === SNOWY_STAGES.length - 1 ? t.allClearedMsg : t.clearedMsg} ({"★".repeat(currentStars)})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-foreground transition hover:bg-muted"
              >
                <Share2 className="size-3.5" />
                <span>{copied ? t.copied : t.share}</span>
              </button>
              <button
                type="button"
                onClick={handleNextStage}
                className="rounded-lg bg-primary px-3 py-1 font-bold text-primary-foreground transition hover:opacity-90"
              >
                {t.nextStage}
              </button>
            </div>
          </div>
        )}

        {/* Main 7x7 Glacier Play Canvas with swipe support */}
        <div
          className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
          onTouchStart={(e) => {
            const touch = e.touches[0];
            if (touch) touchStartRef.current = { x: touch.clientX, y: touch.clientY };
          }}
          onTouchEnd={(e) => {
            const start = touchStartRef.current;
            const end = e.changedTouches[0];
            touchStartRef.current = null;
            if (!start || !end) return;
            const dx = end.clientX - start.x;
            const dy = end.clientY - start.y;
            if (Math.hypot(dx, dy) < 24) return;
            if (Math.abs(dx) > Math.abs(dy)) handleMove(dx > 0 ? "right" : "left");
            else handleMove(dy > 0 ? "down" : "up");
          }}
        >
          <canvas ref={canvasRef} className="block aspect-square w-full touch-none select-none" aria-label={t.title} />
        </div>

        {/* Thumb-zone 4-way D-pad (In-Game Footage #3 mobile parity) */}
        <div className="flex flex-col items-center gap-1.5 pt-1">
          <button
            type="button"
            onMouseEnter={() => setPreviewDir("up")}
            onClick={() => handleMove("up")}
            aria-label="Slide Up"
            className="flex h-11 w-14 items-center justify-center rounded-xl border border-border bg-card text-foreground shadow-xs transition active:scale-95 hover:bg-muted"
          >
            <ArrowUp className="size-5" />
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onMouseEnter={() => setPreviewDir("left")}
              onClick={() => handleMove("left")}
              aria-label="Slide Left"
              className="flex h-11 w-14 items-center justify-center rounded-xl border border-border bg-card text-foreground shadow-xs transition active:scale-95 hover:bg-muted"
            >
              <ArrowLeft className="size-5" />
            </button>
            <button
              type="button"
              onMouseEnter={() => setPreviewDir("down")}
              onClick={() => handleMove("down")}
              aria-label="Slide Down"
              className="flex h-11 w-14 items-center justify-center rounded-xl border border-border bg-card text-foreground shadow-xs transition active:scale-95 hover:bg-muted"
            >
              <ArrowDown className="size-5" />
            </button>
            <button
              type="button"
              onMouseEnter={() => setPreviewDir("right")}
              onClick={() => handleMove("right")}
              aria-label="Slide Right"
              className="flex h-11 w-14 items-center justify-center rounded-xl border border-border bg-card text-foreground shadow-xs transition active:scale-95 hover:bg-muted"
            >
              <ArrowRight className="size-5" />
            </button>
          </div>
          <p className="text-xs text-muted-foreground">{t.swipeHint}</p>
        </div>
      </div>
    </GameContainer>
  );
}
