결과: 완료
PR 또는 worktree 경로: `/Volumes/Samsung9100Pro1TB/coding/_worktrees/codex-game-oiyo-prune-dead-files`
바꾼 것: 참조 없는 파일 4개와 직접 의존성 9개 삭제, 잠금 파일 정리
돌린 검사와 결과: 타입 검사·전후 빌드·페이지 계약 시험 3개·언어 키 검사 통과. 페이지 수와 주소 목록 동일. 추가 감사 2개는 기존 문제로 실패
못 한 것·확인 못 한 것: 전체 시험·브라우저 검사·lint는 못 돌림. 현지화 감사는 검사 대상 없음, SEO 감사는 기존 Unity canonical 누락 160건
다음 사람이 할 일: runner에서 커밋과 draft PR 생성. 기존 감사 실패는 별도 일감으로 확인

# game-oiyo 안 쓰는 파일·패키지 정리 — 큐 #9

## 확인 범위와 판단

시작 시 worktree는 깨끗했고 큐 #9는 진행 상태였다. 큐 파일은 고치지 않았다. 공통 규칙은 맥 경로의 AGENTS.md와 company-brain의 `git show origin/main:AGENTS.md`로 읽었다. pull하지 않았다.

추적 중인 파일에서 파일명·경로·내보낸 이름과 패키지 이름을 찾았다. 소스뿐 아니라 scripts, config, apps, workers, public, prototypes의 텍스트도 검색했다. 잠금 파일·출처 문서는 사용 근거로 세지 않았다. 같은 이름의 `UnitDef`가 `market-mercenaries.ts`에도 있지만 그 파일이 직접 선언한 별도 타입이다.

문자열로 만드는 경로도 확인했다.

- `src/pages/[...lang]/index.astro`와 `GameGuide.astro`는 public 게임 그림을 glob으로 읽는다. 홈페이지는 `./*.astro`도 읽는다.
- `llms-full.txt.ts`는 게임 페이지를 glob으로 읽는다. 이번에 지운 파일은 이 패턴에 들지 않는다.
- `BaseLayout.astro`는 현재 주소의 slug로 `config/game-art-v1.json`을 조회한다. 공개 그림은 단순히 import가 없다는 이유로 지우지 않았다.
- `src/lib/i18n.ts`는 `../locales/${locale}.json`을 동적으로 읽는다. 로케일 파일은 유지했다. 지운 JSON을 언어 이름으로 골라 읽는 코드가 없다.
- RSS·hreflang 통합 코드는 dist를 읽는다. 지운 데이터 디렉터리를 읽지 않는다.
- public의 직접 주소, 게임 slug와 Unity WebGL의 파일 조합이 있으므로 public 에셋은 모두 유지했다.

## 삭제한 파일

크기는 변경 전 파일의 바이트 수다. 합계 **25,370바이트**다.

| 파일 | 바이트 | 삭제 근거 |
|---|---:|---|
| `src/config/mystic-trinity.json` | 5,188 | 옛 운세·지식 사이트 연결 데이터. 경로·파일명 참조와 해당 디렉터리의 동적 로더가 없음. |
| `src/data/knowledge-seed.json` | 9,448 | 옛 주제 목록. 경로·파일명 참조와 해당 파일을 읽는 로더가 없음. |
| `src/data/oiyo-canonical-map.json` | 5,202 | 옛 사이트 주소 목록. 경로·파일명 참조가 없음. 현재 bridge·canonical 설정과 별개임. |
| `src/lib/unit-conversions.ts` | 5,532 | 주석이 가리키는 UnitConverter가 이 저장소에 없음. 파일 경로와 내보낸 변환 함수·상수의 호출이 없음. |

## 삭제한 직접 의존성

크기는 삭제 전 node_modules 안에서 각 패키지 파일의 크기를 더한 값이다. 압축 다운로드 크기나 브라우저 번들 절감량이 아니다. 합계 **28,881,484바이트(약 27.5 MiB)**이며 하위 의존성의 크기는 포함하지 않았다.

