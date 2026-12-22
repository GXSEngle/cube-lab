import {describe,it,expect} from 'vitest';
import {applyAlg,solved,isSolved,isSame} from '../src/engine';
import {BRAND_SCRAMBLE,BRAND_TIMING,brandMoves,brandEase} from '../src/brand';
describe('persistent brand animation contract',()=>{
 it('starts genuinely scrambled and resolves with real inverse moves, exactly',()=>{
  const initial=applyAlg(solved(),BRAND_SCRAMBLE);
  expect(isSolved(initial)).toBe(false);expect(brandMoves()).toHaveLength(8);
  expect(isSame(applyAlg(initial,brandMoves()),solved())).toBe(true);
 });
 it('preserves the 2.6 second target and a monotonic non-overshooting camera curve',()=>{
  expect(Object.values(BRAND_TIMING).reduce((a,b)=>a+b,0)).toBe(2590);
  expect(brandEase(0)).toBe(0);expect(brandEase(1)).toBe(1);
  for(let n=1;n<=100;n++)expect(brandEase(n/100)).toBeGreaterThanOrEqual(brandEase((n-1)/100));
  expect(brandEase(1.02)).toBe(1);
 });
});
