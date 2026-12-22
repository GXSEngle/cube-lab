import { type CubeState, type Face, type Vec3, applyAlg, apply, faceNormals, facelets, solved, isSolved, isPieceSolved, canonicalState, centerRotation, faceletString, transform, inverse, parse, colors, faces, sameFacelets } from '../../engine/index';

export const REID={EDGES:['UF','UR','UB','UL','DF','DR','DB','DL','FR','FL','BR','BL'],CORNERS:['UFR','URB','UBL','ULF','DRF','DFL','DLB','DBR'],CENTERS:['U','L','F','R','B','D']};
const equal=(a:Vec3,b:Vec3)=>a.every((v,i)=>v===b[i]);
const slot=(s:string)=>s.split('').reduce((a,f)=>a.map((x,i)=>x+faceNormals[f as Face][i]) as Vec3,[0,0,0] as Vec3);
const sort=(s:string)=>[...s].sort().join('');
/** Reid order and negative corner twist are verified independently against cubing.js moves. */
export function toKPData(state:CubeState){
 const orbit=(order:string[])=>({pieces:order.map(f=>{
   const p=state.pieces.find(x=>equal(x.pos,slot(f)))!;
   return order.findIndex(x=>sort(x)===sort(p.id));
 }),orientation:order.map(f=>{
   if(f.length===1)return 0;
   const p=state.pieces.find(x=>equal(x.pos,slot(f)))!;
   const original=order.find(x=>sort(x)===sort(p.id))![0] as Face;
   const destination=Object.keys(faceNormals).find(g=>equal(faceNormals[g as Face],transform(p.orientation,faceNormals[original])))!;
   return (f.length-f.indexOf(destination))%f.length;
 })});
 return {EDGES:orbit(REID.EDGES),CORNERS:orbit(REID.CORNERS),CENTERS:{...orbit(REID.CENTERS),orientationMod:[1,1,1,1,1,1]}};
}
// The cubing.js public search API uses a module worker. Some static hosts
// prohibit its generated worker URL. Bundle the same installed MIT min2phase
// implementation as a lazy local module, without copying or modifying it.
const localMin2Phase=import.meta.glob<{solvePattern:(state:string)=>string}>('../../../node_modules/cubing/dist/lib/cubing/chunks/search-dynamic-solve-3x3x3-*.js');
export async function solveLocal(state:CubeState):Promise<string>{
 const entries=Object.values(localMin2Phase);
 if(entries.length!==1)throw new Error('本地求解器版本不匹配。');
 return (await entries[0]()).solvePattern(faceletString(state));
}
export async function solveFast(state:CubeState,forceLocal=false):Promise<string>{
 if(isSolved(state))return '';
 const rotation=centerRotation(state);
 if(!rotation)throw new Error('中心块参考方向不合法。');
 const oriented=canonicalState(state);
 let result:string;
 try{
  if(forceLocal)result=await solveLocal(oriented);
  else{
   const {cube3x3x3}=await import('cubing/puzzles');
   const {KPattern}=await import('cubing/kpuzzle');
   const {experimentalSolve3x3x3IgnoringCenters}=await import('cubing/search');
   const pattern=new KPattern(await cube3x3x3.kpuzzle(),toKPData(oriented));
   result=(await experimentalSolve3x3x3IgnoringCenters(pattern)).toString();
  }
 }catch(e){if(forceLocal)throw e;result=await solveLocal(oriented);}
 // Map canonical face moves into the current spatial frame.
 const canonical=parse(result);
 const notation=canonical.map(move=>{
  const normal=transform(rotation,faceNormals[move[0] as Face]);
  const face=faces.find(f=>equal(faceNormals[f],normal));
  if(!face)throw new Error('求解动作参考方向不合法。');
  return face+move.slice(1);
 }).join(' ');
 if(!isSolved(applyAlg(state,notation)))throw new Error('求解验证未通过，请确认参考朝向与颜色录入。');
 return notation;
}
export type Stage={title:string,explanation:string,notation:string,start:CubeState,end:CubeState,goal:string};
const crossIds=['DF','DR','DB','DL'];
const bottomCorners=['DRF','DFL','DLB','DBR'];
const middleIds=['FR','FL','BR','BL'];
const allF2L=[...crossIds,...bottomCorners,...middleIds];
const all=(s:CubeState,ids:string[])=>ids.every(i=>pieceSolved(s,i));
const pieceSolved=(s:CubeState,id:string)=>{const p=s.pieces.find(x=>sort(x.id)===sort(id));return !!p&&equal(p.pos,slot(id))&&p.stickers.every(st=>equal(st.normal,transform(p.orientation,st.normal)))};
const topCross=(s:CubeState)=>[1,3,5,7].every(i=>facelets(s).U[i]===colors.U);
const topFace=(s:CubeState)=>facelets(s).U.every(c=>c===colors.U);
const topCorners=(s:CubeState)=>REID.CORNERS.slice(0,4).every(id=>pieceSolved(s,id));
export const stageGoals=[(s:CubeState)=>all(s,crossIds),(s:CubeState)=>all(s,[...crossIds,...bottomCorners]),(s:CubeState)=>all(s,allF2L),(s:CubeState)=>all(s,allF2L)&&topCross(s),(s:CubeState)=>all(s,allF2L)&&topFace(s),(s:CubeState)=>all(s,allF2L)&&topFace(s)&&topCorners(s),isSolved];
const baseMoves=['U','R','F','D','L','B'].flatMap(m=>[m,m+"'",m+'2']);
let crossTable: {reverse:Uint8Array,transition:number[][]}|undefined;
function buildCrossTable(){
 const coords=(data:ReturnType<typeof toKPData>)=>crossIds.map(id=>{const p=REID.EDGES.indexOf(id),i=data.EDGES.pieces.indexOf(p);return i*2+data.EDGES.orientation[i]});
 const table=baseMoves.map(m=>{const d=toKPData(apply(solved(),m)).EDGES;return Array.from({length:24},(_,k)=>{const dst=d.pieces.indexOf(k>>1);return dst*2+((k+d.orientation[dst])&1);})});
 const encode=(a:number[])=>a.reduce((n,x)=>n*24+x,0);
 const decode=(n:number)=>[Math.floor(n/13824),Math.floor(n/576)%24,Math.floor(n/24)%24,n%24];
 const start=encode(coords(toKPData(solved()))),reverse=new Uint8Array(24**4),queue=new Int32Array(24**4);reverse[start]=255;queue[0]=start;
 let head=0,tail=1;
 while(head<tail){const c=decode(queue[head++]);for(let i=0;i<table.length;i++){const t=table[i],next=(((t[c[0]]*24+t[c[1]])*24+t[c[2]])*24+t[c[3]]);if(reverse[next])continue;reverse[next]=baseMoves.indexOf(inverse(baseMoves[i])[0])+1;queue[tail++]=next;}}
 return {reverse,transition:table};
}
export function solveCross(state:CubeState):string[]{
 crossTable??=buildCrossTable();
 let s=state;const solution:string[]=[];
 for(let i=0;i<12;i++){const d=toKPData(s).EDGES,code=crossIds.map(id=>{const index=d.pieces.indexOf(REID.EDGES.indexOf(id));return index*2+d.orientation[index];}).reduce((n,x)=>n*24+x,0);
 const v=crossTable.reverse[code];if(v===255)return solution;if(!v)throw new Error('十字状态不在合法搜索表中');
 const m=baseMoves[v-1];solution.push(m);s=apply(s,m);}
 throw new Error('十字路径异常');
}
const rotateY=(alg:string,k:number)=>k===0?alg:`y${k===2?'2':k===3?"'":''} ${alg} y${k===2?'2':k===1?"'":''}`;
const conjugates=(alg:string)=>[0,1,2,3].map(k=>rotateY(alg,k));
const withInv=(a:string[])=>[...new Set(a.flatMap(s=>[s,inverse(s).join(' ')]))];
const uMoves=['U',"U'",'U2'];
const cornerMacros=withInv([...uMoves,...conjugates("R U R'"),...conjugates("R U2 R'"),...conjugates("R U' R'"),...conjugates("F' U F")]);
const middleMacros=withInv([...uMoves,...conjugates("U R U' R' U' F' U F"),...conjugates("U' L' U L U F U' F'")]);
const edgeOll=withInv([...uMoves,...conjugates("F R U R' U' F'")]);
const cornerOll=withInv([...uMoves,...conjugates("R U R' U R U2 R'")]);
const cornerPll=withInv([...uMoves,...conjugates("x R' U R' D2 R U' R' D2 R2 x'"),...conjugates("R U R' U' R' F R2 U' R' U' R U R' F'")]);
const edgePll=withInv([...conjugates("M2 U M U2 M' U M2"),...conjugates("M2 U M2 U2 M2 U M2"),...conjugates("M2 U M2 U M' U2 M2 U2 M' U2")]);
function pieceKey(s:CubeState,id:string){const p=s.pieces.find(x=>sort(x.id)===sort(id))!;return p.pos.join(',')+':'+p.stickers.map(st=>transform(p.orientation,st.normal).join(',')).join('|')}
function searchMacro(start:CubeState,macros:string[],goal:(s:CubeState)=>boolean,protect:(s:CubeState)=>boolean,key:(s:CubeState)=>string,max=3000):string[]{
 if(goal(start))return [];
 const queue:{s:CubeState;path:string[]}[]=[{s:start,path:[]}],visited=new Set([key(start)]);
 for(let i=0;i<queue.length && i<max;i++){const {s,path}=queue[i];for(const m of macros){const next=applyAlg(s,m);if(!protect(next))continue;const k=key(next);if(visited.has(k))continue;const p=[...path,m];if(goal(next))return p;visited.add(k);queue.push({s:next,path:p});}}
 throw new Error('本阶段未找到保留既有结构的路径。');
}
const orientKey=(s:CubeState)=>facelets(s).U.map(c=>c===colors.U?'1':'0').join('')+['F','R','B','L'].map(f=>facelets(s)[f as Face].slice(0,3).map(c=>c===colors.U?'1':'0').join('')).join('');
/** Goal-constrained seven-stage plan, not chunks of a generic two-phase solution. */
export function solveTeaching(input:CubeState):Stage[]{
 let current=canonicalState(input);const stages:Stage[]=[];
 const add=(title:string,explanation:string,goal:string,moves:string[],index:number)=>{const start=current,end=applyAlg(start,moves);if(!stageGoals[index](end))throw new Error(title+'：目标复核失败');stages.push({title,explanation,goal,notation:moves.join(' '),start,end});current=end};
 add('01 底层十字','使用四条目标棱的精确状态搜索，以 HTM（一次 180° 也计一步）寻找最短底十字。每条白棱都要和侧面中心对齐。','四条白棱位置、方向均正确',solveCross(current),0);
 {
  const moves:string[]=[];let s=current;const locked=[...crossIds];
  for(const id of bottomCorners){const path=searchMacro(s,cornerMacros,t=>pieceSolved(t,id),t=>all(t,locked),t=>pieceKey(t,id));s=applyAlg(s,path);moves.push(...path);locked.push(id)}
  add('02 底层角块','依次观察四个目标角槽，用 U 转动调位，再用短插入手法取得或送回对应角块。每组手法结束后，保护已完成的十字与角块。','整个底层完成',moves,1);
 }
 {
  const moves:string[]=[];let s=current;const locked=[...crossIds,...bottomCorners];
  for(const id of middleIds){const path=searchMacro(s,middleMacros,t=>pieceSolved(t,id),t=>all(t,locked),t=>pieceKey(t,id));s=applyAlg(s,path);moves.push(...path);locked.push(id)}
  add('03 中层棱块','沿用左右插入公式，把不带顶面颜色的棱移到中层；若卡错，先利用空槽取出。每次完成时保持底层和已锁定的棱块。','前两层完成',moves,2);
 }
 add('04 顶层十字','搜索 F 包裹的基础手法及 U 调整，使四条黄棱朝上。目标是定向，不要求棱已经归位。','顶层十字且前两层完整',searchMacro(current,edgeOll,topCross,t=>all(t,allF2L),t=>facelets(t).U.filter((_,i)=>[1,3,5,7].includes(i)).map(c=>c===colors.U?'1':'0').join('')),3);
 add('05 顶面定向','由 U 调整与 Sune/逆 Sune 生成转换路径，每组操作保持前两层与顶层十字。','整个黄色面定向',searchMacro(current,cornerOll,topFace,t=>all(t,allF2L)&&topCross(t),orientKey),4);
 add('06 顶层角块归位','观察角块的三色归属，用角交换手法或 T 型交换手法和 U 对齐，将四角送到正确槽位；暂不要求棱归位。','四个顶角及顶面均正确',searchMacro(current,cornerPll,topCorners,t=>all(t,allF2L)&&topFace(t),t=>REID.CORNERS.slice(0,4).map(id=>pieceKey(t,id)).join(';')),5);
 add('07 顶层棱块归位','选择三棱循环或对棱/相邻棱互换手法，确保四角和顶面不变。','魔方完全还原',searchMacro(current,edgePll,isSolved,t=>all(t,allF2L)&&topFace(t)&&topCorners(t),t=>REID.EDGES.slice(0,4).map(id=>pieceKey(t,id)).join(';')),6);
 return stages;
}
