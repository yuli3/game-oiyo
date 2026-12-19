// WHY 2026-12-19: 배포된 Cloudflare Durable Objects 멀티플레이어 Worker
// (wss://game-multiplayer-room.861106.workers.dev)와 오델로·루미큐브 클라이언트가
// 동일한 Wave 0 프로토콜(join / move / state broadcast)로 실시간 동기화하기 위한 경량 클라이언트.

export const LIVE_ROOM_WS_ORIGIN = "wss://game-multiplayer-room.861106.workers.dev";

export type LiveRoomStatus = "idle" | "connecting" | "connected" | "closed" | "error";

export interface LiveRoomSnapshot<State> {
  roomId: string;
  revision: number;
  connectedPlayers: number;
  state: State;
}

export interface LiveRoomClient<State> {
  readonly roomId: string;
  sendMove: (action: Record<string, unknown>) => boolean;
  close: () => void;
}

export function buildLiveRoomId(gamePrefix: "reversi" | "tile-rummy", roomCode: string): string {
  const clean = roomCode.trim();
  if (!/^\d{4}$/.test(clean)) throw new Error("invalid room code");
  return `${gamePrefix}-${clean}`;
}

export function buildLiveRoomWsUrl(roomId: string, origin = LIVE_ROOM_WS_ORIGIN): string {
  const cleanOrigin = origin.replace(/\/$/, "");
  return `${cleanOrigin}/room/${encodeURIComponent(roomId)}`;
}

function makeCommandId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function connectLiveRoom<State>(options: {
  gamePrefix: "reversi" | "tile-rummy";
  roomCode: string;
  origin?: string;
  onStatus: (status: LiveRoomStatus) => void;
  onJoined: (seatId: string, snapshot: LiveRoomSnapshot<State>) => void;
  onSnapshot: (snapshot: LiveRoomSnapshot<State>) => void;
  onError?: (code: string) => void;
}): LiveRoomClient<State> {
  const roomId = buildLiveRoomId(options.gamePrefix, options.roomCode);
  const wsUrl = buildLiveRoomWsUrl(roomId, options.origin);
  let seatToken: string | null = null;
  let revision = 0;
  let closed = false;

  options.onStatus("connecting");
  const ws = new WebSocket(wsUrl);

  ws.addEventListener("open", () => {
    if (closed) return;
    ws.send(
      JSON.stringify({
        v: 1,
        type: "join",
        roomId,
        clientCommandId: makeCommandId(),
        sentAt: new Date().toISOString(),
      }),
    );
  });

  ws.addEventListener("message", (event) => {
    if (closed) return;
    try {
      const msg = JSON.parse(String(event.data));
      if (msg?.ok === true && msg.kind === "joined" && msg.snapshot) {
        seatToken = msg.seatToken ?? null;
        revision = msg.snapshot.revision ?? 0;
        options.onStatus("connected");
        options.onJoined(msg.seatId ?? "seat-1", msg.snapshot as LiveRoomSnapshot<State>);
        return;
      }
      if (msg?.ok === true && msg.snapshot) {
        revision = msg.snapshot.revision ?? revision;
        options.onSnapshot(msg.snapshot as LiveRoomSnapshot<State>);
        return;
      }
      if (msg?.type === "state" && msg.snapshot) {
        revision = msg.snapshot.revision ?? revision;
        options.onSnapshot(msg.snapshot as LiveRoomSnapshot<State>);
        return;
      }
      if (msg?.ok === false && msg.error) {
        options.onError?.(String(msg.error));
      }
    } catch {
      options.onError?.("parse_error");
    }
  });

  ws.addEventListener("error", () => {
    if (!closed) options.onStatus("error");
  });

  ws.addEventListener("close", () => {
    if (!closed) options.onStatus("closed");
  });

  return {
    roomId,
    sendMove(action: Record<string, unknown>) {
      if (closed || ws.readyState !== WebSocket.OPEN || !seatToken) return false;
      ws.send(
        JSON.stringify({
          v: 1,
          type: "move",
          roomId,
          clientCommandId: makeCommandId(),
          sentAt: new Date().toISOString(),
          seatToken,
          expectedRevision: revision,
          action,
        }),
      );
      return true;
    },
    close() {
      closed = true;
      try {
        if (ws.readyState === WebSocket.OPEN && seatToken) {
          ws.send(
            JSON.stringify({
              v: 1,
              type: "leave",
              roomId,
              clientCommandId: makeCommandId(),
              sentAt: new Date().toISOString(),
              seatToken,
            }),
          );
        }
        ws.close();
      } catch {}
    },
  };
}
