import {describe,expect,it} from 'vitest';
import {createDailyLightUp,createLightUp,dailyLightUpSeed,explainLightUpHint,hintLightUp,lightUpSizeForLevel,lightUpSolution,parseLightUp,serializeLightUp,toggleLightUp,undoLightUp} from './light-up';
import {countLightUpSolutions} from './logic-forge';
const firstWall=(s:ReturnType<typeof createLightUp>)=>s.grid.flat().findIndex(v=>v!==null);
const firstOpen=(s:ReturnType<typeof createLightUp>)=>s.grid.flat().findIndex(v=>v===null);
describe('light up engine',()=>{
 it('rejects walls and accepts legal moves',()=>{const s=createLightUp(5);expect(toggleLightUp(s,firstWall(s))).toBe(s);expect(toggleLightUp(s,firstOpen(s)).moves).toBe(1);});
 it('same seed, same board; another seed, another board',()=>{expect(createLightUp(9,3).grid).toEqual(createLightUp(9,3).grid);expect(createLightUp(10,3).grid).not.toEqual(createLightUp(9,3).grid);});
 it('every board has exactly one answer and its answer wins',()=>{for(let seed=1;seed<=10;seed++)for(const level of [1,6,16]){const s0=createLightUp(seed*613,level);expect(countLightUpSolutions(s0.grid,2)).toBe(1);let s=s0;lightUpSolution(seed*613,level).flat().forEach((b,i)=>{if(b)s=toggleLightUp(s,i);});expect(s.won).toBe(true);}});
 it('boards grow and keep fewer clues as the level rises',()=>{expect(createLightUp(1,1).size).toBe(6);expect(createLightUp(1,20).size).toBe(10);for(let l=1;l<30;l++)expect(lightUpSizeForLevel(l+1)).toBeGreaterThanOrEqual(lightUpSizeForLevel(l));const share=(level:number)=>{let num=0,walls=0;for(let s=1;s<=8;s++){const g=createLightUp(s*31,level).grid.flat();walls+=g.filter(v=>v!==null).length;num+=g.filter(v=>v!==null&&v>=0).length;}return num/walls;};expect(share(18)).toBeLessThan(share(1));});
 it('gives a non-mutating explanatory hint',()=>{const s=createLightUp(4),before=structuredClone(s.bulbs),hint=explainLightUpHint(s),next=hintLightUp(s);expect(['clue','dark']).toContain(hint.reason);expect(next.hints).toBe(1);expect(next.moves).toBe(0);expect(next.bulbs).toEqual(before);});
 it('undoes and restores replay',()=>{const s0=createLightUp(2,4),s=toggleLightUp(s0,firstOpen(s0));expect(undoLightUp(s).moves).toBe(0);expect(parseLightUp(serializeLightUp(s))).toEqual(s);});
 it('rejects invalid and old saves',()=>{expect(parseLightUp('nope')).toBeNull();expect(parseLightUp('{"v":1,"seed":0,"history":[]}')).toBeNull();});
 it('deals identical daily puzzles on the same day and new ones on the next day',()=>{const d1=new Date(2026,11,28,9,0),d2=new Date(2026,11,28,23,30),d3=new Date(2026,11,29,0,5);expect(dailyLightUpSeed(d1)).toBe(dailyLightUpSeed(d2));expect(dailyLightUpSeed(d1)).not.toBe(dailyLightUpSeed(d3));expect(createDailyLightUp(d1).grid).toEqual(createDailyLightUp(d2).grid);expect(createDailyLightUp(d1).grid).not.toEqual(createDailyLightUp(d3).grid);});
});
