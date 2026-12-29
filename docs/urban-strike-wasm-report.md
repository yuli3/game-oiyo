결과: 일부
PR 또는 worktree 경로: /Volumes/Samsung9100Pro1TB/coding/_worktrees/codex-game-oiyo-wasm-urban-strike (커밋·push·Draft PR은 바깥 runner 담당)
바꾼 것: urban-strike 규칙·전장 렌더를 C++/WASM으로 이식하고 빌드 스크립트·화면·봇 시험·소리 audit·모바일 캡처를 추가. 기존 웹 대체판·기록 키·6개 언어 유지.
돌린 검사와 결과: WASM 재빌드, 관련 Vitest 8파일 84개, npm run lint(타입 검사 포함), validate:i18n, npm run build, git diff --check 통과. 375px/320px 파일 미리보기·WebGL context loss 대체판 전환 확인.
못 한 것·확인 못 한 것: 실제 터치 길게 누르기·두 손가락 검사는 못 돌림(localhost 연결 권한 제한). 운영 경로 직접 캡처·실기기 성능·전체 시험·localization/SEO audit은 못 돌림. Unity 빌드 삭제는 보류.
다음 사람이 할 일: 실제 페이지에서 터치 검사 스크립트 실행 → 모든 검사 통과 후 public/prototypes/urban-strike-unity 제거 → 바깥 runner가 커밋·push·Draft PR 및 큐 보고서 처리.

## 구현

- `wasm/urban-strike/rules.cpp`: 원본의 20단계, 120초/40점, 무기 3종·반동·거리 감쇠, 재장전·이동·충돌, 봇·방탄·재배치, 거점·별·점수.
- `wasm/urban-strike/scene.cpp`: 도시·인물·무기 모형과 카메라·WebGL2 그림. biathlon의 호출 표를 재사용한다.
- `src/components/games/UrbanStrikeWasm.tsx`: 첫 화면부터 전장을 연다. 첫 조작 전 시계는 기다리고, 이후 1/60초 고정 간격으로 진행한다. 드래그 이동·조준, 사격 누른 채 조준, 포인터 취소·일시정지·음소거·전체화면·단계 메뉴를 연결했다.
- WebAssembly/WebGL2 실패 또는 context loss 때 `UrbanStrike.tsx`로 돌아간다. `UrbanStrikeScene.tsx`도 남아 있다.
- 기존 문구를 `urban-strike/copy.ts`로 옮겨 두 판이 공유한다. `urban-strike` 승패 집계와 Unity 점수 조건(`unity-3d / standard / none`)을 이어 쓰고, 웹 대체판의 일반 최고 점수는 덮어쓰지 않는다. `oiyo:stages:urban-strike`, `urban_strike_muted` 키와 기록 객체 모양도 유지했다.
- 소리는 기존 사격장 효과음 모듈을 재사용했다. 사건별 소리·음소거를 새 audit으로 검사한다. 진동·화면 흔들림·몰입 모드도 공용 키트를 쓴다.

## 검사 근거

- `urban-strike-bot.test.ts`: 실제 배포용 WASM으로 20단계를 모두 이긴다. 무작위 입력의 패배도 확인한다. 봇은 상태를 읽고 일반 입력만 보내며 메모리·점수·탄약·체력을 고치지 않는다.
- `urban-strike-wasm.test.ts`: 초기 상태, 독립 탄창, 발사 간격·재장전·예비 탄약, 무기 교체, 점프, 경계·조준 제한, 결정론·종료 후 정지, 거점 75점, 벽 뒤 명중 차단.
- `urban-strike-result.test.ts`는 기존 웹판 최고 점수 보존·Unity 점수 이어 저장·승패 집계·다른 게임 격리를 검증한다. `records.test.ts` 전체와 `unity-main-shell.test.ts`도 통과했다.
- `urban-strike-sfx.audit.test.ts`와 기존 `urban-strike.test.ts`·`urban-strike.variety.test.ts`와 기록·저장 연결 시험까지 합쳐 84개 통과.
- `npm run lint`: exit 0. Astro 타입 오류 0. 기존 프로젝트의 hint는 남아 있다. 검사 기준선은 늘리지 않았다.
- `npm run validate:i18n`: exit 0. 기존 공통 번역 경고는 남아 있다.
- `npm run build`: exit 0, 2,258페이지 생성. 기존 큰 청크 경고는 남아 있다.
- C++ 포맷 정리 후 모듈을 다시 만들고 관련 시험·번역 검사·사이트 빌드를 다시 통과했다.
- 전체 Vitest는 지시대로 돌리지 않았다. 별도 `npm run type-check`는 못 돌림. 같은 `astro check`가 포함된 `npm run lint`는 통과했다.

