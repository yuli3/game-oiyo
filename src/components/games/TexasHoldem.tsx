import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, Maximize2, Minimize2, Sparkles, Volume2, VolumeX } from "lucide-react";
import { PlayingCard, GameContainer } from "../ui/game/GamePrimitives";
import { getRecord, recordResult } from "../../lib/games/records";
import { celebrate } from "../../lib/games/celebration";
import { TEXAS_HOLDEM_UI_SPRITES } from "../../lib/games/sprites";
import { copyShareCardToClipboard, createShareCardCanvas, downloadShareCard } from "../../lib/games/share-card";
import {
  compareHands,
  evaluateBest,
  type Card,
  type HandCategory,
} from "../../lib/games/poker";
import {
  actHoldem,
  createHoldem,
  parseHoldem,
  serializeHoldem,
  type HoldemAction,
  type HoldemStage,
} from "../../lib/games/texas-holdem";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { pickText } from "../../lib/games/pick-text";

type UILocale = "ko" | "en" | "ja" | "zh" | "fr" | "es";
type Stage = "idle" | "preflop" | "flop" | "turn" | "river" | "showdown";
const GAME_ID = "texas-holdem";
const SAVE_KEY = "oiyo:texas-holdem:v1";

// Community cards revealed at each stage.
const REVEAL: Record<Stage, number> = {
  idle: 0,
  preflop: 0,
  flop: 3,
  turn: 4,
  river: 5,
  showdown: 5,
};

const RANK_LABEL: Record<number, string> = {
  11: "J",
  12: "Q",
  13: "K",
  14: "A",
};
const rankLabel = (r: number) => RANK_LABEL[r] ?? String(r);

const HAND_MULTIPLIERS: Record<HandCategory, { mult: string; style: string }> = {
  "straight-flush": { mult: "x500", style: "border-primary/40 bg-primary/20 text-primary" },
  "four-of-a-kind": { mult: "x250", style: "border-chart-1/40 bg-chart-1/20 text-chart-1" },
  "full-house": { mult: "x100", style: "border-chart-2/40 bg-chart-2/20 text-chart-2" },
  flush: { mult: "x50", style: "border-chart-3/40 bg-chart-3/20 text-chart-3" },
  straight: { mult: "x30", style: "border-chart-4/40 bg-chart-4/20 text-chart-4" },
  "three-of-a-kind": { mult: "x15", style: "border-chart-5/40 bg-chart-5/20 text-chart-5" },
  "two-pair": { mult: "x5", style: "border-primary/30 bg-primary/10 text-primary" },
  "one-pair": { mult: "x2", style: "border-muted-foreground/30 bg-muted/40 text-muted-foreground" },
  "high-card": { mult: "x1", style: "border-border bg-muted/20 text-muted-foreground" },
};

const CATEGORY_LABEL: Record<UILocale, Record<HandCategory, string>> = {
  ko: {
    "straight-flush": "스트레이트 플러시",
    "four-of-a-kind": "포카드",
    "full-house": "풀하우스",
    flush: "플러시",
    straight: "스트레이트",
    "three-of-a-kind": "트리플",
    "two-pair": "투페어",
    "one-pair": "원페어",
    "high-card": "하이카드",
  },
  en: {
    "straight-flush": "Straight flush",
    "four-of-a-kind": "Four of a kind",
    "full-house": "Full house",
    flush: "Flush",
    straight: "Straight",
    "three-of-a-kind": "Three of a kind",
    "two-pair": "Two pair",
    "one-pair": "One pair",
    "high-card": "High card",
  },
  ja: {
    "straight-flush": "ストレートフラッシュ",
    "four-of-a-kind": "フォーカード",
    "full-house": "フルハウス",
    flush: "フラッシュ",
    straight: "ストレート",
    "three-of-a-kind": "スリーカード",
    "two-pair": "ツーペア",
    "one-pair": "ワンペア",
    "high-card": "ハイカード",
  },
  zh: {
    "straight-flush": "同花顺",
    "four-of-a-kind": "四条",
    "full-house": "葫芦",
    flush: "同花",
    straight: "顺子",
    "three-of-a-kind": "三条",
    "two-pair": "两对",
    "one-pair": "一对",
    "high-card": "高牌",
  },
  fr: {
    "straight-flush": "Quinte flush",
    "four-of-a-kind": "Carré",
    "full-house": "Full",
    flush: "Couleur",
    straight: "Quinte",
    "three-of-a-kind": "Brelan",
    "two-pair": "Deux paires",
    "one-pair": "Paire",
    "high-card": "Carte haute",
  },
  es: {
    "straight-flush": "Escalera de color",
    "four-of-a-kind": "Póker",
    "full-house": "Full",
    flush: "Color",
    straight: "Escalera",
    "three-of-a-kind": "Trío",
    "two-pair": "Doble pareja",
    "one-pair": "Pareja",
    "high-card": "Carta alta",
  },
};

