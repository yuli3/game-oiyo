import { performance } from 'node:perf_hooks';
import { mkdirSync, writeFileSync } from 'node:fs';
import { playTents, playMinesweeper, playAim, AIM_BOTS, percentile } from '../src/lib/games/ai/difficulty-autoplay';
import { TENTS_STAGE_COUNT, tentsStagePuzzle } from '../src/lib/games/tents-stages';
import { MINESWEEPER_STAGE_COUNT, createMinesweeperStageBoard, minesweeperStageDifficulty } from '../src/lib/games/minesweeper-stages';
import { AIM_COURSE, aimCourseTarget } from '../src/lib/games/aim-trainer';
import { sampleVariants } from '../src/lib/games/stage-variety';

const count = Number(process.env.AUTOPLAY_SAMPLES ?? 100);
if (!Number.isInteger(count) || count < 8 || count > 10000) throw new RangeError('AUTOPLAY_SAMPLES: 8..10000');
const seeds = [0, ...sampleVariants(count - 1, 15)];
interface SweepRow {
  game: string;
  stage: number;
  runs: number;
  passed: number;
  successPct: number;
  cpuMedianMs: number;
  cpuP95Ms: number;
  workMedian: number;
  workP95: number;
  mode?: string;
  difficulty?: string;
  target?: number;
}
const rows: SweepRow[] = [];
const failures: object[] = [];
const summary = (game: string, stage: number, passed: number, times: number[], work: number[], extra = {}) => {
  rows.push({ game, stage: stage + 1, runs: count, passed, successPct: passed / count * 100,
    cpuMedianMs: percentile(times, 0.5), cpuP95Ms: percentile(times, 0.95), workMedian: percentile(work, 0.5), workP95: percentile(work, 0.95), ...extra });
};
for (let stage = 0; stage < TENTS_STAGE_COUNT; stage++) {
  const times: number[] = [], work: number[] = [];
  let passed = 0;
  for (const seed of seeds) {
    const variant = seed % 8;
    const puzzle = tentsStagePuzzle(stage, variant);
    const start = performance.now();
    const play = playTents(puzzle, seed);
    times.push(performance.now() - start); work.push(play.moves);
    if (play.status === 'won') passed++;
    else failures.push({ game: 'tents', stage: stage + 1, seed, variant, status: play.status });
  }
  summary('tents', stage, passed, times, work);
}
console.log('tents finished');
for (let stage = 0; stage < MINESWEEPER_STAGE_COUNT; stage++) {
  const times: number[] = [], work: number[] = [];
  let passed = 0, unverified = 0;
  for (const seed of seeds) {
    const start = performance.now();
    const generated = createMinesweeperStageBoard(stage, seed);
    const play = playMinesweeper(generated.board, minesweeperStageDifficulty(stage).mineCount);
    times.push(performance.now() - start); work.push(play.moves);
    if (!generated.verified) unverified++;
    if (play.status === 'won') passed++;
    else failures.push({ game: 'minesweeper', stage: stage + 1, seed, status: play.status });
  }
  summary('minesweeper', stage, passed, times, work, { unverified });
  console.log(`minesweeper ${stage + 1}: ${passed}/${count}`);
}
for (let stage = 0; stage < AIM_COURSE.length; stage++) {
  for (const [name, bot] of Object.entries(AIM_BOTS)) {
    const times: number[] = [], scores: number[] = [];
    let passed = 0;
    for (const seed of seeds) {
      const start = performance.now();
      const play = playAim(AIM_COURSE[stage], seed, bot);
      times.push(performance.now() - start); scores.push(play.score);
      if (play.passed) passed++;
      else if (name === 'ceiling') failures.push({ game: 'aim', stage: stage + 1, seed, score: play.score });
    }
    summary(`aim-${name}`, stage, passed, times, scores, { ...AIM_COURSE[stage], target: aimCourseTarget(AIM_COURSE[stage]), simulatedSeconds: 30 });
  }
}
const result = { samplesPerStage: count, seedSalt: 15, seeds, field: { width: 375, height: 300 }, rows, failures };
mkdirSync('docs/reviews/autoplay-difficulty', { recursive: true });
writeFileSync('docs/reviews/autoplay-difficulty/results.json', JSON.stringify(result, null, 2) + '\n');
console.log(`saved: ${rows.length} rows, ${failures.length} failures`);

const fixed = (value: number) => value.toFixed(3);
const tables = ['# 단계별 자동 플레이 측정', '',
  `단계마다 ${count}회. 씨앗은 results.json의 seeds에 있어요. CPU 시간은 이 맥에서 잰 값이며 사람의 풀이 시간이 아니에요.`, '',
  '## 텐트와 나무 · 지뢰찾기', '',
  '텐트의 작업 수는 탐색한 자리 수, 지뢰찾기의 작업 수는 공개 힌트로 연 칸·깃발 수예요. 지뢰찾기 시간에는 판 생성도 들어가요.', '',
  '| 게임 | 단계 | 성공/시도 | CPU 중앙값 ms | CPU p95 ms | 작업 중앙값 | 작업 p95 |',
  '|---|---:|---:|---:|---:|---:|---:|'];
// Keep the report beside the raw data so rerunning a sweep cannot leave stale tables.
for (const row of rows) {
  if (row.game.startsWith('aim')) continue;
  tables.push(`| ${row.game === 'tents' ? '텐트' : '지뢰찾기'} | ${row.stage} | ${row.passed}/${row.runs} | ${fixed(row.cpuMedianMs)} | ${fixed(row.cpuP95Ms)} | ${row.workMedian} | ${row.workP95} |`);
}
tables.push('', '## 에임 트레이너', '',
  '모든 판의 가상 플레이 시간은 30초예요. 기준 봇은 반응 240ms·이동 1px/ms·조준 오차 ±12px, 빠른 봇은 반응 1프레임·이동 100px/ms·오차 0이에요. 성공률은 사람의 성공률이 아니에요. 추적 봇은 일정 간격으로 본 위치를 따라가요. 순간 조준 오차는 추적에 적용하지 않아요.', '',
  '| 단계 | 모드·난이도 | 목표 | 기준 봇 성공/시도 | 기준 점수 중앙값/p95 | 빠른 봇 성공/시도 | 빠른 점수 중앙값/p95 | 기준 CPU 중앙값/p95 ms |',
  '|---:|---|---:|---:|---:|---:|---:|---:|');
for (let stage = 0; stage < AIM_COURSE.length; stage++) {
  const a = rows.find(row => row.game === 'aim-reference' && row.stage === stage + 1)!;
  const b = rows.find(row => row.game === 'aim-ceiling' && row.stage === stage + 1)!;
  tables.push(`| ${stage + 1} | ${a.mode} · ${a.difficulty} | ${a.target} | ${a.passed}/${count} | ${a.workMedian}/${a.workP95} | ${b.passed}/${count} | ${b.workMedian}/${b.workP95} | ${fixed(a.cpuMedianMs)}/${fixed(a.cpuP95Ms)} |`);
}
writeFileSync('docs/reviews/autoplay-difficulty/tables.md', tables.join('\n') + '\n');
if (failures.length) process.exitCode = 1;
