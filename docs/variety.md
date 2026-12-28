# 판마다 새 판 (variety) 진행표

세운 님 기준 (2026-12-26): "모든 게임이 다 그래요. 계속 랜덤하게, 점점 어렵게, 다양한 요소들 만들어두면 좋아요."

## 규칙

- 단계 곡선(1단계 쉬움 → 마지막 단계 어려움)은 그대로 두고, **각 단계의 배치는 시작할 때마다 새로 굴린다.**
- 단계 생성기는 `(stage, variant)`를 받는다. `variant = 0`은 원래 고정 판(테스트·옛 기록용), 그 밖의 값은 `mixSeed`로 단계 씨앗에 섞는다 (`src/lib/games/stage-variety.ts`).
- 화면은 `rollStage(buildStage, s)`로 판을 받는다. 생성기가 공정한 판을 못 찾고 예외를 내면 원래 판으로 돌아간다.
- 무작위 판이 원래 판보다 덜 공정해질 수 있는 게임은 생성기를 `rollFair`로 감싸 시험과 같은 기준을 통과한 판만 쓴다.
- 게임마다 `<slug>.variety.test.ts`가 그 게임의 봇 시험을 무작위 판으로 한 번 더 돌린다. 새로 바꾼 게임도 같은 파일을 만든다.
- 접힌 단계 목록 옆에는 `StageCount`(「3 / 30 · ✓5」)를 붙여 단계 수가 늘 보이게 한다.
- Unity 3D 본편이 있는 게임은 웹(빠른 플레이)만 바뀐다. Unity 쪽은 맥에서 따로.

## 끝난 게임 (174)

scrap-knights(고철 기사단, 새 게임: 12구역, 원정마다 seed로 컨테이너 벽·고철 더미·적 수·위치·부품을 새로 뽑음, 적 수와 부품 등급이 구역마다 오름, 봇 시험 `scrap-knights.test.ts`), deep-probe(심해 탐사정, 새 게임: 30단계, 잠수마다 바닥·일감·변수·생물을 seed로 새로 뽑음, 봇 시험은 구역별 `deep-probe-*-bot.test.ts`), peak-ski(진짜 산 스키: 코스 3 × 10단계, 탈 때마다 기문 새로 배치), snowy-slide(10 → 30단계: 1~10은 손으로 만든 판을 매번 돌리거나 뒤집고, 11~30은 매번 새로 생성, 최단 3 → 8수), avalanche-rescue, bee-lines, biathlon, bobsleigh, boing-up, candy-mobile, carton-flip, charye-table, cog-clock, coin-slide, cork-spin, dart-drift, dispatch-desk, fair-slice, fizz-fill, garden-pipes, gonggi-toss, gotgam-mobile, hoop-flick, ice-climb, icicle-knock, juice-swipe, kimjang-salt, kite-tangle, lawn-glide, mandu-pleat, ogokbap-sort, ondol-flue, palm-village, pip-merge, rink-resurface, scarf-knit, sebaetdon-split, sell-the-heat, sheep-herd, ski-jump, sleepy-windows, snack-swing, sofa-carry, stretch-bridge, sun-moon, ttakji-flip, tug-of-war, twin-rooms, upside-dash, window-plant, wish-lanterns, yeontan-relay, bureom-crack, crane-count, ice-sledge, neol-jump, top-whip, tteok-slice, tuho-toss, parry-duel, pond-stones, vine-leap

두 번째 묶음 (2026-12-26): minesweeper(30단계 매번 새 지뢰판, 같은 크기·논리로만 풀림), tents-and-trees(50단계 매번 돌리기·뒤집기 8가지, 답 하나 유지, 저장에 `stageVariant`), kurodoko(단계마다 미리 찾은 판 12개: 같은 크기, 단서 수 ±1, 답 하나), five-letter-guess(다시 하면 새 단어, 기회 수 곡선 그대로), tile-rummy(리그 단계마다 검증된 판 6개: 가장 강한 봇은 이기고 6단계부터 약한 봇은 짐), paint-flood, summit-cards, formula-lock, lily-loop, bokjori-run, jwibul-spin, snow-roll, sebae-line, bubble-garden, snow-sled, alley-appraiser, trap-stairs, beaver-chop, blanket-battle, bounce-down, cable-knot, cake-thief, daljip-fire, duck-parade, gondola-queue, gulp-hole, holiday-ticket, hwangtae-dry, ice-road, mungpungji-seal, night-checkout, number-boom, odd-commute, parking-out, prism-hop, roller-claim, rooftop-cats, screw-jam, trio-tray, vacuum-dash, veggie-lanes, bridge-walk, chestnut-roast, summon-guard, toy-box-brawl

