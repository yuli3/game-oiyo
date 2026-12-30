# 모바일 화면 맞춤 점검 — 큐 #17

결과: 일부
PR 또는 worktree 경로: `codex-game-oiyo-mobile-fit-audit` (커밋·push·Draft PR은 바깥 runner 담당)
바꾼 것: 목록 334개 항목의 네 크기별 정적 표, 다시 돌릴 검사기, 상위 5개 게임의 배치·단추 크기
돌린 검사와 결과: `npm run lint` 통과, 관련 Vitest 6파일·67시험 통과, 검사기 Node 시험 4개 통과
못 한 것·확인 못 한 것: 브라우저 검사 못 함(로컬 서버 포트 차단), 실제 전후 그림·빈 저장 끝까지 플레이 못 돌림
다음 사람이 할 일: 로컬 서버를 열 수 있는 환경에서 실측·6개 언어·끝까지 플레이 후 그림을 비교하고 runner가 Draft PR 생성

2026-12-30. 수정 전 기준 커밋: `cece77ad4a6f34f1c626f0869ec543b03a743bc3`. 작업 범위는 배치·크기뿐이에요. 게임 규칙·점수·기록·번역 문구·공용 엔진은 바꾸지 않았어요.

## 전체 결과와 한계

- [수정 전 전체 표](before/table.md), [수정 후 전체 표](after/table.md)
- [검사 전에 정한 목표 화면](targets.md), [세 차례 수정 기록](iterations.md)
- 전후 결과는 표만 저장소에 남겨요. `before/results.json`, `after/results.json`은 다시 만들 수 있는 상세 결과라 Git에서 제외해요.
- 홈 `GAMES` 목록의 **324개 게임 + 가벼운 놀이 2개 + 도구 5개 + 계산기 3개 = 334개**를 모두 검사했어요. 각 표는 **1,336개 화면 크기 조합**이에요. 화면 크기는 320×568, 375×667, 667×375, 844×390이에요.
- 검사한 것은 **코드의 위험 신호**예요. 실제 가로 넘침·첫 화면 아래 단추·레이어에 가려진 단추·실제 터치 영역은 **미관측**이에요. 0도 화면 검수 통과를 뜻하지 않아요.
- 정적 검사는 route에서 불러오는 `src/components/games/` 파일을 따라가요. JSX의 명시된 크기·부모 숨김 클래스만 봐요. 조건부 화면도 포함해요. 상속된 스타일, 공용 Button 기본 크기, CSS 변수, 외부 스타일, 캔버스 안의 조작과 본편 빌드 내부는 확정하지 못해요.
- `orbit-fleet`/`star-fleet`는 현재 홈 GAMES 목록에 없어요. 해당 파일은 수정하지 않았어요. 목록에 있는 `isometric-city`, `quake-wave-sim`도 수정 제외로 표시했고 수정하지 않았어요.

## 고친 다섯 게임

정적 위험을 **화면 폭만으로 숨는 조작 수 → 명시된 작은 영역 수 → 가로 크기 위험 수** 순으로 정렬하고, 수정 제외 게임을 뺐어요. 네 크기의 신호 합계예요. 실측 순위는 아직 없어요.

| 게임 | 수정 전 숨김 / 작은 영역 | 고친 내용 |
|---|---|---|
| dot-dungeon-rogue | 10 / 8 | 가로 터치 화면에서도 조작 표시, 32px 단추 확대, 이동 단추를 가방·기록보다 앞에 배치 |
| dot-farm | 10 / 8 | 가로 터치 화면에서도 조작 표시, 32px 단추와 상점 단추 확대, 이동 단추를 상점보다 앞에 배치 |
| dot-miner | 8 / 8 | 가로 터치 화면에서도 조작 표시, 32px 단추와 작업장 단추 확대, 이동 단추를 작업장보다 앞에 배치 |
| cyber-track | 8 / 0 | 가로 터치 화면에서도 조작 표시, 초기화 단추 확대, 키보드 안내와 조작 줄바꿈 |
| paper-flight-3d | 5 / 16 | 844px 터치 화면에서도 조작 표시, 40px 방향 단추와 HUD 단추 확대, HUD 줄바꿈 |

수정 후 이 다섯 게임의 해당 숨김·작은 영역 신호는 0이에요. 도트 게임 세 개의 머리줄에도 줄바꿈을 넣었어요. `cyber-track`의 667×375 높이 위험 1개 등 남은 위험은 표에 그대로 남겼어요. 첫 화면에 모두 들어오는지와 겹침 여부는 확인하지 못했어요.

`dot-dungeon-rogue`, `cyber-track`, `paper-flight-3d`는 본편 옆 **빠른 플레이 React 화면**을 고쳤어요. Unity 프로젝트·에셋·기존 본편 빌드·Three.js 렌더링 코드는 고치지 않았어요. 모든 언어가 쓰는 같은 JSX 배치에 적용했고 새 문구는 없어요. 6개 언어의 실제 줄바꿈은 미관측이에요.

## 브라우저 검사를 못 한 이유

설치된 Playwright core 1.65.0과 Chromium 158.0.8127.88 파일을 찾았고, 첫 실행에서 브라우저 버전과 간단한 `setContent` 실행은 확인했어요. 실제 Google Chrome 앱은 열지 않았고 새로 설치하거나 다운로드하지 않았어요.

