# Urban Strike C++ / WebAssembly

이번 작업지시서는 큐 #4의 인계서다. Unity 프로젝트를 빌드하거나 고치지 않고 기존 게임을 C++로 옮긴다.

- 규칙 원본: `prototypes/urban-strike-unity/Assets/UrbanStrike/Runtime/UrbanStrikePlayer.cs`.
- 공용 틀: 같은 폴더의 `OiyoArcade.cs`. 단계 진행은 기존 웹판의 `stage-progress.ts` 계약을 쓴다.
- 구조 본보기: `wasm/biathlon/`, `scripts/build-biathlon-wasm.sh`, `BiathlonRace.tsx`.
- `rules.cpp`: 20단계, 120초/40점, 세 무기, 반동·탄퍼짐·거리 감쇠, 재장전, 이동·충돌, 방탄·재배치, 봇, 거점과 승패.
- `scene.cpp`: 도시·인물·무기 모형, 카메라, WebGL2 그림. `math.h`의 수학·WebGL 호출 표는 biathlon에서 가져왔다.
- `UrbanStrikeWasm.tsx`: 1/60초 고정 간격, 키보드·마우스·터치 포인터, 소리·진동·화면 흔들림, 글·메뉴·저장.
- 기존 `UrbanStrike.tsx`/`UrbanStrikeScene.tsx`는 WebAssembly/WebGL2 실패와 context loss 때 쓰는 대체판이다. 6개 언어 문구는 `urban-strike/copy.ts`로 옮겨 함께 쓴다.
- 새 판은 Unity와 같은 규칙·별 보너스를 쓰므로 기존 Unity 점수 조건(`unity-3d / standard / none`)으로 최고 점수와 승패를 이어 저장한다. 웹 대체판의 일반 최고 점수는 덮어쓰지 않는다. `oiyo:stages:urban-strike`, `urban_strike_muted`와 기존 기록 객체 모양도 유지한다.
- 첫 화면에서 모듈과 전장을 바로 연다. 첫 조작까지 시계는 기다린다. 탭 이탈·창 이탈·포인터 잠금 해제는 일시정지한다.
- `core.wasm`을 저장소에 넣으므로 일반 웹 빌드에는 C++ 도구가 필요 없다. biathlon의 바이너리는 바꾸지 않는다.

재빌드:

```sh
/Volumes/Samsung9100Pro1TB/coding/_codex-queue/heavy-slot.sh env \
  URBAN_STRIKE_CLANG=/opt/homebrew/opt/llvm/bin/clang++ \
  URBAN_STRIKE_LD=/opt/homebrew/opt/lld/bin/wasm-ld \
  bash scripts/build-urban-strike-wasm.sh
```

관련 시험:

```sh
/Volumes/Samsung9100Pro1TB/coding/_codex-queue/heavy-slot.sh npx vitest run \
  src/lib/games/urban-strike.test.ts src/lib/games/urban-strike.variety.test.ts \
  src/lib/games/urban-strike-wasm.test.ts src/lib/games/urban-strike-bot.test.ts \
  src/lib/games/urban-strike-sfx.audit.test.ts src/lib/games/urban-strike-result.test.ts \
  src/lib/games/records.test.ts src/lib/games/unity-main-shell.test.ts
```

봇 시험은 웹에서 쓰는 실제 바이너리를 읽는다. 봇은 읽기 전용 상태를 보고 이동·조준·사격·무기 교체만 한다. 메모리·탄약·점수·체력을 고치지 않는다. 음향은 기존 사격장 효과음 모듈을 한 AudioContext로 재사용하고, 새 게임의 사건별 연결을 별도 audit으로 검사한다.

실제 터치 확인용 `scripts/check-urban-strike-touch.mjs`는 이미 켜진 디버그 브라우저에 연결한다. Chrome 앱을 새로 열거나 닫지 않는다. 로컬 서버와 `puppeteer-core`가 있는 환경에서 실행하며, `PUPPETEER_MODULE`로 설치된 모듈 파일, `URBAN_TEST_URL`로 로컬 사이트 주소를 지정한다. `Input.dispatchTouchEvent`로 길게 누르기·놓기·두 손가락 이동+사격·취소를 확인하고 375px/320px 캡처를 남긴다. 실제 터치 검사가 끝나기 전에는 옛 Unity 웹 빌드를 지우지 않는다.
