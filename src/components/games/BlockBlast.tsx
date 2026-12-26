import React, { useState, useEffect, useRef } from "react";
import { useRunRecord } from "../../lib/games/use-run-record";
import {
  type BlockColor,
  type BlockBlastGameState,
  BOARD_SIZE,
  BLOCK_COLOR_HEXES,
  createInitialBlockBlastGame,
  canPlaceShape,
  placeShapeAndClear,
  triggerReviveBomb,
} from "../../lib/games/block-blast";
import {
  useCardTiltPro,
  MobileHapticsPro,
  useGameJuicePro,
  RetroChiptuneSynth,
  getRetroChiptuneBgm,
} from "../../lib/games/engine-suite-unified";
import { Button } from "../ui/button";
import { BLOCK_BLAST_UI_SPRITES } from "../../lib/games/sprites";
import { Volume2, VolumeX } from "lucide-react";

import UnityEditionLabel, { UnityEditionBlurb } from "../ui/game/UnityEditionLabel";
import { pickText } from "../../lib/games/pick-text";
interface BlockBlastProps {
  locale?: string;
}

function TiltHandShapeButton({
  shape,
  isSelected,
  onSelect,
}: {
  shape: { id: string; matrix: number[][]; color: BlockColor };
  isSelected: boolean;
  onSelect: () => void;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();
  const shapeHex = BLOCK_COLOR_HEXES[shape.color];

  return (
    <button
      type="button"
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => {
        triggerPop(0.2);
        MobileHapticsPro.light();
        onSelect();
      }}
      style={
        {
          "--shape-hex": shapeHex,
          "--card-tilt": transformCss,
        } as React.CSSProperties
      }
      className={`flex h-20 w-24 items-center justify-center rounded-2xl border p-2 transition-all duration-150 will-change-transform transform-(--card-tilt) ${
        isSelected
          ? "border-primary bg-primary/10 ring-2 ring-primary scale-105 shadow-md"
          : "border-border bg-muted/40 hover:bg-muted/70"
      }`}
    >
      {/* Mini shape grid preview */}
      <div
        className="grid gap-1 grid-rows-(--rows) grid-cols-(--cols)"
        style={
          {
            "--rows": `repeat(${shape.matrix.length}, minmax(0, 1fr))`,
            "--cols": `repeat(${shape.matrix[0].length}, minmax(0, 1fr))`,
          } as React.CSSProperties
        }
      >
        {shape.matrix.map((row, r) =>
          row.map((val, c) => (
            <div
              key={`${r}-${c}`}
              className={`h-3.5 w-3.5 rounded-xs ${
                val === 1 ? "bg-(--shape-hex) border border-black/20" : "opacity-0"
              }`}
            />
          ))
        )}
      </div>
    </button>
  );
}

