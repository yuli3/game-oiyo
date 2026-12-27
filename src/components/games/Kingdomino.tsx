import { useCardTiltPro, MobileHapticsPro } from "../../lib/games/engine-suite-unified";
import { pickText } from "../../lib/games/pick-text";

function playKingdominoAudio(type: "pick" | "rotate" | "place" | "win" | "lose") {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    if (type === "pick") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.06);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (type === "rotate") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.exponentialRampToValueAtTime(500, now + 0.07);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    } else if (type === "place") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(130, now + 0.1);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (type === "win") {
      [392.0, 523.25, 659.25, 783.99].forEach((freq, idx) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(freq, now + idx * 0.08);
        g.gain.setValueAtTime(0.12, now + idx * 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.35);
        o.connect(g).connect(ctx.destination);
        o.start(now + idx * 0.08);
        o.stop(now + idx * 0.08 + 0.35);
      });
    } else if (type === "lose") {
      [196.0, 164.81, 130.81].forEach((freq, idx) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "triangle";
        o.frequency.setValueAtTime(freq, now + idx * 0.1);
        g.gain.setValueAtTime(0.1, now + idx * 0.1);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.1 + 0.25);
        o.connect(g).connect(ctx.destination);
        o.start(now + idx * 0.1);
        o.stop(now + idx * 0.1 + 0.25);
      });
    }
    setTimeout(() => ctx.close().catch(() => {}), 500);
  } catch {}
}

