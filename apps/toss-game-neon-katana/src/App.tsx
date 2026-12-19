import { useState } from "react";
import { resolveUnityEntryPath, TOSS_GAME_NEON_KATANA } from "./game-config.ts";

export default function App() {
  const [loaded, setLoaded] = useState(false);

  return (
    <main style={{ margin: 0, width: "100vw", height: "100dvh", background: "#090d16", overflow: "hidden", position: "relative" }}>
      {!loaded ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            fontFamily: "system-ui, -apple-system, sans-serif",
            color: "#f8fafc",
            background: "#090d16",
            zIndex: 2,
          }}
        >
          <strong style={{ fontSize: 18 }}>{TOSS_GAME_NEON_KATANA.titleKo}</strong>
          <span style={{ fontSize: 13, color: "#94a3b8" }}>타이밍에 맞춰 스와이프해 네온 표적을 베어 보세요</span>
        </div>
      ) : null}
      <iframe
        title={TOSS_GAME_NEON_KATANA.titleKo}
        src={resolveUnityEntryPath("./")}
        onLoad={() => setLoaded(true)}
        style={{ width: "100%", height: "100%", border: 0, display: "block" }}
        allow="autoplay; fullscreen"
      />
    </main>
  );
}
