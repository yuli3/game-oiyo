import { describe, expect, it } from "vitest";
import { resolveUnityEntryPath, TOSS_GAME_SNOWMAN } from "./game-config";

describe("TOSS_GAME_SNOWMAN", () => {
  it("obeys Apps-in-Toss rules (no outbound links, portrait)", () => {
    expect(TOSS_GAME_SNOWMAN.appName).toBe("oiyo-snowman");
    expect(TOSS_GAME_SNOWMAN.sourceId).toBe("game:snowman-stack");
    expect(TOSS_GAME_SNOWMAN.orientation).toBe("portrait");
    expect(TOSS_GAME_SNOWMAN.allowOutboundLinks).toBe(false);
    expect(resolveUnityEntryPath("./")).toBe("./snowman-stack/index.html");
    expect(resolveUnityEntryPath("/assets")).toBe("/assets/snowman-stack/index.html");
  });
});
