import {describe,it,expect} from 'vitest';
import {cube3x3x3} from 'cubing/puzzles';
import {applyAlg, solved, isSolved, scramble, facelets, validateFacelets, fromFacelets} from '../src/engine/index';
import {toKPData, solveTeaching, stageGoals, solveCross, solveFast} from '../src/features/solver/core';
describe('solver bridge and phase planner',()=>{
 it('matches cubing.js independent permutations and orientations',async()=>{
  const puzzle=await cube3x3x3.kpuzzle();
  for(const alg of ['R','F','B','L','D','U','R U F2 D B L',"M E S x y z", ...Array.from({length:8},(_,i)=>scramble(i).join(' '))]){
   expect(toKPData(applyAlg(solved(),alg))).toEqual(puzzle.defaultPattern().applyAlg(alg).patternData);
  }
 });
 it('fast solver independently reaches solved state',async()=>{for(const seed of [2,5,42,73]){const s=fromFacelets(facelets(applyAlg(solved(),scramble(seed))));const alg=await solveFast(s);expect(isSolved(applyAlg(s,alg))).toBe(true)}},30000);
 it('restores the actual state in its current orientation after wide, slice and rotation moves',async()=>{
  for(const alg of ["R U F2 x", "M E S", "Rw Uw' Fw2 R U z", "M2 U Rw' y2 B D", "x y z R", ...Array.from({length:8},(_,i)=>scramble(i+17).join(' ')+[' x',' y',' z',' M'][i%4])]){
   const start=applyAlg(solved(),alg),before=facelets(start),notation=await solveFast(start);
   expect(notation.length).toBeGreaterThan(0);expect(isSolved(applyAlg(start,notation))).toBe(true);
   expect(facelets(start)).toEqual(before);
   const after=facelets(applyAlg(start,notation));for(const f of Object.keys(before) as (keyof typeof before)[])expect(after[f][4]).toBe(before[f][4]);
  }
  expect(await solveFast(applyAlg(solved(),'x y'))).toBe('');
 },30000);
 it('bundled min2phase works without a module worker',async()=>{
  for(const alg of ['R',"M E S", "R U x F2 y",...Array.from({length:10},(_,i)=>scramble(i+30).join(' '))]){
   const state=applyAlg(solved(),alg),notation=await solveFast(state,true);
   expect(isSolved(applyAlg(state,notation))).toBe(true);expect(notation.split(' ').length).toBeLessThan(30);
  }
 },30000);
 it('cross search preserves correct reference',()=>{const s=applyAlg(solved(),scramble(1));expect(stageGoals[0](applyAlg(s,solveCross(s)))).toBe(true)});
 it('generates seven actual goal stages from legal scrambles',()=>{for(let i=0;i<80;i++){const s=fromFacelets(facelets(applyAlg(solved(),scramble(i))));const stages=solveTeaching(s);expect(stages.length).toBe(7);stages.forEach((stage,n)=>expect(stageGoals[n](stage.end)).toBe(true));expect(isSolved(stages[6].end)).toBe(true);}},30000);
});
