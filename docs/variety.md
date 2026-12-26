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

## 끝난 게임 (106)

deep-probe(심해 탐사정, 새 게임: 30단계, 잠수마다 바닥·일감·변수·생물을 seed로 새로 뽑음, 봇 시험은 구역별 `deep-probe-*-bot.test.ts`), peak-ski(진짜 산 스키: 코스 3 × 10단계, 탈 때마다 기문 새로 배치), snowy-slide(10 → 30단계: 1~10은 손으로 만든 판을 매번 돌리거나 뒤집고, 11~30은 매번 새로 생성, 최단 3 → 8수), avalanche-rescue, bee-lines, biathlon, bobsleigh, boing-up, candy-mobile, carton-flip, charye-table, cog-clock, coin-slide, cork-spin, dart-drift, dispatch-desk, fair-slice, fizz-fill, garden-pipes, gonggi-toss, gotgam-mobile, hoop-flick, ice-climb, icicle-knock, juice-swipe, kimjang-salt, kite-tangle, lawn-glide, mandu-pleat, ogokbap-sort, ondol-flue, palm-village, pip-merge, rink-resurface, scarf-knit, sebaetdon-split, sell-the-heat, sheep-herd, ski-jump, sleepy-windows, snack-swing, sofa-carry, stretch-bridge, sun-moon, ttakji-flip, tug-of-war, twin-rooms, upside-dash, window-plant, wish-lanterns, yeontan-relay, bureom-crack, crane-count, ice-sledge, neol-jump, top-whip, tteok-slice, tuho-toss, parry-duel, pond-stones, vine-leap

두 번째 묶음 (2026-12-26): minesweeper(30단계 매번 새 지뢰판, 같은 크기·논리로만 풀림), tents-and-trees(50단계 매번 돌리기·뒤집기 8가지, 답 하나 유지, 저장에 `stageVariant`), kurodoko(단계마다 미리 찾은 판 12개: 같은 크기, 단서 수 ±1, 답 하나), five-letter-guess(다시 하면 새 단어, 기회 수 곡선 그대로), tile-rummy(리그 단계마다 검증된 판 6개: 가장 강한 봇은 이기고 6단계부터 약한 봇은 짐), paint-flood, summit-cards, formula-lock, lily-loop, bokjori-run, jwibul-spin, snow-roll, sebae-line, bubble-garden, snow-sled, alley-appraiser, trap-stairs, beaver-chop, blanket-battle, bounce-down, cable-knot, cake-thief, daljip-fire, duck-parade, gondola-queue, gulp-hole, holiday-ticket, hwangtae-dry, ice-road, mungpungji-seal, night-checkout, number-boom, odd-commute, parking-out, prism-hop, roller-claim, rooftop-cats, screw-jam, trio-tray, vacuum-dash, veggie-lanes, bridge-walk, chestnut-roast, summon-guard, toy-box-brawl

## 남은 단계식 게임 (78)

단계 목록은 있지만 아직 고정 판이거나, 이미 무작위인지 확인이 필요한 게임. 생성기 모양이 제각각이라 한 게임씩 본다.

advent-puzzles, aim-trainer, animal-pop, arrow-walk, bakery-shelf, bead-parade, blind-pilot, boba-pins, cat-expedition, chalk-roll, cloud-sculptor, constellation-shepherd, crown-regions, deep-photographer, doodle-line, dot-farm, dot-fishing, draft-manor, dream-elevator, finger-hockey, first-sunrise, glass-planet, grappling-boss, gumball-volley, hotteok-flip, ice-etch, ice-penguin, infernal-velocity, ink-ecology, ipchun-brush, isometric-city, jachigi, jegi-kick, jelly-gates, kite-duel, link-duel, long-short-arena, mallow-isle, mirror-lanterns, monster-interview, museum-night, neon-formation, neon-survivor, number-trail, omission-detective, one-button-civ, patch-dungeon, picture-logic, pin-roll, pocket-shot, rampart-keeper, reverse-dungeon, saealsim-roll, season-workshop, sentence-dungeon, shadow-stealth, snow-halfpipe, snow-plow, snow-tracks, snowball-fight, snowflake-cut, snowman-stack, speed-skate, spider-cards, spin-sumo, sunlit-glass, sunny-pots, sushi-conveyor, swarm-sweeper, tidy-nook, time-counsel, tteok-pound, typing-defense, untranslatable-creature, urban-strike, yeot-stretch, yongal-scoop, yut-nori

