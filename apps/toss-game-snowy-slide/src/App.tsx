import { useRef, useState } from "react";
import {
  SNOWY_STAGES,
  applySnowySlide,
  computeSnowyStars,
  createSnowySlideState,
  undoSnowySlide,
  type SnowyDir,
  type SnowyTile,
} from "../../../src/lib/games/snowy-slide";
import { TOSS_GAME_SNOWY_SLIDE } from "./game-config";

function tileBg(tile: SnowyTile): string {
  if (tile === "rock") return "#334155";
  if (tile === "water") return "#0b3a5b";
  if (tile === "cracked") return "#ffedd5";
  if (tile === "goal") return "#fef3c7";
  if (tile.startsWith("boost-")) return "#0d9488";
  return "#dff6ff";
}

function tileGlyph(tile: SnowyTile): string {
  if (tile === "rock") return "🪨";
  if (tile === "water") return "🌊";
  if (tile === "cracked") return "⚡";
  if (tile === "goal") return "🐟";
  if (tile === "boost-up") return "▲";
  if (tile === "boost-down") return "▼";
  if (tile === "boost-left") return "◀";
  if (tile === "boost-right") return "▶";
  return "";
}

export default function App() {
  const [state, setState] = useState(() => createSnowySlideState(0));
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  const slide = (dir: SnowyDir) => setState((prev) => applySnowySlide(prev, dir));
  const stage = SNOWY_STAGES[state.stageIndex];
  const stars = state.status === "cleared" ? computeSnowyStars(state.moves, state.par) : 0;

  return (
    <main
      style={{
        minHeight: "100dvh",
        background: "#f8fafc",
        color: "#0f172a",
        fontFamily: "system-ui, -apple-system, sans-serif",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "16px 14px 24px",
        boxSizing: "border-box",
        gap: 12,
      }}
    >
      <header style={{ width: "100%", maxWidth: 380, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <strong style={{ fontSize: 17 }}>{TOSS_GAME_SNOWY_SLIDE.titleKo}</strong>
          <div style={{ fontSize: 12, color: "#475569" }}>
            스테이지 {stage.id}/{SNOWY_STAGES.length} · 이동 {state.moves}/{state.par}
          </div>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            onClick={() => setState((prev) => undoSnowySlide(prev))}
            disabled={state.history.length === 0}
            style={{
              padding: "7px 11px",
              borderRadius: 10,
              border: "1px solid #cbd5e1",
              background: state.status === "splashed" ? "#0284c7" : "#ffffff",
              color: state.status === "splashed" ? "#ffffff" : "#0f172a",
              fontWeight: 700,
              fontSize: 12,
            }}
          >
            되돌리기
          </button>
          <button
            type="button"
            onClick={() => setState((prev) => createSnowySlideState(prev.stageIndex))}
            style={{
              padding: "7px 11px",
              borderRadius: 10,
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              color: "#0f172a",
              fontWeight: 600,
              fontSize: 12,
            }}
          >
            다시
          </button>
        </div>
      </header>

      {state.status === "splashed" && (
        <div style={{ width: "100%", maxWidth: 380, padding: "8px 12px", borderRadius: 10, background: "#fee2e2", color: "#b91c1c", fontSize: 12, fontWeight: 700, textAlign: "center" }}>
          풍덩! 상단 되돌리기로 1수 바로 복구하세요
        </div>
      )}

      {state.status === "cleared" && (
        <div style={{ width: "100%", maxWidth: 380, padding: "10px 12px", borderRadius: 10, background: "#dbeafe", color: "#1d4ed8", fontSize: 13, fontWeight: 700, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>황금 물고기 획득! {"★".repeat(stars)}</span>
          <button
            type="button"
            onClick={() => setState((prev) => createSnowySlideState((prev.stageIndex + 1) % SNOWY_STAGES.length))}
            style={{ padding: "6px 12px", borderRadius: 8, border: 0, background: "#2563eb", color: "#ffffff", fontWeight: 700, fontSize: 12 }}
          >
            다음 스테이지
          </button>
        </div>
      )}

      <section
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) touchRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const s = touchRef.current;
          const end = e.changedTouches[0];
          touchRef.current = null;
          if (!s || !end) return;
          const dx = end.clientX - s.x;
          const dy = end.clientY - s.y;
          if (Math.hypot(dx, dy) < 22) return;
          if (Math.abs(dx) > Math.abs(dy)) slide(dx > 0 ? "right" : "left");
          else slide(dy > 0 ? "down" : "up");
        }}
        style={{
          width: "100%",
          maxWidth: 360,
          aspectRatio: "1 / 1",
          display: "grid",
          gridTemplateColumns: "repeat(7, 1fr)",
          gap: 3,
          padding: 8,
          borderRadius: 16,
          background: "#0f2942",
          touchAction: "none",
          boxSizing: "border-box",
        }}
      >
        {state.grid.flatMap((row, r) =>
          row.map((tile, c) => {
            const isBear = state.bear.row === r && state.bear.col === c;
            return (
              <div
                key={`${r}-${c}`}
                style={{
                  borderRadius: 6,
                  background: tileBg(tile),
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: isBear ? 22 : 16,
                  color: tile.startsWith("boost-") ? "#ffffff" : "#0f172a",
                  fontWeight: 800,
                }}
              >
                {isBear ? (state.status === "splashed" ? "😵" : "🐻‍❄️") : tileGlyph(tile)}
              </div>
            );
          }),
        )}
      </section>

      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, marginTop: 4 }}>
        <button type="button" onClick={() => slide("up")} style={{ width: 58, height: 42, borderRadius: 12, border: "1px solid #cbd5e1", background: "#ffffff", fontSize: 18 }}>
          ▲
        </button>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={() => slide("left")} style={{ width: 58, height: 42, borderRadius: 12, border: "1px solid #cbd5e1", background: "#ffffff", fontSize: 18 }}>
            ◀
          </button>
          <button type="button" onClick={() => slide("down")} style={{ width: 58, height: 42, borderRadius: 12, border: "1px solid #cbd5e1", background: "#ffffff", fontSize: 18 }}>
            ▼
          </button>
          <button type="button" onClick={() => slide("right")} style={{ width: 58, height: 42, borderRadius: 12, border: "1px solid #cbd5e1", background: "#ffffff", fontSize: 18 }}>
            ▶
          </button>
        </div>
      </div>
    </main>
  );
}
