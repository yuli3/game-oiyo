import { validateHitori } from './logic-puzzles';
import { forgeHitori, hitoriSizeForLevel } from './logic-forge';
import { dayIndex } from './daily';

/** Smallest board size; boards grow with the level (see hitoriSizeForLevel). */
export const HITORI_SIZE = 5;
export { hitoriSizeForLevel };

/** Deterministic daily seed so every player gets the exact same Hitori puzzle each calendar day. */
export function dailyHitoriSeed(now: Date = new Date()): number {
  return (Math.imul(dayIndex(now) + 1, 0x85ebca6b) ^ 0x4849544f) >>> 0;
}

/** Today's shared daily Hitori puzzle (level 2 = 6x6 balanced grid). */
export function createDailyHitori(now: Date = new Date(), level = 2): HitoriState {
  return createHitori(dailyHitoriSeed(now), level);
}

export type HitoriState = { seed: number; level: number; size: number; values: number[][]; dark: boolean[][]; history: number[]; moves: number; hints: number; won: boolean };

/** A new random board. `seed` picks the board, `level` (1+) sets the size and how dense it is. */
export function createHitori(seed = 0, level = 1): HitoriState {
  const lv = Math.max(1, Math.floor(level));
  const board = forgeHitori(seed >>> 0, lv);
  return { seed: seed >>> 0, level: lv, size: board.size, values: board.values, dark: Array.from({ length: board.size }, () => Array(board.size).fill(false)), history: [], moves: 0, hints: 0, won: false };
}
export function hitoriSolution(seed: number, level = 1) { return forgeHitori(seed >>> 0, Math.max(1, Math.floor(level))).solution; }
export function toggleHitori(state: HitoriState, index: number): HitoriState {
  const n = state.size;
  if (state.won || index < 0 || index >= n * n) return state;
  const dark = state.dark.map(row => [...row]); dark[Math.floor(index/n)][index%n] = !dark[Math.floor(index/n)][index%n];
  return { ...state, dark, history: [...state.history, index], moves: state.moves + 1, won: validateHitori(state.values, dark).valid };
}
export function undoHitori(state: HitoriState): HitoriState {
  if (!state.history.length || state.won) return state;
  const n = state.size;
  const history=[...state.history], index=history.pop()!, dark=state.dark.map(row=>[...row]); dark[Math.floor(index/n)][index%n]=!dark[Math.floor(index/n)][index%n];
  return {...state,dark,history,moves:Math.max(0,state.moves-1),won:false};
}
export type HitoriHint = { reason:'duplicate'|'adjacent'|'connected'; cells:number[] };
export function explainHitoriHint(state:HitoriState):HitoriHint{
  const size=state.size;
  for(let r=0;r<size;r++)for(let a=0;a<size;a++)if(!state.dark[r][a])for(let b=a+1;b<size;b++)if(!state.dark[r][b]&&state.values[r][a]===state.values[r][b])return{reason:'duplicate',cells:[r*size+a,r*size+b]};
  for(let c=0;c<size;c++)for(let a=0;a<size;a++)if(!state.dark[a][c])for(let b=a+1;b<size;b++)if(!state.dark[b][c]&&state.values[a][c]===state.values[b][c])return{reason:'duplicate',cells:[a*size+c,b*size+c]};
  for(let r=0;r<size;r++)for(let c=0;c<size;c++)if(state.dark[r][c])for(const[dr,dc]of[[1,0],[0,1]])if(state.dark[r+dr]?.[c+dc])return{reason:'adjacent',cells:[r*size+c,(r+dr)*size+c+dc]};
  return{reason:'connected',cells:[]};
}
export function hintHitori(state: HitoriState): HitoriState {
  return state.won ? state : {...state,hints:state.hints+1};
}
export function serializeHitori(state:HitoriState){return JSON.stringify({v:2,seed:state.seed,level:state.level,history:state.history});}
export function parseHitori(raw:string|null):HitoriState|null{try{const x=JSON.parse(raw??'');if(x?.v!==2||!Number.isInteger(x.seed)||x.seed<0||!Number.isInteger(x.level)||x.level<1||x.level>999||!Array.isArray(x.history))return null;const start=createHitori(x.seed,x.level);const cells=start.size*start.size;if(x.history.some((i:unknown)=>!Number.isInteger(i)||Number(i)<0||Number(i)>=cells))return null;return x.history.reduce((s:HitoriState,i:number)=>toggleHitori(s,i),start);}catch{return null;}}