아직 안 한 이유가 정해진 것:
- 판 생성에 몇 초~수십 초가 걸려 판을 미리 구워 둔 게임(bead-parade, boba-pins, chalk-roll, gumball-volley, pin-roll, pocket-shot, sunny-pots, bakery-shelf, jelly-gates): 판을 더 구워 넣거나 좌우 뒤집기처럼 가벼운 변형으로.
- 손으로 짠 판뿐이라 씨앗이 없는 게임(hotteok-flip, jachigi, snow-halfpipe, tidy-nook, snowman-stack, rampart-keeper 등): 판 생성기부터 필요.
- aim-trainer, urban-strike, grappling-boss, mallow-isle: 원래 실시간 무작위(과녁·적 위치)라 판 고정 문제가 아님. 남은 일은 단계별 변주.

## 단계 체계가 없는 게임 (154)

보드게임·카드게임(원래 판마다 다름), 도구(주사위·추첨), 퀴즈, 끝없는 아케이드가 섞여 있다. "점점 어렵게"가 필요한 것부터 단계·난이도 곡선을 넣는다.

achievements, balance-game, ball-drop, beat-slice-3d, belt-factory, blackjack, blackout-courier, block-burst, border-inspector, brick-breaker, candle-sacrifice, card-surge, card-village, cat-fishing, cave-dash, chaos-kitchen, charge-climb, checkers, cheese-factory, chef-physics, chess, chrono-detective, cosmic-flight, cosmic-merge, cozy-glider, cyber-highway-3d, cyber-track, delay-cursor, dice-roller, domino-logic, dominoes, dot-dungeon-rogue, dot-miner, dot-pet, dot-runner, dot-tower, drill-dome, dusk-suit, echo-shift, emberdeep, emotion-weather, etf-forge, failure-eater, firefly-choir, five-dice, four-in-a-row, frame-weaver, freecell, fruit-merge-drop, fund-tycoon, game-2048, ghost-composer, gomoku, gravity-atlas, gravity-garden, gravity-roller-3d, grid-clear, hanja-quiz, hanyang-timeslip, harbor-blocks, hearts-game, heat-ring-city, hitori, hop-across-3d, iron-tempest, janggi, kingdom-tiles, korean-history-quiz, last-pixel, late-press, letter-swap, liar-onephone, light-up, line-surf, living-maze, lostark-ajae-pattern, lotto-generator, mahjong, marble-maze, marble-roll-3d, market-lounge, market-mercenaries, market-oracle, maze, mech-grid-tactics, memory-card-game, memory-palace-thieves, merge-cottage, mini-golf-3d, narrator-door, neon-katana, night-horde, number-guessing, orbit-gardener, orbital-defense-3d, orbital-flight-3d, paper-flight-3d, peak-ski, pocket-pet, potion-bench, pressure-wash-3d, puzzle-15, quiet-hunt, retro-highway-3d, reversi, rhythm-tap, rivals-mind, road-weaver, rule-blocks, rumor-network, run-a-business, satchel-crawl, screen-kingdom, shadow-dodge, shield-isle-tactics, skyward-atlas, slot-rogue, snake-game, solitaire, space-pinball-3d, spatial-memory, spirit-vale, stack-tower-3d, stack-tower, star-blaster, sticker-cozy, subway-conductor, subway-runner, subway-sketch, sudoku, swat-breach, swell-rescue, texas-holdem, tier-list, time-loop-rescue, torch-expedition, tower-deck-rogue, true-orbit, truss-bridge, two-hands, unseen-boss, viking-longship, village, voxel-runner-3d, water-sort, whack-a-mole, whale-city, wheel-spinner, windward-horizons, word-groups, word-waffle, word-warmth, world-geography-quiz
