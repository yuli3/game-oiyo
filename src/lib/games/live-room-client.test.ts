import { describe, expect, it } from "vitest";
import { buildLiveRoomId, buildLiveRoomWsUrl, LIVE_ROOM_WS_ORIGIN } from "./live-room-client";

describe("live-room-client", () => {
  it("formats authoritative roomIds and WebSocket URLs for reversi and tile-rummy", () => {
    const revId = buildLiveRoomId("reversi", "4829");
    expect(revId).toBe("reversi-4829");
    expect(buildLiveRoomWsUrl(revId)).toBe(`${LIVE_ROOM_WS_ORIGIN}/room/reversi-4829`);

    const rummyId = buildLiveRoomId("tile-rummy", "7999");
    expect(rummyId).toBe("tile-rummy-7999");
    expect(buildLiveRoomWsUrl(rummyId, "wss://example.workers.dev/")).toBe(
      "wss://example.workers.dev/room/tile-rummy-7999",
    );
  });

  it("rejects non-4-digit room codes", () => {
    expect(() => buildLiveRoomId("reversi", "abc")).toThrow();
    expect(() => buildLiveRoomId("tile-rummy", "123")).toThrow();
  });
});
