import { ENDLESS_STAGE_CAP, finaleLabel, isFinalStage, nextCappedStage } from "@/lib/games/stage-progress";
import React, { useState, useEffect, useRef } from "react";
import {
  type HexColor,
  type HexaSortGameState,
  HEX_COLOR_HEXES,
  createInitialHexaSortGame,
  placeAndResolve,
} from "../../lib/games/hexa-sort";
import {
  useCardTiltPro,
  MobileHapticsPro,
  useGameJuicePro,
  RetroChiptuneSynth,
} from "../../lib/games/engine-suite-unified";
import { HEXA_SORT_SPRITES } from "../../lib/games/sprites";
import { celebrate } from "../../lib/games/celebration";
import { loadHighScore, saveHighScore } from "../../lib/games/game-save";
import { Button } from "../ui/button";
import { usePixelUrls } from "../ui/game/PixelImg";
import PixelBackdrop from "../ui/game/PixelBackdrop";
import { HEXA_TABLE, HEX_SOCKET, hexTile } from "../../lib/games/pixel-sprites";
import { pickText } from "../../lib/games/pick-text";

const HEX_ARTS = {
  socket: HEX_SOCKET,
  ...(Object.fromEntries(Object.entries(HEX_COLOR_HEXES).map(([name, hex]) => [name, hexTile(hex)])) as Record<HexColor, ReturnType<typeof hexTile>>),
};
type HexArtKey = keyof typeof HEX_ARTS;

interface HexaSortProps {
  locale?: string;
}

function TiltHandHexaButton({
  slot,
  isSelected,
  onSelect,
  urls,
}: {
  slot: { id: string; stack: HexColor[] };
  isSelected: boolean;
  onSelect: () => void;
  urls: Partial<Record<HexArtKey, string>>;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();

  return (
    <button
      type="button"
      style={
        {
          "--card-tilt": transformCss,
        } as React.CSSProperties
      }
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => {
        triggerPop(0.2);
        MobileHapticsPro.light();
        onSelect();
      }}
      className={`relative flex h-28 w-20 flex-col-reverse items-center justify-start rounded-2xl border p-2 transition-all duration-150 will-change-transform transform-(--card-tilt) ${
        isSelected
          ? "border-primary bg-primary/10 ring-2 ring-primary scale-105 shadow-md"
          : "border-border bg-muted/40 hover:bg-muted/70"
      }`}
    >
      {/* Mini Isometric Stack in Hand */}
      <div className="relative mb-1 flex flex-col-reverse items-center">
        {slot.stack.map((color, tileIdx) =>
          urls[color] ? (
            <img
              key={tileIdx}
              src={urls[color]}
              alt=""
              width={46}
              height={62}
              draggable={false}
              className={`pixelated ${tileIdx > 0 ? "-mb-13" : ""}`}
            />
          ) : (
            <span key={tileIdx} className="block h-6 w-12" />
          ),
        )}
      </div>
      <span className="text-xs font-bold text-muted-foreground">
        {slot.stack.length}
      </span>
    </button>
  );
}

