import { SNOWY_STAGES } from "../../../src/lib/games/snowy-slide";

// 앱인토스 게임 3호(눈송이 빙판 슬라이드) 계약 — 코어 규칙은 src/lib/games/snowy-slide.ts 단일 정본 재사용.
export const TOSS_GAME_SNOWY_SLIDE = {
  appName: "oiyo-snowy-slide",
  sourceId: "game:snowy-slide",
  titleKo: "눈송이 빙판 슬라이드",
  orientation: "portrait" as const,
  theme: "light" as const,
  stages: SNOWY_STAGES.length,
  allowOutboundLinks: false,
} as const;
