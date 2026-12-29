# 진행 저장·한 번 탭 점검 (#18)

## 수정 전에 정한 목표 화면 3장

375px와 1280px에서 같은 판을 비교해요. 배치와 그림은 그대로 두고 다음 상태를 확인해요.

1. `01-before-reload`: 빈 저장에서 단계 모드를 열고 한 번 조작한 판. 단계, 말·칸·단어 위치, 점수, 남은 시간을 남겨요.
2. `02-after-reload`: 새로고침 뒤 같은 판. 시간 게임은 멈춘 상태에서 이어가며 떠나 있던 시간으로 결과를 만들지 않아요.
3. `03-after-one-tap`: 이어가기 뒤 터치의 pointerdown → pointerup → click 한 묶음. 칸·발구르기·사격·시작은 한 번만 처리해요. 키보드도 계속 쓸 수 있어야 해요.

## 대상 선정

자료: `/Volumes/Samsung9100Pro1TB/coding/_scratch/game-traffic-2026-12-28/game-traffic.json`의 `windows.28d`. 기간 2026-11-30~12-27, host `game.oiyo.net`, 싱가포르·중국 제외, 6개 언어 주소를 slug로 합친 세션 합계예요. 같은 사람이 여러 쪽을 열면 중복될 수 있어요. 고정 단계·코스가 있는 게임에서 세션 순으로 골라요. 홈·도구·자유 건설·단일 카드 판은 제외해요.

|게임|세션|쪽 조회|
|---|---:|---:|
|tents-and-trees|270|529|
|aim-trainer|141|328|
|minesweeper|46|110|
|typing-defense|16|46|
|speed-skate|15|36|

`star-fleet`/`orbit-fleet`, `isometric-city`, `quake-wave-sim`은 제외해요. 기존 기록·데일리 결과·단계 완료 목록의 키와 형식은 바꾸지 않아요.

## 겹침 확인

company-brain `origin/main:scripts/dup-check.py`를 `/tmp/dup-check.py`로 꺼내 기존 게임 353개를 검사했어요. 설명: “기존 게임 진행 저장 새로고침 이어하기와 한 번 탭 한 번 동작 점검”. 최고 0.07, 겹침 의심 기준 0.25 미만이에요. 새 게임을 만들지 않고 기존 게임만 고쳐요. `/tmp`에서 실행해 작품 장부는 읽지 못했고, 게임 route만 검사했어요.

## 집중 검사 결과 (소스와 저장 시험)

|게임|수정 전|이번 변경|확인한 시험|
|---|---|---|---|
|tents-and-trees|진행 판 저장은 이미 있어요. 숨은 키보드 격자의 같은 버튼이 터치 pointerdown과 click에서 모두 칸을 바꿔요.|숨은 격자는 native click 하나로 바꿔요. 화면에 보이는 Pixi 판의 pointerdown 경로는 그대로예요.|기존 stage·stageVariant·옛 v1 저장 복원 시험 통과. 두 입력 사건 재현은 브라우저 시험에 추가했으나 못 돌림.|
|aim-trainer|완료 코스만 저장해요. 진행 중 점수·표적·남은 시간은 사라져요. 화면 canvas는 pointerdown만 처리해요.|독립 저장 키에 6개 모드의 점수·표적 나이·추적 상태·회복 대기·섬광 상태를 저장해요. 새로고침 뒤 계속하기를 눌러야 시계가 가요.|6개 모드 저장 왕복 시험 통과. 실제 reload·터치는 못 돌림.|
|minesweeper|진행 판·단계·깃발 저장이 이미 있어요. 숨은 격자는 길게 누른 뒤 click을 막아요. 보이는 판은 pointerup에서만 탭을 처리해요.|코드 변경 없음. 문제가 확인되지 않은 부분은 고치지 않았어요.|기존 저장·옛 형식·단계 시험 통과. 길게 누르기와 실제 reload·터치는 못 돌림.|
|typing-defense|완료 웨이브만 저장해요. 진행 판은 사라져요. pointerdown은 입력칸에 초점을 주고 게임 시작·정지는 click만 처리해요.|언어별 독립 키로 단어·위치·남은 체력·점수·입력 중인 글을 저장해요. 시계는 멈춰서 복원해요.|6개 언어 저장 왕복·다음 프레임 동일 시험 통과. 실제 reload·터치는 못 돌림.|
|speed-skate|완료 단계만 저장해요. 진행 중인 경주는 사라져요. canvas는 pointerdown만 처리해요.|이번 판의 변형 경주·거리·속도·발·박자·횟수를 저장해요. 계속하기 전에는 키보드 입력도 받지 않아요.|저장 왕복·다음 발구르기·다음 프레임 동일 시험 통과. 실제 reload·터치는 못 돌림.|

