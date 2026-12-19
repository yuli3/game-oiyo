import { describe, expect, it } from "vitest";
import { TOSS_GAME_SNOWY_SLIDE } from "./game-config";
import { runSnowySlideAudit } from "../../../src/lib/games/snowy-slide";

describe("TOSS_GAME_SNOWY_SLIDE", () => {
  it("obeys Apps-in-Toss rules (light mode, portrait, no outbound links) and reuses SSOT stages", () => {
    expect(TOSS_GAME_SNOWY_SLIDE.appName).toBe("oiyo-snowy-slide");
    expect(TOSS_GAME_SNOWY_SLIDE.sourceId).toBe("game:snowy-slide");
    expect(TOSS_GAME_SNOWY_SLIDE.orientation).toBe("portrait");
    expect(TOSS_GAME_SNOWY_SLIDE.theme).toBe("light");
    expect(TOSS_GAME_SNOWY_SLIDE.allowOutboundLinks).toBe(false);
    const audit = runSnowySlideAudit();
    expect(TOSS_GAME_SNOWY_SLIDE.stages).toBe(audit.totalStages);
    expect(audit.solvableStages).toBe(audit.totalStages);
  });
});
