# Game 작업 규칙

시작·안전·승인 계약은 `/Users/seuncho/coding/AGENTS.md`를 따른다. Astro/React 게임과 Lost Ark 도구의 저장소이며 Blog의 MDX·track/series/chapter·카탈로그를 복원하지 않는다.

## 구현

- 게임은 `src/components/games/`의 독립 컴포넌트, 정적 route는 `src/pages/[...lang]/`에 둔다. 공통 프레임은 `src/components/ui/game/GamePrimitives.tsx`를 재사용한다.
- 컴포넌트 COPY의 ko/en/ja/zh/fr/es를 함께 유지한다. zh는 간체이며 다른 언어에 KO/EN이 새지 않게 한다.
- AI 로직은 `src/lib/games/ai/`, 개인 기록 계약은 `src/lib/games/records.ts`와 해당 테스트가 정본이다. 현행 Workers 등 별도 기능의 존재를 확인하지 않고 “백엔드 없음”으로 가정하지 않는다.

- **OIYO 게임 스튜디오 기준 (2026-10-24 세운 공식 가동 결정, 전 작업자·에이전트 공통)**:
  - **모든 작업자 참여 개방**: 누구든(Claude, Codex, Grok Build, Gemini/Antigravity, Cursor, opencode 등) 게임 제작에 자유롭게 참여할 수 있다. 단, 모든 작업자는 동일한 스튜디오 워크플로우와 품질 게이트를 준수한다.
  - **상위 정본**: 모든 게임 개발·리빌드는 `company-brain/projects/game/studio-standard/` (G0~G4 게이트, 01 품질 기준, 03 작업지시서, 04 점수표)를 정본으로 따른다 (구 grok-quality는 01 기준으로 흡수).
  - **G0 (작업지시서)**: 작업지시서(`03-work-order-template.md`) 기반으로 착수하며, 승인 없는 임의 스펙 변경 금지.
  - **G1 (로직·브랜치)**: `main` 직접 push 금지. 작업자별 `<agent>/<slug>` 브랜치 및 Draft PR을 통해 검수·승인 후 병합. 순수 로직 Vitest 통과.
  - **G2 (렌더링·에셋)**: 단순 HTML DOM 버튼 격자 판 금지. 2D 보드/퍼즐은 `pixi.js` 8 캔버스, 2D 물리는 `matter-js`, 3D는 `three` 렌더링 필수. 유니코드 기호(●▮) 대신 `public/assets/sprites/<slug>/` 규격 WebP 에셋 등록 필수.
  - **실물 느낌 (2026-12-28 세운)**: 판과 말이 있는 게임은 company-brain `projects/game/studio-standard/35-real-look-workflow-2026-12-28.md`의 순서·부품·검수 사진을 따른다. 재질은 `src/lib/games/tabletop-real-art.ts`를 재사용한다.
  - **G3 (게임 필)**: 공용 `src/lib/games/` 키트 필수 연동 (`game-audio.ts` 절차적 6종 사운드, `haptics.ts` 모바일 진동, `juice.ts` 튕김/흔들림, `arcade-portal.ts` 100dvh 전체화면 몰입).
  - **G4 (실기기 검증)**: 375px/320px 모바일 터치/드래그(`touch-action: none`, 44px 이상) 검증 및 30점 만점 채점(G1 10점, G2 18점, G3 24점, G4 28점) 통과 필수.

## 개인 기록 보호

- 기존 localStorage 키·객체 모양을 재사용하거나 덮어써 기록을 버리지 않는다.
- GameRecord는 승/패/무, BestRecord는 서로 비교 가능한 value/unit, ConditionalBestRecord는 정확한 seed+difficulty+assist 조건에서만 비교한다. 조건 키와 내장 조건은 함께 검증하며 다른 cohort로 이관하지 않는다.
- StreakStats와 calendar-day DailyStreak는 별도 계약이다. 같은 날 반복은 streak를 늘리지 않고 누락일은 current만 초기화하며 best를 보존한다.
- 최근 플레이·PB 시각은 부가 저장소로 유지한다. 홈 win-rate는 data-game slug와 GameRecord를 읽으므로 형태를 보존한다.
- legacy per-game 키는 기존 fallback 이관을 유지하며 원본 키를 삭제하지 않는다.

