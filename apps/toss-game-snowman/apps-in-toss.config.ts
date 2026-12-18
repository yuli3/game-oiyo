import { defineConfig } from "@apps-in-toss/web-framework/config";

// 앱인토스 게임 1호(눈사람 쌓기 3D) — 콘솔 등록 시 appName과 동일하게 맞춘다.
export default defineConfig({
  appName: "oiyo-snowman",
  permissions: [],
  navigationBar: { withBackButton: true, withHomeButton: false, theme: "light" },
  webView: { bounces: false, pullToRefreshEnabled: false },
  webBundleDir: "dist",
});
