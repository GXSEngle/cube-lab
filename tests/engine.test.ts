import {describe,it,expect} from 'vitest';
import {cube3x3x3} from 'cubing/puzzles';
import {solved,apply,applyAlg,inverse,parse,getMove,isSolved,isSame,sameFacelets,facelets,faceletPosition,faceNormals,colors,faceletString,fromFacelets,validateFacelets,validate,scramble,transform,pieceAt,History,Timeline,anatomy,order,moveCount,type Face,type Vec3,type CubeState} from '../src/engine/index';
const moves=['R','L','U','D','F','B','M','E','S','Rw','Lw','Uw','Dw','Fw','Bw','x','y','z','r','l','u','d','f','b'];
const sort=(s:string)=>s.split('').sort().join('');
function pos(label:string):Vec3{return label.split('').reduce<Vec3>((v,f)=>v.map((x,i)=>x+faceNormals[f as Face][i]) as Vec3,[0,0,0])}
// Independent cubing.js 3x3's orbit ordering. Compare locations AND orientation;
// these are not derived from this engine's move matrices.
const edgeNames=['UF','UR','UB','UL','DF','DR','DB','DL','FR','FL','BR','BL'];
const cornerNames=['URF','UBR','ULB','UFL','DFR','DLF','DBL','DRB'];
const centerNames=['U','L','F','R','B','D'];
function orbit(s:CubeState,labels:string[]){
 const pieces:number[]=[],orientation:number[]=[];
 for(const name of labels){const p=pieceAt(s,pos(name))!;const n=labels.findIndex(x=>sort(x)===sort(p.id));pieces.push(n);
 const sticker=p.stickers.find(x=>x.color===colors[labels[n][0] as Face])!;
 const current=transform(p.orientation,sticker.normal);
 orientation.push(name.split('').findIndex(x=>faceNormals[x as Face].every((a,i)=>a===current[i])));
 }
 return {pieces,orientation};
}
describe('exact turns',()=>{
 it('solved has 26 pieces and 54 stickers',()=>{const s=solved();expect(s.pieces.length).toBe(26);expect(Object.values(facelets(s)).flat()).toHaveLength(54);expect(isSolved(s)).toBe(true)});
 for(const m of moves){
  it(m+' four turns return exact state',()=>expect(isSame(solved(),applyAlg(solved(),[m,m,m,m]))).toBe(true));
  it(m+' inverse restores exact state',()=>expect(isSame(solved(),applyAlg(solved(),[m,...inverse(m)]))).toBe(true));
 }
 it('standard wide, slice and cube rotation equivalence',()=>{
  for(const [a,b] of [["Rw","R M'"],["Lw","L M"],["Uw","U E'"],["Dw","D E"],["Fw","F S"],["Bw","B S'"],["x","R M' L'"],["y","U E' D'"],["z","F S B'"]])expect(isSame(applyAlg(solved(),a),applyAlg(solved(),b))).toBe(true);
 });
 it('clockwise front maps U bottom row onto R left column',()=>{const f=facelets(apply(solved(),'F'));expect([f.R[0],f.R[3],f.R[6]]).toEqual(['yellow','yellow','yellow'])});
 it('sexy move order six',()=>{const m="R U R' U'";expect(order(m)).toBe(6);expect(isSame(solved(),applyAlg(solved(),`(${m})6`))).toBe(true)});
 it('10000 turns and inverse no floating drift',()=>{const alg=scramble('10k',10000);const s=applyAlg(solved(),alg);expect(s.pieces.flatMap(p=>[...p.pos,...p.orientation]).every(Number.isInteger)).toBe(true);expect(isSame(applyAlg(s,inverse(alg)),solved())).toBe(true)});
 it('cross-checks independent cubing.js piece permutations and orientations',async()=>{
  const k=await cube3x3x3.kpuzzle();
  for(const seq of [...moves.map(x=>[x]),scramble(148,80),parse("R U F L B D x y z M E S Rw Lw Fw Uw B' R2 S2")]){
   const s=applyAlg(solved(),seq),ref=k.defaultPattern().applyAlg(seq.join(' ')).patternData;
   expect(orbit(s,edgeNames)).toEqual(ref.EDGES);
   expect(orbit(s,cornerNames)).toEqual(ref.CORNERS);
   expect(orbit(s,centerNames).pieces).toEqual(ref.CENTERS.pieces);
  }
 });
});
describe('notation',()=>{
 it('normalizes compact and Unicode notation',()=>expect(parse("RUR’ U＇ f2 M2' x")).toEqual(['R','U',"R'","U'",'Fw2','M2','x']));
 it('nested repeats',()=>expect(parse("((R U)2 F)2'")).toEqual(["F'","U'","R'","U'","R'","F'","U'","R'","U'","R'"]));
 it('commutator and conjugate',()=>{expect(parse('[R,U]')).toEqual(['R','U',"R'","U'"]);expect(parse('[R:U2]')).toEqual(['R','U2',"R'"]);expect(parse('[R,[U,F]]')).toEqual(['R','U','F',"U'","F'","R'","F","U","F'","U'"])});
 it('rejects broken notation with position',()=>{for(const x of ['R ?','(R U','[R,]','(U)0','R3','Rww'])expect(()=>parse(x)).toThrow(/字符/)});
 it('counts HTM, QTM',()=>{expect(moveCount("R2 U F' x")).toBe(3);expect(moveCount("R2 U F' x",'QTM')).toBe(4)});
});
describe('real-state validation',()=>{
 it('all legal generated moves validate and round trip facelets',()=>{for(let seed=0;seed<80;seed++){const seq=[...scramble(seed,50),...moves.slice(seed%12,seed%12+5)];const s=applyAlg(solved(),seq);const result=validateFacelets(facelets(s));expect(result.errors,seq.join(' ')).toEqual([]);expect(sameFacelets(result.state!,s)).toBe(true)}});
 it('center references may be a proper whole rotation',()=>{const s=applyAlg(solved(),"x y z M E S");expect(validate(s).ok).toBe(true);expect(faceletString(s)).toHaveLength(54);expect(isSolved(applyAlg(solved(),'x y'))).toBe(true)});
 it('rejects wrong color count',()=>{const f=facelets(solved());f.U[0]='red';expect(validateFacelets(f).errors.join()).toContain('数量')});
 it('detects isolated edge flip',()=>{const f=facelets(solved());[f.U[7],f.F[1]]=[f.F[1],f.U[7]];expect(validateFacelets(f).errors.join()).toContain('单棱翻转')});
 it('detects isolated corner twist',()=>{const f=facelets(solved());[f.U[8],f.R[0],f.F[2]]=[f.F[2],f.U[8],f.R[0]];expect(validateFacelets(f).errors.join()).toContain('单角扭转')});
 it('detects isolated swapped edges',()=>{const f=facelets(solved());[f.F[1],f.R[1]]=[f.R[1],f.F[1]];expect(validateFacelets(f).errors.join()).toContain('奇偶性')});
 it('detects reflected corner',()=>{const f=facelets(solved());[f.R[0],f.F[2]]=[f.F[2],f.R[0]];expect(validateFacelets(f).errors.join()).toContain('镜像')});
 it('rejects impossible center arrangement',()=>{const f=facelets(solved());[f.U[4],f.D[4]]=[f.D[4],f.U[4]];expect(validateFacelets(f).errors.join()).toContain('中心块')});
 it('supports face-letter input',()=>expect(isSolved(fromFacelets(Object.fromEntries(['U','R','F','D','L','B'].map(x=>[x,Array(9).fill(x)]))))).toBe(true));
});
describe('history and anatomy',()=>{
 it('branches correctly on undo',()=>{const h=new History();h.push('R U');h.undo();h.push("F'");expect(h.history).toEqual(['R',"F'"]);expect(h.canRedo).toBe(false);expect(isSame(h.state,applyAlg(solved(),"R F'"))).toBe(true)});
 it('seek deterministic',()=>{const t=new Timeline(solved(),"(R U R' U')6");expect(isSame(t.seek(24),solved())).toBe(true);expect(isSame(t.seek(5),applyAlg(solved(),"R U R' U' R"))).toBe(true);expect(isSame(t.seek(0),solved())).toBe(true)});
 it('anatomy cycles and temporary damage',()=>{const a=anatomy("R U R' U'");expect(a.cycles.length).toBeGreaterThan(0);expect(a.changes.some(x=>x.kind==='fixed'&&x.temporarilyMoved)).toBe(true)});
 it('seeded scramble repeatable',()=>{expect(scramble('2026-12-23')).toEqual(scramble('2026-12-23'));expect(scramble('2026-12-23')).not.toEqual(scramble('2026-12-24'))});
});
import {sunePath,invertedCornerPath,topOrientationKey,topFaceSolved,firstTwoLayersSolved,topCrossSolved} from '../src/engine/index';
describe('beginner top orientation alternatives',()=>{
 it('all 27 possible corner twists, including each of seven non-complete shape orbits, solve by both routes',()=>{
  const variants=[solved()],seen=new Set(['0000']);
  for(let i=0;i<variants.length;i++)for(const m of ["U","R U R' U R U2 R'"]){const s=applyAlg(variants[i],m),k=topOrientationKey(s);if(!seen.has(k)){seen.add(k);variants.push(s)}}
  expect(variants).toHaveLength(27);
  const shapes=new Set(variants.map(s=>[0,1,2,3].map(i=>topOrientationKey(applyAlg(s,Array(i).fill('U')))).sort()[0]));
  expect(shapes.size).toBe(8);
  for(const s of variants)for(const p of [sunePath(s),invertedCornerPath(s)]){
    expect(topFaceSolved(p.finalState)).toBe(true);
    expect(firstTwoLayersSolved(p.finalState)).toBe(true);
    expect(topCrossSolved(p.finalState)).toBe(true);
    expect(isSame(applyAlg(s,p.moves),p.finalState)).toBe(true);
  }
 });
});
import {crossShortest,crossDistance,crossSolved,crossTableSummary,crossOptimalFirstMoves} from '../src/engine/index';
describe('optimal cross search',()=>{
 it('covers all projected legal states, diameter 8 HTM',()=>expect(crossTableSummary()).toEqual({covered:190080,maxDistance:8,metric:'HTM'}));
 it('solves random states using optimal-distance-decreasing moves',()=>{for(let seed=0;seed<50;seed++){let s=applyAlg(solved(),[...scramble(seed,25),'x','M2']);const alg=crossShortest(s);expect(alg.length).toBe(crossDistance(s));expect(alg.length).toBeLessThanOrEqual(8);for(const move of alg){expect(crossOptimalFirstMoves(s)).toContain(move);s=apply(s,move)}expect(crossSolved(s)).toBe(true)}})
});
it('U anatomy identifies eight moved cubies as position-only (no orientation changes)',()=>{const a=anatomy('U');expect(a.changes.filter(x=>x.kind==='position')).toHaveLength(8);expect(a.changes.filter(x=>x.kind==='orientation'||x.kind==='both')).toHaveLength(0)});
