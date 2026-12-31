결과: 일부 — 자동 플레이·단계별 표 작성. 사람의 난이도 조정과 브라우저 검수는 남았어요.
PR 또는 worktree 경로: `/Volumes/Samsung9100Pro1TB/coding/_worktrees/codex-game-oiyo-autoplay-difficulty` (`codex/autoplay-difficulty`). 커밋·push·draft PR은 바깥 runner가 해요.
바꾼 것: 세 게임 봇, 씨앗별 측정 명령, 단계별 성공률·시간 표, 회귀 시험. 에임 설정은 값 그대로 공용 파일로 옮겼어요.
돌린 검사와 결과: 자동 플레이 14,000회에서 텐트·지뢰찾기 미완료 0, 빠른 에임 봇 실패 0. 관련 시험 103개와 npm run lint 통과. 생성·기록·데일리 파일 10개 불변 확인.
못 한 것·확인 못 한 것: 사람의 성공률·풀이 시간, 빈 저장소부터 시작하는 브라우저 플레이, 375px·1280px 화면 비교는 못 돌림. 전체 시험·빌드·배포는 못 돌림.
다음 사람이 할 일: Claude가 추적 모드 측정과 변경 범위를 검수하고, 바깥 runner가 커밋·draft PR·중앙 큐 보고서를 만들어요.

# #15 자동 플레이로 난이도 살피기

2026-12-29, 시작 코드 `21494cb9373ffe36bcb22044ee284e92b7c02323` 기준이에요. [모든 단계의 표](tables.md)와 [집계 자료·씨앗·미완료 목록](results.json)을 함께 남겼어요.

## 측정한 것

| 게임 | 범위 | 플레이 수 | 끝까지 푼 수 | 미완료 |
|---|---|---:|---:|---:|
| 텐트와 나무 | 50단계 × 100회 | 5,000 | 5,000 | 0 |
| 지뢰찾기 | 30단계 × 100개 씨앗 | 3,000 | 3,000 | 0 |
| 에임 트레이너 · 빠른 봇 | 30단계 × 100개 씨앗 | 3,000 | 3,000 | 0 |
| 에임 트레이너 · 기준 봇 | 30단계 × 100개 씨앗 | 3,000 | 2,500 | 500 |

- 텐트는 나무·줄 힌트만 읽고 한 나무에 한 텐트를 짝지어 탐색해요. 저장된 정답을 읽지 않고 `validateTents`로 끝난 답을 확인해요. 100번은 100개의 새 판이 아니에요. 실제 게임이 제공하는 8개 회전·반전 판을 여러 탐색 순서로 풀었어요. 별도 시험에서 50단계의 8개 판을 모두 확인해요.
- 지뢰찾기는 첫 판(variant 0)과 `sampleVariants(99, 15)`의 씨앗을 써요. 판을 만든 뒤 공개 힌트만 따라 열거나 깃발을 꽂아요. 숨은 지뢰를 읽어서 다음 수를 고르지 않아요. 생성기가 논리 풀이를 확인하지 못한 판도 0개였어요.
- 에임은 반응·이동·조준 오차를 정한 가상 손으로 30초를 재현해요. 화면과 같은 설정, 표적 배치, 맞힘 판정, 추적 이동, 섬광 규칙, 단계 통과 판정을 사용해요. 브라우저 이벤트·그리기·기기 지연까지 재현한 것은 아니에요.
- 에임의 가상 운동장은 375×300px예요. 화면 폭 375px의 실제 운동장 크기를 뜻하지 않아요. 실제 화면에서 측정한 값이 아니에요.
- 표의 CPU 시간은 봇 계산 시간이에요. 텐트는 풀이 탐색, 지뢰찾기는 생성과 풀이를 함께 재요. 사람이 게임을 마치는 시간으로 읽으면 안 돼요. 에임의 가상 플레이 시간은 모든 판 30초예요.
- 중앙값·p95는 가까운 순위 방식으로 구해요. 집계 자료에는 씨앗 목록, 단계별 성공률, 시간, 작업 수·점수가 있어요. `failures`는 텐트·지뢰찾기와 빠른 에임 봇의 미완료만 담아요. 기준 에임 봇의 500회 실패는 3·9·16·22·25단계 각각 모든 씨앗에서 난 것으로 단계별 표에 적었어요. 실패나 탐색 한도 초과가 생기면 측정 명령은 종료 코드 1을 내요.

