import {describe,it,expect} from 'vitest';
import {algorithms, algorithmGoalReached, algorithmSetupValid, caseSignature, findOLLMatches, recognizeOLL} from '../src/content/algorithms';
import {applyAlg, facelets, firstTwoLayersSolved, solved, validate, sunePath, invertedCornerPath, topFaceSolved, sameFacelets, inverse} from '../src/engine/index';
import reference from './jperm-reference-signatures.json';
import extraReference from './f2l-cmll-reference-signatures.json';
const core=algorithms.filter(a=>['F2L','OLL','PLL','CMLL','LSE','2-Look OLL','2-Look PLL'].includes(a.category));
const cases=(category:string)=>algorithms.filter(a=>a.category===category);
describe('Case database: independent setups / goals / standard identities',()=>{
 it('covers all standard sets and supplementary cases without duplicate IDs',()=>{
   for(const [cat,count] of [['F2L',41],['OLL',57],['PLL',21],['CMLL',42],['LSE',15],['2-Look OLL',10],['2-Look PLL',6]] as const)expect(cases(cat)).toHaveLength(count);
   expect(new Set(algorithms.map(a=>a.id)).size).toBe(algorithms.length);
 });
 for(const [category,count] of [['F2L',41],['OLL',57],['PLL',21],['CMLL',42]] as const){
  it(category+' unique signatures modulo appropriate AUF',()=>{
   const keys=cases(category).map(a=>caseSignature(applyAlg(solved(),a.setupMoves??''),category));
   expect(keys.every(Boolean)).toBe(true);
   expect(new Set(keys).size).toBe(count);
  });
 }
 for(const a of core){
  it(a.id+' legal externally sourced setup and correct goal/protection for all alternatives',()=>{
   const state=applyAlg(solved(),a.setupMoves??'');
   expect(validate(state).valid, a.id+' state validity').toBe(true);
   expect(algorithmSetupValid(state,a),a.id+' category structure').toBe(true);
   for(const notation of [a.notation,...(a.alternatives??[])]){
    const result=applyAlg(state,notation);
    expect(algorithmGoalReached(result,a),a.id+' '+notation).toBe(true);
    expect(validate(result).valid,a.id+' result valid').toBe(true);
   }
  });
  if(a.mirror)it(a.id+' mirrored left-front solution is real F2L',()=>{
   const m=a.mirror!;
   const s=applyAlg(solved(),m.setupMoves);
   expect(validate(s).valid).toBe(true);
   expect(firstTwoLayersSolved(s)).toBe(false);
   expect(firstTwoLayersSolved(applyAlg(s,m.notation))).toBe(true);
  });
 }
 for(const [id,expected] of Object.entries({...reference,...extraReference})){
   it(id+' matches independently published standard convention',()=>{
    const a=core.find(a=>a.id===id)!;
    expect(caseSignature(applyAlg(solved(),a.setupMoves??''),a.category)).toBe(expected);
   });
 }
 for(const a of cases('OLL')){
  it(a.id+' recognized with all four top-layer alignments',()=>{
   for(const u of ['', 'U','U2',"U'"]){
    const s=applyAlg(solved(),(a.setupMoves??'')+' '+u);
    const match=recognizeOLL(s);
    expect(match?.algorithm.id).toBe(a.id);
    expect(algorithmGoalReached(applyAlg(s,match!.adjustment+' '+a.notation),a)).toBe(true);
   }
  });
 }
 it('recognizes color-neutral OLL shapes on all six reference faces',()=>{
  for(const a of cases('OLL'))for(const rotation of ['', 'x','x2',"x'",'z',"z'"]){
    const s=applyAlg(applyAlg(solved(),rotation),a.setupMoves??'');
    const match=recognizeOLL(s);
    expect(match?.algorithm.id,a.id+' '+rotation).toBe(a.id);
    const solvedTop=applyAlg(s,match!.adjustment+' '+a.notation);
    expect(firstTwoLayersSolved(solvedTop)&&topFaceSolved(solvedTop)).toBe(true);
  }
 });
 it('both beginner top-corner methods solve all 7 shapes and all 4 U placements',()=>{
  for(const a of cases('OLL').filter(a=>Number(a.id.slice(4))>=21&&Number(a.id.slice(4))<=27)){
   for(const u of ['', 'U','U2',"U'"]){
    const s=applyAlg(solved(),(a.setupMoves??'')+' '+u);
    for(const planner of [sunePath,invertedCornerPath]){
     const plan=planner(s),out=applyAlg(s,plan.moves);
     expect(firstTwoLayersSolved(out),a.id+' preserved layers').toBe(true);
     expect(topFaceSolved(out),a.id+' completed orientation').toBe(true);
     expect(sameFacelets(out,plan.finalState)).toBe(true);
    }
   }
  }
 });
 it('all indexed moves/triggers/patterns execute reversibly',()=>{
  for(const a of algorithms.filter(a=>a.goal==='exact')){
   const s=applyAlg(solved(),a.notation);
   expect(validate(s).valid).toBe(true);
   expect(sameFacelets(applyAlg(s,inverse(a.notation)),solved())).toBe(true);
  }
 });
});
