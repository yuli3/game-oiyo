export const OIYO_URL = 'https://oiyo.net';
export const BLOG_URL = 'https://blog.oiyo.net';
export const GAME_URL = 'https://game.oiyo.net';

export const siteConfig = {
  name: "Oiyo",
  title: "OIYO Arcade",
  description: "Free online games — chess, gomoku, reversi, sudoku, solitaire and more. Play against a friend or the built-in AI, right in your browser.",
  url: "https://game.oiyo.net",
  author: "Oiyo Team",
  locale: "en",
  locales: ["en", "ko", "ja", "fr", "es", "zh"],
  themeColor: "#f9ece4",
  features: {
    scrollSnap: false,
    // TOC intentionally disabled (commented out in article layout as well)
    toc: false,
    pagination: true,
  },
  // 실존하는 공식 계정이 생기면 채울 것 (가짜 링크 금지). 현재 미운영.
  socials: {
    github: null as string | null,
    twitter: null as string | null,
    linkedin: null as string | null,
  },
  seo: {
    twitterHandle: null as string | null, // 실존 계정 생기면 채울 것
    ogImage: null,
    organization: {
      // 3사(oiyo.net/blog/wiki) 공유 canonical 발행자 — 단일 @id로 권위 통합
      id: "https://oiyo.net/#organization",
      name: "Oiyo",
      canonicalUrl: "https://oiyo.net",
      logo: "https://oiyo.net/icon-512.png",
      // sameAs: 실존하는 OIYO 공식 채널만(2026-12-23 운영실 채널 점검). 결속은 공유 @id가 담당.
      sameAs: ["https://www.youtube.com/channel/UCPce2JW_e3dJlsPinikQB8Q", "https://www.instagram.com/oiyo_net/", "https://x.com/oiyo_net"] as string[]
    }
  },
  analytics: {
    googleAnalyticsId: "G-915L6V38X6",
    googleAdsenseId: "ca-pub-9541920090543312",
  },
  // Hand-placed AdSense units alongside Auto ads (세운 결정 2026-10-17: 하이브리드 전환).
  // enabled: false disables all manual units. An empty slot id skips that unit.
  manualAds: {
    enabled: true,
    slots: {
      gameBelow: "8397240979", // oiyo-game-below-canvas: below game surface, above guide (own unit since 2026-10-26)
      gameGuideEnd: "1561911873", // oiyo-game-result: after GameGuide (2026-10-26)
      // Home hero reserved unit (2026-12-02). Reuses the below-game unit until a dedicated unit exists.
      homeHero: "8397240979",
    },
  },
  newsletter: {
    // Set to your Buttondown account slug to enable API subscription, or null to use mailto fallback
    buttondownUsername: null as string | null,
    fallbackEmail: "support@oiyo.net",
  }
};

export type SiteConfig = typeof siteConfig;