화면은 실제 소스 컴포넌트와 WASM을 묶은 file:// 미리보기에서 확인했다. WASM fetch만 컴파일된 파일 바이트로 바꾸고 rAF를 한 프레임씩 진행했다. 실제 정적 페이지 경로의 네트워크·첫 조작 시간·터치 검증을 대신하지 않는다. 파일 미리보기에서 웹폰트를 읽지 못한 오류는 있었으며 게임 스크립트 예외는 관측되지 않았다.

- [375px 한국어](evidence/urban-strike-wasm/375-ko.png)
- [320px 한국어](evidence/urban-strike-wasm/320-ko.png)
- [320px 프랑스어](evidence/urban-strike-wasm/320-fr.png)
- [관측값과 한계](evidence/urban-strike-wasm/observations.json)

가로 넘침 0, 조작 버튼 최소 44px. `WEBGL_lose_context`로 실제 context를 잃게 한 뒤 기존 웹판이 나타나는 것을 확인했다.

## 크기 비교

| 대상 | 바이트 |
| --- | ---: |
| 옛 Unity `WebGL.wasm.unityweb` | 5,207,231 |
| 옛 Unity `Build/` 합계 | 6,490,327 |
| 옛 Unity 웹 폴더 전체 | 6,510,343 |
| 새 `core.wasm` | 31,103 |

옛 Unity 파일은 이미 압축된 배포 파일이며 새 WASM은 원본 바이트다. 새 WASM은 규칙·모형·렌더만 포함하고 React·WebGL 연결 코드·CSS는 별도다. 따라서 위 수치는 전체 첫 방문 다운로드 크기 비교가 아니다. biathlon의 WASM과 Unity 원본 프로젝트·Assets는 수정하지 않았다.

## 남은 검사와 runner 인계

`check-urban-strike-touch.mjs`는 `Input.dispatchTouchEvent`로 진짜 브라우저 터치 입력을 보낸다. 사격 길게 누르기·놓기·이동 스틱과 사격 동시 입력·취소, 6개 언어 가로 넘침, 375px/320px 화면을 검사하도록 작성했다. 문법 검사만 통과했으며 실제 실행은 못 했다. 이미 켜진 디버그 브라우저에 연결하므로 Chrome 앱을 새로 열거나 닫지 않는다. 설치된 puppeteer-core 모듈 파일을 `PUPPETEER_MODULE`에 넣는다.

```sh
/Volumes/Samsung9100Pro1TB/coding/_codex-queue/heavy-slot.sh env \
  PUPPETEER_MODULE=/path/to/puppeteer-core/lib/puppeteer/puppeteer-core.js \
  URBAN_TEST_URL=http://127.0.0.1:4344 \
  node scripts/check-urban-strike-touch.mjs
```

실제 터치가 통과하지 않아 옛 Unity 웹 빌드는 삭제하지 않았다. 모두 통과한 뒤 같은 PR에서 삭제할 수 있다. 커밋·push·PR·queue.md 수정은 하지 않았다. 큐 폴더 보고서는 바깥 runner가 이 보고서를 바탕으로 작성하면 된다.

검사용 브라우저 탭 닫기는 도구의 자동 승인 단계에서 차단됐다(승인 필요, 현재 승인 정책 never). 검사용 파일 미리보기 탭 2개가 남아 있다.
