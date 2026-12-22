import {describe,it,expect} from 'vitest';
import {solved,applyAlg,inverse,facelets} from '../src/engine/index';
import {lessons,stageChecks,cornerCases,canonicalCornerOrientation,sunePath,invertedCornerPath} from '../src/content/lessons';
describe('curriculum',()=>{
  it('all seven orientation classes represented',()=>{
    expect(new Set(cornerCases.map(c=>canonicalCornerOrientation(applyAlg(solved(),inverse(c.alg))))).size).toBe(7);
    expect(lessons.filter(l=>l.id.startsWith('LBL-05-A')).length).toBe(7);
    expect(lessons.filter(l=>l.id.startsWith('LBL-05-B')).length).toBe(7);
  });
  for(const l of lessons)it(l.id+' reaches real goal with prerequisites and stages',()=>{
    let s=applyAlg(solved(),l.setupMoves??inverse(l.notation));
    if(l.id!=='LBL-00-STRUCTURE') expect(l.check?.(s),'initial goal should be incomplete').toBe(false);
    const ids=new Set(s.pieces.map(p=>p.id));
    for(const id of [...(l.highlight??[]),...(l.protectedPieces??[])]) expect(ids.has(id),'highlight id '+id).toBe(true);
    if (l.prerequisites) expect(l.prerequisites(s),'prerequisite').toBe(true);
    if(l.stages)for(const stage of l.stages){
      expect(stage.check(s),'stage should be incomplete before '+stage.label).toBe(false);
      s=applyAlg(s,stage.notation);expect(stage.check(s),stage.label).toBe(true);
    } else s=applyAlg(s,l.notation);
    expect(l.check?.(s),'goal').toBe(true);
  });
  it('line, bend, dot and daisy are genuinely distinct initial states',()=>{
    const find=(id:string)=>lessons.find(l=>l.id===id)!;
    const oriented=(id:string)=>{
      const f=facelets(applyAlg(solved(),find(id).setupMoves!));
      return [1,3,5,7].filter(i=>f.U[i]===f.U[4]);
    };
    expect(oriented('LBL-04-LINE')).toEqual([3,5]);
    expect(oriented('LBL-04-BEND')).toEqual([5,7]);
    expect(oriented('LBL-04-DOT')).toEqual([]);
    const daisy=facelets(applyAlg(solved(),find('LBL-01-A').setupMoves!));
    expect([1,3,5,7].every(i=>daisy.U[i]==='white')).toBe(true);
  });
  it('OLL 21–27 match their published shape classes (top plus oriented side stickers)',()=>{
    const expected=['1212','1122','0012','0021','0102','0222','0111'];
    for(let i=0;i<cornerCases.length;i++){
      const c=cornerCases[i],s=applyAlg(solved(),inverse(c.alg));
      expect(canonicalCornerOrientation(s)).toBe(expected[i]);
      expect(stageChecks.topCross(s)).toBe(true);
    }
  });
  it('both LBL orientation routes work at every AUF',()=>{
    for(const c of cornerCases)for(const u of ['','U','U2',"U'"]){
      const s=applyAlg(solved(),[...inverse(c.alg),...(u?[u]:[])]);
      expect(stageChecks.topCross(s)).toBe(true);
      for(const path of [sunePath(s),invertedCornerPath(s)]){
        expect(path).not.toBeNull();
        expect(stageChecks.topFace(applyAlg(s,path!.join(' ')))).toBe(true);
      }
    }
  });
});