세 번째 묶음 (2026-12-26): 판을 미리 구워 둔 9개는 판을 좌우로 뒤집거나(bead-parade, boba-pins, chalk-roll, pin-roll, pocket-shot), 줄 순서를 뒤집거나(gumball-volley), 상하좌우로 뒤집거나(sunny-pots, jelly-gates), 선반 순서·과자 종류를 섞는다(bakery-shelf). 변형마다 봇이 원래 판만큼 이기고 원래 판에서 진 무작위 봇은 그대로 지는지 미리 확인해서, 통과한 변형만 단계별 표(`<X>_VARIANTS`)에 넣었다. crown-regions·draft-manor(오늘의 판 말고는 매번 새로 생성), arrow-walk·number-trail, picture-logic(그림 위아래 뒤집기), spider-cards(풀이기가 뒤집은 배치도 푸는 17판만 열 순서 뒤집기), snow-plow·snow-tracks(상하좌우 뒤집기, 최단 수 그대로), sunlit-glass, patch-dungeon, one-button-civ, omission-detective, tidy-nook, monster-interview, time-counsel

네 번째 묶음 (2026-12-26): mirror-lanterns·ice-penguin·ice-etch(상하좌우 뒤집기, 빛·미끄럼 규칙이 대칭이라 최소 수 그대로, 공용 `flipGrid`), first-sunrise(해가 위로 떠야 해서 좌우만), snowflake-cut(매번 새 종이), untranslatable-creature(매번 새 가락), snowball-fight(언덕·요새 모양도 매번 새로), typing-defense(매번 다른 단어 낙하)

다섯 번째 묶음 (2026-12-26): 손으로 짠 퍼즐 cloud-sculptor·constellation-shepherd(3×3 판 8방향 돌리기·뒤집기), doodle-line(적이 위에서 내려와 좌우만), blind-pilot(날개 좌우), rampart-keeper(매번 새 공격 순서), snowman-stack(흔들림·바람 시작점), ipchun-brush(획 순서 시작점, 기준 다시 잼), jachigi(바람 방향·가지·도랑 위치), hotteok-flip(뜨거운 칸 위치). rampart-keeper·snowman-stack은 봇이 원래만큼 깨고 약한 봇은 지는 변형만 표(`RAMPART_VARIANTS`, `SNOWMAN_VARIANTS`)에 넣음. 뒤집기 퍼즐은 `variety-search.ts`로 최단 풀이 길이·개수가 원래와 같은지 확인.

여섯 번째 묶음 (2026-12-26): 타이밍 게임 speed-skate·saealsim-roll·yeot-stretch·yongal-scoop·snow-halfpipe. 단계 곡선은 두고 박자·온도·흔들림 같은 수치를 판마다 몇 % 흔든다(공용 `wobble`). 기준 점수는 다시 재고, 정밀 봇은 별 셋, 사람 같은 봇은 이기고, 대충·가만히 봇은 지는 변형만 단계별 표(`*_VARIANTS`)에 넣었다.

일곱 번째 묶음 (2026-12-26): neon-formation(편대 모양 넷·워든 자리·급강하 순서), infernal-velocity(악마 순서·나오는 방향), long-short-arena(단계 차트의 추세·뉴스는 두고 잔물결만 새로, 교훈대로 하면 깨지고 사후 최적이 목표의 3배 넘는 차트만 `LS_VARIANTS`), isometric-city(시작 도시를 8방향으로 뒤집기·돌리기).

여덟 번째 묶음 (2026-12-27): urban-strike(판마다 적 분대의 출발 지점·이름·교전 거리·속도·사격 박자를 섞음, 작전 난이도는 그대로), mallow-isle(「새 섬」마다 언덕 자리가 바뀌고 처음 정원이 돌아감, 첫 방문 섬은 원래 그대로).

아홉 번째 묶음 (2026-12-27): grappling-boss(싸울 때마다 고리 자리 흔들기·가끔 좌우 뒤집기). 손 퍼즐은 새 판 생성기 `puzzle-forge.ts`로: ink-ecology·museum-night(무작위 시작판에서 원래 단계와 같은 최단 수·풀이 하나인 판을 찾음, 못 찾으면 박물관은 원래 판을 좌우로 뒤집음), sentence-dungeon·deep-photographer·dream-elevator(판 공간이 작아 같은 최단 수·풀이 하나인 판을 모두 만들어 두고 고름, 문장 던전 4단계처럼 그런 판이 하나뿐이면 원래 판), glass-planet·reverse-dungeon(정육면체 대칭 48가지로 돌리기·뒤집기, 최단 수와 풀이 개수가 그대로).

열 번째 묶음 (2026-12-27, 단계 없던 게임): hitori(퍼즐 1개를 돌리기만 하던 것 → 판마다 새 판, 답 하나인 판만, 단계 1~2는 5칸 · ~6은 6칸 · ~12는 7칸 · 13부터 8칸, 검은 칸 비율도 조금씩 늘어남), light-up(퍼즐 1개뿐이던 것 → 판마다 새 판, 답 하나, 6→10칸, 단계가 오를수록 숫자 단서를 더 지움, 숫자 없는 벽 추가). 생성기 `logic-forge.ts`, 다 풀면 다음 단계, 「새 퍼즐」은 같은 단계의 다른 판.

