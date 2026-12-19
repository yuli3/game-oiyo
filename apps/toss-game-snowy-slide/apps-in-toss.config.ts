import { defineConfig } from "@apps-in-toss/web-framework/config";

// 앱인토스 게임 3호(눈송이 빙판 슬라이드) — 토스 라이트 모드·외부 링크 금지 준수.
export default defineConfig({
  appName: "oiyo-snowy-slide",
  permissions: [],
  navigationBar: { withBackButton: true, withHomeButton: false, theme: "light" },
  webView: { bounces: false, pullToRefreshEnabled: false },
  webBundleDir: "dist",
});
