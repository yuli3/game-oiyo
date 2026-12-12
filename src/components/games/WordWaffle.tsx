import React, { useState, useEffect, useRef, useCallback } from "react";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { getSpriteUrl } from "../../lib/games/sprites";
import { createShareCardCanvas, copyShareCardToClipboard, downloadShareCard } from "../../lib/games/share-card";
import { recordDailyPuzzleClear } from "../../lib/games/daily-calendar";
import { buildWaffleShareText } from "../../lib/games/daily-chain";
import { celebrate } from "../../lib/games/celebration";
import { loadHighScore, saveHighScore } from "../../lib/games/game-save";
import { Maximize2, Minimize2, Camera, Check, Copy } from "lucide-react";
import {
  type WaffleGameState,
  type WafflePuzzleDefinition,
  type WaffleCell,
  IS_WAFFLE_HOLE,
  createInitialWaffleGame,
  swapWaffleCells,
} from "../../lib/games/word-waffle";
import {
  useCardTiltPro,
  MobileHapticsPro,
  useGameJuicePro,
  RetroChiptuneSynth,
} from "../../lib/games/engine-suite-unified";
import { Button } from "../ui/button";
import { GameStatTile } from "../ui/game/GameStatTile";

interface WordWaffleProps {
  locale?: string;
}