열한 번째 묶음 (2026-12-27): quiet-hunt·screen-kingdom·subway-conductor(손으로 만든 판 4개 중 하나를 고르던 다섯 칸 퍼즐, 링크에 시드가 없으면 늘 같은 판 → 첫 방문은 새 판, 「다음」마다 필요한 수가 3→4→5→6으로 늘고 답이 하나뿐인 판만). 공용 `strip-forge.ts`: 시드 1000 미만은 원래 판(옛 링크·시험), 이상은 `1000 + 판묶음×64 + 단계`.

열두 번째 묶음 (2026-12-27): emotion-weather(열한 번째와 같은 다섯 칸 퍼즐, `strip-forge.ts`로 3→6수), border-inspector(웹 빠른 플레이: 늘 같던 신청자 8명 → 근무마다 새 신청자·나라·번호·위조, 근무를 마치면 다음 날: 인원 6→14명, 허용 경고 4→3→2, 날짜는 며칠 차이·번호는 한 자리·이름은 한 글자만 다르게. 시드 없이 부르면 원래 연습 근무). Unity 3D 본편은 그대로.

원래 판마다 무작위라 손댈 것 없음 (확인 2026-12-26): cat-expedition, jegi-kick, tteok-pound, spin-sumo, link-duel, yut-nori, kite-duel, finger-hockey, swarm-sweeper, dot-farm, dot-fishing, shadow-stealth

## 남은 단계식 게임 (0)

단계 목록은 있지만 아직 고정 판이거나, 이미 무작위인지 확인이 필요한 게임. 생성기 모양이 제각각이라 한 게임씩 본다.

없음

확인만 한 것:
- 원래 무작위라 할 일 없음(확인함): animal-pop(새 판마다 암호 난수), sushi-conveyor(손님·주문 난수), neon-survivor(적·강화 카드 난수).
- 일부러 고정: advent-puzzles(날짜별 같은 퍼즐을 모두가 푸는 달력), season-workshop(절기 날짜 따라 가는 방치형).
- aim-trainer: 원래 실시간 무작위(과녁 위치·움직임). 30단계는 모드·난이도·목표 등급이 오르는 곡선.

## 단계 체계가 없는 게임 (147)

보드게임·카드게임(원래 판마다 다름), 도구(주사위·추첨), 퀴즈, 끝없는 아케이드가 섞여 있다. "점점 어렵게"가 필요한 것부터 단계·난이도 곡선을 넣는다.

achievements, balance-game, ball-drop, beat-slice-3d, belt-factory, blackjack, blackout-courier, block-burst, brick-breaker, candle-sacrifice, card-surge, card-village, cat-fishing, cave-dash, chaos-kitchen, charge-climb, checkers, cheese-factory, chef-physics, chess, chrono-detective, cosmic-flight, cosmic-merge, cozy-glider, cyber-highway-3d, cyber-track, delay-cursor, dice-roller, domino-logic, dominoes, dot-dungeon-rogue, dot-miner, dot-pet, dot-runner, dot-tower, drill-dome, dusk-suit, echo-shift, emberdeep, etf-forge, failure-eater, firefly-choir, five-dice, four-in-a-row, frame-weaver, freecell, fruit-merge-drop, fund-tycoon, game-2048, ghost-composer, gomoku, gravity-atlas, gravity-garden, gravity-roller-3d, grid-clear, hanja-quiz, hanyang-timeslip, harbor-blocks, hearts-game, heat-ring-city, hop-across-3d, iron-tempest, janggi, kingdom-tiles, korean-history-quiz, last-pixel, late-press, letter-swap, liar-onephone, line-surf, living-maze, lostark-ajae-pattern, lotto-generator, mahjong, marble-maze, marble-roll-3d, market-lounge, market-mercenaries, market-oracle, maze, mech-grid-tactics, memory-card-game, memory-palace-thieves, merge-cottage, mini-golf-3d, narrator-door, neon-katana, night-horde, number-guessing, orbit-gardener, orbital-defense-3d, orbital-flight-3d, paper-flight-3d, peak-ski, pocket-pet, potion-bench, pressure-wash-3d, puzzle-15, retro-highway-3d, reversi, rhythm-tap, rivals-mind, road-weaver, rule-blocks, rumor-network, run-a-business, satchel-crawl, shadow-dodge, shield-isle-tactics, skyward-atlas, slot-rogue, snake-game, solitaire, space-pinball-3d, spatial-memory, spirit-vale, stack-tower-3d, stack-tower, star-blaster, sticker-cozy, subway-runner, subway-sketch, sudoku, swat-breach, swell-rescue, texas-holdem, tier-list, time-loop-rescue, torch-expedition, tower-deck-rogue, true-orbit, truss-bridge, two-hands, unseen-boss, viking-longship, village, voxel-runner-3d, water-sort, whack-a-mole, whale-city, wheel-spinner, windward-horizons, word-groups, word-waffle, word-warmth, world-geography-quiz
