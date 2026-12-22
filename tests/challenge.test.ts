import {describe,it,expect} from 'vitest';
import {makeExercise} from '../src/features/challenge/index';
import {algorithms} from '../src/content/algorithms';
import {applyAlg, validate, facelets} from '../src/engine/index';
const types=['pieces','notation','move','findEdge','findCorner','cross','corners','middle','topCross','topFace','pll','solve','crossMin','crossPlan','f2l','f2l4','ollRec','pllRec','oll','pllExec','cmllRec','lse','timed','limit','memory','hidden','pattern','daily'];
describe('challenge data and real state goals',()=>{
 it('every challenge produces a legal initial state; hints reach goal or answer is available',()=>{
 for(const type of types)for(let i=0;i<20;i++){
  const e=makeExercise(type,algorithms,[],type+'-'+i);
  expect(validate(e.start).ok,type+' legal').toBe(true);
  if(e.goal){expect(e.goal(e.start),type+' not already solved '+e.hint).toBe(false);expect(e.goal(applyAlg(e.start,e.hint!)),type+' solution '+e.hint).toBe(true)}
  else expect(e.choices?.includes(e.answer!),type).toBe(true);
 }
 },30000)
 it('daily challenge reproducible',()=>{const a=makeExercise('daily',algorithms,[],'CubeLab-v1-2026-12-22'),b=makeExercise('daily',algorithms,[],'CubeLab-v1-2026-12-22');expect(facelets(a.start)).toEqual(facelets(b.start));expect(a.hint).toBe(b.hint)})
});