export default function BlockBlast({ locale = "ko" }: BlockBlastProps) {
  const [game, setGame] = useState<BlockBlastGameState>(() => createInitialBlockBlastGame());
  useRunRecord("grid-clear", game.status === "game_over", game.score);
  const [selectedHandIdx, setSelectedHandIdx] = useState<number | null>(null);
  const [hoverCoord, setHoverCoord] = useState<{ r: number; c: number } | null>(null);
  const { addTrauma, shakeCssVars } = useGameJuicePro();
  const [shareCopied, setShareCopied] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Retro Chiptune BGM loop
  useEffect(() => {
    const bgm = getRetroChiptuneBgm();
    if (soundEnabled && game.status === "playing") {
      bgm.playTheme("retro-puzzle");
    } else {
      bgm.stop();
    }
    return () => {
      bgm.stop();
    };
  }, [soundEnabled, game.status]);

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

  const prevStatusRef = useRef(game.status);
  useEffect(() => {
    if (prevStatusRef.current !== "game_over" && game.status === "game_over") {
      addTrauma(0.6);
      MobileHapticsPro.error();
      RetroChiptuneSynth.playGameOver(audioCtxRef.current);
    }
    prevStatusRef.current = game.status;
  }, [game.status, addTrauma]);

  const handleSelectHand = (idx: number) => {
    if (!game.hand[idx]) return;
    setSelectedHandIdx((prev) => (prev === idx ? null : idx));
    RetroChiptuneSynth.playBlip(audioCtxRef.current);
    MobileHapticsPro.light();
  };

  const handleCellClick = (r: number, c: number) => {
    if (selectedHandIdx === null) return;

    const result = placeShapeAndClear(game, selectedHandIdx, r, c);
    if (!result) {
      RetroChiptuneSynth.playHit(audioCtxRef.current);
      MobileHapticsPro.warning();
      addTrauma(0.12);
      return;
    }

    // Success
    setGame(result.nextState);
    setSelectedHandIdx(null);
    setHoverCoord(null);

    const lines = result.clearedRows.length + result.clearedCols.length;
    if (lines > 0) {
      const traumaAmount = Math.min(0.85, 0.4 + lines * 0.15 + result.nextState.comboCount * 0.1);
      addTrauma(traumaAmount);
      RetroChiptuneSynth.playCoin(audioCtxRef.current);
      if (lines >= 2 || result.nextState.comboCount > 1) {
        RetroChiptuneSynth.playPowerup(audioCtxRef.current);
        MobileHapticsPro.success();
      } else {
        MobileHapticsPro.impact();
      }
    } else {
      RetroChiptuneSynth.playPowerup(audioCtxRef.current);
      MobileHapticsPro.light();
      addTrauma(0.06);
    }
  };

  const handleRevive = () => {
    const revived = triggerReviveBomb(game);
    if (revived) {
      setGame(revived);
      addTrauma(0.65);
      MobileHapticsPro.heavy();
      RetroChiptuneSynth.playExplosion(audioCtxRef.current);
    }
  };

  const handleRestart = () => {
    MobileHapticsPro.light();
    setGame(createInitialBlockBlastGame(Date.now(), game.highScore));
    setSelectedHandIdx(null);
    setHoverCoord(null);
  };

  const handleShare = () => {
    const text =
      pickText(locale, { ko: `💥 그리드 클리어 - 최고 콤보 ${game.comboCount}연쇄! 점수: ${game.score}점! 지금 플레이: https://game.oiyo.net/block-blast`, en: `💥 Grid Clear - Combo Chain x${game.comboCount}! Score: ${game.score} pts! Play now: https://game.oiyo.net/block-blast`, ja: `💥 グリッドクリア - 最大${game.comboCount}連鎖コンボ！ スコア: ${game.score}点！ 今すぐプレイ: https://game.oiyo.net/block-blast`, zh: `💥 清空网格 - 最高 ${game.comboCount} 连击！得分：${game.score}！立即试玩：https://game.oiyo.net/block-blast`, fr: `💥 Grille nettoyée - combo x${game.comboCount} ! Score : ${game.score} pts ! Jouez ici : https://game.oiyo.net/block-blast`, es: `💥 ¡Tablero limpio - combo x${game.comboCount}! Puntuación: ${game.score} pts. Juega aquí: https://game.oiyo.net/block-blast` });

    navigator.clipboard?.writeText(text).then(() => {
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    });
  };

  const selectedShape = selectedHandIdx !== null ? game.hand[selectedHandIdx] : null;

  // Compute preview ghost cells
  const isPreviewCell = (r: number, c: number): boolean => {
    if (!selectedShape || !hoverCoord) return false;
    const { r: hr, c: hc } = hoverCoord;
    const shapeRows = selectedShape.matrix.length;
    const shapeCols = selectedShape.matrix[0].length;

    if (r >= hr && r < hr + shapeRows && c >= hc && c < hc + shapeCols) {
      return selectedShape.matrix[r - hr][c - hc] === 1;
    }
    return false;
  };

  const canPlaceHover =
    selectedShape && hoverCoord ? canPlaceShape(game.grid, selectedShape, hoverCoord.r, hoverCoord.c) : false;

  return (
    <div
      style={
        {
          "--shake-x": shakeCssVars["--shake-x"],
          "--shake-y": shakeCssVars["--shake-y"],
          "--shake-rot": shakeCssVars["--shake-rot"],
        } as React.CSSProperties
      }
      className="relative mx-auto flex w-full max-w-xl translate-x-(--shake-x) translate-y-(--shake-y) rotate-(--shake-rot) flex-col items-center justify-between rounded-3xl border border-border bg-card p-4 shadow-xl sm:p-6"
    >
      {/* Unity 6 3D WebGL Edition Banner */}
      <div className="mb-4 flex w-full items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-3 shadow-xs">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/20 text-lg">
            💎
          </span>
          <UnityEditionBlurb />
        </div>
        <a
          href="/prototypes/block-blast-unity/index.html"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary/90 transition-colors shrink-0"
        >
          <UnityEditionLabel />
        </a>
      </div>

      {/* Top Header: Score, High Score, Combo Banner */}
      <div className="flex w-full items-center justify-between border-b border-border pb-3">
        <div className="flex flex-col">
          <span className="text-xs font-bold text-muted-foreground">
            {pickText(locale, { ko: "점수", en: "SCORE", ja: "スコア", zh: "得分", fr: "SCORE", es: "PUNTOS" })}
          </span>
          <span className="text-2xl font-black font-mono text-foreground">{game.score}</span>
        </div>

        {/* Combo Indicator */}
        {game.comboCount > 1 && (
          <div className="flex animate-pulse items-center gap-1 rounded-full bg-primary/20 px-3 py-1 border border-primary/30">
            <span className="text-xs">🔥</span>
            <span className="text-xs font-black text-primary">
              COMBO x{game.comboCount}
            </span>
          </div>
        )}

        <div className="flex items-center gap-3">
          <div className="flex flex-col items-end">
            <span className="text-xs font-bold text-muted-foreground">
              {pickText(locale, { ko: "최고 기록", en: "BEST", ja: "ベスト", zh: "最高", fr: "RECORD", es: "RÉCORD" })}
            </span>
            <span className="text-xl font-black font-mono text-warning">{game.highScore}</span>
          </div>
          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            title={soundEnabled ? (pickText(locale, { ko: "사운드 끄기", en: "Mute Sound", ja: "サウンドをオフ", zh: "关闭声音", fr: "Couper le son", es: "Silenciar" })) : (pickText(locale, { ko: "사운드 켜기", en: "Unmute Sound", ja: "サウンドをオン", zh: "开启声音", fr: "Activer le son", es: "Activar sonido" }))}
            className="flex items-center justify-center p-2 rounded-xl border border-border bg-muted/40 hover:bg-muted text-foreground transition-colors"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4 text-primary" /> : <VolumeX className="h-4 w-4 text-muted-foreground" />}
          </button>
        </div>
      </div>

      {/* 8x8 Block Grid Board */}
      <div className="relative my-4 grid grid-cols-8 gap-1.5 rounded-2xl border border-border bg-muted/30 p-2.5 sm:p-3 shadow-inner">
        {game.grid.map((row, r) =>
          row.map((cellColor, c) => {
            const isPreview = isPreviewCell(r, c);
            const hexColor = cellColor ? BLOCK_COLOR_HEXES[cellColor] : null;

            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onMouseEnter={() => setHoverCoord({ r, c })}
                onClick={() => handleCellClick(r, c)}
                style={
                  hexColor
                    ? ({ "--cell-color": hexColor } as React.CSSProperties)
                    : isPreview && selectedShape
                    ? ({ "--cell-color": BLOCK_COLOR_HEXES[selectedShape.color] } as React.CSSProperties)
                    : undefined
                }
                className={`relative flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg border transition-all duration-100 ${
                  cellColor
                    ? "border-black/20 shadow-xs bg-(--cell-color)"
                    : isPreview
                    ? canPlaceHover
                      ? "border-primary/50 opacity-70 bg-(--cell-color)"
                      : "border-destructive bg-destructive/30"
                    : "border-border/40 bg-muted/40 hover:bg-muted/70"
                }`}
              />
            );
          })
        )}

        {/* Game Over Modal */}
        {game.status === "game_over" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-2xl bg-card/95 p-6 backdrop-blur-xs text-center animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-center gap-3 mb-2">
              <img
                src={BLOCK_BLAST_UI_SPRITES.comboStar}
                alt="Combo Star"
                width={36}
                height={36}
                className="drop-shadow-sm opacity-90"
              />
              <img
                src={BLOCK_BLAST_UI_SPRITES.trophy}
                alt="Blast Master Trophy"
                width={56}
                height={56}
                className="drop-shadow-lg animate-bounce"
              />
              <img
                src={BLOCK_BLAST_UI_SPRITES.blockTrio}
                alt="3D Trio Block"
                width={36}
                height={36}
                className="drop-shadow-sm opacity-90"
              />
            </div>
            <h2 className="mt-1 text-2xl font-black text-destructive">
              {pickText(locale, { ko: "게임 오버", en: "Game Over", ja: "ゲームオーバー", zh: "游戏结束", fr: "Partie terminée", es: "Fin de la partida" })}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {pickText(locale, { ko: `최종 점수: ${game.score}점`, en: `Final Score: ${game.score} pts`, ja: `最終スコア: ${game.score}点`, zh: `最终得分：${game.score}`, fr: `Score final : ${game.score} pts`, es: `Puntuación final: ${game.score} pts` })}
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {game.hasRevive && (
                <Button type="button" variant="default" size="lg" onClick={handleRevive}>
                  {pickText(locale, { ko: "💣 3x3 부활 폭탄 사용", en: "💣 Use 3x3 Revive Bomb", ja: "💣 3×3復活ボムを使う", zh: "💣 使用 3×3 复活炸弹", fr: "💣 Utiliser la bombe 3×3", es: "💣 Usar bomba de revivir 3×3" })}
                </Button>
              )}
              <Button type="button" variant="secondary" size="lg" onClick={handleRestart}>
                {pickText(locale, { ko: "다시 시작", en: "Restart", ja: "リスタート", zh: "重新开始", fr: "Recommencer", es: "Reiniciar" })}
              </Button>
              <Button type="button" variant="outline" size="lg" onClick={handleShare}>
                {shareCopied
                  ? pickText(locale, { ko: "복사 완료!", en: "Copied!", ja: "コピーしました！", zh: "已复制！", fr: "Copié !", es: "¡Copiado!" })
                  : pickText(locale, { ko: "기록 공유", en: "Share", ja: "シェア", zh: "分享", fr: "Partager", es: "Compartir" })}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Hand Dock: 3 Polyomino Shapes to Place */}
      <div className="flex w-full flex-col items-center gap-2 border-t border-border pt-3">
        <span className="text-xs font-semibold text-muted-foreground">
          {pickText(locale, { ko: "블록을 골라 보드에 배치하세요", en: "Select a block and place on the board", ja: "ブロックを選んで盤面に置こう", zh: "选择方块放到棋盘上", fr: "Choisissez un bloc et placez-le sur la grille", es: "Elige un bloque y colócalo en el tablero" })}
        </span>

        <div className="flex w-full justify-center gap-3">
          {game.hand.map((shape, idx) => {
            const isSelected = selectedHandIdx === idx;
            if (!shape) {
              return (
                <div
                  key={idx}
                  className="flex h-20 w-24 items-center justify-center rounded-2xl border border-dashed border-border/50 bg-muted/10 opacity-30"
                />
              );
            }

            return (
              <TiltHandShapeButton
                key={shape.id}
                shape={shape}
                isSelected={isSelected}
                onSelect={() => handleSelectHand(idx)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