## 검증

- 세 게임 단계별 자동 플레이 표: `/Volumes/Samsung9100Pro1TB/coding/_codex-queue/heavy-slot.sh node --import tsx scripts/autoplay-difficulty.ts` (결과: `docs/reviews/autoplay-difficulty/`, 단계당 기본 100회, `AUTOPLAY_SAMPLES`로 조절).

- 목록 화면과 공통 부품은 company-brain `projects/oiyo-ecosystem/design/apple-design-system.md`를 따른다(세운 2027-01-02). 색은 `src/styles/oiyo-theme.css`의 값만 쓰고 그 파일은 손으로 고치지 않는다(`npm run audit:theme`). 도트 글꼴 제목, 굵은 테두리, 게임 속 색은 예외다. 카드 안에 카드 금지.
- **shadcn lint(2026-10-06 세운 결정, 모든 에이전트 공통)**: 규칙의 정본은 `eslint.config.mjs`이고 기계가 강제한다. `npm ci`를 하면 `.githooks/pre-commit`이 켜져 커밋할 때 바뀐 `src` 파일을 검사하고, CI `lint:shadcn`이 다시 막는다. 위반은 테마 토큰·컴포넌트 variant로 고친다. 기준선(`eslint-suppressions.json`)을 `--suppress-*`로 늘리거나 `OIYO_SKIP_HOOKS=1`로 훅을 건너뛰어 통과시키지 않는다. 기존 위반을 고쳤으면 `npm run lint:shadcn:prune`.
- 기본: `npm run type-check`, `npm run test -- --run`, `npm run validate:i18n`, `npm run build`, 이후 `npm run audit:localization`·`npm run audit:seo`.
- 기록 변경은 records.test.ts의 저장·일자 중복·누락일·게임 격리 계약을 반드시 통과시킨다.
- Vitest는 순수 게임 로직과 기록을 검증한다. 브라우저 상호작용 검증을 대신하지 않으므로 변경 화면을 별도로 확인한다.
- 명령은 package.json, 저장 키는 records.ts를 조회한다. 게임 수·테스트 수·과거 진행 상태를 여기에 복제하지 않는다.
- Bell Warden 작업은 `src/lib/games/bell-warden/PROJECT.md`의 현행 웹판·입력·기록 범위를 함께 읽는다. 초기 시험작 설명을 현행 계약으로 쓰지 않는다.

- `public/_headers`를 건드리면 `npm run audit:headers-collision`을 함께 돌린다. **Cloudflare Pages는 매칭되는 규칙을 전부 적용하고 같은 헤더를 이어 붙인다**(교체가 아니다). 넓은 규칙(`/*`)에 Cache-Control을 두면 자산별 정책과 충돌해 `max-age`가 두 개인 헤더가 나가고, RFC 9111이 반복 지시어 처리를 구현에 맡기므로 실효 정책이 모호해진다. 2026-09-01에 다섯 사이트 전부 그 상태였고 해시 자산의 1년 불변 캐시가 무효화돼 있었다. 캐시 정책은 좁은 경로에만 건다. 스크립트 정본은 `shared/scripts/`다.

## Unity 시험 제작 (2026-11-13)

- `prototypes/neon-unity/`는 검증용이며 웹 코드에서 import하지 않는다. 기존 기록 이관 없음.
- 규칙 검증: `DOTNET_BIN=/path/to/dotnet prototypes/neon-unity/scripts/slice.sh core` (.NET10 SDK).
- Editor 확인/씬 생성/Android 개발 빌드: `UNITY_EDITOR=/path/to/Unity prototypes/neon-unity/scripts/slice.sh probe|prepare|android`에서 명령 하나 선택.
- Editor 버전: ProjectSettings/ProjectVersion.txt. 순수 C# 검증 통과는 Unity 컴파일·실기기·시각·게임성 검수 통과가 아니다.
- 계획 정본: company-brain/projects/game/plans/neon-unity-slice-20261113.md.
