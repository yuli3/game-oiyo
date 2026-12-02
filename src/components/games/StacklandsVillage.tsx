import { useEffect, useRef, useState, useCallback } from "react";
import { useAudioContext } from "../../lib/games/use-audio-context";
import { GameStatTile } from "../ui/game/GameStatTile";
import { playSyntheticTone } from "../../lib/games/audio-mixer";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { celebrate } from "../../lib/games/celebration";
import {
  createShareCardCanvas,
  copyShareCardToClipboard,
  downloadShareCard,
} from "../../lib/games/share-card";
import { useCardTiltPro, MobileHapticsPro } from "../../lib/games/engine-suite-unified";
import { recordResult } from "../../lib/games/records";
import { STACKLANDS_SPRITES } from "../../lib/games/sprites";
import {
  loadArcadePassProgress,
  reportMissionProgress,
  saveArcadePassProgress,
} from "../../lib/games/arcade-pass";
import {
  buyBoosterPack,
  createInitialStacklandsState,
  getFullStack,
  sellCardForCoins,
  stackCardOn,
  stepVillageSeconds,
  VILLAGE_RECIPES,
  type CardType,
  type StacklandsVillageState,
  type VillageCard,
} from "../../lib/games/stacklands-village";
import type { Locale } from "../../lib/i18n";
import { Maximize2, Minimize2, Share2, Check } from "lucide-react";

import UnityEditionLabel from "../ui/game/UnityEditionLabel";
import { useSnapshotRestore, useSnapshotSaver } from "../../lib/games/game-snapshot";