## 막힌 곳과 고치지 않은 이유

기준 에임 봇은 추적 단계 **3·9·16·22·25**에서 각각 0/100이었어요. 다른 단계는 모두 100/100이었어요. 이 봇은 240ms 간격으로 관측한 위치를 따라가며, 표적 이동을 미리 짐작하지 않아요. 모드가 바뀔 때 이 봇의 성공률이 크게 꺾이는 것은 확인했지만, 사람의 반응이나 숙련도를 나타내는 값은 아니에요. 빠른 봇은 같은 추적 단계에서 모두 통과했어요.

추적 속도·크기·랭크 점수를 바꾸면 `aim-trainer:tracking:<난이도>` 기록의 비교 조건과 기존 단계 통과 결과가 달라져요. 사용자 지시대로 그 값은 바꾸지 않았어요. 사람의 기록과 비교할 별도 검수 없이 기준 봇에 맞춰 난이도를 낮추지 않았어요. 이 부분의 난이도 조정은 남았어요.

텐트와 지뢰찾기에서는 이번 표본에서 풀지 못하는 판을 찾지 못했어요. 그래서 판·생성 씨앗·난이도 표는 그대로예요. 지뢰찾기는 최대 60회 생성 뒤 논리 검증을 통과하지 못한 판을 돌려주는 기존 경로가 남아 있어요. 이번 3,000회에서는 나오지 않았지만, 모든 32비트 씨앗에 대해 없다고 증명한 것은 아니에요. 보고서의 0은 검사한 범위의 값이에요.

회차별 변형과 크기·지뢰 수의 단계별 증가를 유지했어요. 서로 다른 모드 사이에서 사람의 체감 난이도가 항상 오르는지는 아직 확인하지 못했어요.

## 기록·데일리·화면 보호

`HEAD`와 바이트 단위로 비교해 다음 10개 파일이 그대로인 것을 확인했어요: `tents.ts`, `tents-stages.ts`, `tents-save.ts`, `minesweeper.ts`, `minesweeper-stages.ts`, `minesweeper-save.ts`, `aim-trainer.ts`, `records.ts`, `daily.ts`, `stage-progress.ts`.

`AimTrainer.tsx`는 기존 `MODE_CFG`·`DIFF_CFG` 선언을 `aim-trainer-settings.ts`에서 가져오도록만 바꿨어요. 원래 선언 본문에 `export`를 붙인 것과 새 파일의 본문이 같은지 비교했어요. 6모드 × 4난이도의 설정값, 점수·저장 키, 6개 언어 문구, PR 331의 화면·스타일·에셋은 그대로예요. 새 화면 문구는 없어요. 봇은 서비스 코드에서 불러오지 않아요.

이번 변경은 화면 개선이 아니라 규칙 측정이에요. 목표 화면 3장·최소 3회 화면 수정은 적용하지 않았어요. 375px·1280px Playwright Chromium 촬영과 빈 저장 상태의 사용자 여정은 **못 돌림**이며 전후 그림 경로도 없어요. heavy-slot 안에서 Playwright 기본 headless Chromium 실행을 시도했지만 해당 Chromium 실행 파일이 설치되어 있지 않아 종료 코드 1로 끝났어요. 실제 Google Chrome 앱은 열지 않았어요. 화면 모양이 같다는 판단은 소스 차이에 근거해요.

## 중복 확인

시작 전에 저장소 `AGENTS.md`, 맥 `coding/AGENTS.md`, company-brain의 `origin/main:AGENTS.md`·`origin/main:control-tower/settled-questions.md`를 읽었어요. pull은 하지 않았어요.