function TiltDraftChipButton({
  children,
  onClick,
  disabled,
  className = "",
  ariaLabel,
  title,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  title?: string;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();

  return (
    <button
      type="button"
      style={{ "--card-tilt": transformCss } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => {
        triggerPop(0.12);
        onClick?.();
      }}
      disabled={disabled}
      className={`transition will-change-transform transform-(--card-tilt) ${className}`}
      aria-label={ariaLabel}
      title={title}
    >
      {children}
    </button>
  );
}

import React, { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Maximize2, Minimize2, Share2, Volume2, VolumeX } from "lucide-react";
import { GameContainer } from "../ui/game/GamePrimitives";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { celebrate } from "../../lib/games/celebration";
import { createHaptics } from "../../lib/games/haptics";
import type { Locale } from "../../lib/i18n";
import {
  createShareCardCanvas,
  copyShareCardToClipboard,
  downloadShareCard,
} from "../../lib/games/share-card";
import {
  startGame, place, claim, aiPlace, aiClaim, finalResult, kingdominoAiReview,
  type GameState, type AiLevel, type Kingdom, type KingdominoAiReview,
} from "../../lib/games/ai/kingdomino";
import {
  isLegal, scoreBoard, GRID, type Cell, type Tile, type Placement,
} from "../../lib/games/kingdomino";
import { getRecord, recordResult, type GameRecord } from "../../lib/games/records";
import { clearKingdominoSave, loadKingdominoSave, storeKingdominoSave } from "../../lib/games/kingdomino-save";
import { KINGDOMINO_SPRITES } from "../../lib/games/sprites";
import { usePrefersReducedMotion } from "../../lib/games/reduced-motion";

const AI_DELAY = 620;
const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // right, down, left, up

const TERRAIN_COLOR: Record<string, string> = {
  wheat: "#e3b341", forest: "#2f7d4f", water: "#3b95d3",
  grass: "#8cc152", swamp: "#7d6b57", mine: "#3a3530", castle: "#b45309",
};

const i18n: Record<Locale, {
  title: string; you: string; ai: string; draft: string; toPlace: string; toClaim: string;
  claimHint: string; placeHint: string; rotate: string; discard: string; noSpot: string;
  thinking: string; reset: string; score: string; youWin: string; aiWins: string; draw: string;
  record: string; level1: string; level2: string; level3: string; start: string; crowns: string; round: string;
  terrainScore: string; bonus: string; harmony: string; middleKingdom: string; tieRegion: string;
  sound: string; pause: string; resume: string; paused: string; restored: string;
}> = {
  ko: { title: "킹덤 타일", you: "나의 왕국", ai: "AI 왕국", draft: "고를 타일", toPlace: "놓을 타일", toClaim: "타일 확보", claimHint: "가져올 타일을 고르세요 (낮은 번호일수록 다음 턴 순서가 빨라집니다).", placeHint: "왕국에 놓을 칸을 누르세요. 회전으로 방향을 바꿀 수 있어요.", rotate: "회전", discard: "버리기", noSpot: "놓을 자리가 없어 이 타일은 버려집니다.", thinking: "AI가 생각 중…", reset: "새 게임", score: "점수", youWin: "당신의 승리!", aiWins: "AI 승리", draw: "무승부", record: "전적", level1: "견습생", level2: "숙련가", level3: "명인", start: "게임 시작", crowns: "왕관", round: "라운드", terrainScore: "영역 점수", bonus: "보너스", harmony: "하모니 +5", middleKingdom: "중앙 왕국 +10", tieRegion: "동점 후 가장 큰 영역으로 결정", sound: "소리", pause: "일시정지", resume: "계속", paused: "게임 일시정지", restored: "저장된 게임 복원" },
  en: { title: "Kingdom Tiles", you: "Your Kingdom", ai: "AI Kingdom", draft: "Draft", toPlace: "Place tile", toClaim: "Claim a tile", claimHint: "Pick a tile to claim (a lower number moves you earlier next round).", placeHint: "Tap a spot in your kingdom to place it. Rotate to change orientation.", rotate: "Rotate", discard: "Discard", noSpot: "No legal spot — this tile is discarded.", thinking: "AI is thinking…", reset: "New Game", score: "Score", youWin: "You win!", aiWins: "AI wins", draw: "Draw", record: "Record", level1: "Apprentice", level2: "Adept", level3: "Master", start: "Start Game", crowns: "crowns", round: "Round", terrainScore: "Region score", bonus: "Bonus", harmony: "Harmony +5", middleKingdom: "Middle Kingdom +10", tieRegion: "Tie decided by largest region", sound: "Sound", pause: "Pause", resume: "Resume", paused: "Game paused", restored: "Saved game restored" },
  ja: { title: "キングダムタイル", you: "あなたの王国", ai: "AIの王国", draft: "選択タイル", toPlace: "配置するタイル", toClaim: "タイル獲得", claimHint: "獲得するタイルを選びます（番号が小さいほど次の手番が早くなります）。", placeHint: "王国の置くマスをタップ。回転で向きを変えられます。", rotate: "回転", discard: "捨てる", noSpot: "置ける場所がなく、このタイルは捨てられます。", thinking: "AIが思考中…", reset: "新しいゲーム", score: "スコア", youWin: "あなたの勝ち！", aiWins: "AIの勝ち", draw: "引き分け", record: "戦績", level1: "見習い", level2: "熟練者", level3: "名人", start: "ゲーム開始", crowns: "王冠", round: "ラウンド", terrainScore: "領域点", bonus: "ボーナス", harmony: "ハーモニー +5", middleKingdom: "中央王国 +10", tieRegion: "同点のため最大領域で決定", sound: "音", pause: "一時停止", resume: "再開", paused: "ゲームを一時停止", restored: "保存したゲームを復元" },
  zh: { title: "王国拼砖", you: "你的王国", ai: "AI 王国", draft: "可选骨牌", toPlace: "放置骨牌", toClaim: "占取骨牌", claimHint: "选择要占取的骨牌（编号越小，下轮出手越早）。", placeHint: "点击王国中的格子放置。可旋转改变方向。", rotate: "旋转", discard: "弃置", noSpot: "无合法位置，此骨牌被弃置。", thinking: "AI 思考中…", reset: "新对局", score: "分数", youWin: "你赢了！", aiWins: "AI 获胜", draw: "平局", record: "战绩", level1: "学徒", level2: "行家", level3: "大师", start: "开始游戏", crowns: "王冠", round: "回合", terrainScore: "区域分", bonus: "奖励分", harmony: "和谐王国 +5", middleKingdom: "中央王国 +10", tieRegion: "同分后按最大区域决胜", sound: "声音", pause: "暂停", resume: "继续", paused: "游戏已暂停", restored: "已恢复保存的游戏" },
  fr: { title: "Kingdom Tiles", you: "Votre royaume", ai: "Royaume IA", draft: "Tuiles", toPlace: "Placer la tuile", toClaim: "Choisir une tuile", claimHint: "Choisissez une tuile (un numéro plus bas vous fait jouer plus tôt au tour suivant).", placeHint: "Touchez une case de votre royaume pour la placer. Pivotez pour changer l'orientation.", rotate: "Pivoter", discard: "Défausser", noSpot: "Aucune case légale — cette tuile est défaussée.", thinking: "L'IA réfléchit…", reset: "Nouvelle partie", score: "Score", youWin: "Vous gagnez !", aiWins: "L'IA gagne", draw: "Match nul", record: "Bilan", level1: "Apprenti", level2: "Adepte", level3: "Maître", start: "Commencer", crowns: "couronnes", round: "Tour", terrainScore: "Score des régions", bonus: "Bonus", harmony: "Harmonie +5", middleKingdom: "Royaume du Milieu +10", tieRegion: "Égalité départagée par la plus grande région", sound: "Son", pause: "Pause", resume: "Reprendre", paused: "Partie en pause", restored: "Partie restaurée" },
  es: { title: "Kingdom Tiles", you: "Tu reino", ai: "Reino IA", draft: "Fichas", toPlace: "Colocar ficha", toClaim: "Reclamar ficha", claimHint: "Elige una ficha (un número más bajo te hace jugar antes la próxima ronda).", placeHint: "Toca una casilla de tu reino para colocarla. Rota para cambiar la orientación.", rotate: "Rotar", discard: "Descartar", noSpot: "Sin lugar legal: esta ficha se descarta.", thinking: "La IA está pensando…", reset: "Nueva partida", score: "Puntos", youWin: "¡Has ganado!", aiWins: "Gana la IA", draw: "Empate", record: "Historial", level1: "Aprendiz", level2: "Experto", level3: "Maestro", start: "Empezar", crowns: "coronas", round: "Ronda", terrainScore: "Puntos de región", bonus: "Bonificación", harmony: "Armonía +5", middleKingdom: "Reino central +10", tieRegion: "Empate decidido por la región mayor", sound: "Sonido", pause: "Pausa", resume: "Continuar", paused: "Partida en pausa", restored: "Partida restaurada" },
};

const cellNames: Record<Locale, Record<string, string>> = {
  ko: { empty: "빈 칸", castle: "성", wheat: "밀밭", forest: "숲", water: "물", grass: "초원", swamp: "늪", mine: "광산" },
  en: { empty: "empty", castle: "castle", wheat: "wheat", forest: "forest", water: "water", grass: "grass", swamp: "swamp", mine: "mine" },
  ja: { empty: "空きマス", castle: "城", wheat: "麦畑", forest: "森", water: "水辺", grass: "草原", swamp: "沼", mine: "鉱山" },
  zh: { empty: "空格", castle: "城堡", wheat: "麦田", forest: "森林", water: "水域", grass: "草原", swamp: "沼泽", mine: "矿山" },
  fr: { empty: "case vide", castle: "château", wheat: "blé", forest: "forêt", water: "eau", grass: "prairie", swamp: "marais", mine: "mine" },
  es: { empty: "casilla vacía", castle: "castillo", wheat: "trigo", forest: "bosque", water: "agua", grass: "pradera", swamp: "pantano", mine: "mina" },
};

const AI_INFO:Record<Locale,{difficulty:string;level:Record<AiLevel,string>;review:string;claim:string;place:string;discard:string}>={
 ko:{difficulty:'AI 정책',level:{1:'결정적 변주 · 35%',2:'현재 점수·왕관·순서',3:'점수·왕관·순서·확장 공간'},review:'AI 마지막 선택',claim:'확보한 도미노',place:'배치 점수 변화',discard:'배치 불가로 버림'},
 en:{difficulty:'AI policy',level:{1:'deterministic variation · 35%',2:'score/crowns/order',3:'score/crowns/order/future space'},review:'Last AI choice',claim:'claimed domino',place:'placement score gain',discard:'discarded: no legal spot'},
 ja:{difficulty:'AI方針',level:{1:'決定的な変化 · 35%',2:'点・王冠・順番',3:'点・王冠・順番・拡張余地'},review:'AIの最後の選択',claim:'獲得ドミノ',place:'配置得点差',discard:'配置不可で破棄'},
 zh:{difficulty:'AI策略',level:{1:'确定性变体 · 35%',2:'分数·王冠·顺序',3:'分数·王冠·顺序·扩展空间'},review:'AI最后选择',claim:'占取骨牌',place:'放置得分变化',discard:'无合法位置而弃置'},
 fr:{difficulty:'Politique IA',level:{1:'variation déterministe · 35%',2:'score/couronnes/ordre',3:'score/couronnes/ordre/espace futur'},review:'Dernier choix IA',claim:'domino choisi',place:'gain de placement',discard:'défaussé faute de place'},
 es:{difficulty:'Política IA',level:{1:'variación determinista · 35%',2:'puntos/coronas/orden',3:'puntos/coronas/orden/espacio futuro'},review:'Última decisión IA',claim:'dominó elegido',place:'ganancia de colocación',discard:'descartado sin lugar legal'},
};

function Crowns({ n, size = 8 }: { n: number; size?: number }) {
  if (!n) return null;
  return (
    <div className="absolute inset-0 flex items-start justify-end gap-[1px] p-[2px] pointer-events-none">
      {Array.from({ length: n }).map((_, i) => (
        <span key={i} style={{ fontSize: size }} className="leading-none drop-shadow">👑</span>
      ))}
    </div>
  );
}

function CellView({ cell, crowns, highlight, onClick, label, fresh, reducedMotion }: {
  cell: Cell; crowns: number; highlight?: "legal" | "preview" | null; onClick?: () => void; label: string; fresh?: boolean; reducedMotion?: boolean;
}) {
  const bg = cell ? TERRAIN_COLOR[cell] : "#f4f1ea";
  const src = cell ? KINGDOMINO_SPRITES[cell] : undefined;
  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      className={`relative aspect-square min-h-11 w-full overflow-hidden rounded-[3px] border transition-transform motion-reduce:transition-none ${
        highlight === "legal" ? "border-emerald-500 ring-2 ring-emerald-400/60 cursor-pointer hover:scale-[1.05]"
        : highlight === "preview" ? "border-amber-500 ring-2 ring-amber-400/70"
        : "border-black/10"
      }`}
      style={{ background: bg }}
      aria-label={label}
    >
      {src && <img src={src} alt="" draggable={false} className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${fresh && !reducedMotion ? "oiyo-tile-land" : ""}`} />}
      {cell === "castle" && !src && <span className="absolute inset-0 flex items-center justify-center text-white text-[10px]">🏰</span>}
      <Crowns n={crowns} />
    </button>
  );
}

function KingdomGrid({ k, interactive, legalA, onPlace, locale, freshCells, reducedMotion }: {
  k: Kingdom; interactive: boolean; legalA?: Set<string>; onPlace?: (r: number, c: number) => void; locale: Locale; freshCells?: Set<string>; reducedMotion?: boolean;
}) {
  return (
    <div className="overflow-x-auto pb-1">
      <div className="grid min-w-[412px] gap-[2px]" style={{ gridTemplateColumns: `repeat(${GRID}, minmax(44px, 1fr))` }}>
        {k.board.map((row, r) =>
          row.map((cell, c) => {
            const key = `${r},${c}`;
            const hl = interactive && legalA?.has(key) ? "legal" : null;
            return (
              <CellView
                key={key}
                cell={cell}
                crowns={k.crowns[r][c]}
                highlight={hl}
                fresh={freshCells?.has(key)}
                reducedMotion={reducedMotion}
                label={`${cellNames[locale][cell ?? "empty"]}, ${r + 1}-${c + 1}${k.crowns[r][c] ? `, ${k.crowns[r][c]} ${i18n[locale].crowns}` : ""}`}
                onClick={interactive && legalA?.has(key) && onPlace ? () => onPlace(r, c) : undefined}
              />
            );
          })
        )}
      </div>
    </div>
  );
}

function TileChip({ tile, owner, dim, onClick, youLabel, aiLabel, locale }: {
  tile: Tile; owner: "you" | "ai" | null; dim?: boolean; onClick?: () => void; youLabel: string; aiLabel: string; locale: Locale;
}) {
  const sq = (s: { terrain: string; crowns: number }) => (
    <div className="relative h-6 w-6 overflow-hidden rounded-[3px] border border-black/10" style={{ background: TERRAIN_COLOR[s.terrain] }}>
      {KINGDOMINO_SPRITES[s.terrain as keyof typeof KINGDOMINO_SPRITES] && (
        <img src={KINGDOMINO_SPRITES[s.terrain as keyof typeof KINGDOMINO_SPRITES]} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
      )}
      <Crowns n={s.crowns} size={7} />
    </div>
  );
  return (
    <TiltDraftChipButton
      onClick={() => {
        playKingdominoAudio("pick");
        MobileHapticsPro.light();
        onClick?.();
      }}
      disabled={!onClick}
      className={`flex min-h-11 items-center gap-[3px] rounded-md border p-1 ${
        onClick ? "border-emerald-500 ring-1 ring-emerald-400/50 hover:bg-emerald-50 cursor-pointer" : "border-black/10"
      } ${dim ? "opacity-40" : ""}`}
      title={`#${tile.id}`}
      ariaLabel={`#${tile.id}: ${cellNames[locale][tile.a.terrain]} ${tile.a.crowns} ${i18n[locale].crowns}, ${cellNames[locale][tile.b.terrain]} ${tile.b.crowns} ${i18n[locale].crowns}`}
    >
      <span className="text-[9px] font-bold text-gray-400 w-4 text-center">{tile.id}</span>
      {sq(tile.a)}{sq(tile.b)}
      {owner && (
        <span className={`text-[9px] font-bold px-1 rounded ${owner === "you" ? "bg-emerald-600 text-white" : "bg-rose-600 text-white"}`}>
          {owner === "you" ? youLabel : aiLabel}
        </span>
      )}
    </TiltDraftChipButton>
  );
}

const CONTROL = "min-h-11 min-w-11 rounded-xl border px-3 py-2 text-sm font-bold motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";

const Kingdomino: React.FC<{ locale?: Locale }> = ({ locale = "ko" }) => {
  const t = i18n[locale] ?? i18n.en;
  const aiInfo=AI_INFO[locale]??AI_INFO.en;
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale });
  const hapticsRef = useRef(createHaptics());
  const restored = useRef(loadKingdominoSave()).current;
  const [level, setLevel] = useState<AiLevel>(restored?.level ?? 2);
  const [started, setStarted] = useState(Boolean(restored));
  const gs = useRef<GameState | null>(restored?.state ?? null);
  const [, force] = useReducer((x) => x + 1, 0);
  const [orient, setOrient] = useState(0);
  const [record, setRecord] = useState<GameRecord>({ w: 0, l: 0, d: 0 });
  const [paused, setPaused] = useState(Boolean(restored));
  const [wasRestored, setWasRestored] = useState(Boolean(restored));
  const [muted, setMuted] = useState(false);
  const [lastAiReview,setLastAiReview]=useState<KingdominoAiReview|null>(null);
  const [freshLand, setFreshLand] = useState<{ owner: "you" | "ai"; cells: Set<string> } | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const recorded = useRef(false);
  const audioRef = useRef<AudioContext | null>(null);

  const tone = useCallback((frequency: number, duration = 0.05) => {
    if (muted || typeof window === "undefined") return;
    const context = audioRef.current ?? new AudioContext();
    audioRef.current = context;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.05, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + duration);
  }, [muted]);
  useEffect(() => () => { void audioRef.current?.close(); }, []);

  useEffect(() => { setRecord(getRecord("kingdom-tiles")); }, []);

  // Pause on hidden tab: stop the AI's pending timer rather than let it fire
  // into a backgrounded, possibly-stale kingdom. The player must explicitly resume.
  useEffect(() => {
    const onHidden = () => { if (document.hidden) setPaused(true); };
    document.addEventListener("visibilitychange", onHidden);
    return () => document.removeEventListener("visibilitychange", onHidden);
  }, []);

  const [shareCardCopied, setShareCardCopied] = useState(false);

  const handleShareCard = useCallback(async () => {
    const s = gs.current;
    if (!s) return;
    const res = finalResult(s);
    try {
      const canvas = createShareCardCanvas({
        title: t.title,
        subtitle: `vs AI (${aiInfo.level[level]})`,
        score: res.you,
        bestScore: res.ai,
        slug: "kingdom-tiles",
        customStats: [
          { label: t.you, value: `${res.you} pts` },
          { label: t.ai, value: `${res.ai} pts` },
          { label: "RESULT", value: res.winner === "you" ? t.youWin : res.winner === "ai" ? t.aiWins : t.draw },
        ],
      });
      const success = await copyShareCardToClipboard(canvas);
      if (success) {
        setShareCardCopied(true);
        setTimeout(() => setShareCardCopied(false), 2000);
      } else {
        downloadShareCard(canvas, `kingdomino-${res.you}pts.png`);
      }
    } catch {}
  }, [aiInfo.level, level, t.ai, t.aiWins, t.draw, t.title, t.you, t.youWin]);

  const newGame = useCallback(() => {
    gs.current = startGame();
    setOrient(0);
    recorded.current = false;
    setStarted(true);
    setPaused(false);
    setWasRestored(false);
    setLastAiReview(null);
    setFreshLand(null);
    clearKingdominoSave();
    force();
  }, []);

  // Persist active progress after every state-changing render; clear once the match ends.
  useEffect(() => {
    const s = gs.current;
    if (!s || !started) return;
    if (s.phase === "gameover" || s.pending.kind === "gameover") clearKingdominoSave();
    else storeKingdominoSave({ state: s, level, savedAtEpochMs: Date.now() });
  }); // deliberately no deps — mirrors the AI-turn effect below, runs after every render

  // AI turns advance automatically.
  useEffect(() => {
    const s = gs.current;
    if (!s || !started || paused) return;
    const p = s.pending;
    if (p.kind === "gameover") {
      if (!recorded.current) {
        recorded.current = true;
        const res = finalResult(s);
        const r = res.winner === "draw" ? "d" : res.winner === "you" ? "w" : "l";
        setRecord(recordResult("kingdom-tiles", r as "w" | "l" | "d"));
        tone(res.winner === "you" ? 660 : res.winner === "ai" ? 220 : 440, 0.18);
        if (res.winner === "you") {
          hapticsRef.current.fire("win");
          if (containerRef.current) {
            celebrate(containerRef.current, { preset: "stardust" });
          }
        } else if (res.winner === "ai") {
          hapticsRef.current.fire("fail");
        }
      }
      return;
    }
    if (p.owner === "ai") {
      const id = setTimeout(() => {
        setLastAiReview(kingdominoAiReview(s,level));
        if (p.kind === "claim") claim(s, aiClaim(s, level));
        else {
          const pl = aiPlace(s, level);
          place(s, pl);
          if (pl) setFreshLand({ owner: "ai", cells: new Set([`${pl.a.r},${pl.a.c}`, `${pl.b.r},${pl.b.c}`]) });
          else setFreshLand(null);
        }
        setOrient(0);
        tone(300, 0.05);
        force();
      }, AI_DELAY);
      return () => clearTimeout(id);
    }
  }); // runs after every render; guarded by pending state

  const s = gs.current;
  const pending = s?.pending;

  // For a human place turn: which A-cells are legal under the current orientation,
  // and whether the tile can be placed at all.
  let legalA: Set<string> | undefined;
  let mustDiscard = false;
  if (s && pending?.kind === "place" && pending.owner === "you") {
    const tile = pending.tile;
    mustDiscard = !pending.canPlace;
    legalA = new Set();
    const [dr, dc] = DIRS[orient];
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        const pl: Placement = { a: { r, c }, b: { r: r + dr, c: c + dc } };
        if (isLegal(s.you.board, tile, pl)) legalA.add(`${r},${c}`);
      }
    }
  }

  const doPlace = (r: number, c: number) => {
    if (!s || pending?.kind !== "place" || paused) return;
    const [dr, dc] = DIRS[orient];
    const pl: Placement = { a: { r, c }, b: { r: r + dr, c: c + dc } };
    if (!isLegal(s.you.board, pending.tile, pl)) return;
    hapticsRef.current.fire("place");
    place(s, pl);
    setFreshLand({ owner: "you", cells: new Set([`${pl.a.r},${pl.a.c}`, `${pl.b.r},${pl.b.c}`]) });
    setOrient(0);
    tone(300, 0.05);
    force();
  };

  const doClaim = (slotIdx: number) => {
    if (!s || pending?.kind !== "claim" || paused) return;
    hapticsRef.current.fire("place");
    claim(s, slotIdx);
    tone(300, 0.05);
    force();
  };

  const doDiscard = () => {
    if (!s || pending?.kind !== "place" || paused) return;
    hapticsRef.current.fire("place");
    place(s, null);
    setFreshLand(null);
    setOrient(0);
    tone(150, 0.06);
    force();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const root = containerRef.current;
      if (!root || !(e.target instanceof Node) || !root.contains(e.target)) return;
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        togglePortal();
        return;
      }
      if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        setMuted((v) => !v);
        return;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [containerRef, togglePortal]);

  if (!started || !s) {
    return (
      <div ref={containerRef} className={isImmersive ? "fixed inset-0 z-50 flex h-dvh w-screen flex-col overflow-y-auto bg-background p-3 sm:p-5" : "relative"}>
        <GameContainer title={t.title}>
          <div className="mb-3 overflow-hidden rounded-xl border border-border bg-muted">
            <img
              src={KINGDOMINO_SPRITES.keyart}
              alt={t.title}
              className="h-32 w-full object-cover sm:h-44"
            />
          </div>
          <div className="mb-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMuted((value) => !value)}
              aria-pressed={muted}
              aria-label={muted ? portalLabels.unmute : portalLabels.mute}
              title={`${muted ? portalLabels.unmute : portalLabels.mute} (M)`}
              className={`${CONTROL} inline-flex items-center gap-1 border-border bg-card text-muted-foreground`}
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
            <button
              type="button"
              onClick={togglePortal}
              aria-pressed={isImmersive}
              aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
              title={`${isImmersive ? portalLabels.exit : portalLabels.enter} (F)`}
              className={`${CONTROL} inline-flex items-center gap-1 border-border bg-card text-muted-foreground`}
            >
              {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              <span className="hidden sm:inline">{isImmersive ? portalLabels.exit : portalLabels.enter}</span>
            </button>
          </div>
          <div className="flex flex-col items-center gap-4 py-8">
            <p className="text-sm text-muted-foreground max-w-md text-center">{t.claimHint}</p>
            <div className="flex gap-2">
              {([1, 2, 3] as AiLevel[]).map((lv) => (
                <button key={lv} onClick={() => setLevel(lv)}
                  className={`min-h-11 px-3 py-1.5 rounded-md text-sm font-bold border ${level === lv ? "bg-emerald-600 text-white border-emerald-600" : "border-gray-300 text-gray-600"}`}>
                  {lv === 1 ? t.level1 : lv === 2 ? t.level2 : t.level3}
                </button>
              ))}
            </div>
            <p className="text-xs font-medium text-muted-foreground">{aiInfo.difficulty}: {aiInfo.level[level]}</p>
            <button onClick={newGame} className="min-h-11 px-6 py-2.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700">
              {t.start}
            </button>
            <p className="text-xs text-gray-400">{t.record}: {record.w}W {record.l}L {record.d}D</p>
          </div>
        </GameContainer>
      </div>
    );
  }

  const over = pending?.kind === "gameover";
  const res = over ? finalResult(s) : null;
  const owner = pending && pending.kind !== "gameover" ? pending.owner : null;
  const yourTurn = owner === "you";
  const heldTile = pending?.kind === "place" ? pending.tile : null;

  return (
    <div ref={containerRef} className={isImmersive ? "fixed inset-0 z-50 flex h-dvh w-screen flex-col overflow-y-auto bg-background p-3 sm:p-5" : "relative"}>
      <GameContainer title={t.title} subtitle={isImmersive ? undefined : `${t.round} ${s.round}`} onReset={newGame}>
        <div className="flex flex-col gap-4">
          <div className="mb-3 overflow-hidden rounded-xl border border-border bg-muted">
            <img
              src={KINGDOMINO_SPRITES.keyart}
              alt={t.title}
              className="h-32 w-full object-cover sm:h-44"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMuted((value) => !value)}
                aria-pressed={muted}
                aria-label={muted ? portalLabels.unmute : portalLabels.mute}
                title={`${muted ? portalLabels.unmute : portalLabels.mute} (M)`}
                className={`${CONTROL} inline-flex items-center gap-1 border-border bg-card text-muted-foreground`}
              >
                {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
              </button>
              <button
                type="button"
                onClick={togglePortal}
                aria-pressed={isImmersive}
                aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
                title={`${isImmersive ? portalLabels.exit : portalLabels.enter} (F)`}
                className={`${CONTROL} inline-flex items-center gap-1 border-border bg-card text-muted-foreground`}
              >
                {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                <span className="hidden sm:inline">{isImmersive ? portalLabels.exit : portalLabels.enter}</span>
              </button>
            </div>
            {!over && (
              <button type="button" onClick={() => setPaused((value) => { if (value) setWasRestored(false); return !value; })} className="min-h-11 px-3 rounded-md border border-gray-300 text-xs font-bold text-gray-600">
                {paused ? `▶ ${t.resume}` : `Ⅱ ${t.pause}`}
              </button>
            )}
          </div>
        <p className="text-center text-[11px] font-medium text-muted-foreground">{aiInfo.difficulty}: {aiInfo.level[level]}</p>
        {paused && !over && (
          <div className="rounded-xl border border-gray-300 bg-card p-3 text-center text-xs font-bold text-gray-600" role="status">
            {wasRestored ? `${t.restored} · ` : ""}{t.paused}
          </div>
        )}
        {/* Status bar */}
        <div className="text-center min-h-[24px]" aria-live="polite">
          {over ? (
            <div className="flex flex-col items-center gap-1.5">
              {res!.winner === "you" && (
                <img
                  src={KINGDOMINO_SPRITES.trophy}
                  alt="Kingdom Tiles Royal Trophy"
                  width={56}
                  height={56}
                  className="size-14 object-contain animate-bounce drop-shadow-md"
                />
              )}
              <span className="text-lg font-black">
                {res!.winner === "you" ? `🎉 ${t.youWin}` : res!.winner === "ai" ? t.aiWins : t.draw}
              </span>
            </div>
          ) : owner === "ai" ? (
            <span className="text-sm text-muted-foreground">{t.thinking}</span>
          ) : pending?.kind === "claim" ? (
            <span className="text-sm text-emerald-700 font-semibold">{t.claimHint}</span>
          ) : (
            <span className="text-sm text-emerald-700 font-semibold">{mustDiscard ? t.noSpot : t.placeHint}</span>
          )}
        </div>

        {/* Held tile + rotate/discard controls (human place turn) */}
        {yourTurn && pending?.kind === "place" && heldTile && (
          <div className="flex items-center justify-center gap-3">
            <span className="text-xs font-bold text-muted-foreground">{t.toPlace}</span>
            <TileChip tile={heldTile} owner={null} youLabel="" aiLabel="" locale={locale} />
            {mustDiscard ? (
              <button onClick={doDiscard}
                className="min-h-11 px-3 py-1.5 rounded-md bg-rose-600 text-white text-sm font-bold">{t.discard}</button>
            ) : (
              <button onClick={() => setOrient((o) => (o + 1) % 4)}
                className="min-h-11 px-3 py-1.5 rounded-md border border-gray-300 text-sm font-bold">↻ {t.rotate}</button>
            )}
          </div>
        )}

        {/* Draft lines */}
        <div className="flex flex-col items-center gap-2">
          {s.current.length > 0 && pending?.kind !== "gameover" && (
            <div className="flex flex-wrap justify-center gap-2">
              <span className="text-[10px] font-bold text-gray-400 self-center">{t.toPlace}</span>
              {s.current.map((sl, i) => (
                <TileChip key={`cur-${sl.tile.id}`} tile={sl.tile} owner={sl.owner}
                  dim={i < s.curIdx} youLabel={t.you.slice(0, 2)} aiLabel="AI" locale={locale} />
              ))}
            </div>
          )}
          {s.draft.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2">
              <span className="text-[10px] font-bold text-gray-400 self-center">{t.draft}</span>
              {s.draft.map((sl, i) => {
                const claimable = !paused && yourTurn && pending?.kind === "claim" && pending.options.includes(i);
                return (
                  <TileChip key={`draft-${sl.tile.id}`} tile={sl.tile} owner={sl.owner}
                    youLabel={t.you.slice(0, 2)} aiLabel="AI"
                    locale={locale}
                    onClick={claimable ? () => doClaim(i) : undefined} />
                );
              })}
            </div>
          )}
        </div>

        {/* Two kingdoms */}
        <div className="grid grid-cols-1 gap-5">
          <div className="mx-auto flex w-full max-w-[440px] flex-col gap-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-primary">{t.you}</span>
              <span>{t.terrainScore} {scoreBoard(s.you.board, s.you.crowns)}{over ? ` + ${t.bonus} ${res!.youSummary.bonus} = ${res!.you}` : ""}</span>
            </div>
            <KingdomGrid k={s.you} interactive={!paused && yourTurn && pending?.kind === "place" && !mustDiscard}
              legalA={legalA} onPlace={doPlace} locale={locale}
              freshCells={freshLand?.owner === "you" ? freshLand.cells : undefined} reducedMotion={reducedMotion} />
            {over && res!.youSummary.bonus > 0 && (
              <p className="text-[11px] text-primary">
                {res!.youSummary.harmony ? t.harmony : ""}{res!.youSummary.harmony && res!.youSummary.middleKingdom ? " · " : ""}{res!.youSummary.middleKingdom ? t.middleKingdom : ""}
              </p>
            )}
          </div>
          <div className="mx-auto flex w-full max-w-[440px] flex-col gap-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-destructive">{t.ai}</span>
              <span>{t.terrainScore} {scoreBoard(s.ai.board, s.ai.crowns)}{over ? ` + ${t.bonus} ${res!.aiSummary.bonus} = ${res!.ai}` : ""}</span>
            </div>
            <KingdomGrid k={s.ai} interactive={false} locale={locale}
              freshCells={freshLand?.owner === "ai" ? freshLand.cells : undefined} reducedMotion={reducedMotion} />
            {over && res!.aiSummary.bonus > 0 && (
              <p className="text-[11px] text-destructive">
                {res!.aiSummary.harmony ? t.harmony : ""}{res!.aiSummary.harmony && res!.aiSummary.middleKingdom ? " · " : ""}{res!.aiSummary.middleKingdom ? t.middleKingdom : ""}
              </p>
            )}
          </div>
        </div>

        {over && res!.tieBreaker === "largest-region" && (
          <p className="text-center text-xs font-semibold text-muted-foreground">
            {t.tieRegion}
          </p>
        )}
        {over && (
          <div className="flex justify-center gap-2">
            <button
              type="button"
              onClick={handleShareCard}
              className="min-h-11 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-bold text-foreground shadow-sm hover:bg-muted"
            >
              <Share2 className="size-3.5 text-primary" />
              <span>{shareCardCopied ? (pickText(locale, { ko: "✓ 복사됨", en: "✓ Copied", ja: "✓ コピーしました", zh: "✓ 已复制", fr: "✓ Copié", es: "✓ Copiado" })) : (pickText(locale, { ko: "결과 카드 복사", en: "Share Card", ja: "カードをシェア", zh: "分享卡片", fr: "Partager la carte", es: "Compartir tarjeta" }))}</span>
            </button>
            <button
              type="button"
              onClick={newGame}
              className="min-h-11 px-6 py-2 rounded-full bg-primary text-primary-foreground font-black text-xs shadow-md hover:opacity-90"
            >
              {t.reset}
            </button>
          </div>
        )}
        {over&&res!.winner==='ai'&&lastAiReview&&<div className="mx-auto w-full max-w-md rounded-2xl border border-border bg-muted/40 p-3 text-left text-xs text-foreground"><p className="font-black text-foreground">{aiInfo.review}</p><p className="mt-1">{lastAiReview.kind==='claim'?`${aiInfo.claim} #${lastAiReview.tileId} · ${lastAiReview.crowns} ${t.crowns} · ${lastAiReview.projectedValue}`:lastAiReview.discarded?`${aiInfo.discard} · #${lastAiReview.tileId}`:`${aiInfo.place} +${lastAiReview.scoreGain} · #${lastAiReview.tileId}`}</p><p className="mt-1 text-[10px] text-muted-foreground">{aiInfo.difficulty}: {aiInfo.level[level]}</p></div>}

        <p className="text-center text-xs text-muted-foreground">
          {t.record}: {record.w}W {record.l}L {record.d}D
        </p>
      </div>
    </GameContainer>
  </div>
);
};

export default Kingdomino;