function isVillageSnapshot(d: unknown): d is StacklandsVillageState {
  const s = d as StacklandsVillageState | null;
  return !!s && typeof s.moon === "number" && Array.isArray(s.cards) && typeof s.coins === "number" && s.status === "playing";
}
function TiltVillageButton({
  children,
  onClick,
  className = "",
  disabled = false,
  title,
  ariaLabel,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();

  return (
    <button
      type="button"
      title={title}
      aria-label={ariaLabel || title}
      onClick={() => {
        triggerPop(0.12);
        onClick?.();
      }}
      disabled={disabled}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={`transition-all duration-150 transform-(--card-tilt) will-change-transform ${className}`}
      style={{ "--card-tilt": transformCss || "none" } as React.CSSProperties}
    >
      {children}
    </button>
  );
}

interface Props {
  locale?: Locale;
}

const CARD_META: Record<
  CardType,
  { emoji: string; nameKo: string; nameEn: string; colorClass: string }
> = {
  villager: { emoji: "🧑‍🌾", nameKo: "주민", nameEn: "Villager", colorClass: "border-primary bg-primary/10" },
  militia: { emoji: "🛡️", nameKo: "민병대", nameEn: "Militia", colorClass: "border-amber-500 bg-amber-500/10" },
  tree: { emoji: "🌲", nameKo: "나무", nameEn: "Tree", colorClass: "border-emerald-600 bg-emerald-600/10" },
  rock: { emoji: "🪨", nameKo: "바위", nameEn: "Rock", colorClass: "border-slate-500 bg-slate-500/10" },
  "berry-bush": { emoji: "🫐", nameKo: "베리 덤불", nameEn: "Berry Bush", colorClass: "border-purple-500 bg-purple-500/10" },
  wood: { emoji: "🪵", nameKo: "목재", nameEn: "Wood", colorClass: "border-amber-700 bg-amber-700/10" },
  stone: { emoji: "🧱", nameKo: "석재", nameEn: "Stone", colorClass: "border-slate-400 bg-slate-400/10" },
  berry: { emoji: "🍓", nameKo: "열매(식량)", nameEn: "Berry (Food)", colorClass: "border-rose-500 bg-rose-500/10" },
  house: { emoji: "🏡", nameKo: "초가집", nameEn: "House", colorClass: "border-orange-500 bg-orange-500/10" },
  goblin: { emoji: "👺", nameKo: "고블린", nameEn: "Goblin", colorClass: "border-red-600 bg-red-600/10" },
};

function getVillageCardSprite(type: CardType): string | null {
  if (type === "villager") return STACKLANDS_SPRITES.villager;
  if (type === "berry") return STACKLANDS_SPRITES.berry;
  if (type === "house") return STACKLANDS_SPRITES.house;
  return null;
}

/** The engine writes its chronicle in Korean; other locales get these English lines. */
const LOG_EN: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^새로운 정착지가 열렸습니다\. 주민을 자원 카드 위에 놓아 채집하세요\.$/, () => "A new settlement is open. Stack villagers on resource cards to gather."],
  [/^⚔️ 고블린을 격퇴했습니다! \(\+(\d+)점\)$/, (m) => `⚔️ Goblin defeated! (+${m[1]} pts)`],
  [/^💀 주민이 전투 중 쓰러졌습니다\.$/, () => "💀 A villager fell in battle."],
  [/^✨ \[(.+)\] 완료!$/, (m) => `✨ ${VILLAGE_RECIPES.find((r) => r.nameKo === m[1])?.nameEn ?? m[1]} done!`],
  [/^🌙 달 #(\d+) 시작: 식량 (\d+)개를 배급하여 주민들이 건강합니다\.$/, (m) => `🌙 Moon #${m[1]}: ${m[2]} food rationed, everyone is healthy.`],
  [/^⚠️ 식량 부족! 식량이 (\d+)개 부족하여 주민들이 굶주림 피해를 입었습니다\.$/, (m) => `⚠️ Food shortage! ${m[1]} short, villagers took hunger damage.`],
  [/^🚨 고블린 습격 발생!.*$/, () => "🚨 Goblin raid! Stack militia or villagers on the goblin card to fight."],
  [/^🏆 축하합니다! (\d+)번의 달을 생존하고.*$/, (m) => `🏆 You survived ${m[1]} moons and built a thriving Card Village!`],
  [/^💀 모든 주민이 사라졌습니다\. 마을이 몰락했습니다\.$/, () => "💀 Every villager is gone. The village has fallen."],
  [/^📦 부스터 팩을 개봉했습니다: \[(.+)\], \[(.+)\] 획득!$/, (m) => `📦 Booster opened: ${CARD_META[m[1] as CardType]?.nameEn ?? m[1]}, ${CARD_META[m[2] as CardType]?.nameEn ?? m[2]}!`],
  [/^💰 \[(.+)\] 카드를 판매하여 (\d+) 코인을 획득했습니다\.$/, (m) => `💰 Sold ${CARD_META[m[1] as CardType]?.nameEn ?? m[1]} for ${m[2]} coins.`],
];
function logLine(log: string, isKo: boolean): string {
  if (isKo) return log;
  for (const [re, fmt] of LOG_EN) {
    const m = log.match(re);
    if (m) return fmt(m);
  }
  return log;
}

