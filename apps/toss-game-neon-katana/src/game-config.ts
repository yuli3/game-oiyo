// 앱인토스 게임 2호(네온 카타나 3D) 설정 및 번들 경로 계약 (외부 링크 금지 준수).
export const TOSS_GAME_NEON_KATANA = {
  appName: "oiyo-neon-katana",
  sourceId: "game:neon-katana",
  titleKo: "네온 카타나 3D",
  orientation: "portrait" as const,
  stages: 30,
  unityBundleDir: "../../public/games/neon-katana",
  allowOutboundLinks: false,
} as const;

export function resolveUnityEntryPath(baseUrl = "./"): string {
  const clean = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return `${clean}neon-katana/index.html`;
}