// Category order for the reference list (strong → weak).
const CATEGORY_SEQ: HandCategory[] = [
  "straight-flush",
  "four-of-a-kind",
  "full-house",
  "flush",
  "straight",
  "three-of-a-kind",
  "two-pair",
  "one-pair",
  "high-card",
];

const COPY: Record<
  UILocale,
  {
    title: string;
    subtitle: string;
    deal: string;
    next: string[];
    fold: string;
    showdown: string;
    again: string;
    you: string;
    opponent: string;
    community: string;
    current: string;
    folded: string;
    win: string;
    lose: string;
    tie: string;
    foldLose: string;
    ranks: string;
    stats: (w: number, l: number, d: number) => string;
    dealLabel: string;
    againLabel: string;
    foldLabel: string;
    advanceLabel: (action: string) => string;
    ranksLabel: (expanded: boolean) => string;
    note: string;
    sound: string;
    restored: string;
    briefing: string;
  }
> = {
  ko: {
    title: "텍사스 홀덤",
    subtitle: "무료 교육용 · 베팅 없이 족보와 승패를 배우는 헤드업 포커",
    deal: "딜",
    next: ["플랍 보기", "턴 보기", "리버 보기"],
    fold: "폴드",
    showdown: "쇼다운",
    again: "다음 판",
    you: "나",
    opponent: "상대",
    community: "커뮤니티 카드",
    current: "현재 최선",
    folded: "폴드함",
    win: "🎉 승리!",
    lose: "패배",
    tie: "무승부 (분할)",
    foldLose: "폴드 — 상대 승",
    ranks: "포커 족보 (강→약)",
    stats: (w, l, d) => `${w}승 ${l}패 ${d}무`,
    dealLabel: "새 핸드 딜하기",
    againLabel: "다음 핸드 딜하기",
    foldLabel: "폴드, 비용 0",
    advanceLabel: (action) => `${action}, 비용 0`,
    ranksLabel: (expanded) => `포커 족보 ${expanded ? "접기" : "펼치기"}`,
    note: "실제 화폐·베팅 없는 학습용 게임이에요. 두 장의 핸드와 커뮤니티 5장으로 가장 강한 5장을 만들어요. 다음 카드를 보는 비용은 없으며, 폴드는 자기 판단을 확인하는 연습 버튼이에요.",
    sound: "사운드",
    restored: "진행 중이던 핸드를 복원했어요.",
    briefing:
      "두 장의 비공개 카드와 다섯 장의 커뮤니티 카드에서 가장 강한 5장 조합을 찾아보세요.",
  },
  en: {
    title: "Texas Hold'em",
    subtitle:
      "Free educational heads-up poker — learn hand rankings and showdowns, no betting",
    deal: "Deal",
    next: ["See flop", "See turn", "See river"],
    fold: "Fold",
    showdown: "Showdown",
    again: "Next hand",
    you: "You",
    opponent: "Opponent",
    community: "Community cards",
    current: "Best so far",
    folded: "Folded",
    win: "🎉 You win!",
    lose: "You lose",
    tie: "Split pot",
    foldLose: "Folded — opponent wins",
    ranks: "Poker hand rankings (strong → weak)",
    stats: (w, l, d) => `${w}W ${l}L ${d}D`,
    dealLabel: "Deal a new hand",
    againLabel: "Deal the next hand",
    foldLabel: "Fold, cost 0",
    advanceLabel: (action) => `${action}, cost 0`,
    ranksLabel: (expanded) =>
      `${expanded ? "Collapse" : "Expand"} poker hand rankings`,
    note: "A learning game with no real money or betting. Make the best 5-card hand from your 2 cards plus 5 community cards. Revealing the next card costs nothing; Fold is only a self-check.",
    sound: "Sound",
    restored: "Your hand was restored.",
    briefing:
      "Find the strongest five-card combination from two private cards and five community cards.",
  },
  ja: {
    title: "テキサスホールデム",
    subtitle: "無料の学習用ヘッズアップポーカー — 役と勝敗を学ぶ（ベットなし）",
    deal: "ディール",
    next: ["フロップを見る", "ターンを見る", "リバーを見る"],
    fold: "フォールド",
    showdown: "ショーダウン",
    again: "次のハンド",
    you: "あなた",
    opponent: "相手",
    community: "コミュニティカード",
    current: "現在の最善",
    folded: "フォールド",
    win: "🎉 勝ち！",
    lose: "負け",
    tie: "引き分け（分割）",
    foldLose: "フォールド — 相手の勝ち",
    ranks: "ポーカーの役（強→弱）",
    stats: (w, l, d) => `${w}勝 ${l}敗 ${d}分`,
    dealLabel: "新しいハンドを配る",
    againLabel: "次のハンドを配る",
    foldLabel: "フォールド、コスト0",
    advanceLabel: (action) => `${action}、コスト0`,
    ranksLabel: (expanded) => `ポーカーの役を${expanded ? "閉じる" : "開く"}`,
    note: "実際のお金やベットのない学習用ゲームです。手札2枚とコミュニティ5枚で最強の5枚を作ります。次のカードを見る費用はなく、フォールドは自己判断を確認する練習用です。",
    sound: "サウンド",
    restored: "進行中のハンドを復元しました。",
    briefing:
      "2枚の手札と5枚のコミュニティカードから最強の5枚を見つけましょう。",
  },
  zh: {
    title: "德州扑克",
    subtitle: "免费教学单挑扑克 — 学习牌型与比牌，无下注",
    deal: "发牌",
    next: ["看翻牌", "看转牌", "看河牌"],
    fold: "弃牌",
    showdown: "摊牌",
    again: "下一手",
    you: "你",
    opponent: "对手",
    community: "公共牌",
    current: "当前最佳",
    folded: "已弃牌",
    win: "🎉 你赢了！",
    lose: "你输了",
    tie: "平局（分池）",
    foldLose: "弃牌 — 对手获胜",
    ranks: "扑克牌型（强→弱）",
    stats: (w, l, d) => `${w}胜 ${l}负 ${d}平`,
    dealLabel: "发一手新牌",
    againLabel: "发下一手牌",
    foldLabel: "弃牌，费用0",
    advanceLabel: (action) => `${action}，费用0`,
    ranksLabel: (expanded) => `${expanded ? "收起" : "展开"}扑克牌型`,
    note: "这是一款无真实货币和下注的学习游戏。用你的2张牌加5张公共牌组成最强的5张牌。查看下一张牌没有成本；弃牌只是自我判断练习。",
    sound: "声音",
    restored: "已恢复进行中的牌局。",
    briefing: "从两张底牌和五张公共牌中找出最强的五张组合。",
  },
  fr: {
    title: "Texas Hold'em",
    subtitle:
      "Poker éducatif gratuit en tête-à-tête — apprenez les mains et les abattages, sans mise",
    deal: "Distribuer",
    next: ["Voir le flop", "Voir le turn", "Voir la river"],
    fold: "Se coucher",
    showdown: "Abattage",
    again: "Main suivante",
    you: "Vous",
    opponent: "Adversaire",
    community: "Cartes communes",
    current: "Meilleure main",
    folded: "Couché",
    win: "🎉 Gagné !",
    lose: "Perdu",
    tie: "Split (partage)",
    foldLose: "Couché — l'adversaire gagne",
    ranks: "Classement des mains (fort → faible)",
    stats: (w, l, d) => `${w}V ${l}D ${d}N`,
    dealLabel: "Distribuer une nouvelle main",
    againLabel: "Distribuer la main suivante",
    foldLabel: "Se coucher, coût 0",
    advanceLabel: (action) => `${action}, coût 0`,
    ranksLabel: (expanded) =>
      `${expanded ? "Réduire" : "Développer"} le classement des mains`,
    note: "Jeu d'apprentissage sans argent réel ni mise. Composez la meilleure main de 5 cartes avec vos 2 cartes et les 5 cartes communes. Révéler la carte suivante ne coûte rien ; se coucher est seulement un auto-test.",
    sound: "Son",
    restored: "Votre main en cours a été restaurée.",
    briefing:
      "Trouvez la meilleure combinaison de cinq cartes parmi deux cartes privées et cinq cartes communes.",
  },
  es: {
    title: "Texas Hold'em",
    subtitle:
      "Póker educativo gratis cara a cara — aprende las manos y los enfrentamientos, sin apuestas",
    deal: "Repartir",
    next: ["Ver flop", "Ver turn", "Ver river"],
    fold: "Retirarse",
    showdown: "Enfrentamiento",
    again: "Siguiente mano",
    you: "Tú",
    opponent: "Rival",
    community: "Cartas comunitarias",
    current: "Mejor mano",
    folded: "Retirado",
    win: "🎉 ¡Ganaste!",
    lose: "Perdiste",
    tie: "Empate (reparto)",
    foldLose: "Retirado — gana el rival",
    ranks: "Ranking de manos (fuerte → débil)",
    stats: (w, l, d) => `${w}G ${l}P ${d}E`,
    dealLabel: "Repartir una mano nueva",
    againLabel: "Repartir la siguiente mano",
    foldLabel: "Retirarse, coste 0",
    advanceLabel: (action) => `${action}, coste 0`,
    ranksLabel: (expanded) =>
      `${expanded ? "Contraer" : "Expandir"} el ranking de manos`,
    note: "Un juego de aprendizaje sin dinero real ni apuestas. Forma la mejor mano de 5 cartas con tus 2 cartas y las 5 comunitarias. Ver la siguiente carta no cuesta nada; retirarse es solo una autoevaluación.",
    sound: "Sonido",
    restored: "Se restauró tu mano en curso.",
    briefing:
      "Encuentra la mejor combinación de cinco cartas entre dos privadas y cinco comunitarias.",
  },
};