게임을 열기 위한 Astro 로컬 서버는 샌드박스에서 `listen EPERM: operation not permitted 127.0.0.1:4321`로 막혔어요. 권한 우회 없이 중단했어요. 별도의 검사기 DOM 시험도 이후 Chromium 실행이 `SIGABRT`로 끝나 못 돌렸어요. 따라서 게임 화면 실측·375px/1280px 전후 PNG·터치/드래그·빈 저장에서 끝까지 플레이는 **못 돌림**이에요. 전후 그림 경로는 없어요.

중복 검사는 요청대로 company-brain `origin/main:scripts/dup-check.py`를 `/tmp/dup-check.py`로 꺼내 실행했어요. 검색어는 `모든 게임 모바일 화면 맞춤 점검`, `--kind game`, `OIYO_REPOS=/Volumes/Samsung9100Pro1TB/coding`이에요. 344개 후보 중 최고 0.13으로 겹침 기준 0.25보다 낮았어요. 기존 게임을 고쳤고 새 게임은 만들지 않았어요. 저장소 AGENTS.md·CLAUDE.md와 company-brain의 `origin/main:AGENTS.md`, `origin/main:control-tower/settled-questions.md`를 읽었어요. pull은 하지 않았어요.

## 다시 돌리는 법

이미 설치된 Playwright만 써요. 로컬에 `playwright-core`를 import할 수 없으면 `MOBILE_FIT_PLAYWRIGHT`에 기존 패키지의 `index.mjs` 절대 경로를, `MOBILE_FIT_CHROMIUM`에 Playwright 전용 Chromium 실행 파일 절대 경로를 지정해요. 실제 `/Applications/` 앱은 검사기가 거부해요. 설치·다운로드 명령은 없어요.

```sh
# 정적 검사: 서버·브라우저 없이 다시 돌릴 수 있어요.
node scripts/audit-mobile-fit.mjs --static --out=docs/reviews/mobile-fit-audit/recheck --reason='실측 환경 없음'
# 같은 검사기로 현재 커밋과 작업 파일을 비교할 때만 --ref를 써요.
node scripts/audit-mobile-fit.mjs --static --ref=HEAD --out=docs/reviews/mobile-fit-audit/reference

# 로컬 서버를 열 수 있는 환경에서, 반드시 heavy-slot으로 하나씩 실행해요.
/Volumes/Samsung9100Pro1TB/coding/_codex-queue/heavy-slot.sh node scripts/audit-mobile-fit.mjs --serve --out=docs/reviews/mobile-fit-audit/browser

# 고친 다섯 게임의 375px·1280px 그림과 6개 언어를 확인해요.
/Volumes/Samsung9100Pro1TB/coding/_codex-queue/heavy-slot.sh node scripts/audit-mobile-fit.mjs --serve --slugs=dot-dungeon-rogue,dot-farm,dot-miner,cyber-track,paper-flight-3d --locales=ko,en,ja,zh,fr,es --sizes=375x667,1280x800 --screenshots --out=docs/reviews/mobile-fit-audit/screenshots
```

브라우저 모드는 조합마다 새 브라우저 저장 상태를 써요. 로컬 밖 요청은 막고 처음 열린 화면의 넘침·아래 단추·작은 영역·부모에 잘림·중심점 가림을 기록해요. `--base=http://127.0.0.1:포트`로 이미 켜진 서버를 쓸 수도 있어요(`--serve` 생략). 각 게임이 끝날 때 JSON을 저장해 중간에 실패해도 앞선 결과가 남아요. 기본은 첫 화면만 보므로 시작·빠른 플레이·전체 화면·게임 종료까지는 사람이 이어서 확인해야 해요. 캔버스·iframe 안의 조작 영역과 복잡한 부분 가림은 DOM 검사만으로 확인할 수 없어요.

```sh
/Volumes/Samsung9100Pro1TB/coding/_codex-queue/heavy-slot.sh npx vitest run scripts/audit-mobile-fit.test.mjs
/Volumes/Samsung9100Pro1TB/coding/_codex-queue/heavy-slot.sh node scripts/audit-mobile-fit.browser-test.mjs
```

## 검증 기록

| 검사 | 결과 |
|---|---|
| `npm run lint` (heavy-slot) | 통과, Astro 2,968파일: 오류 0·경고 0·힌트 6,489, shadcn lint 통과 |
| 관련 Vitest (heavy-slot) | `mobile-contract`, `dot-dungeon-rogue`, `dot-farm`, `dot-miner`, `cyber-track`, `paper-flight-3d`: 6파일·67시험 통과 |
| `node --test scripts/audit-mobile-fit.test.mjs` | 4시험 통과: 목록 범위·중복 거절, 부모 숨김·줄 근거, 크기 판별, 전체 route 존재 |
| 정적 검사 수정 전·1차·2차·3차 | 각 334개·1,336조합, 누락 route 0 |
| JSX 속성·이벤트 / 렌더 전 로직 대조 | 5개 컴포넌트가 HEAD와 일치(className 제외, 배치 순서는 제외) |
| 수정 제외 코드의 정적 결과 대조 | isometric-city·quake-wave-sim 수정 전후 동일 |
| `git diff --check` | 통과 |
| 검사기 Chromium DOM 시험 | 못 돌림: 브라우저 실행 SIGABRT |
| 게임 브라우저 검사·전후 PNG·6개 언어 화면·끝까지 플레이 | 못 돌림: 서버 포트 EPERM |
| 전체 Vitest·전체 build·전체 i18n/SEO 감사 | 못 돌림: 이번 작업에서는 관련 시험만 실행하라는 지시를 따름 |
| 커밋·push·Draft PR·queue 상태 변경·외부 보고 파일 | 실행 안 함: 바깥 runner 담당 |
