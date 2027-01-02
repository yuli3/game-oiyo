# Blocky Blasty 독립 검수 — 2027-01-02

대상: `codex/blocky-blasty`, `de2f6efb0f46ee1161e80b23ebf9be9ae27e6c0f`, PR378, Pages preview. 제작자 `codex:game-oiyo`, 검수자 `독립검수세션`. 제작자 해설이나 자체점수를 합격 근거로 사용하지 않았다. **현행 정본 판정 불합격: 64.95/100, 최저 칸40; 스튜디오16/30.** 점수를 올리기 위해 해당 없음 처리·가중치 재분배·임계값 변경하지 않았다. 실제 조작 품질과 정본/승인기획 충돌은 아래에서 구별한다.

## 우선 결함

1. **P1 — 결과의 모달 포커스가 순위 등록을 막음.** BlockyBlasty.tsx:236의 효과가 paused와 result 모두에서 overlay 내부 세 버튼에 Tab을 가둔다. nickname/등록 폼은 overlay 밖이다. 결과에서 Tab9회: `새 판 시작→친구에게 점수 도전→모드 선택` 반복; `#bb-name`에 도달하지 못했다. 320/390/430 새 컨텍스트에서 재현. 수동공유 fallback 입력도 같은 문제가 있다. 접근성 모달 범위/실제 의미를 맞추고 결과 아래 폼까지 키보드 이동을 보장해야 한다. 부모 세션에 즉시 전달했으며 수정본 재검수는 부록에 별도 기록한다. 대상 HEAD 판정에는 원래 결함을 남긴다.
2. **기준 미충족 — 에셋.** sprites 폴더는 keyart.webp·tile-neutral.webp·출처JSON뿐이다. 게임 타이틀에 keyart를 쓰지 않고, 판은 Graphics wells, 주요 타일은 한 장 texture tint. 효과 sheet와4프레임 주요 동작 없음. 정본 A1의 판배경+오브젝트+이펙트sheet 요건, quality assets100/70 조건을 충족하지 않는다. texture 자체의 비율·색·질감은 일관되고 화면은 또렷하다.
3. **검증 공백 — 사운드/실기기/게임별 성능.** 7개 공용 효과음 연결은 소스로 확인했으나 직접 청취·클리핑/딸깍/음량 감사는 하지 않았다. BGM 없음. 실물 iOS/Android·진동·실측100ms/프레임 시간 미관측. LH CI는 성공했지만 lighthouserc.json은 대표15경로의 desktop preset이며 Blocky Blasty가 없다. 이 게임 mobile성능0.8을 입증하지 않는다.
4. **추가 부족 — 현대적 반전·메타·계측.** surprise/twist 관측 없음. 증강8+/혼돈3+/칭호3단계 없음. game_end는mode/score/moves이며 정본P1 result/duration 부재. 증강 배제는 승인 작업지시서에 명시되어 있으므로 단순 구현 실수와 구분한다.

## 독립 관측

- 실제 Chrome headless 모바일 에뮬레이션. 첫 스크립트: 시작→키보드1/Enter→40점→리로드 뒤 이어하기 제공. JS exception0, 예상 preview API503 리소스 console error2. 이는 렌더 오류와 별개다.
- 실제 touch tap으로 트레이선택→보드배치60수 완료. 4,930점/22줄; 소스 `bbBot(seed)`가 준 합법 수열을 입력했으며 `bbReplay`/최종점수4,930 일치. 9수520점에서 리로드/이어하기 후520 복원. 자동 봇 계산을 플레이 관측으로 위장하지 않았고, 모든 움직임은 브라우저 터치 입력을 거쳤다.
- 재시작 한 번으로 play/0점. 다음 고스트는 `이전의 나`라고 정확히 표시. 공개 랭킹 부재 시 개인고스트를 쓰는 경로 관측. 공유 버튼 `링크를 복사했어요` 표시. 받은 링크의 상대 컨텍스트 전체 흐름은 독립 미관측.
- fresh320/390/430과375 play/result screenshot 육안 확인. 가로넘침 없음, 읽을 수 없는 글자/잘림/기형/검은 띠 없음. resize직후 캡처 한 장에서 타일링 잔상이 있었으나 새 컨텍스트 재현에서 사라져 Chrome compositor 캡처 artifact로 제외했다(`result320.png` 대신 `fresh-result320.png`를 유효 증거로 사용).
- 320폭 canvas296px, 셀 pitch296×60/512=34.69px;375폭 canvas351px, pitch41.13px. 트레이 선택영역/메뉴는 큰 목표이나 판의 탭 방식은 정본T1 44px에 미달. 8열과320viewport의 구조적 충돌 및 보조drag 방식 존재를 구분한다.

## 기록·순위 신뢰

규칙은seeded PRNG/shuffle bag, placement/score/replay가 순수 함수다. 서버는 점수 숫자를 믿지 않고 KST당일/전일 seed+move를 재생하며 over상태를 요구한다. 잘못된move·미완료·분량·별명·동일출처 검사가 있고 GET공개목록에서pid를 제거한다. 공유고스트는 신원미검증, 봇은모의플레이라고 COPY에 표기되어 실제 사람 점수로 위장하지 않는다.

이 검증은 **합법 replay 검증**이며 인간 플레이 인증/부정행위 방지/고유사용자 인증이 아니다. 누구나 합법봇수열을 생성할 수 있다. KV read-modify-write는 동시 기록 유실 위험이 있고 하루160 write budget이 전 사용자 공용이다. 코드는 casual/no prizes/best-effort로 명시한다. 이 제한을 숨겨 공정한 상금경기 수준이라고 부르면 안 된다.

