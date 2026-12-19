import { useState } from "react";
import { resolveUnityEntryPath, TOSS_GAME_SNOWMAN } from "./game-config.ts";

export default function App() {
  const [loaded, setLoaded] = useState(false);

  return (
    <main style={{ margin: 0, width: "100vw", height: "100dvh", background: "#f8fafc", overflow: "hidden", position: "relative" }}>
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
            color: "#0f172a",
            background: "#f8fafc",
            zIndex: 2,
          }}
        >
          <strong style={{ fontSize: 18 }}>{TOSS_GAME_SNOWMAN.titleKo}</strong>
          <span style={{ fontSize: 13, color: "#475569" }}>화면을 탭해 눈덩이를 쌓아 보세요</span>
        </div>
      ) : null}
      <iframe
        title={TOSS_GAME_SNOWMAN.titleKo}
        src={resolveUnityEntryPath("./")}
        onLoad={() => setLoaded(true)}
        style={{ width: "100%", height: "100%", border: 0, display: "block" }}
        allow="autoplay; fullscreen"
      />
    </main>
  );
}