export default function HexaSort({ locale = "ko" }: HexaSortProps) {
  const [game, setGame] = useState<HexaSortGameState>(() => createInitialHexaSortGame(1));
  const [selectedHandIdx, setSelectedHandIdx] = useState<number | null>(null);
  const [highScore, setHighScore] = useState(() => loadHighScore("hexa-sort", 0));
  const urls = usePixelUrls(HEX_ARTS, 2);

  useEffect(() => {
    if (game.score > 0) {
      const { isNewBest, bestScore } = saveHighScore("hexa-sort", game.score);
      if (isNewBest) setHighScore(bestScore);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("oiyo:game-score", { detail: { slug: "hexa-sort", score: game.score } }));
      }
    }
  }, [game.score, game.status]);

  const { addTrauma, shakeCssVars } = useGameJuicePro();
  const [shareCopied, setShareCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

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
      addTrauma(0.55);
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

  const handleSlotClick = (slotId: string) => {
    if (selectedHandIdx === null) return;

    const resolution = placeAndResolve(game, selectedHandIdx, slotId);
    if (!resolution) {
      RetroChiptuneSynth.playHit(audioCtxRef.current);
      MobileHapticsPro.warning();
      addTrauma(0.12);
      return;
    }

    // Move succeeded
    setGame(resolution.nextState);
    setSelectedHandIdx(null);

    // Check for 10-stack clear cascade
    if (resolution.clears.length > 0) {
      addTrauma(0.45);
      MobileHapticsPro.success();
      RetroChiptuneSynth.playCoin(audioCtxRef.current);

      if (resolution.nextState.status === "level_completed") {
        RetroChiptuneSynth.playPowerup(audioCtxRef.current);
        if (containerRef.current) {
          celebrate(containerRef.current, { preset: "tiles" });
        }
      }
    } else {
      RetroChiptuneSynth.playPowerup(audioCtxRef.current);
      MobileHapticsPro.medium();
      addTrauma(0.08);
    }
  };

  const handleRestart = () => {
    MobileHapticsPro.light();
    setGame(createInitialHexaSortGame(1, Date.now()));
    setSelectedHandIdx(null);
  };

  const handleNextLevel = () => {
    MobileHapticsPro.success();
    setGame(createInitialHexaSortGame(nextCappedStage(game.level), Date.now()));
    setSelectedHandIdx(null);
  };

  const handleShare = () => {
    const text =
      pickText(locale, { ko: `🧩 헥사 소트 3D - 레벨 ${game.level} 정복! 점수: ${game.score}점! 지금 플레이: https://game.oiyo.net/hexa-sort`, en: `🧩 Hexa Sort 3D - Cleared Level ${game.level}! Score: ${game.score} pts! Play now: https://game.oiyo.net/hexa-sort`, ja: `🧩 Hexa Sort 3D - レベル ${game.level} クリア！スコア ${game.score} 点！遊ぶ: https://game.oiyo.net/hexa-sort`, zh: `🧩 Hexa Sort 3D - 通过第 ${game.level} 关！得分 ${game.score}！来玩：https://game.oiyo.net/hexa-sort`, fr: `🧩 Hexa Sort 3D - Niveau ${game.level} réussi ! Score : ${game.score} pts ! Jouez ici : https://game.oiyo.net/hexa-sort`, es: `🧩 Hexa Sort 3D - ¡Nivel ${game.level} superado! Puntos: ${game.score}. Juega aquí: https://game.oiyo.net/hexa-sort` });

    navigator.clipboard?.writeText(text).then(() => {
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    });
  };

  // Hex coordinate to SVG pixel position
  const hexToPixel = (q: number, r: number) => {
    const size = 52;
    const x = size * (Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r) + 160;
    const y = size * ((3 / 2) * r) + 160;
    return { x, y };
  };

  const progressPct = Math.min(100, Math.round((game.completedClears / game.targetClears) * 100));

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
      className="relative mx-auto flex w-full max-w-xl translate-x-(--shake-x) translate-y-(--shake-y) rotate-(--shake-rot) flex-col items-center justify-between rounded-3xl border border-border bg-card p-4 shadow-xl sm:p-6"
    >
      {/* Top Header: Level, Score, Target Progress */}
      <div className="flex w-full items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <img
            src={HEXA_SORT_SPRITES.gemEmerald}
            alt="Hexa Sort"
            className="size-7 object-contain drop-shadow-xs"
          />
          <div className="flex flex-col">
            <span className="text-xs font-bold text-muted-foreground">
              {pickText(locale, { ko: "레벨", en: "LEVEL", ja: "レベル", zh: "关卡", fr: "NIVEAU", es: "NIVEL" })}
            </span>
            <span className="text-xl font-black text-foreground">{game.level}<span className="text-xs text-muted-foreground"> / {ENDLESS_STAGE_CAP}</span></span>
          </div>
        </div>

        {/* Clear Progress Bar */}
        <div className="flex flex-1 flex-col items-center px-4">
          <div className="flex w-full justify-between text-xs font-semibold text-muted-foreground">
            <span>{pickText(locale, { ko: "타일 정리 목표", en: "Target Clears", ja: "目標の消去数", zh: "目标消除数", fr: "Objectif de lignes", es: "Objetivo de eliminaciones" })}</span>
            <span className="text-primary font-bold">
              {game.completedClears} / {game.targetClears}
            </span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300 w-(--pct)"
              style={{ "--pct": `${progressPct}%` } as React.CSSProperties}
            />
          </div>
        </div>

        <div className="flex flex-col items-end">
          <span className="text-xs font-bold text-muted-foreground">
            {pickText(locale, { ko: "점수", en: "SCORE", ja: "スコア", zh: "得分", fr: "SCORE", es: "PUNTOS" })}
          </span>
          <span className="text-xl font-black font-mono text-warning">{game.score}</span>
        </div>
      </div>

      {/* 3D Hexagonal Isometric Board Viewport */}
      <div className="relative my-4 flex h-80 w-full items-center justify-center overflow-hidden rounded-2xl border-4 border-foreground/80 bg-foreground">
        <PixelBackdrop spec={HEXA_TABLE} px={4} />
        <svg viewBox="0 0 320 320" className="relative h-full w-full max-w-xs">
          {Object.values(game.slots).map((slot) => {
            const { x, y } = hexToPixel(slot.q, slot.r);
            const topColor =
              slot.stack.length > 0 ? slot.stack[slot.stack.length - 1] : null;

            return (
              <g
                key={slot.id}
                transform={`translate(${x}, ${y})`}
                onClick={() => handleSlotClick(slot.id)}
                className="cursor-pointer transition-transform duration-100 active:scale-95"
              >
                {/* Carved socket, then the pixel tile stack (5 units per layer) */}
                {urls.socket ? (
                  <image href={urls.socket} x={-31} y={-35} width={62} height={74} className="pixelated" />
                ) : (
                  <polygon points="0,-36 31,-18 31,18 0,36 -31,18 -31,-18" className="fill-muted stroke-border stroke-2" />
                )}
                {slot.stack.map((color, tileIdx) =>
                  urls[color] ? (
                    <image
                      key={tileIdx}
                      href={urls[color]}
                      x={-23}
                      y={-27 - tileIdx * 5}
                      width={46}
                      height={62}
                      className="pixelated"
                    />
                  ) : null,
                )}

                {/* Stack Count Indicator */}
                {slot.stack.length > 0 && (
                  <text
                    x="0"
                    y={-slot.stack.length * 5 + 4}
                    textAnchor="middle"
                    className="pointer-events-none select-none text-xs font-black fill-white drop-shadow-md"
                  >
                    {slot.stack.length}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Level Completed Overlay Modal */}
        {game.status === "level_completed" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-card/90 p-6 backdrop-blur-xs">
            <img
              src={HEXA_SORT_SPRITES.trophy}
              alt="Level Complete"
              className="size-16 object-contain drop-shadow-md select-none pointer-events-none animate-bounce"
            />
            <h2 className="mt-2 text-2xl font-black text-warning">
              {pickText(locale, { ko: "레벨 클리어!", en: "Level Complete!", ja: "レベルクリア！", zh: "过关！", fr: "Niveau terminé !", es: "¡Nivel completado!" })}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {pickText(locale, { ko: `레벨 ${game.level}의 모든 목표를 완벽히 정복했습니다!`, en: `Mastered all clear targets for Level ${game.level}!`, ja: `レベル ${game.level} の目標をすべて達成！`, zh: `第 ${game.level} 关目标全部完成！`, fr: `Tous les objectifs du niveau ${game.level} sont atteints !`, es: `¡Todos los objetivos del nivel ${game.level} cumplidos!` })}
            </p>
            <div className="mt-4 flex gap-2">
              <Button type="button" variant="default" size="lg" onClick={handleNextLevel}>
                {isFinalStage(game.level) ? finaleLabel(locale) : pickText(locale, { ko: "다음 레벨", en: "Next Level", ja: "次のレベル", zh: "下一关", fr: "Niveau suivant", es: "Siguiente nivel" })}
              </Button>
              <Button type="button" variant="outline" size="lg" onClick={handleShare}>
                {shareCopied
                  ? pickText(locale, { ko: "복사 완료!", en: "Copied!", ja: "コピーしました！", zh: "已复制！", fr: "Copié !", es: "¡Copiado!" })
                  : pickText(locale, { ko: "기록 공유", en: "Share", ja: "シェア", zh: "分享", fr: "Partager", es: "Compartir" })}
              </Button>
            </div>
          </div>
        )}

        {/* Game Over Overlay Modal */}
        {game.status === "game_over" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-card/90 p-6 backdrop-blur-xs">
            <span className="text-5xl">💥</span>
            <h2 className="mt-2 text-2xl font-black text-destructive">
              {pickText(locale, { ko: "게임 오버", en: "Game Over", ja: "ゲームオーバー", zh: "游戏结束", fr: "Partie terminée", es: "Fin de la partida" })}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {pickText(locale, { ko: "더 이상 타일을 놓을 자리가 없습니다.", en: "No more moves available on the board.", ja: "もう置ける場所がありません。", zh: "棋盘上已无可走的步。", fr: "Plus aucun coup possible sur le plateau.", es: "No quedan movimientos en el tablero." })}
            </p>
            <Button type="button" variant="default" size="lg" className="mt-4" onClick={handleRestart}>
              {pickText(locale, { ko: "다시 도전", en: "Try Again", ja: "もう一度", zh: "再试一次", fr: "Réessayer", es: "Intentar de nuevo" })}
            </Button>
          </div>
        )}
      </div>

      {/* Hand Dock: 3 Mini-Stacks to Place */}
      <div className="flex w-full flex-col items-center gap-2 border-t border-border pt-3">
        <span className="text-xs font-semibold text-muted-foreground">
          {pickText(locale, { ko: "놓을 타일 묶음을 선택하세요", en: "Select a tile stack to place", ja: "置くタイルの山を選んでください", zh: "选择要放置的方块堆", fr: "Choisissez une pile de tuiles à placer", es: "Elige una pila de fichas para colocar" })}
        </span>

        <div className="flex w-full justify-center gap-3">
          {game.hand.map((handSlot, idx) => {
            const isSelected = selectedHandIdx === idx;
            if (!handSlot) {
              return (
                <div
                  key={idx}
                  className="flex h-20 w-20 items-center justify-center rounded-2xl border border-dashed border-border/50 bg-muted/10 opacity-40"
                />
              );
            }

            return (
              <TiltHandHexaButton
                key={handSlot.id}
                slot={handSlot}
                isSelected={isSelected}
                onSelect={() => handleSelectHand(idx)}
                urls={urls}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