| 패키지 | 바이트 | 삭제 근거 |
|---|---:|---|
| `@astrojs/rss` | 29,614 | import가 없음. RSS는 `src/integrations/ko-rss.mjs`에서 직접 만듦. |
| `@fontsource/inter` | 4,268,603 | 레이아웃과 CSS는 별도 패키지 `@fontsource-variable/inter`를 사용함. |
| `@types/dompurify` | 8,524 | 함께 지우는 dompurify의 타입. 사용하는 코드가 없음. |
| `date-fns` | 22,601,076 | 소스·스크립트·public 코드에서 사용하는 곳이 없음. |
| `dompurify` | 1,586,015 | 소스·스크립트·public 코드에서 사용하는 곳이 없음. |
| `fuse.js` | 311,620 | 소스·스크립트·public 코드에서 사용하는 곳이 없음. |
| `rehype-autolink-headings` | 30,016 | Astro 설정과 소스에서 사용하는 곳이 없음. |
| `rehype-slug` | 11,515 | Astro 설정과 소스에서 사용하는 곳이 없음. |
| `remark-wiki-link` | 34,501 | Astro 설정과 소스에서 사용하는 곳이 없음. |

`npm uninstall --offline --ignore-scripts --no-audit --no-fund`로 node_modules와 package.json·package-lock.json을 함께 정리했다. 잠금 파일에서 총 37개 설치 항목이 빠졌다. 남은 패키지 항목의 버전·해시·메타데이터는 모두 변경 전과 같다. 새 패키지 설치나 버전 올림은 없다.

실행 중 기존 `astro-eslint-parser@3.2.0`의 Node 지원 범위 경고가 나왔다. 실행 환경은 Node v25.4.0이며 이 경고 때문에 정리가 실패하지는 않았다.

### 잠금 파일에서 빠진 항목 전체

- `node_modules/@astrojs/rss`
- `node_modules/@fontsource/inter`
- `node_modules/@nodable/entities`
- `node_modules/@types/dompurify`
- `node_modules/@types/trusted-types`
- `node_modules/anynum`
- `node_modules/date-fns`
- `node_modules/dompurify`
- `node_modules/fast-xml-builder`
- `node_modules/fast-xml-parser`
- `node_modules/fuse.js`
- `node_modules/hast-util-heading-rank`
- `node_modules/hast-util-is-element`
- `node_modules/hast-util-to-string`
- `node_modules/is-unsafe`
- `node_modules/mdast-util-wiki-link`
- `node_modules/mdast-util-wiki-link/node_modules/@types/unist`
- `node_modules/mdast-util-wiki-link/node_modules/character-entities`
- `node_modules/mdast-util-wiki-link/node_modules/character-entities-legacy`
- `node_modules/mdast-util-wiki-link/node_modules/character-reference-invalid`
- `node_modules/mdast-util-wiki-link/node_modules/is-alphabetical`
- `node_modules/mdast-util-wiki-link/node_modules/is-alphanumerical`
- `node_modules/mdast-util-wiki-link/node_modules/is-decimal`
- `node_modules/mdast-util-wiki-link/node_modules/is-hexadecimal`
- `node_modules/mdast-util-wiki-link/node_modules/longest-streak`
- `node_modules/mdast-util-wiki-link/node_modules/mdast-util-to-markdown`
- `node_modules/mdast-util-wiki-link/node_modules/mdast-util-to-string`
- `node_modules/mdast-util-wiki-link/node_modules/parse-entities`
- `node_modules/mdast-util-wiki-link/node_modules/zwitch`
- `node_modules/micromark-extension-wiki-link`
- `node_modules/path-expression-matcher`
- `node_modules/rehype-autolink-headings`
- `node_modules/rehype-slug`
- `node_modules/remark-wiki-link`
- `node_modules/repeat-string`
- `node_modules/strnum`
- `node_modules/xml-naming`

## 검토 후 남긴 후보

