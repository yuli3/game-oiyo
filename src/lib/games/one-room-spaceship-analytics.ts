// The seven quality-bar events for One-Room Spaceship. Only the game id, mode,
// result, duration, augment id/tier and chaos id are sent; no seed, name or text.
// 2026-12-26

export type OneRoomShipAnalyticsEvent =
  | 'game_enter'
  | 'game_start'
  | 'game_end'
  | 'augment_pick'
  | 'chaos_seen'
  | 'share_click'
  | 'retry_click';

export type OneRoomShipAnalyticsMode = 'stage' | 'daily';

const ALLOWED = new Set(['game_id', 'mode', 'result', 'duration', 'id', 'tier']);

export function oneRoomShipAnalyticsPayload(
  event: OneRoomShipAnalyticsEvent,
  fields: { mode?: OneRoomShipAnalyticsMode; result?: 'w' | 'l'; duration?: number; id?: string; tier?: string },
): Record<string, string | number> {
  const payload: Record<string, string | number> = { game_id: 'one-room-spaceship' };
  if (event === 'game_start' || event === 'game_end') {
    if (fields.mode) payload.mode = fields.mode;
  }
  if (event === 'game_end') {
    if (fields.result) payload.result = fields.result;
    if (fields.duration !== undefined) payload.duration = fields.duration;
  }
  if (event === 'augment_pick') {
    if (fields.id) payload.id = fields.id;
    if (fields.tier) payload.tier = fields.tier;
  }
  if (event === 'chaos_seen' && fields.id) payload.id = fields.id;
  for (const key of Object.keys(payload)) {
    if (!ALLOWED.has(key)) delete payload[key];
  }
  return payload;
}