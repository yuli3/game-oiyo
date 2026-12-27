import { describe,expect,it } from 'vitest';
import { createDailyHitori,createHitori,dailyHitoriSeed,explainHitoriHint,hintHitori,hitoriSizeForLevel,hitoriSolution,parseHitori,serializeHitori,toggleHitori,undoHitori } from './hitori';
import { countHitoriSolutions } from './logic-forge';

describe('hitori engine',()=>{
  it('makes the same board from the same seed and a different one from another',()=>{expect(createHitori(7,1).values).toEqual(createHitori(7,1).values);expect(createHitori(8,1).values).not.toEqual(createHitori(7,1).values);});
  it('reaches its own solution',()=>{for(const level of [1,4,9,15]){let s=createHitori(11,level);hitoriSolution(11,level).flat().forEach((dark,i)=>{if(dark)s=toggleHitori(s,i);});expect(s.won).toBe(true);}});
  it('every board has exactly one answer',()=>{for(let seed=1;seed<=12;seed++)for(const level of [1,5,14]){expect(countHitoriSolutions(createHitori(seed*977,level).values,2)).toBe(1);}});
  it('boards grow from 5 to 8 cells wide as the level rises',()=>{expect(createHitori(1,1).size).toBe(5);expect(hitoriSizeForLevel(5)).toBe(6);expect(hitoriSizeForLevel(10)).toBe(7);expect(createHitori(1,20).size).toBe(8);for(let l=1;l<30;l++)expect(hitoriSizeForLevel(l+1)).toBeGreaterThanOrEqual(hitoriSizeForLevel(l));});
  it('undoes and gives a non-mutating explanatory hint',()=>{let s=toggleHitori(createHitori(2),0);s=undoHitori(s);expect(s.moves).toBe(0);const before=structuredClone(s.dark),hint=explainHitoriHint(s),next=hintHitori(s);expect(hint.reason).toBe('duplicate');expect(next.hints).toBe(1);expect(next.dark).toEqual(before);expect(next.moves).toBe(0);});
  it('restores a validated replay',()=>{const s=toggleHitori(createHitori(3,6),7);expect(parseHitori(serializeHitori(s))).toEqual(s);expect(parseHitori('{"v":9}')).toBeNull();expect(parseHitori('{"v":1,"seed":0,"history":[]}')).toBeNull();});
  it('deals identical daily puzzles on the same day and new ones on the next day',()=>{const d1=new Date(2026,11,28,8,0),d2=new Date(2026,11,28,22,45),d3=new Date(2026,11,29,0,1);expect(dailyHitoriSeed(d1)).toBe(dailyHitoriSeed(d2));expect(dailyHitoriSeed(d1)).not.toBe(dailyHitoriSeed(d3));expect(createDailyHitori(d1).values).toEqual(createDailyHitori(d2).values);expect(createDailyHitori(d1).values).not.toEqual(createDailyHitori(d3).values);});
});
