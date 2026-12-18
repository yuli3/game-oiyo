// 앱인토스 게임 1호(눈사람 쌓기 3D) 설정 및 번들 경로 계약 (외부 링크 금지 준수).
export const TOSS_GAME_SNOWMAN = {
  appName: "oiyo-snowman",
  sourceId: "game:snowman-stack",
  titleKo: "눈사람 쌓기 3D",
  orientation: "portrait" as const,
  stages: 30,
  unityBundleDir: "../../public/games/snowman-stack",
  allowOutboundLinks: false,
} as const;

export function resolveUnityEntryPath(baseUrl = "./"): string {
  const clean = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return `${clean}snowman-stack/index.html`;
}