export default function StacklandsVillage({ locale = "en" }: Props) {
  const isKo = locale === "ko";
  const [state, setState] = useState<StacklandsVillageState>(() =>
    createInitialStacklandsState(20261031)
  );
  useSnapshotRestore("card-village", 1, isVillageSnapshot, setState);
  // the village survives a refresh while the run is going; a finished run starts fresh next time
  useSnapshotSaver("card-village", 1, state, (s) => (s.status === "playing" ? s : null));
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const celebratedRef = useRef(false);

  const getAudio = useAudioContext();
  const { isImmersive, containerRef, togglePortal } =
    useArcadePortal({ locale });

  const popCount = state.cards.filter((c) => c.type === "villager" || c.type === "militia").length;

  const handleShareCard = useCallback(async () => {
    MobileHapticsPro.mediumImpact();
    try {
      const canvas = await createShareCardCanvas({
        title: isKo ? "카드 빌리지" : "Card Village",
        slug: "card-village",
        score: `Moon ${state.moon}/${state.maxMoons} (Score: ${state.score})`,
        subtitle: isKo ? `인구: ${popCount}명 | 코인: ${state.coins}C` : `Pop: ${popCount} | Coins: ${state.coins}C`,
      });
      const copied = await copyShareCardToClipboard(canvas);
      if (copied) {
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
      } else {
        downloadShareCard(canvas, "stacklands-score.png");
      }
    } catch {
      // fallback
    }
  }, [isKo, state.moon, state.maxMoons, state.score, popCount, state.coins]);

  // Ticking loop (~60fps logical step)
  const lastTimeRef = useRef<number>(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      const dt = Math.min(0.2, (now - lastTimeRef.current) / 1000);
      lastTimeRef.current = now;
      setState((prev) => stepVillageSeconds(prev, dt));
    }, 100);

    return () => window.clearInterval(timer);
  }, []);

  // Win / Loss handling
  useEffect(() => {
    if (state.status === "won") {
      try {
        const dateKey = new Date().toISOString().slice(0, 10);
        const current = loadArcadePassProgress(dateKey);
        const updated = reportMissionProgress(current, "card-village", 1);
        saveArcadePassProgress(updated);
      } catch {
        // ignore
      }
      recordResult("card-village", "w");
      if (!celebratedRef.current) {
        celebratedRef.current = true;
        MobileHapticsPro.heavyImpact();
        celebrate(containerRef.current, { preset: "stardust" });
      }
    } else if (state.status === "lost") {
      MobileHapticsPro.warningPattern();
    }
  }, [state.status, containerRef]);

  const handleCardClick = (card: VillageCard) => {
    const audio = getAudio();
    if (!selectedCardId) {
      // Select source card
      setSelectedCardId(card.id);
      MobileHapticsPro.selectionClick();
      playSyntheticTone(audio, { freq: 440, duration: 0.08, type: "sine", gain: 0.1 });
    } else if (selectedCardId === card.id) {
      // Deselect or unstack
      if (card.stackedOnId) {
        setState((prev) => stackCardOn(prev, card.id, null));
        MobileHapticsPro.lightImpact();
        playSyntheticTone(audio, { freq: 350, duration: 0.1, type: "triangle", gain: 0.12 });
      }
      setSelectedCardId(null);
    } else {
      // Stack source onto this card
      MobileHapticsPro.mediumImpact();
      playSyntheticTone(audio, { freq: 520, duration: 0.12, type: "triangle", gain: 0.14 });
      setState((prev) => stackCardOn(prev, selectedCardId, card.id));
      setSelectedCardId(null);
    }
  };

  const onBuyPack = () => {
    const audio = getAudio();
    MobileHapticsPro.successPattern();
    playSyntheticTone(audio, { freq: 660, duration: 0.15, type: "square", gain: 0.12 });
    setState((prev) => buyBoosterPack(prev));
  };

  const onSellSelected = () => {
    if (!selectedCardId) return;
    const audio = getAudio();
    MobileHapticsPro.mediumImpact();
    playSyntheticTone(audio, { freq: 580, duration: 0.12, type: "sine", gain: 0.14 });
    setState((prev) => sellCardForCoins(prev, selectedCardId));
    setSelectedCardId(null);
  };

  // Group cards into stacks for table rendering
  const rootCards = state.cards.filter((c) => c.stackedOnId === null);

  return (
    <div
      ref={containerRef}
      className={`mx-auto max-w-4xl rounded-3xl border border-border bg-card p-4 text-card-foreground shadow-xl md:p-6 ${
        isImmersive ? "fixed inset-0 z-50 max-w-none overflow-y-auto rounded-none" : ""
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-black tracking-tight md:text-2xl">
            {isKo
              ? "🃏 카드 빌리지 (Card Village)"
              : "🃏 Card Village"}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground md:text-sm">
            {isKo
              ? "주민 카드를 자원 위에 포개어 채집하고, 레시피를 조합해 집과 민병대를 세우며 매달 식량 배급과 고블린 습격을 막으세요."
              : "Stack Villagers onto resources to gather, combine cards for recipes, and survive monthly food rationing and goblin raids."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/prototypes/stacklands-unity/index.html"
            className="rounded-xl border border-primary/50 bg-primary/15 px-3 py-1.5 text-xs font-black text-primary hover:bg-primary/25 transition-colors whitespace-nowrap"
          >
            <UnityEditionLabel />
          </a>
          <TiltVillageButton
            onClick={onBuyPack}
            disabled={state.coins < state.boosterCost}
            className="rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow hover:opacity-90 disabled:opacity-40"
          >
            {isKo
              ? `📦 부스터 팩 구매 (${state.boosterCost}코인)`
              : `📦 Buy Booster Pack (${state.boosterCost}c)`}
          </TiltVillageButton>
          {selectedCardId && (
            <TiltVillageButton
              onClick={onSellSelected}
              className="rounded-xl border border-border bg-secondary px-3 py-1.5 text-xs font-bold text-secondary-foreground hover:opacity-90"
            >
              {isKo ? "💰 선택 카드 판매" : "💰 Sell Selected"}
            </TiltVillageButton>
          )}
          <TiltVillageButton
            onClick={() => {
              celebratedRef.current = false;
              setState(createInitialStacklandsState(Date.now()));
            }}
            className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-bold text-foreground hover:bg-muted"
          >
            {isKo ? "새 마을" : "New Village"}
          </TiltVillageButton>
          <TiltVillageButton
            onClick={handleShareCard}
            title={isKo ? "생존 기록 공유" : "Share Score"}
            className="rounded-xl border border-border bg-background p-1.5 text-foreground hover:bg-muted"
          >
            {isCopied ? <Check className="w-4 h-4 text-primary" /> : <Share2 className="w-4 h-4" />}
          </TiltVillageButton>
          <TiltVillageButton
            onClick={togglePortal}
            title={isImmersive ? (isKo ? "창모드로 복귀" : "Exit full screen") : (isKo ? "전체화면 몰입" : "Full screen")}
            className="rounded-xl border border-border bg-background p-1.5 text-foreground hover:bg-muted"
          >
            {isImmersive ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </TiltVillageButton>
        </div>
      </div>

      {/* Telemetry Stat Bar using Reusable GameStatTile */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <GameStatTile
          label={isKo ? "달 주기 (생존 목표)" : "Moon Cycle"}
          value={`🌕 Moon ${state.moon}/${state.maxMoons}`}
          icon="🌙"
          highlight={true}
        />
        <GameStatTile
          label={isKo ? "식량 배급 타이머" : "Moon Progress"}
          value={`${Math.round(state.moonProgress)}%`}
          icon="⏳"
        />
        <GameStatTile
          label={isKo ? "보유 코인" : "Coins"}
          value={`🪙 ${state.coins} C`}
          icon="💰"
        />
        <GameStatTile
          label={isKo ? "마을 인구 (주민/군)" : "Population"}
          value={`👥 ${state.cards.filter((c) => c.type === "villager" || c.type === "militia").length}${isKo ? "명" : ""}`}
          icon="🌾"
        />
        <GameStatTile
          label={isKo ? "점수" : "Score"}
          value={`🏆 ${state.score}`}
          icon="✨"
        />
      </div>

      {/* Main Card Playmat */}
      <div className="mt-4 rounded-2xl border border-border bg-background/50 p-4 min-h-95">
        <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground font-semibold">
          <span>{isKo ? "작업대 (카드를 클릭하여 선택 후 다른 카드에 포개세요)" : "Playmat (Click a card to select, then click another to stack)"}</span>
          <span>{isKo ? `활성 카드: ${state.cards.length}장` : `Total Cards: ${state.cards.length}`}</span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {rootCards.map((root) => {
            const stack = getFullStack(state.cards, root.id);
            const isSelected = stack.some((c) => c.id === selectedCardId);

            return (
              <div
                key={root.id}
                className={`relative flex flex-col items-center rounded-2xl border-2 p-2 transition-all cursor-pointer select-none ${
                  isSelected ? "ring-2 ring-primary border-primary bg-primary/5" : "border-border bg-card"
                }`}
              >
                {/* Visual Stack rendering */}
                <div className="w-full space-y-1">
                  {stack.map((card, idx) => {
                    const meta = CARD_META[card.type];
                    const isCardSelected = card.id === selectedCardId;
                    const sprite = getVillageCardSprite(card.type);

                    return (
                      <div
                        key={card.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCardClick(card);
                        }}
                        className={`w-full rounded-xl border p-2 text-center transition-all ${
                          meta.colorClass
                        } ${isCardSelected ? "ring-2 ring-primary scale-105" : ""} ${
                          idx > 0 ? "-mt-3" : ""
                        }`}
                      >
                        <div className="size-8 mx-auto flex items-center justify-center">
                          {sprite ? (
                            <img
                              src={sprite}
                              alt={isKo ? meta.nameKo : meta.nameEn}
                              className="size-full object-contain filter drop-shadow-xs select-none pointer-events-none"
                              draggable={false}
                            />
                          ) : (
                            <span className="text-2xl leading-none" aria-hidden="true">
                              {meta.emoji}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-xs font-black truncate text-foreground">
                          {isKo ? meta.nameKo : meta.nameEn}
                        </div>
                        {card.maxHp > 1 && (
                          <div className="mt-0.5 text-xs text-muted-foreground font-semibold">
                            HP {Math.max(0, Math.ceil(card.hp))}/{card.maxHp}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Progress bar if working */}
                {root.isWorking && (
                  <div className="w-full mt-2 bg-secondary rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-primary h-full transition-all w-(--progress)"
                      style={{
                        "--progress": `${Math.min(100, (root.progressSeconds / (root.requiredSeconds || 1)) * 100)}%`,
                      } as React.CSSProperties}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Recipe Reference and Event Log */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-border bg-background p-3 lg:col-span-7">
          <div className="text-xs font-black uppercase tracking-wider text-muted-foreground mb-2">
            {isKo ? "📜 주요 카드 레시피 안내" : "📜 Village Recipe Guide"}
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs">
            {VILLAGE_RECIPES.map((recipe) => (
              <div key={recipe.id} className="rounded-xl border border-border bg-card p-2">
                <div className="font-bold text-foreground">
                  {isKo ? recipe.nameKo : recipe.nameEn}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {recipe.requires.map((r) => (isKo ? CARD_META[r].nameKo : CARD_META[r].nameEn)).join(" + ")} ➔{" "}
                  {recipe.produces.map((p) => (isKo ? CARD_META[p].nameKo : CARD_META[p].nameEn)).join(", ")}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-background p-3 lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="text-xs font-black uppercase tracking-wider text-muted-foreground mb-2">
              {isKo ? "📜 정착지 기록" : "📜 Village Chronicle"}
            </div>
            <ul className="space-y-1 text-xs text-foreground">
              {state.logs.map((log, idx) => (
                <li key={`${idx}-${log}`} className="truncate">
                  • {logLine(log, isKo)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Win / Loss Modal Banner */}
      {state.status !== "playing" && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary bg-primary/10 p-4">
          <div className="flex items-center gap-3">
            {state.status === "won" && (
              <img
                src={STACKLANDS_SPRITES.trophy}
                alt="Victory Trophy"
                className="size-12 animate-bounce drop-shadow-md select-none pointer-events-none"
              />
            )}
            <div>
              <div className="text-sm font-black text-foreground">
                {state.status === "won"
                  ? isKo
                    ? "🏆 번영의 달 생존 완료! 전설적인 카드 빌리지를 일구었습니다!"
                    : "🏆 Moon Cycles Survived! Your Village Prospered!"
                  : isKo
                    ? "💀 모든 주민이 사망하여 정착지가 버려졌습니다."
                    : "💀 The Village Fell to Starvation or Raids."}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                Score: {state.score} · Moon {state.moon}/{state.maxMoons} · Coins: {state.coins}
              </div>
            </div>
          </div>
          <TiltVillageButton
            onClick={handleShareCard}
            className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow"
          >
            {isCopied ? <Check className="w-4 h-4 text-primary-foreground" /> : <Share2 className="w-4 h-4" />}
            <span>
              {isCopied
                ? isKo
                  ? "복사됨!"
                  : "Copied!"
                : isKo
                  ? "생존 기록 공유"
                  : "Share Result"}
            </span>
          </TiltVillageButton>
        </div>
      )}
    </div>
  );
}