진행저장은 신규v1키에move기반으로하고 복원시 replay검증. PB는free 키와seed/난이도/assist cohort분리, daily/duel60수는같은cohort, 기존게임 저장키 덮어쓰기 없음. 종료시조건부PB·개인고스트·daily streak·arcade pass 연결 소스 확인 및실제PB 저장 관측. 종료화면 자체는reload시 복원되지 않고 best만 남는다. 운영랭킹 POST/동시성/실제 productionKV 읽기는 미관측. 모든검수 브라우저는POST를차단했다.

## hard 판정의 근거와 한계

세부 JSON의 hard_notes가 정본이다. HG-secret/fact/rights/broken은 **검수한 추가 코드/공개화면 범위**에서 문제 미발견; 광범위 보안감사를 뜻하지 않는다. 출처JSON은 자체 image_gen prompt/tool/date를 기록한다. H-console은JS exception0기준통과, 예상503네트워크오류까지문자그대로 포함하면 환경상예외판정이필요하다. H-art-defect는fresh화면관측범위통과.

H-ci는 독립 `gh pr checks378`에서 Validate/build/type/4unit샤드/Bot clear/대표LH SUCCESS를직접읽었다(실행52913011242, LH52913011269). 중복full lint/build/test를돌리지않았다. 제작자 docs/reviews의과거실패/재실행보고는분리해서참조했으며,제작자 숫자를독립실측으로인용하지않았다.

**H-boots 미입증**: 독립full-run/입력/모바일관측은있으나정본 check.mjs 정확한명령일괄은미실행. JSON false는boot고장발견이아니라필수증거미입증이다.

**H-stages 문자그대로미달/승인스펙충돌**: 정본rubrics.json은10~50스테이지와전부bot클리어를hard로요구한다. 승인G1/G2/G3작업지시서는8×8자유/오늘/고스트60수블록퍼즐을명시하고증강/부스터를경쟁에서쓰지않는다.이게임에는stage가없다.이것을임의면제해hard0로만들수없다.스튜디오M축증강/혼돈기준도동일한충돌이있다.사용자/정본관리자의명시적해결이필요하며이검수자가기준을고치지않았다.

스튜디오블로커 A1은판배경/이펙트sheet부재, T1은cell pitch44미달과P1. A6출처/E1Pixi/L1순수로직테스트/L2결정론소스확인. Q1원작이름/상표검색근거는미관측이라무결함확정하지않는다. G0승인work-order열람,별도concept결재원문독립미확인. G1실행가능성강함이나T1문제, G2아트1<2, G3총16/30및M/T최소미달, G4라이브2주지표/실기기미관측.

## 점수

|항목|점수|핵심 근거|
|---|---:|---|
|variety|70|셔플백/여러seed, 새규칙/진행난도 부재|
|combo-rhythm|70|콤보 있음, 타이밍판정 없음|
|twist|40|현대반전 미관측|
|versus|90|큰 점수/동일seed공유/개인고스트; 결과카드 없음|
|sound-audit|40|7cue연결, BGM/직접감사 없음. 측정실패라는 뜻 아님|
|feel|78|실제60수/즉시재시작, 손맛연출코드; 실물/지연 미측정|
|identity|75|일관 도자기타일, 깔끔한 추상퍼즐; 대표시안급 개성 약함|
|assets|40|단일타일texture,4프레임동작 없음|
|loop|90|한판/저장/PB/재시작; 순위키보드 결함|
|hook-spread|85|같은판 친구점수대결 고리|
|court|40|독립검수 출시보류, 실제6배심/court 미실행|
|perf|40|게임별mobileLH/3초first-input 근거 미관측|

스튜디오 A1/E2/L3/R2/F2/X2/T1/M0/I2/P1=16/30. I2는6COPY세트소스검토이며fr/es 실제모바일조작미관측이라3점을줄수없다. 점수는제작자설명대신본관측과소스에의한참고판정이며사운드/성능의미관측공백을좋다고추정하지않았다.

## 파일

`scorecard.json` 공식형식채점표+hard별근거. `browser-first.json`, `browser-full.json`, `edge.json`, `drag.json` 독립관측. `title375.png`, `mid375.png`, `play375.png`, `result375.png`, `fresh-result{320,390,430}.png`, `ghost430.png`, `drag320.png` 독립캡처. `browser.cjs`, `full.cjs`, `edge.cjs`, `drag.cjs` 재현스크립트. 실제운영메시지/배포/시트쓰기/코드수정/운영quality장부기록 없음.

## 부록 — 부모 세션 로컬 P1 수정 재검수

로컬 `http://127.0.0.1:4329/ko/blocky-blasty/` 수정본을 별도로 관측했다. 결과를 nonmodal region으로 만들고 pause에만 focus trap을 적용한 수정이다. 320×844 새 컨텍스트에서59수까지 합법 저장fixture를복원한후최종1수를실제터치로놓아result로진입했다. Tab순서가새판→공유→모드→`bb-name`→오늘의점수등록→순위summary→게임방법summary로진행해**P1해결을확인**했다. 가로넘침false. `edge-fixed.json`, `fixed-result320.png`, `fix-recheck.json`에별도기록한다. 원본HEAD 채점표를소급덮어쓰지않았고85점/정본충돌/에셋/소리/성능공백은이수정으로해결되지않는다.

추가독립관측: 320×812에서CDP실제touchStart/move12회/end로트레이타일을보드위로드래그했다. 손가락위미리보기와합법배치가작동하여slot0,(0,0),40점을저장했다(`drag.json`, `drag320.png`). 실물기기관측은아니다.