지정한 `git show origin/main:scripts/dup-check.py`를 `/tmp/dup-check.py`로 꺼내 실행했어요. 처음에는 `/tmp` 기준으로 저장소를 찾지 못해서 `OIYO_REPOS=/Volumes/Samsung9100Pro1TB/coding`을 지정해 다시 실행했어요. 설명은 “텐트 나무 지뢰찾기 에임 트레이너 자동 플레이 난이도”, 종류는 `game`이에요. 344개를 읽었고 상위 점수는 스도쿠 0.09, 기존 에임 트레이너 0.08이었어요. 겹침 의심 기준 0.25 이상은 없었어요. 별도 검색에서 기존 `minesweeper-bot.test.ts`를 찾아 데일리·고정 판 검증은 유지하고 재도전 씨앗·통계를 더했어요. 새 게임은 만들지 않았어요.

## 다시 돌리기

```sh
/Volumes/Samsung9100Pro1TB/coding/_codex-queue/heavy-slot.sh node --import tsx scripts/autoplay-difficulty.ts
```

기본은 단계마다 100회예요. `AUTOPLAY_SAMPLES=1000`을 앞에 두면 더 넓게 검사해요. 실행하면 `results.json`과 `tables.md`를 함께 갱신해요. `tsx` CLI의 IPC 소켓이 샌드박스에서 막혀서, 소켓을 쓰지 않는 공식 Node 로더 방식으로 실행했어요.

새 봇 시험은 `src/lib/games/ai/difficulty-autoplay-bot.test.ts`에 있고 기존 `test:bots` 설정의 `*-bot.test.ts` 패턴에도 들어가요. 저장 계약·단계별 증가·회전 판 고유 답·에임 점수 경계 시험도 함께 확인해요. 무거운 명령은 모두 heavy-slot으로 감싸 순서대로 돌렸어요.

## 검사 결과

- `heavy-slot.sh node --import tsx scripts/autoplay-difficulty.ts`: 종료 코드 0, 140개 집계 행, 총 14,000회. 텐트·지뢰찾기 미완료 0, 빠른 에임 봇 실패 0. 100개 씨앗은 서로 다르고 텐트의 8개 변형을 모두 포함해요.
- `heavy-slot.sh node_modules/.bin/vitest run src/lib/games/ai/difficulty-autoplay-bot.test.ts src/lib/games/minesweeper-bot.test.ts src/lib/games/aim-trainer.test.ts src/lib/games/tents-stages.test.ts src/lib/games/minesweeper-stages.test.ts src/lib/games/tents-save.test.ts src/lib/games/minesweeper-save.test.ts src/lib/games/records.test.ts src/lib/games/daily.test.ts --maxWorkers=1`: 9개 파일, 103개 시험 통과, 5.50초. 기존 지뢰찾기 봇의 365일 데일리 검증도 통과했어요.
- `heavy-slot.sh npm run lint`: 종료 코드 0. Astro 검사 0 errors·0 warnings·6,489 hints, shadcn lint 통과. 기준선은 바꾸지 않았어요.
- `git diff --check`: 통과. 보호 파일 10개를 HEAD와 비교하고 에임 설정 선언 본문이 같은지 확인했어요.
- Playwright Chromium: **못 돌림**(필요한 headless 실행 파일 없음). 실제 화면과 터치 조작은 미확인이에요.
- 전체 Vitest·build·i18n/SEO/localization 별도 감사: **못 돌림**. 전체 시험·빌드는 runner의 CI에 맡겨요. 번역·주소·정적 출력·헤더는 이번 변경 범위에 없어요.
- 커밋·push·PR·queue.md 상태 변경: 사용자 지시대로 실행하지 않았어요. 중앙 `_codex-queue/reports/15.md`도 이 worktree의 쓰기 허용 범위 밖이므로, 이 보고서와 마지막 응답을 runner에 넘겨요.
