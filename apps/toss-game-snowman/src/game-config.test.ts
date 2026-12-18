import assert from "node:assert/strict";
import test from "node:test";
import { resolveUnityEntryPath, TOSS_GAME_SNOWMAN } from "./game-config.ts";

test("TOSS_GAME_SNOWMAN obeys Apps-in-Toss rules (no outbound links, portrait)", () => {
  assert.equal(TOSS_GAME_SNOWMAN.appName, "oiyo-snowman");
  assert.equal(TOSS_GAME_SNOWMAN.sourceId, "game:snowman-stack");
  assert.equal(TOSS_GAME_SNOWMAN.orientation, "portrait");
  assert.equal(TOSS_GAME_SNOWMAN.allowOutboundLinks, false);
  assert.equal(resolveUnityEntryPath("./"), "./snowman-stack/index.html");
  assert.equal(resolveUnityEntryPath("/assets"), "/assets/snowman-stack/index.html");
});
