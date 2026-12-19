import { describe, expect, it } from "vitest";
import { resolveUnityEntryPath, TOSS_GAME_NEON_KATANA } from "./game-config";

describe("TOSS_GAME_NEON_KATANA", () => {
  it("obeys Apps-in-Toss rules (no outbound links, portrait)", () => {
    expect(TOSS_GAME_NEON_KATANA.appName).toBe("oiyo-neon-katana");
    expect(TOSS_GAME_NEON_KATANA.sourceId).toBe("game:neon-katana");
    expect(TOSS_GAME_NEON_KATANA.orientation).toBe("portrait");
    expect(TOSS_GAME_NEON_KATANA.allowOutboundLinks).toBe(false);
    expect(resolveUnityEntryPath("./")).toBe("./neon-katana/index.html");
    expect(resolveUnityEntryPath("/assets")).toBe("/assets/neon-katana/index.html");
  });
});