const Hand: React.FC<{
  cards: Card[];
  hidden?: boolean;
  highlight?: Set<string>;
}> = ({ cards, hidden, highlight }) => (
  <div className="flex gap-1.5 sm:gap-2 flex-wrap">
    {cards.map((c, i) => {
      const key = `${c.rank}${c.suit}`;
      const dim = highlight && !highlight.has(key);
      return (
        <div
          key={i}
          className={`oiyo-card-deal ${dim ? "opacity-35 transition-opacity" : "transition-opacity"}`}
          style={{ animationDelay: `${i * 70}ms` }}
        >
          <PlayingCard
            suit={c.suit}
            value={rankLabel(c.rank)}
            isFaceUp={!hidden}
          />
        </div>
      );
    })}
  </div>
);

const TexasHoldem: React.FC<{ locale?: UILocale }> = ({ locale = "ko" }) => {
  const t = COPY[locale] ?? COPY.en;
  const catLabel = CATEGORY_LABEL[locale] ?? CATEGORY_LABEL.en;

  const [deck, setDeck] = useState<Card[]>([]);
  const [stage, setStage] = useState<Stage>("idle");
  const [folded, setFolded] = useState(false);
  const [rec, setRec] = useState(() => getRecord(GAME_ID));
  const [showRanks, setShowRanks] = useState(false);
  const [seed, setSeed] = useState(0);
  const [actions, setActions] = useState<HoldemAction[]>([]);
  const [sound, setSound] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      return localStorage.getItem("texas_holdem_sound_muted") !== "true";
    } catch {
      return true;
    }
  });
  const toggleSound = useCallback(() => {
    setSound((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("texas_holdem_sound_muted", String(!next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale: locale as UILocale as any });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        togglePortal();
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        toggleSound();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [togglePortal, toggleSound]);

  const [restored, setRestored] = useState(false);

  const tone = useCallback(
    (frequency: number, duration = 0.08) => {
      if (!sound) return;
      const AudioContextCtor = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContextCtor) return;
      const context = new AudioContextCtor();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.04, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        context.currentTime + duration,
      );
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + duration);
    },
    [sound],
  );

  useEffect(() => {
    const saved = parseHoldem(localStorage.getItem(SAVE_KEY));
    if (!saved) return;
    setSeed(saved.seed);
    setDeck(saved.deck);
    setStage(saved.stage);
    setFolded(saved.folded);
    setActions(saved.actions);
    setRestored(true);
  }, []);

  useEffect(() => {
    if (stage === "idle" || stage === "showdown" || !deck.length) return;
    localStorage.setItem(
      SAVE_KEY,
      serializeHoldem({
        seed,
        deck,
        stage: stage as HoldemStage,
        folded,
        actions,
      }),
    );
  }, [seed, deck, stage, folded, actions]);

  // Fixed seats in the shuffled deck: [p0, a0, p1, a1, c0..c4].
  const player = useMemo(() => (deck.length ? [deck[0], deck[2]] : []), [deck]);
  const ai = useMemo(() => (deck.length ? [deck[1], deck[3]] : []), [deck]);
  const board = useMemo(() => (deck.length ? deck.slice(4, 9) : []), [deck]);
  const shownBoard = board.slice(0, REVEAL[stage]);

  const deal = useCallback((seedOverride?: number) => {
    const nextSeed = seedOverride ?? crypto.getRandomValues(new Uint32Array(1))[0];
    const next = createHoldem(nextSeed);
    setSeed(next.seed);
    setDeck(next.deck);
    setStage("preflop");
    setFolded(false);
    setActions([]);
    setRestored(false);
    tone(330);
  }, [tone]);

  const advance = useCallback(() => {
    const action: HoldemAction = "advance";
    setActions((value) => [...value, action]);
    setStage((value) => {
      const next = actHoldem(
        { seed, deck, stage: value as HoldemStage, folded, actions },
        action,
      ).stage;
      if (next === "showdown") localStorage.removeItem(SAVE_KEY);
      return next;
    });
    tone(440);
  }, [seed, deck, folded, actions, tone]);

  const fold = useCallback(() => {
    setFolded(true);
    setStage("showdown");
    setActions((value) => [...value, "fold"]);
    localStorage.removeItem(SAVE_KEY);
    setRec(recordResult(GAME_ID, "l"));
    tone(180, 0.14);
  }, [tone]);

  // Current best hand for the player from what's visible (educational hint).
  const currentBest = useMemo(() => {
    const seen = [...player, ...shownBoard];
    return seen.length >= 5 ? evaluateBest(seen) : null;
  }, [player, shownBoard]);

  // Showdown resolution (only when reaching the river without folding).
  const result = useMemo(() => {
    if (stage !== "showdown" || folded) return null;
    const pv = evaluateBest([...player, ...board]);
    const av = evaluateBest([...ai, ...board]);
    const cmp = compareHands(pv, av);
    return {
      pv,
      av,
      outcome:
        cmp > 0 ? "win" : cmp < 0 ? "lose" : ("tie" as "win" | "lose" | "tie"),
    };
  }, [stage, folded, player, ai, board]);

  const [shareStatus, setShareStatus] = useState<"idle" | "copied" | "downloaded">("idle");

  const playChipSound = useCallback(() => {
    if (!sound) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      for (let i = 0; i < 3; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        const startTime = ctx.currentTime + i * 0.04;
        osc.frequency.setValueAtTime(1800 + i * 350, startTime);
        osc.frequency.exponentialRampToValueAtTime(800, startTime + 0.05);
        gain.gain.setValueAtTime(0.04, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.05);
        osc.connect(gain).connect(ctx.destination);
        osc.start(startTime);
        osc.stop(startTime + 0.05);
      }
    } catch {}
  }, [sound]);

  // Record win/lose/tie exactly once when the showdown resolves.
  const [recorded, setRecorded] = useState(false);
  React.useEffect(() => {
    if (result && !recorded && !folded) {
      setRecorded(true);
      setRec(
        recordResult(
          GAME_ID,
          result.outcome === "win"
            ? "w"
            : result.outcome === "lose"
              ? "l"
              : "d",
        ),
      );
      if (result.outcome === "win") {
        playChipSound();
        celebrate(containerRef.current, { preset: "cards" });
      }
    }
    if (stage === "preflop") setRecorded(false);
  }, [result, recorded, folded, stage, playChipSound]);

  const highlight = result
    ? new Set(result.pv.best5.map((c) => `${c.rank}${c.suit}`))
    : undefined;
  const over = stage === "showdown";

  return (
    <div ref={containerRef} className="w-full flex flex-col items-center justify-center">
    <GameContainer
      title={t.title}
      subtitle={t.subtitle}
      onReset={stage !== "idle" ? () => deal() : undefined}
      resetLabel={t.again}
    >
      {stage === "idle" ? (
        <div className="flex flex-col items-center gap-6 py-10">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={t.sound}
              aria-pressed={sound}
              onClick={toggleSound}
              className="min-h-11 px-3 py-2 rounded-lg border border-border hover:bg-muted inline-flex items-center gap-1.5 text-xs font-bold"
            >
              {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            </button>
            <button
              type="button"
              aria-label={isImmersive ? 'Exit Immersion' : 'Immersion'}
              onClick={togglePortal}
              className="min-h-11 px-3 py-2 rounded-lg border border-border hover:bg-muted inline-flex items-center gap-1.5 text-xs font-bold"
            >
              {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </button>
          </div>
          <img
            src="/games/texas-holdem-social.png"
            alt=""
            className="w-full max-w-lg rounded-3xl border border-border object-cover shadow-lg"
          />
          <p className="max-w-lg text-center text-sm font-semibold leading-relaxed">
            {t.briefing}
          </p>
          <button
            onClick={() => deal()}
            aria-label={t.dealLabel}
            className="inline-flex items-center gap-2 px-8 py-3 rounded-2xl bg-primary text-primary-foreground font-black text-lg hover:bg-primary/90 transition-colors"
          >
            <img src={TEXAS_HOLDEM_UI_SPRITES.chip} alt="" className="size-6 object-contain" />
            {t.deal}
          </button>
          <p className="text-xs text-muted-foreground text-center max-w-md leading-relaxed">
            {t.note}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-muted/50 px-3 text-xs font-bold">
            <span aria-live="polite">{restored ? t.restored : ""}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={t.sound}
                aria-pressed={sound}
                onClick={toggleSound}
                className="min-h-11 px-3 inline-flex items-center gap-1.5"
              >
                {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
              </button>
              <button
                type="button"
                aria-label={isImmersive ? 'Exit Immersion' : 'Immersion'}
                onClick={togglePortal}
                className="min-h-11 px-3 inline-flex items-center gap-1.5"
              >
                {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              </button>
            </div>
          </div>
          {/* Opponent */}
          <div className="flex flex-col items-center gap-1.5">
            <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              {t.opponent}
            </span>
            <Hand
              cards={ai}
              hidden={!over}
              highlight={
                over && result
                  ? new Set(result.av.best5.map((c) => `${c.rank}${c.suit}`))
                  : undefined
              }
            />
            {over && result && (
              <span className="text-xs font-bold">
                {catLabel[result.av.category]}
              </span>
            )}
          </div>

          {/* Community */}
          <div className="flex flex-col items-center gap-1.5 border-y border-border py-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-muted-foreground">
              <img src={TEXAS_HOLDEM_UI_SPRITES.pot} alt="" className="size-4 object-contain" />
              {t.community}
            </span>
            <div className="flex gap-1.5 sm:gap-2 min-h-[128px] items-center">
              {shownBoard.length ? (
                <Hand cards={shownBoard} highlight={highlight} />
              ) : (
                <span className="text-xs text-muted-foreground">
                  — {t.next[0]} —
                </span>
              )}
            </div>
          </div>

          {/* Player */}
          <div className="flex flex-col items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-muted-foreground">
              <img src={TEXAS_HOLDEM_UI_SPRITES.pocket} alt="" className="size-4 object-contain" />
              {t.you}
            </span>
            <Hand cards={player} highlight={highlight} />
            {currentBest && !over && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  {t.current}:{" "}
                  <b className="text-foreground">
                    {catLabel[currentBest.category]}
                  </b>
                </span>
                <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-black shadow-xs ${HAND_MULTIPLIERS[currentBest.category].style}`}>
                  <Sparkles className="size-3" />
                  {HAND_MULTIPLIERS[currentBest.category].mult}
                </span>
              </div>
            )}
          </div>

          {/* Result / controls */}
          {over ? (
            <div className="flex flex-col items-center gap-3">
              <img src={TEXAS_HOLDEM_UI_SPRITES.trophy} alt="" className="size-10 object-contain drop-shadow-sm" />
              <p className="text-lg font-black">
                {folded
                  ? t.foldLose
                  : result?.outcome === "win"
                    ? t.win
                    : result?.outcome === "lose"
                      ? t.lose
                      : t.tie}
              </p>
              {!folded && result && (
                <div className="flex flex-col items-center gap-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      {t.you}:{" "}
                      <b className="text-foreground">
                        {catLabel[result.pv.category]}
                      </b>
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-black shadow-xs ${HAND_MULTIPLIERS[result.pv.category].style}`}>
                      <Sparkles className="size-3" />
                      {HAND_MULTIPLIERS[result.pv.category].mult}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t.opponent}:{" "}
                    <b className="text-foreground">
                      {catLabel[result.av.category]}
                    </b>
                  </p>
                </div>
              )}
              <div className="flex flex-wrap justify-center gap-2">
              <button
                onClick={() => deal()}
                aria-label={t.againLabel}
                className="min-h-11 px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-black hover:bg-primary/90 transition-colors"
              >
                {t.again}
              </button>
              <button
                type="button"
                onClick={() => deal(seed)}
                className="min-h-11 px-5 py-2.5 rounded-xl border border-border font-bold text-sm hover:bg-muted"
              >
                {locale === "ko" ? "같은 딜" : locale === "ja" ? "同じディール" : locale === "zh" ? "同一手牌" : locale === "fr" ? "Même donne" : locale === "es" ? "Misma mano" : "Same deal"}
              </button>
              {result && (
                <button
                  type="button"
                  onClick={async () => {
                    const canvas = createShareCardCanvas({
                      title: "OIYO Texas Hold'em",
                      slug: "texas-holdem",
                      score: catLabel[result.pv.category],
                      customStats: [
                        { label: "Multiplier", value: HAND_MULTIPLIERS[result.pv.category].mult },
                        { label: "Record", value: `${rec.w}W ${rec.l}L` },
                      ],
                    });
                    const ok = await copyShareCardToClipboard(canvas);
                    if (ok) {
                      setShareStatus("copied");
                      setTimeout(() => setShareStatus("idle"), 2000);
                    } else {
                      downloadShareCard(canvas, "texas-holdem.png");
                      setShareStatus("downloaded");
                      setTimeout(() => setShareStatus("idle"), 2000);
                    }
                  }}
                  className="min-h-11 px-4 py-2.5 rounded-xl border border-border font-bold text-sm hover:bg-muted inline-flex items-center gap-1.5"
                >
                  {shareStatus === "copied" ? (
                    <>
                      <Check className="size-4 text-primary" />
                      <span>{pickText(locale, { ko: "복사됨!", en: "Copied!", ja: "コピーしました！", zh: "已复制！", fr: "Copié !", es: "¡Copiado!" })}</span>
                    </>
                  ) : (
                    <>
                      <Camera className="size-4" />
                      <span>{pickText(locale, { ko: "성과 카드", en: "Share", ja: "シェア", zh: "分享", fr: "Partager", es: "Compartir" })}</span>
                    </>
                  )}
                </button>
              )}
              </div>
            </div>
          ) : (
            <div className="flex justify-center gap-3">
              <button
                onClick={fold}
                aria-label={t.foldLabel}
                className="min-h-11 px-5 py-2.5 rounded-xl border border-border font-bold text-sm hover:bg-muted transition-colors"
              >
                {t.fold}
              </button>
              <button
                onClick={advance}
                aria-label={t.advanceLabel(
                  stage === "river"
                    ? t.showdown
                    : t.next[
                        stage === "preflop" ? 0 : stage === "flop" ? 1 : 2
                      ],
                )}
                className="min-h-11 px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-black hover:bg-primary/90 transition-colors"
              >
                {stage === "river"
                  ? t.showdown
                  : t.next[stage === "preflop" ? 0 : stage === "flop" ? 1 : 2]}
              </button>
            </div>
          )}

          {/* Stats */}
          <p className="text-center text-xs font-bold text-muted-foreground">
            {t.stats(rec.w, rec.l, rec.d)}
          </p>

          {/* Hand-ranking reference (the teaching artifact) */}
          <div className="border-t border-border pt-3">
            <button
              onClick={() => setShowRanks((v) => !v)}
              aria-label={t.ranksLabel(showRanks)}
              aria-pressed={showRanks}
              className="min-h-11 w-full flex items-center justify-between text-xs font-bold uppercase tracking-widest text-muted-foreground"
            >
              <span>{t.ranks}</span>
              <span>{showRanks ? "▾" : "▸"}</span>
            </button>
            {showRanks && (
              <ol className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs">
                {CATEGORY_SEQ.map((c, i) => (
                  <li
                    key={c}
                    className="flex items-center gap-2 rounded-lg bg-muted/40 px-2.5 py-1.5"
                  >
                    <span className="w-4 text-muted-foreground tabular-nums">
                      {i + 1}
                    </span>
                    <b>{catLabel[c]}</b>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
    </GameContainer>
    </div>
  );
};

export default TexasHoldem;

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
