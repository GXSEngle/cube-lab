import {describe,it,expect} from 'vitest';
import {quickTurnDuration} from '../src/sequence-pace';
import {applyAlg,solved,scramble,inverse,sameFacelets} from '../src/engine';
describe('quick real-move sequences',()=>{
 it('eases into and out of a sub-three-second 25-turn scramble without zero-duration turns',()=>{
  const d=Array.from({length:25},(_,i)=>quickTurnDuration(i,25));
  expect(d.every(t=>t>0)).toBe(true);expect(d[0]).toBeGreaterThan(d[1]);expect(d[1]).toBeGreaterThan(d[2]);expect(d[24]).toBe(d[0]);expect(d.reduce((a,b)=>a+b,0)).toBeLessThan(2500);
  expect(quickTurnDuration(3,20,2)).toBeLessThan(quickTurnDuration(3,20));expect(quickTurnDuration(0,20,1,true)).toBe(0);
 });
 it('scrambles the current cube, then reverses every individual turn precisely',()=>{
  const start=applyAlg(solved(),"R U M x F2"),moves=scramble(12);const mixed=applyAlg(start,moves);
  expect(sameFacelets(start,mixed)).toBe(false);expect(sameFacelets(applyAlg(mixed,inverse(moves)),start)).toBe(true);
 });
});
