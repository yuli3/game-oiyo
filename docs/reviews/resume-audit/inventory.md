# 단계 게임 코드 점검표

실행: `node scripts/audit-resume.mjs`. 모든 React 게임 route를 훑고 단계 UI·상수 또는 쪽의 단계 문구가 있으면 포함해요. 빠진 후보를 숨기지 않도록 전체 route 판정은 `inventory.json`에 남겨요.

이 표는 소스 검사예요. 저장 함수가 있어도 진행 판을 전부 복원한다는 뜻은 아니에요. 설정·완료 단계만 저장할 수도 있어요. 실기기 새로고침·탭 결과는 모두 **못 돌림**이에요. 같은 JSX 요소에 두 핸들러가 있는 곳은 수동 확인 후보이며, 서로 다른 요소의 클릭은 중복으로 세지 않아요. canvas의 addEventListener도 원본을 읽어야 해요.

|게임|저장·읽기 코드|같은 요소의 pointerdown+click 후보|실행 검증|범위|
|---|---|---|---|---|
|aim-trainer|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|방문 상위 5개 · 집중 검사 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|alley-appraiser|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|animal-pop|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|arrow-walk|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|avalanche-rescue|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|bakery-shelf|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|bead-parade|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|beaver-chop|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|bee-lines|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|biathlon|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|blanket-battle|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|blind-pilot|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|boba-pins|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|bobsleigh|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|boing-up|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|bokjori-run|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|bounce-down|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|bridge-walk|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|bubble-garden|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|bureom-crack|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|cable-knot|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|cake-thief|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|candy-mobile|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|carton-flip|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|cat-expedition|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|chalk-roll|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|charye-table|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|chestnut-roast|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|cloud-sculptor|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|cog-clock|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|coin-slide|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|constellation-shepherd|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|cork-spin|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|crane-count|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|crown-regions|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|cyber-highway-3d|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|daljip-fire|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|dart-drift|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|deep-photographer|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|dispatch-desk|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|doodle-line|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|dot-farm|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|dot-fishing|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|dot-tower|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|draft-manor|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|dream-elevator|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|drill-dome|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|duck-parade|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|dusk-suit|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|echo-shift|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|emotion-weather|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|etf-forge|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|fair-slice|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|finger-hockey|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|first-sunrise|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|five-letter-guess|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|fizz-fill|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|formula-lock|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|fruit-merge-drop|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|fund-tycoon|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|garden-pipes|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|glass-planet|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|gomoku|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|gondola-queue|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|gonggi-toss|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|gotgam-mobile|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|grappling-boss|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|gulp-hole|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|gumball-volley|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|holiday-ticket|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|hoop-flick|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|hotteok-flip|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|hwangtae-dry|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|ice-climb|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|ice-etch|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|ice-penguin|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|ice-road|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|ice-sledge|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|icicle-knock|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|infernal-velocity|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|ink-ecology|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|ipchun-brush|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|isometric-city|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|작업 제외|
|jachigi|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|jegi-kick|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|jelly-gates|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|juice-swipe|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|jwibul-spin|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|kimjang-salt|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|kite-duel|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|kite-tangle|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|kurodoko|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|lily-loop|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|link-duel|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|living-maze|양쪽 있음 (내용 확인 필요)|`src/components/games/LivingMaze.tsx:1081`|못 돌림|표만 작성|
|long-short-arena|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|mahjong|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|mallow-isle|양쪽 있음 (내용 확인 필요)|`src/components/games/MallowIsleScene.tsx:1291`|못 돌림|표만 작성|
|mandu-pleat|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|market-lounge|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|minesweeper|양쪽 있음 (내용 확인 필요)|`src/components/games/Minesweeper.tsx:837`|못 돌림|방문 상위 5개 · 집중 검사|
|mirror-lanterns|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|monster-interview|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|mungpungji-seal|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|museum-night|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|neol-jump|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|neon-formation|양쪽 있음 (내용 확인 필요)|`src/components/games/NeonFormationScene.tsx:290`|못 돌림|표만 작성|
|neon-survivor|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|night-checkout|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|number-boom|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|number-trail|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|odd-commute|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|ogokbap-sort|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|omission-detective|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|one-button-civ|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|orbit-gardener|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|paint-flood|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|palm-village|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|parking-out|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|parry-duel|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|patch-dungeon|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|peak-ski|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|picture-logic|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|pin-roll|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|pip-merge|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|pocket-shot|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|pond-stones|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|prism-hop|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|quake-wave-sim|양쪽 있음 (내용 확인 필요)|`src/components/games/QuakeNoodleGame.tsx:656`|못 돌림|작업 제외|
|rampart-keeper|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|reverse-dungeon|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|rink-resurface|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|roller-claim|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|rooftop-cats|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|rumor-network|양쪽 있음 (내용 확인 필요)|`src/components/games/RumorNetwork.tsx:909`|못 돌림|표만 작성|
|saealsim-roll|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|scarf-knit|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|screw-jam|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|season-workshop|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|sebae-line|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|sebaetdon-split|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|sell-the-heat|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|sentence-dungeon|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|shadow-stealth|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|sheep-herd|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|ski-jump|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|sleepy-windows|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|snack-swing|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|snow-halfpipe|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|snow-plow|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|snow-roll|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|snow-sled|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|snow-tracks|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|snowball-fight|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|snowflake-cut|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|snowman-stack|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|sofa-carry|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|speed-skate|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|방문 상위 5개 · 집중 검사 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|spider-cards|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|spin-sumo|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|star-blaster|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|stretch-bridge|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|subway-conductor|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|summit-cards|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|summon-guard|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|sun-moon|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|sunlit-glass|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|sunny-pots|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|swarm-sweeper|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|swell-rescue|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|tents-and-trees|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|방문 상위 5개 · 집중 검사|
|tidy-nook|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|tile-rummy|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|time-counsel|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|top-whip|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|toy-box-brawl|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|trap-stairs|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|trio-tray|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|true-orbit|양쪽 있음 (내용 확인 필요)|`src/components/games/TrueOrbit.tsx:862`|못 돌림|표만 작성|
|ttakji-flip|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|tteok-pound|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|tteok-slice|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|tug-of-war|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|tuho-toss|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|twin-rooms|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|typing-defense|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|방문 상위 5개 · 집중 검사|
|untranslatable-creature|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|upside-dash|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|urban-strike|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|vacuum-dash|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|veggie-lanes|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|viking-longship|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|vine-leap|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|whale-city|양쪽 있음 (내용 확인 필요)|`src/components/games/WhaleCity.tsx:1000`|못 돌림|표만 작성|
|window-plant|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|wish-lanterns|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
|yeontan-relay|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|yeot-stretch|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|yongal-scoop|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성 · Unity 본편은 읽기만/웹 빠른 놀이 구분|
|yut-nori|양쪽 있음 (내용 확인 필요)|같은 JSX 요소 없음|못 돌림|표만 작성|