const WAFFLE_COPY = {
  ko: {
    title: "단어 와플",
    subtitle: "가로세로 6개 단어를 완성하는 와플 퍼즐",
    legendCorrect: "정답",
    legendInWord: "포함",
    enterPortal: "전체화면",
    exitPortal: "전체화면 나가기",
    swapsLeft: "남은 교환",
    solvedTiles: "정답 글자",
    starsRating: "예상 별점",
    cardSubtitleWon: "와플 퍼즐 완성!",
    cardSubtitleDone: "단어 와플 도전 기록",
    cardScore: (stars: number, left: number) => `${stars}★ (${left} 남음)`,
    cardStatStars: "달성 별점",
    cardStatSwaps: "남은 스왑",
    cardStatStatus: "퍼즐 상태",
    cardStatusWon: "완전 정복",
    cardStatusDone: "도전 완료",
    won: "와플 완성!",
    wonSub: (n: number) => `${n}회의 교환을 남기고 완벽히 풀었습니다!`,
    playAgain: "다시 도전 ↺",
    copyResult: "결과 복사",
    copied: "복사 완료!",
    shareCard: "결과 카드 공유",
    lost: "스왑 횟수 소진",
    lostSub: "15번의 교환 기회를 모두 사용했습니다.",
    tryAgain: "다시 도전",
    footer: "두 글자를 차례로 터치하여 위치를 바꾸세요 (녹색은 고정)",
  },
  en: {
    title: "Word Waffle",
    subtitle: "5x5 Waffle grid letter swapping puzzle",
    legendCorrect: "Correct",
    legendInWord: "In word",
    enterPortal: "Fullscreen",
    exitPortal: "Exit fullscreen",
    swapsLeft: "Swaps Left",
    solvedTiles: "Solved Tiles",
    starsRating: "Stars Rating",
    cardSubtitleWon: "Waffle Puzzle Solved!",
    cardSubtitleDone: "Word Waffle Record",
    cardScore: (stars: number, left: number) => `${stars}★ (${left} left)`,
    cardStatStars: "Stars",
    cardStatSwaps: "Swaps Left",
    cardStatStatus: "Status",
    cardStatusWon: "Solved",
    cardStatusDone: "Finished",
    won: "Waffle Solved!",
    wonSub: (n: number) => `Solved with ${n} swaps to spare!`,
    playAgain: "Play Again ↺",
    copyResult: "Copy Result",
    copied: "Copied!",
    shareCard: "Share Card",
    lost: "Out of Swaps",
    lostSub: "Used all 15 swap attempts.",
    tryAgain: "Try Again",
    footer: "Tap two letters to swap their positions (Green is locked)",
  },
  ja: {
    title: "ワードワッフル",
    subtitle: "縦横6つの単語を完成させるワッフルパズル",
    legendCorrect: "正解",
    legendInWord: "含む",
    enterPortal: "全画面",
    exitPortal: "全画面を終了",
    swapsLeft: "残り回数",
    solvedTiles: "正解文字",
    starsRating: "評価",
    cardSubtitleWon: "ワッフル完成！",
    cardSubtitleDone: "ワードワッフル記録",
    cardScore: (stars: number, left: number) => `${stars}★ (残り${left})`,
    cardStatStars: "星評価",
    cardStatSwaps: "残り交換",
    cardStatStatus: "結果",
    cardStatusWon: "クリア",
    cardStatusDone: "完了",
    won: "ワッフル完成！",
    wonSub: (n: number) => `残り${n}回の入れ替えでクリアしました！`,
    playAgain: "もう一度遊ぶ ↺",
    copyResult: "結果をコピー",
    copied: "コピーしました！",
    shareCard: "結果カード共有",
    lost: "回数切れ",
    lostSub: "15回の入れ替えを使い切りました。",
    tryAgain: "もう一度挑戦",
    footer: "2つの文字を順にタップして入れ替えます（緑は固定）",
  },
  zh: {
    title: "文字华夫饼",
    subtitle: "5x5 华夫格字母互换猜词谜题",
    legendCorrect: "正确",
    legendInWord: "包含",
    enterPortal: "全屏",
    exitPortal: "退出全屏",
    swapsLeft: "剩余交换",
    solvedTiles: "正确字母",
    starsRating: "星级评定",
    cardSubtitleWon: "华夫饼通关！",
    cardSubtitleDone: "文字华夫饼记录",
    cardScore: (stars: number, left: number) => `${stars}★ (剩${left}步)`,
    cardStatStars: "星级",
    cardStatSwaps: "剩余交换",
    cardStatStatus: "状态",
    cardStatusWon: "已通关",
    cardStatusDone: "已完成",
    won: "华夫饼通关！",
    wonSub: (n: number) => `剩余 ${n} 次交换即完成解谜！`,
    playAgain: "再玩一次 ↺",
    copyResult: "复制结果",
    copied: "已复制！",
    shareCard: "分享卡片",
    lost: "交换次数用完",
    lostSub: "已用完 15 次交换机会。",
    tryAgain: "重新挑战",
    footer: "依次点击两个字母互换位置（绿色已锁定）",
  },
  fr: {
    title: "Word Waffle",
    subtitle: "Grille 5x5 d'échange de lettres en 6 mots",
    legendCorrect: "Bien placé",
    legendInWord: "Dans le mot",
    enterPortal: "Plein écran",
    exitPortal: "Quitter le plein écran",
    swapsLeft: "Échanges",
    solvedTiles: "Lettres justes",
    starsRating: "Étoiles",
    cardSubtitleWon: "Gaufre résolue !",
    cardSubtitleDone: "Score Word Waffle",
    cardScore: (stars: number, left: number) => `${stars}★ (${left} restants)`,
    cardStatStars: "Étoiles",
    cardStatSwaps: "Échanges",
    cardStatStatus: "Statut",
    cardStatusWon: "Résolu",
    cardStatusDone: "Terminé",
    won: "Gaufre résolue !",
    wonSub: (n: number) => `Résolu avec ${n} échanges restants !`,
    playAgain: "Rejouer ↺",
    copyResult: "Copier le résultat",
    copied: "Copié !",
    shareCard: "Carte image",
    lost: "Plus d'échanges",
    lostSub: "Les 15 échanges ont été utilisés.",
    tryAgain: "Réessayer",
    footer: "Touchez deux lettres pour les échanger (le vert est verrouillé)",
  },
  es: {
    title: "Word Waffle",
    subtitle: "Cuadrícula 5x5 de intercambio de letras en 6 palabras",
    legendCorrect: "Correcta",
    legendInWord: "En la palabra",
    enterPortal: "Pantalla completa",
    exitPortal: "Salir de pantalla completa",
    swapsLeft: "Cambios",
    solvedTiles: "Letras fijas",
    starsRating: "Estrellas",
    cardSubtitleWon: "¡Gofre resuelto!",
    cardSubtitleDone: "Marca Word Waffle",
    cardScore: (stars: number, left: number) => `${stars}★ (${left} libres)`,
    cardStatStars: "Estrellas",
    cardStatSwaps: "Cambios",
    cardStatStatus: "Estado",
    cardStatusWon: "Resuelto",
    cardStatusDone: "Finalizado",
    won: "¡Gofre resuelto!",
    wonSub: (n: number) => `¡Resuelto con ${n} intercambios libres!`,
    playAgain: "Jugar de nuevo ↺",
    copyResult: "Copiar resultado",
    copied: "¡Copiado!",
    shareCard: "Tarjeta",
    lost: "Sin intercambios",
    lostSub: "Usaste los 15 intentos de intercambio.",
    tryAgain: "Intentar de nuevo",
    footer: "Toca dos letras para intercambiarlas (el verde está fijo)",
  },
} as const;

