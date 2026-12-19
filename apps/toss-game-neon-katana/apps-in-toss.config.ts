import { defineConfig } from "@apps-in-toss/web-framework/config";

// 앱인토스 게임 2호(네온 카타나 3D) — 콘솔 등록 시 appName과 동일하게 맞춘다.
export default defineConfig({
  appName: "oiyo-neon-katana",
  permissions: [],
  navigationBar: { withBackButton: true, withHomeButton: false, theme: "dark" },
  webView: { bounces: false, pullToRefreshEnabled: false },
  webBundleDir: "dist",
});