| 후보 | 바이트 | 남긴 이유 |
|---|---:|---|
| `src/components/games/OndolFlue.tsx` | 22,723 | 직접 참조는 없지만 ondol-flue slug와 아트 생성기가 남아 있는 게임 구현이다. 게임 복원·이식 용도를 배제하지 못함. |
| `src/components/ui/game/RetroPixelViewport.tsx` | 4,505 | 현재 참조는 없지만 재사용할 게임 화면 부품이다. 이번에는 게임 관련 구현을 유지함. |
| `src/features/education-calculators/FinancialCharts.tsx` | 3,297 | 직접 참조는 없지만 example의 recharts 사용과 관련된 예제·차트 묶음까지 지우지 않음. |
| `src/lucide-icons.d.ts` | 150 | 파일명 import가 없어도 TypeScript가 읽는 선언 파일임. |
| `src/middleware.ts` | 980 | Astro가 이름 규칙으로 읽는 진입 파일임. |
| `src/content/blog/.gitkeep` | 0 | 빈 디렉터리 표시. 삭제 효과가 없어 유지함. |
| `@astrojs/markdown-remark` | 353,676 | MDX의 선택 peer와 Markdown 처리 경로에서 쓰임. Astro 설정의 remark-gfm 공급 경로이기도 하므로 유지함. |
| `recharts` | 6,756,347 | FinancialCharts와 example에서 사용함. |
| `gray-matter` | 435,458 | 저장소의 수동 관리 스크립트에서 사용함. |

`prototypes/*-unity`와 public의 Unity 결과물은 수정하지 않았다. C# 원본, 출처·라이선스·THIRD_PARTY_NOTICES.md, 시험 파일, 검사 기준선, 게임 기록 계약은 모두 유지했다.

## 검증

변경 전 `heavy-slot.sh npm run build` 통과: **Astro 2,270페이지**, public에서 복사한 HTML을 포함하면 **2,449개 HTML**. 전체 HTML 상대 경로 목록과 RSS·사이트맵·robots의 해시를 임시 폴더에 저장해 변경 후와 비교한다.

무거운 검사는 모두 `/Volumes/Samsung9100Pro1TB/coding/_codex-queue/heavy-slot.sh`로 감쌌다.

| 검사 | 결과 |
|---|---|
| `npm run type-check` | 통과. 2,964파일, 오류 0개·경고 0개·hint 6,489개. Unity 로더와 기존 소스의 hint가 포함됨. |
| 변경 전 `npm run build` | 통과. Astro 2,270페이지, 전체 HTML 2,449개. |
| 변경 후 `npm run build` | 통과. Astro 2,270페이지, 전체 HTML 2,449개. |
| 빌드 HTML 상대 경로 목록 전후 비교 | 완전히 같음. 추가·삭제 주소 0개. |
| `rss.xml`, `sitemap-index.xml`, `sitemap-0.xml`, `robots.txt` SHA-256 전후 비교 | 네 파일 모두 같음. |
| `npx --no-install vitest run src/lib/games/page-contract.test.ts` | 1파일·3시험 통과. 페이지 h1·main과 색인 정책 계약 확인. |
| `npm run validate:i18n` | 통과. 키 누락·빈 값 없음. 기존 영어 동일 값 13개 경고. |
| `npm run audit:localization` | 실패. `src/content/blog`의 MDX가 0개라 NOT ASSESSED. 게임 컴포넌트 문구를 검사하는 명령이 아님. 지운 파일은 이 MDX 폴더와 무관함. |
| `npm run audit:seo` | 실패. public에서 복사된 Unity 페이지의 canonical 누락 160건. public 원본 160개도 같은 조건으로 누락되며, 빌드 사본은 원본과 바이트가 같음. 해당 원본과 감사 스크립트는 변경하지 않음. |
| 잠금 파일 비교 | 설치 항목 37개 삭제. 남은 항목 변경 0개. |
| `git diff --check` | 통과. |

전체 Vitest는 지시대로 못 돌림. UI·컴포넌트·스타일 변경이 없어 lint·브라우저 상호작용 검사는 못 돌림. 새 환경에서의 `npm ci`는 못 돌림. 대신 실제 node_modules에서 대상 패키지가 삭제된 상태로 타입 검사·빌드·관련 시험을 통과했다. 배포와 라이브 사이트 검사는 못 돌림.

추가 감사 실패를 통과로 처리하거나 검사 기준을 낮추지 않았다. 이 일감의 완료 기준인 타입 검사·빌드 통과와 빌드 페이지 수 유지는 충족했다.

## 실행 제한

`agent-inflight claim`은 worktree 밖 `.git/worktrees/.../AGENT_INFLIGHT`가 쓰기 금지라 실패했다. 권한을 우회하지 않았다. 요청에 따라 커밋·push·PR·외부 게시·배포와 queue.md 수정은 하지 않았다. 큐 보고서 폴더도 허용된 쓰기 경로 밖이므로 이 문서와 마지막 응답으로 보고한다.