function TiltWaffleTile({
  cell,
  isSelected,
  onClick,
}: {
  cell: WaffleCell;
  isSelected: boolean;
  onClick: () => void;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();

  let stateCls = "";
  switch (cell.state) {
    case "green":
      stateCls = "border-chart-2/90 bg-chart-2 text-primary-foreground shadow-md border-b-4 border-b-black/30";
      break;
    case "yellow":
      stateCls = "border-chart-4/90 bg-chart-4 text-foreground shadow-xs border-b-4 border-b-black/25";
      break;
    case "gray":
    default:
      stateCls = "border-border bg-muted/80 text-foreground shadow-2xs border-b-4 border-b-black/20";
      break;
  }

  const selectCls = isSelected
    ? "ring-4 ring-primary scale-110 z-10 shadow-xl"
    : cell.isLocked
    ? "cursor-default brightness-95"
    : "cursor-pointer hover:brightness-105 active:scale-95 active:border-b-2";

  return (
    <button
      type="button"
      onPointerMove={cell.isLocked ? undefined : onPointerMove}
      onPointerLeave={cell.isLocked ? undefined : onPointerLeave}
      onClick={() => {
        if (!cell.isLocked) {
          triggerPop(0.15);
        }
        onClick();
      }}
      style={
        {
          "--card-tilt": cell.isLocked ? "none" : transformCss,
        } as React.CSSProperties
      }
      className={`relative flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl border-2 text-xl font-black uppercase transition-all duration-150 will-change-transform transform-(--card-tilt) ${stateCls} ${selectCls}`}
    >
      {/* 3D Waffle indent grid marks */}
      <span className="absolute inset-1 rounded-xl border border-white/20 pointer-events-none" aria-hidden="true" />
      <span className="relative z-10 drop-shadow-xs">{cell.letter}</span>
      {cell.isLocked && (
        <span className="absolute bottom-1 right-1 text-xs opacity-90 drop-shadow-xs">✨</span>
      )}
    </button>
  );
}

export default function WordWaffle({ locale = "ko" }: WordWaffleProps) {
  const { isImmersive, containerRef, togglePortal } = useArcadePortal();
  const [initData] = useState(() => createInitialWaffleGame(locale, 0, Date.now()));
  const [puzzle] = useState<WafflePuzzleDefinition>(initData.puzzle);
  const [game, setGame] = useState<WaffleGameState>(initData.game);
  const [selectedCoord, setSelectedCoord] = useState<{ r: number; c: number } | null>(null);
  const [, setHighScore] = useState(() => loadHighScore("word-waffle", 0));

  useEffect(() => {
    if (game.status === "won") {
      const score = game.stars * 100 + game.swapsRemaining * 10;
      const { isNewBest, bestScore } = saveHighScore("word-waffle", score);
      if (isNewBest) setHighScore(bestScore);
      recordDailyPuzzleClear("word-waffle");
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("oiyo:game-score", { detail: { slug: "word-waffle", score } }));
      }
    }
  }, [game.status, game.stars, game.swapsRemaining]);

  const { addTrauma, shakeCssVars } = useGameJuicePro();
  const [isCopied, setIsCopied] = useState(false);
  const [textCopied, setTextCopied] = useState(false);
  const localeKey = (locale in WAFFLE_COPY ? locale : "en") as keyof typeof WAFFLE_COPY;
  const wc = WAFFLE_COPY[localeKey];

  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtxRef.current = new AudioContextClass();
    }
    return () => {
      audioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  const handleCellClick = (r: number, c: number) => {
    if (game.status !== "playing") return;
    if (IS_WAFFLE_HOLE(r, c)) return;

    const cell = game.grid[r][c];
    if (!cell || cell.isLocked) {
      RetroChiptuneSynth.playHit(audioCtxRef.current);
      MobileHapticsPro.warning();
      addTrauma(0.1);
      return;
    }

    if (!selectedCoord) {
      setSelectedCoord({ r, c });
      RetroChiptuneSynth.playBlip(audioCtxRef.current);
      MobileHapticsPro.light();
      return;
    }

    // Attempt Swap
    const nextGame = swapWaffleCells(game, puzzle, selectedCoord, { r, c });
    if (!nextGame) {
      setSelectedCoord(null);
      return;
    }

    setGame(nextGame);
    setSelectedCoord(null);
    RetroChiptuneSynth.playPowerup(audioCtxRef.current);
    MobileHapticsPro.impact();
    addTrauma(0.15);

    if (nextGame.status === "won") {
      addTrauma(0.55);
      MobileHapticsPro.success();
      RetroChiptuneSynth.playCoin(audioCtxRef.current);
      if (containerRef.current) {
        celebrate(containerRef.current, { preset: "stardust" });
      }
    } else if (nextGame.status === "lost") {
      addTrauma(0.5);
      MobileHapticsPro.error();
      RetroChiptuneSynth.playGameOver(audioCtxRef.current);
    }
  };

  const handleRestart = () => {
    MobileHapticsPro.light();
    const fresh = createInitialWaffleGame(locale, 0, Date.now());
    setGame(fresh.game);
    setSelectedCoord(null);
  };

  const handleCopyText = useCallback(async () => {
    const shareText = buildWaffleShareText({
      title: wc.title,
      stars: game.stars,
      swapsRemaining: game.swapsRemaining,
      grid: game.grid.map((row) =>
        row.map((cell) => {
          if (!cell) return null;
          return {
            status: cell.state === "green" ? "correct" : cell.state === "yellow" ? "present" : "absent",
          };
        }),
      ),
      url: `https://game.oiyo.net/${localeKey}/word-waffle/`,
    });
    const markCopied = () => {
      setTextCopied(true);
      setTimeout(() => setTextCopied(false), 2000);
    };
    const fallback = () => {
      const area = document.createElement("textarea");
      area.value = shareText;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      try {
        if (document.execCommand("copy")) markCopied();
      } catch {
        // Clipboard blocked
      }
      area.remove();
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareText).then(markCopied, fallback);
    } else {
      fallback();
    }
  }, [game.grid, game.stars, game.swapsRemaining, localeKey, wc.title]);

  const handleShareCard = useCallback(async () => {
    MobileHapticsPro.click();
    const canvas = createShareCardCanvas({
      title: wc.title,
      subtitle: game.status === "won" ? wc.cardSubtitleWon : wc.cardSubtitleDone,
      score: wc.cardScore(game.stars, game.swapsRemaining),
      slug: "word-waffle",
      customStats: [
        { label: wc.cardStatStars, value: `${game.stars} / 5` },
        { label: wc.cardStatSwaps, value: `${game.swapsRemaining} / ${game.maxSwaps}` },
        { label: wc.cardStatStatus, value: game.status === "won" ? wc.cardStatusWon : wc.cardStatusDone },
      ],
      playerTitle: "WAFFLE WORDSMITH",
    });

    const ok = await copyShareCardToClipboard(canvas);
    if (ok) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } else {
      downloadShareCard(canvas, `word-waffle-stars-${game.stars}.png`);
    }
  }, [game.maxSwaps, game.stars, game.status, game.swapsRemaining, wc]);

  return (
    <div
      ref={containerRef}
      style={
        {
          "--shake-x": shakeCssVars["--shake-x"],
          "--shake-y": shakeCssVars["--shake-y"],
          "--shake-rot": shakeCssVars["--shake-rot"],
        } as React.CSSProperties
      }
      className={`relative mx-auto flex w-full max-w-md translate-x-(--shake-x) translate-y-(--shake-y) rotate-(--shake-rot) flex-col items-center justify-between rounded-3xl border border-border bg-card p-4 shadow-xl sm:p-6 transition-all ${
        isImmersive
          ? "fixed inset-0 z-50 overflow-y-auto bg-background/95 backdrop-blur-md max-w-none w-full h-full justify-center"
          : ""
      }`}
    >
      {/* Top Header: Swaps remaining & Goal */}
      <div className="flex w-full items-center justify-between border-b border-border pb-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">{wc.title}</h1>
          <p className="text-xs text-muted-foreground">
            {wc.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Legend */}
          <div className="hidden sm:flex items-center gap-2 text-xs font-semibold mr-1">
            <span className="flex items-center gap-1">
              <span className="h-3 w-3 rounded-xs bg-chart-2" />
              <span className="text-muted-foreground">{wc.legendCorrect}</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="h-3 w-3 rounded-xs bg-chart-4" />
              <span className="text-muted-foreground">{wc.legendInWord}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={togglePortal}
            aria-label={isImmersive ? wc.exitPortal : wc.enterPortal}
            className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-muted/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            title={isImmersive ? wc.exitPortal : wc.enterPortal}
          >
            {isImmersive ? <Minimize2 className="size-4" aria-hidden="true" /> : <Maximize2 className="size-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Telemetry Stat Tiles */}
      <div className="grid grid-cols-3 gap-2 w-full mt-3">
        <GameStatTile
          label={wc.swapsLeft}
          value={`${game.swapsRemaining} / ${game.maxSwaps}`}
          highlight={game.swapsRemaining <= 3}
        />
        <GameStatTile
          label={wc.solvedTiles}
          value={`${game.grid.flat().filter((c) => c?.isLocked).length} / 21`}
          highlight={game.grid.flat().filter((c) => c?.isLocked).length >= 15}
        />
        <GameStatTile
          label={wc.starsRating}
          value={game.stars > 0 ? "⭐".repeat(game.stars) : "–"}
        />
      </div>

      {/* 5x5 Waffle Grid Board (Waffle Iron Cast Texture) */}
      <div className="relative my-4 grid grid-cols-5 gap-2.5 rounded-3xl border-2 border-border/80 bg-muted/40 p-3 sm:p-5 shadow-inner">
        {game.grid.map((row, r) =>
          row.map((cell, c) => {
            if (IS_WAFFLE_HOLE(r, c) || !cell) {
              return <div key={`${r}-${c}`} className="h-12 w-12 sm:h-14 sm:w-14" />;
            }

            const isSelected = selectedCoord?.r === r && selectedCoord?.c === c;

            return (
              <TiltWaffleTile
                key={`${r}-${c}`}
                cell={cell}
                isSelected={isSelected}
                onClick={() => handleCellClick(r, c)}
              />
            );
          })
        )}

        {/* Victory Modal */}
        {game.status === "won" && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-2xl bg-card/95 p-6 backdrop-blur-md text-center">
            <div className="relative mb-2 flex items-center justify-center">
              <img
                src={getSpriteUrl("trophy")}
                alt="3D Trophy"
                className="w-16 h-16 drop-shadow-xl animate-bounce"
              />
            </div>
            <h2 className="mt-1 text-2xl font-black text-warning">
              {wc.won}
            </h2>
            <div className="my-2 flex gap-1 text-2xl">
              {Array(game.stars)
                .fill("⭐")
                .map((star, idx) => (
                  <span key={idx}>{star}</span>
                ))}
            </div>
            <p className="text-sm text-muted-foreground">
              {wc.wonSub(game.swapsRemaining)}
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <Button type="button" variant="default" size="lg" onClick={handleRestart}>
                {wc.playAgain}
              </Button>
              <button
                type="button"
                onClick={handleCopyText}
                className="flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {textCopied ? <Check className="size-4 text-primary" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                <span>{textCopied ? wc.copied : wc.copyResult}</span>
              </button>
              <button
                type="button"
                onClick={handleShareCard}
                className="flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm font-semibold text-secondary-foreground hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {isCopied ? <Check className="size-4 text-primary" aria-hidden="true" /> : <Camera className="size-4" aria-hidden="true" />}
                <span>{isCopied ? wc.copied : wc.shareCard}</span>
              </button>
            </div>
          </div>
        )}

        {/* Game Over Modal */}
        {game.status === "lost" && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-2xl bg-card/95 p-6 backdrop-blur-xs text-center">
            <span className="text-5xl">⏰</span>
            <h2 className="mt-2 text-2xl font-black text-destructive">
              {wc.lost}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {wc.lostSub}
            </p>
            <Button type="button" variant="default" size="lg" className="mt-5" onClick={handleRestart}>
              {wc.tryAgain}
            </Button>
          </div>
        )}
      </div>

      {/* Guide Footer */}
      <div className="flex w-full items-center justify-center border-t border-border pt-3 text-center text-xs text-muted-foreground">
        <span>
          {wc.footer}
        </span>
      </div>
    </div>
  );
}