새 키는 `oiyo:aim-trainer:run:v1`, `oiyo:speed-skate:run:v1`, `oiyo:typing-defense:run:v1:<언어>`예요. 기존 단계 완료 목록은 그대로 fallback으로 읽어요. 새 키가 없으면 예전처럼 다음 열린 단계/기본 메뉴를 열어요. 기존 저장 파서·기록·데일리 계산은 바꾸지 않았어요. 끝난 판은 진행 저장에서 빼고 결과 기록은 기존 종료 경로만 써요. 저장 공간이 막혀도 게임은 계속돼요.

## 세 차례 코드 보완

1. 진행 판 저장·읽기와 멈춘 복원 화면을 넣고, 텐트의 겹친 입력 경로를 줄였어요.
2. 처음 화면 상태가 읽어 온 저장을 덮지 않게 ref를 먼저 맞췄어요. 끝난 타이핑 판은 바로 지우고, 에임의 문서별 시계·표적 나이와 회복 대기를 맞췄어요.
3. 섬광 모드의 입력 대기 중 시계와 스케이팅의 멈춤 중 키보드 입력을 막았어요. 타이핑 저장은 매 화면 갱신마다 쓰지 않고 0.5초마다/페이지를 떠날 때와 입력·종료 때만 써요. 시험이 잡은 `slowUntil=-1` 정상 저장도 읽도록 고쳤어요.

이 세 차례는 **코드 보완**이에요. 지시한 화면 비교 후 최소 3회 수정은 못 했어요. 전후 그림 경로도 없어요.

## 검사

- 통과: `node scripts/audit-resume.mjs` — React 게임 route 356개, 단계 후보 200개. 전체 판단 근거는 [inventory.json](inventory.json), 표는 [inventory.md](inventory.md)예요. 단계 없는 게임도 JSON에 포함해 누락 판단을 검토할 수 있어요. `star-fleet`/`orbit-fleet` route는 이 checkout에 없어요.
- 통과: `heavy-slot.sh node_modules/.bin/vitest run src/lib/games/stage-run-save.test.ts src/lib/games/tents-save.test.ts src/lib/games/minesweeper-save.test.ts src/lib/games/records.test.ts src/lib/games/daily.test.ts --maxWorkers=1` — 5개 파일, 85개 시험. 새 저장 시험은 잘못된 값·버전, 저장 차단, pagehide의 최신 상태 저장, 기존 키 보존을 포함해요.
- 통과: `heavy-slot.sh npm run lint` — 타입 검사 0 errors / 0 warnings, 기존 6,490 hints. shadcn 검사 통과. 기준선 변경 없음.
- 통과: `node --check scripts/test-resume-browser.mjs`, `git diff --check`.
- 못 돌림: 실제 새로고침·한 번 탭 한 번 동작·375/1280 화면 비교·빈 저장부터 끝까지 플레이. Playwright 기본 경로에는 브라우저가 없었고, 실제 설치된 Chromium 1254의 `Google Chrome for Testing` 실행 파일로 실행했을 때 곧바로 `Target page, context or browser has been closed`로 끝났어요. 실제 Google Chrome 앱은 열지 않았어요. 권한 우회·브라우저 새 설치도 하지 않았어요.
- 못 돌림: 전체 시험·빌드·전체 게임 런타임 검증. 전체 Vitest는 지시에 따라 실행하지 않았어요. Unity 본편은 수정·재빌드·플레이하지 않았어요.
- 커밋·push·PR·queue.md 변경 없음. 바깥 runner가 맡아요.

## 다음 검수자가 실행할 것

브라우저 시험은 [scripts/test-resume-browser.mjs](../../../scripts/test-resume-browser.mjs)에 있어요. 실제 페이지의 빠른 플레이(`?play=quick`)를 빈 저장에서 열고, 조작·새로고침·한 번 더 탭·기록 키 불변을 검사해요. 375px·1280px의 세 목표 상태를 `docs/reviews/resume-audit/screenshots/<게임>-<너비>-01-before-reload.png`, `02-after-reload.png`, `03-after-one-tap.png`로 남기도록 했어요. **아직 이 그림들은 없고 브라우저 시험도 통과했다고 보지 않아요.**

같은 heavy-slot 안에서 개발 서버와 브라우저 검사를 실행해요. 설치된 Playwright용 Chromium 경로를 지정해야 해요. 실제 Google Chrome 앱 경로는 쓰지 않아요. 서버 기본 주소는 `http://127.0.0.1:4321`, 다른 포트는 `RESUME_BASE_URL`로 지정해요.

```sh
# heavy-slot.sh로 감싼 셸에서 서버를 켜고, 준비된 뒤 아래 명령을 실행해요.
PLAYWRIGHT_CHROMIUM_EXECUTABLE='<Playwright Chromium 실행 파일>' node scripts/test-resume-browser.mjs
```

그 뒤 보이는 canvas 실제 터치·키보드·지뢰 길게 누르기·에임 6개 모드·각 게임 끝까지 플레이를 확인하고, 화면 비교를 3회 수행해요. 전체 단계 후보의 저장 내용과 입력 경로도 실제 실행으로 채워야 해요. 이 검수가 끝나기 전에는 공개하지 않아요. runner는 이 한계를 Draft PR 본문에 써 주세요.
