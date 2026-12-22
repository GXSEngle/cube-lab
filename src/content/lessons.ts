/**
 * Cube Lab original teaching curriculum.
 * Algorithms use standard Singmaster notation, white D and yellow U.
 * Teaching checkpoints are real facelet predicates, never sequence equality.
 * References (method conventions): https://www.jperm.net/3x3
 * https://www.jperm.net/3x3/cfop  https://www.jperm.net/3x3/cfop/ll
 * https://tutorial.rouxers.com/intermediate/first-block.html
 * https://tutorial.rouxers.com/intermediate/second-block.html
 * https://sites.google.com/view/kianroux/eo
 */
import { solved, applyAlg, inverse, facelets, isSolved, type CubeState } from '../engine/index';

export type Route = 'LBL' | 'CFOP' | 'Roux';
export interface Lesson {
  id: string; route: Route; title: string; summary: string; principle: string;
  observe: string; notation: string; setupMoves?: string; goal: string;
  steps: string[]; mistakes: string[]; highlight?: string[];
  protectedPieces?: string[]; check?: (state: CubeState)=>boolean;
  prerequisites?: (state: CubeState)=>boolean;
  group?: string; goalDescription?: string;
  /** If this lesson has a staged route, labels and move groups for checkpoints. */
  stages?: {label:string; notation:string; check:(state:CubeState)=>boolean}[];
}

type F = Record<string,string[]>;
const sides = ['F','R','B','L'];
const edgeIndices = [1,3,5,7];
const cornerIndices = [0,2,6,8];
const every = (f:F,face:string,inds:number[],color=f[face][4]) =>
  inds.every(i=>f[face][i]===color);
const cross = (f:F) => every(f,'D',edgeIndices) && sides.every(k=>every(f,k,[7]));
const layer = (f:F) => every(f,'D',[0,1,2,3,4,5,6,7,8]) && sides.every(k=>every(f,k,[6,7,8]));
const f2l = (f:F) => layer(f) && sides.every(k=>every(f,k,[3,4,5]));
const topCross = (f:F) => f2l(f) && every(f,'U',edgeIndices);
const topFace = (f:F) => topCross(f) && every(f,'U',cornerIndices);
const cornerPlaced = (f:F) => topFace(f) && sides.every(k=>every(f,k,[0,2]));
const fixed = {U:'yellow',D:'white',F:'green',B:'blue',R:'red',L:'orange'};

/** Roux uses fixed reference stickers, not the moving M-slice center color. */
const leftBlock = (f:F) => every(f,'L',[3,4,5,6,7,8],fixed.L) &&
  every(f,'D',[0,3,6],fixed.D) && every(f,'F',[3,6],fixed.F) && every(f,'B',[5,8],fixed.B);
const rightBlock = (f:F) => every(f,'R',[3,4,5,6,7,8],fixed.R) &&
  every(f,'D',[2,5,8],fixed.D) && every(f,'F',[5,8],fixed.F) && every(f,'B',[3,6],fixed.B);
const blocks = (f:F)=>leftBlock(f)&&rightBlock(f);
const rouxCorners = (f:F)=> blocks(f) &&
  every(f,'U',cornerIndices,fixed.U) &&
  sides.every(k=>every(f,k,[0,2],fixed[k as keyof typeof fixed]));
const eo = (f:F)=>rouxCorners(f) && [f.U[1],f.U[3],f.U[5],f.U[7],f.D[1],f.D[7]]
  .every(v=>v===fixed.U||v===fixed.D);
const ulur = (f:F)=>eo(f)&&f.U[3]===fixed.U&&f.U[5]===fixed.U&&f.L[1]===fixed.L&&f.R[1]===fixed.R;
const ft=(f:F)=>cross(f)&&every(f,'F',[5,8])&&every(f,'R',[3,6])&&every(f,'D',[2]);
const onFaces=(predicate:(f:F)=>boolean)=>(state:CubeState)=>predicate(facelets(state));
const expected=(notation:string)=>(state:CubeState)=>{
  const a=facelets(state),b=facelets(applyAlg(solved(),notation));
  return (Object.keys(b) as (keyof typeof b)[]).every(k=>b[k].every((c,i)=>a[k][i]===c));
};
export const stageChecks = {
  cross:onFaces(cross),layer:onFaces(layer),f2l:onFaces(f2l),topCross:onFaces(topCross),
  topFace:onFaces(topFace),cornerPlaced:onFaces(cornerPlaced),solved:isSolved,
  leftBlock:onFaces(leftBlock),blocks:onFaces(blocks),rouxCorners:onFaces(rouxCorners),
  eo:onFaces(eo),ulur:onFaces(ulur),frontRightPair:onFaces(ft),
};
const SEXY="R U R' U'";
const LEFT="L' U' L U";
const SUNE="R U R' U R U2 R'";
const EO="F R U R' U' F'";
const MID_RIGHT="U R U' R' U' F' U F";
const MID_LEFT="U' L' U L U F U' F'";
const T="R U R' U' R' F R2 U' R' U' R U R' F'";
const UA="M2 U M U2 M' U M2";
const UB="M2 U' M U2 M' U' M2";
const H="M2 U M2 U2 M2 U M2";
const Z="M2 U M2 U M' U2 M2 U2 M' U2";

/** Orientation signature consists of four oriented-corner sticker positions only.
 * Traversal keys are independent of cubie identity and U-layer permutations. */
export function cornerOrientationKey(state:CubeState):string{
  const f=facelets(state), c=f.U[4];
  const groups: [string,string,string][]=[
    [f.U[0],f.B[2],f.L[0]],[f.U[2],f.R[2],f.B[0]],
    [f.U[8],f.F[2],f.R[0]],[f.U[6],f.L[2],f.F[0]],
  ];
  return groups.map(g=>String(g.indexOf(c))).join('');
}
export function canonicalCornerOrientation(state:CubeState):string{
  const s=[0,1,2,3].map(i=>cornerOrientationKey(i?applyAlg(state,i===1?'U':i===2?'U2':"U'"):state));
  return s.sort()[0];
}
/** Breadth-first macro search in the 27-state orientation graph using only U and Sune.
 * Every macro ends with F2L and oriented U edges preserved. */
export function sunePath(start:CubeState):string[]|null {
  if(!stageChecks.topCross(start))return null;
  const q:{s:CubeState;path:string[]}[]=[{s:start,path:[]}], seen=new Set<string>();
  for(let i=0;i<q.length;i++){
    const {s,path}=q[i], key=cornerOrientationKey(s);
    if(seen.has(key))continue;
    seen.add(key);
    if(stageChecks.topFace(s))return path;
    for(const m of [SUNE,'U','U2',"U'"]){
      const n=applyAlg(s,m);if(!seen.has(cornerOrientationKey(n)))q.push({s:n,path:[...path,m]});
    }
  }
  return null;
}
export function suneTransitions(start:CubeState){
  const path=sunePath(start);if(!path)return [];
  let s=start;
  return path.map(notation=>{const before=cornerOrientationKey(s);s=applyAlg(s,notation);return {before,notation,after:cornerOrientationKey(s),state:s}});
}
/** Invert cube so target is D, always orient the same DFR slot.
 * The corner returns to the target slot after each pair of right-hand triggers.
 * Advance exactly four D turns and restore the reference frame. */
export function invertedCornerPath(start:CubeState):string[]|null {
  if(!stageChecks.topCross(start))return null;
  let s=applyAlg(start,'z2');const actions=['z2'];
  for(let i=0;i<4;i++){
    let count=0;
    while(facelets(s).D[2]!==facelets(s).D[4]&&count<2){
      s=applyAlg(s,`(${SEXY})2`);actions.push(`(${SEXY})2`);count++;
    }
    if(facelets(s).D[2]!==facelets(s).D[4])return null;
    s=applyAlg(s,'D');actions.push('D');
  }
  s=applyAlg(s,'z2');actions.push('z2');
  return stageChecks.topFace(s)?actions:null;
}

const inv=(s:string)=>inverse(s).join(' ');
const seed=(s:string)=>applyAlg(solved(),s);
const data:Lesson[]=[];
type Input=Omit<Lesson,'setupMoves'|'check'> & {setupMoves?:string;check:(state:CubeState)=>boolean};
function add(x:Input){data.push({...x,setupMoves:x.setupMoves===undefined?inv(x.notation):x.setupMoves});}
const bottomEdges=['FD','RD','DB','DL'];
const topCorners=['URF','UFL','ULB','URB']; // immutable identities are set-canonical in renderer
const rightSlot=['RFD','RF'];
const leftSlot=['FDL','FL'];
const rouxLeft=['DL','FL','LB','FDL','DLB'];
const rouxRight=['RD','RF','RB','RFD','RDB'];
const topEdges=['UF','UR','UB','UL'];
const crossText='四条白棱都接回白中心，同时侧面底层中间格分别对齐四个侧中心。';
const firstText='四个白角的三种颜色都与所在槽位的三个中心吻合；白十字仍然完整。';
const firstTwoText='底面九格同色，四个侧面下面两行各自同色。';
const protectCross=bottomEdges;
const protectF2L=['FD','RD','DB','DL','RFD','FDL','DLB','RDB','RF','FL','LB','RB'];
const goalTitle='完成目标状态，而非背出指定公式';

add({id:'LBL-00-STRUCTURE',route:'LBL',group:'预备',title:'认识魔方：棱、角、中心',summary:'中心给出颜色参考，棱有两色，角有三色。旋转不会改变一个块自身的颜色。',observe:'观察白绿棱：它永远只可能回到白绿两中心的交界。找出红绿白角的三个颜色。',principle:'贴纸不是自由移动的单元；一个物理块具有固定的颜色组合。转层改变块的位置以及朝向，转动摄像机二者都不改变。',notation:"R U U' R'",setupMoves:'',goal:'观察转层后回到完成态',steps:['执行 R，追踪右边的棱与角','上层 U 后用 U\' 撤回','执行 R\'，观察原来的块精确归位'],mistakes:['同色的一面未必归位；检查侧面配色。','把改变视角当成转体。'],highlight:['FD','URF','U'],check:stageChecks.solved});
add({id:'MOVE-001',route:'LBL',group:'预备',title:'R：右面顺时针',summary:'面对右面而非面对屏幕，顺时针转四分之一圈。',observe:'从右侧看右面，判断原本上方的右面块去哪里。',principle:'R 围绕固定右中心的法线转动；观察角度随意变化，不影响公式方向。',notation:'R',setupMoves:'',goal:'从完成态正确执行 R',steps:['先找到 R 的右面','沿该面顺时针 90°','比较 U、F、D、B 的右侧条带'],mistakes:["R' 是相反方向","转体 x 会移动全部层"],highlight:['R','UR','RD','RF','RB'],check:expected('R')});
add({id:'MOVE-002',route:'LBL',group:'预备',title:"U' 与 F2：熟悉逆转和半转",summary:'撇号是逆方向，2 是半圈；逆操作抵消。',observe:'以该面正向视角判读，不依赖握持方向。',principle:'四分之一转的四次重复是恒等变换；半转与自己的逆相同。',notation:"U' F2",setupMoves:'',goal:"按顺序执行 U' F2",steps:['找到 U 顶层，逆时针转 90°','找到 F 前面，转 180°','观察两次四分之一转与一次半转的相同终态'],mistakes:['从下向上观察 U 面会把方向看反。','F2 不意味着两层宽转。'],check:expected("U' F2")});

add({id:'LBL-01-A',route:'LBL',group:'01 底层十字',title:'小花与底十字',summary:'先把白棱送到黄色中心四周，以此解耦寻找与配色。',observe:'白棱已经集中成小花。白绿色棱的侧面必须面对绿中心后再转下去。',principle:'F2 将当前 UF 棱送至 DF，同时不会改变这块的两色组合。每次先对侧中心，再送到底层。',notation:'F2 R2 B2 L2',setupMoves:'L2 B2 R2 F2',goal:crossText,steps:['寻找 UF 的白绿色棱，绿色朝向 F 中心','F2 将其送到底层','对 R、B、L 重复侧中心对齐与半转','最后逐一查看四个侧面的底中格'],mistakes:['只检查 D 面白色十字，忘记侧中心。','把已经对齐的花瓣在 U 层转走，未重新对齐中心。'],highlight:bottomEdges,check:stageChecks.cross});
add({id:'LBL-01-B',route:'LBL',group:'01 底层十字',title:'中层白棱：绕开已完成的棱',summary:'先找到方向，再决定是否送入上层或直接送下。',observe:'白绿目标棱不在底部。先尝试转前层把它送回白绿槽。',principle:'中层棱只能沿相邻层移动。若一转会动到别的已完成棱，就先暂移、操作、恢复。',notation:"F'",goal:crossText,steps:['找白绿棱，不只找白贴纸','模拟 F\' 的运动方向','检查目标槽，下层十字对齐'],mistakes:['为让白色朝下而直接乱转白面。'],highlight:['FD'],check:stageChecks.cross});
add({id:'LBL-01-C',route:'LBL',group:'01 底层十字',title:'底层错位：交换前必须取出',summary:'白棱处于底层不一定正确，翻转方向也可能错。',observe:'观察 D 层一条棱的侧色是否匹配中心。',principle:'把错棱送到上层，侧中心重新对齐，再转 F2。利用上层缓冲能保持其他底棱不受影响。',notation:"F2 U' R2 U F2",goal:crossText,steps:['提起错误底棱','用 U 层重新选择适当槽位','送回，再逐条复核'],mistakes:['转 D 整圈企图只修一条棱。'],highlight:bottomEdges,check:stageChecks.cross});
add({id:'LBL-02-R',route:'LBL',group:'02 底层角块',title:'右前槽：上左下右',summary:'R U R\' U\' 用四动将目标角绕入右前下槽。',observe:'找到白红绿角的家：D、F、R 三个中心的交会处。',principle:'R 把槽口打开，U 改变顶层角的相对位置，R\' 关回槽，U\' 恢复上层基准。过程中邻块暂时移动，但白十字在四步结束时复原。',notation:SEXY,goal:firstText,steps:['目标角放在右前上方，观察白贴纸朝右','R U：打开槽口并移走角','R\' U\'：复原开口和上层','只有四步结束后检查目标角，如果仍不正则重复'],mistakes:['在三步结束时看到白色朝下就停止。','白色朝上时硬把角塞到底层，导致朝向错误。'],highlight:['RFD','URF'],protectedPieces:protectCross,prerequisites:stageChecks.cross,check:stageChecks.layer});
add({id:'LBL-02-R2',route:'LBL',group:'02 底层角块',title:'白色朝上：完整重复而非单独拧角',summary:'右手四步的重复会让目标角沿合法路径改变朝向。',observe:'目标白红绿角在槽口附近，但白贴纸方向与直接插入不同。',principle:'每两组动作，目标角回到同一类空间位置且朝向变化；完整六组动作恢复初态。利用周期性而不是拆掉角块。',notation:`(${SEXY})3`,goal:firstText,steps:['判断角块三色确定槽位','每组完整做完再观察','直到白贴纸朝下且侧色匹配，不要只数固定次数'],mistakes:['三个颜色凑对但槽位不对。','中途换握持方向。'],highlight:['RFD','URF'],protectedPieces:protectCross,prerequisites:stageChecks.cross,check:stageChecks.layer});
add({id:'LBL-02-FRONT',route:'LBL',group:'02 底层角块',title:'白色朝前：同一目标槽的另一种朝向',summary:'目标角与前一案例是同一块，但白贴纸指向前面。',observe:'定位白红绿角，注意白贴纸朝前而不是右侧或上侧。',principle:'固定右前工作槽，右手四步每次结束都重新识别角的方向。此示例中五组操作恢复底角；更熟练时可选择逆触发器减少动作。',notation:`(${SEXY})5`,goal:firstText,steps:['固定右前下槽','观察白贴纸朝前的情况','重复完整四步直到目标角归位','检查十字没有破坏'],mistakes:['为了把白色转下去，随意转 F 或 D。','只执行一半触发器。'],highlight:['RFD','URF'],protectedPieces:protectCross,prerequisites:stageChecks.cross,check:stageChecks.layer});
add({id:'LBL-02-L',route:'LBL',group:'02 底层角块',title:'左前槽：镜像操作',summary:'用 L\' U\' L U 插入左前角，保持已完成十字。',observe:'白橙绿角应落在左前下槽，当前开口在左手。',principle:'与右手动作完全镜像，观察左面的逆转定义；无需强行把左槽转到右边。',notation:LEFT,goal:firstText,steps:['将目标角对准左前槽','L\' U\' 打开并调整','L U 关闭并恢复'],mistakes:['镜像时只替换 R 为 L，没有同时反向。'],highlight:['FDL','UFL'],protectedPieces:protectCross,prerequisites:stageChecks.cross,check:stageChecks.layer});
add({id:'LBL-02-D',route:'LBL',group:'02 底层角块',title:'错插角：先取出再插入',summary:'角在底层但配色不对时，把它先送回自由的顶层。',observe:'D 面看着接近完成，但底角侧面不匹配。',principle:'不要破坏整个白底。使用完整右手手法让角回到 U 层，再按三色判断其槽位及插入方向。',notation:`(${SEXY})2`,goal:firstText,steps:['定位错误角块所在的槽','完整执行取出动作','把角以正确方向插回','重新检查十字与其余三个角'],mistakes:['直接转 D 去迎合一个错角。'],highlight:['RFD'],protectedPieces:protectCross,prerequisites:stageChecks.cross,check:stageChecks.layer});

add({id:'LBL-03-R',route:'LBL',group:'03 中层棱块',title:'右插：对齐前色，配对后关闭',summary:'顶层寻找不含黄色的棱；前色对中心，另一个颜色朝右。',observe:'绿红棱在 U 层，绿色面对绿中心，红色应向 R 插入。',principle:'先让开右槽，把棱绕到角旁形成一组，再恢复原本白角。把八步看成两段，前段准备，后段收口。',notation:MID_RIGHT,goal:firstTwoText,steps:['U：先把棱移离槽口','R U\' R\'：右槽角参与配对','U\' F\' U F：完成插入并恢复前层'],mistakes:['黄边是顶层棱，不该插入中层。','顶部颜色属于左中心却执行右插。'],highlight:rightSlot,protectedPieces:bottomEdges,prerequisites:stageChecks.layer,check:stageChecks.f2l});
add({id:'LBL-03-L',route:'LBL',group:'03 中层棱块',title:'左插：镜像配对',summary:'前色对齐，另一个颜色属于左中心。',observe:'绿橙棱在顶层，绿色面对 F 中心，橙色属于左面。',principle:'左插与右插对称：先让开左边，后围绕前层复原。',notation:MID_LEFT,goal:firstTwoText,steps:['U\' 让开左槽','L\' U L 准备角棱配合','U F U\' F\' 关闭'],mistakes:['只换 L/R 不换方向。'],highlight:leftSlot,protectedPieces:bottomEdges,prerequisites:stageChecks.layer,check:stageChecks.f2l});
add({id:'LBL-03-EXIT',route:'LBL',group:'03 中层棱块',title:'中层错误棱：以替换完成取出',summary:'错误中棱的出路不是拆块，而是用上层任意棱替换它。',observe:'目标棱可能在错误槽或在原槽翻面。找到错误棱所在的槽。',principle:'插入动作本身会排出原槽棱；第一次目标是取出，第二次才是归位。',notation:`${MID_RIGHT} U2 ${MID_RIGHT}`,goal:firstTwoText,steps:['找错误槽','插入一条临时棱使旧棱到 U 层','重新对齐侧中心并插入','验证底层和中层'],mistakes:['临时插入后必须继续检查，而非当成已完成。'],protectedPieces:bottomEdges,prerequisites:stageChecks.layer,check:stageChecks.f2l});

add({id:'LBL-04-LINE',route:'LBL',group:'04 顶层十字',title:'一字：横放再翻棱',summary:'用 F 包围右手四步，使顶层棱发生定向变化。',observe:'先忽略四个角，只观察 U 面四个边中格。若一字存在，沿左右方向摆放。',principle:'F 将两条需翻转的棱暂时带进工作区域，触发器改变它们；F\' 关闭前层并复原前两层。',notation:EO,goal:'保持前两层，同时顶面四棱与顶中心同色。',steps:['检查底面与四侧下面两行','摆成横向一字','F，完整执行 R U R\' U\'，F\'','检查 U1、U3、U5、U7，不要求侧色配对'],mistakes:['把竖直一字当作横线。','只看到两个黄角就误判顶十字。'],highlight:topEdges,protectedPieces:protectF2L,prerequisites:stageChecks.f2l,check:stageChecks.topCross});
add({id:'LBL-04-BEND',route:'LBL',group:'04 顶层十字',title:'小拐角：先摆到正确方向',summary:'相邻黄棱经过一次变形可能成为一字，继续观察再做。',observe:'两条黄棱构成直角。调整 U 层，不要动已经完成的下两层。',principle:'顶层棱定向只有偶数个坏棱；公式把两个边翻转并改变顶层排列，形状是中间状态而非完成条件。',notation:`${EO} U ${EO}`,goal:'顶面四棱同色，前两层保持。',steps:['观察拐角位置：不要数角块','执行一组完整公式','出现一字后调整 U 到指定方向，再执行同一公式','检查四个边向上'],mistakes:['不观察形状就重复公式。'],highlight:topEdges,protectedPieces:protectF2L,prerequisites:stageChecks.f2l,check:stageChecks.topCross});
add({id:'LBL-04-DOT',route:'LBL',group:'04 顶层十字',title:'点：通过中间形态过渡',summary:'点表示四个棱都没有向上，操作必须经过中间形态。',observe:'中心黄色但四棱均未朝上。执行公式后看哪两条棱改变了。',principle:'一条棱不能单独翻转，因此棱定向改变按偶数计。点、拐角和一字之间形成可理解的转换。',notation:`${EO} ${EO} U ${EO}`,goal:'顶面四棱同色，前两层保持。',steps:['从点执行公式形成中间形态','按当前形状调 U','重复直至十字，不靠盲目次数'],mistakes:['把角向上数进顶十字。'],highlight:topEdges,protectedPieces:protectF2L,prerequisites:stageChecks.f2l,check:stageChecks.topCross});

// Seven independently labelled 2-look OLL patterns. Macro paths are generated by actual orientation search.
export const cornerCases = [
  {id:21,name:'H / Double Sune',alg:"R U2 R' U' R U R' U' R U' R'",feature:'顶面没有黄角；两组对眼分别在相对的侧面。'},
  {id:22,name:'Pi',alg:"R U2 R2 U' R2 U' R2 U2 R",feature:'顶面没有黄角；一个侧面有完整对眼，余下黄角分布到对侧的相邻面。'},
  {id:23,name:'U / Headlights',alg:"R2 D R' U2 R D' R' U2 R'",feature:'两个相邻黄角朝上，另外两角黄贴纸在同一侧面。'},
  {id:24,name:'T / Chameleon',alg:"r U R' U' r' F R F'",feature:'两个相邻黄角朝上，另外两个黄贴纸在不同侧面。'},
  {id:25,name:'L / Bowtie',alg:"F' r U R' U' r' F R",feature:'两个对角的黄色角贴纸朝上。'},
  {id:26,name:'Anti-Sune',alg:"R U2 R' U' R U' R'",feature:'仅一个黄角朝上，三个侧黄角沿一个方向排列。'},
  {id:27,name:'Sune',alg:SUNE,feature:'仅一个黄角朝上，三个侧黄角的排列方向与 Anti-Sune 相反。'},
] as const;
for(const c of cornerCases){
  const setup=inv(c.alg), s=seed(setup);
  const viaSune=sunePath(s);
  if(viaSune) add({id:`LBL-05-B-${c.id}`,route:'LBL',group:'05B 小鱼路线',title:`${c.name} · 小鱼转换`,summary:c.feature+' 只使用 U 层调整和同一个 Sune 公式即可完成。',observe:'只比较四个顶角的黄色贴纸位置；每次执行前检查当前形状。',principle:'Sune 对四个顶角重新定向，同时保持前两层及顶层棱朝向。由实际角朝向状态图搜索到达目标，不进行盲目重复。',notation:viaSune.join(' '),setupMoves:setup,goal:'顶面九格同色，前两层不变；不要求顶层排列。',steps:viaSune.map((m,i)=>m===SUNE?`阶段 ${i+1}：保持当前摆放，执行小鱼，然后重新识别角方向。`:`阶段 ${i+1}：只旋转上层 ${m}，把待处理的黄色贴纸送到下一步需要的位置。`),mistakes:['只看顶面一个黄角，不看侧面哪边有黄色。','执行一半小鱼或随意转体，使状态路径不成立。'],highlight:topCorners,protectedPieces:protectF2L,prerequisites:stageChecks.topCross,check:stageChecks.topFace});
  const viaInvert=invertedCornerPath(s);
  if(viaInvert) add({id:`LBL-05-A-${c.id}`,route:'LBL',group:'05A 倒置逐角',title:`${c.name} · 逐角定向`,summary:'与小鱼路线处理同一初态，翻转魔方后固定处理右前下角。',observe:'翻转后目标黄色面在 D。跟踪四角，而非被暂时打乱的上两层迷惑。',principle:'成对执行完整 R U R\' U\' 可调整固定位置的角朝向；中间破坏在所有目标角操作完成后恢复。只转 D 把下一个角送到同一位置，最后 z2 回正常朝向。',notation:viaInvert.join(' '),setupMoves:setup,goal:'恢复原朝向后整个 U 面同色、F2L 完整。',steps:viaInvert.map((m,i)=>m==='z2'?(i===0?'z2：倒置整个魔方。':'z2：恢复正常参考朝向。'): m==='D'?'只转当前底层，把下一角送到固定的 DFR。':'完整执行两组右手四步；完成后检查这一角黄色朝下。'),mistakes:['看到非目标面暂时被打乱就停下。','角块好像朝下但尚未做完完整四步组。','在处理不同角之间转动整个魔方而不是 D。'],highlight:topCorners,prerequisites:stageChecks.topCross,check:stageChecks.topFace});
  add({id:`CFOP-OLL-${c.id}`,route:'CFOP',group:'03 Two-look OLL',title:`OLL ${c.id} · ${c.name}`,summary:c.feature,observe:'对照 U 面及四个侧面顶角贴纸，不看棱的排列。',principle:'该算法专门解决此角定向类别。在前两层与四个顶棱定向的约束下，它改变顶层角的方向。',notation:c.alg,setupMoves:setup,goal:'顶面全部定向，F2L 和已定向顶棱保留。',steps:['从顶角黄贴纸数目确定形态','用侧面黄贴纸确定 AUF 摆放','执行本例公式','核对九格同色；进入 PLL'],mistakes:['混淆 Sune 与 Anti-Sune。','把 PLL 当成 OLL 目标，试图立即对齐所有侧色。'],highlight:topCorners,protectedPieces:protectF2L,prerequisites:stageChecks.topCross,check:stageChecks.topFace});
}
add({id:'LBL-06-CORNERS',route:'LBL',group:'06 顶层角块归位',title:'角块的家：看三色与对眼',summary:'顶面全黄后每个角仍可能在错误位置。利用相邻两个角侧色相同的对眼识别位置。',observe:'侧面顶层两端颜色是否相同？它们属于哪个侧面？',principle:'T 交换两个相邻顶角与两条顶棱，保持整面黄色及前两层。角归位阶段允许棱继续混乱。',notation:T,goal:'U 面完整；所有顶层角侧色与中心一致。',steps:['寻找一对相邻同色角','将对眼转到参考方向','执行角调整手法','用 U 层最后对齐四个角；不关心顶层棱'],mistakes:['看黄色正确就直接认定角块位置正确。','把对眼面直接认作完成面，忽略中心匹配。'],highlight:topCorners,protectedPieces:protectF2L,prerequisites:stageChecks.topFace,check:stageChecks.cornerPlaced});
for(const p of [
  {id:'CW',title:'三棱轮换 · 方向 A',alg:UA,desc:'一个棱归位，另三个构成三循环。'},
  {id:'CCW',title:'三棱轮换 · 方向 B',alg:UB,desc:'同样一个固定棱，另外三个沿相反方向循环。'},
  {id:'H',title:'对棱互换 · H',alg:H,desc:'所有角都正确；两对相对棱互换。'},
  {id:'Z',title:'邻棱成对互换 · Z',alg:Z,desc:'两对相邻棱互换，区别于相对位置交换。'},
]) add({id:`LBL-07-${p.id}`,route:'LBL',group:'07 顶层棱块归位',title:p.title,summary:p.desc,observe:'先找到正确的棱或识别两个换位方向；判断依据是侧中心对齐，而不是 U 面颜色。',principle:'中层 M 与 U 合作挪动棱，完成算法后中心回到原位，四个顶角保持原有位置。',notation:p.alg,goal:'六个面全部同色并与中心匹配。',steps:['验证顶角均已归位','确定应轮换的棱及方向','执行公式并查看每条棱的目标位置','若只剩整体 U 层偏移，最后 AUF 对齐'],mistakes:['看到一个完整侧面就不再判断轮换方向。','M 的旋转方向与 L 一致，不能按 R 方向理解。'],highlight:topEdges,protectedPieces:protectF2L,prerequisites:stageChecks.cornerPlaced,check:stageChecks.solved});
add({id:'LBL-08-AUF',route:'LBL',group:'07 顶层棱块归位',title:'AUF：最后对齐',summary:'最后一个 U 转动可能就是全部答案。',observe:'顶层各块相互配对，但侧面一整行颜色不对。',principle:'AUF 表示最后调整 U 层，把整层相对中心一起送回。',notation:'U',goal:'六面完成',steps:['对比 F 顶行与 F 中心','转 U 直到匹配','检查其他面'],mistakes:['已是 AUF 状态仍套长公式。'],check:stageChecks.solved});

add({id:'CFOP-01-CROSS',route:'CFOP',group:'01 Cross',title:'观察期规划十字',summary:'把白十字直接做在底部，并用侧中心为配色基准。',observe:'从当前角度同时追踪 DF、DR、DB、DL；不用中途转体来检查白面。',principle:'十字只约束四条棱。先规划两个棱之间的相对关系，再配合另两个。以 HTM 计面转一次记一步，F2 也算一步；理想十字在 8 HTM 内可解，但练习不强制每次达到。',notation:"R2 F2 U L2 U' B2",goal:crossText,steps:['先找到四条含白色棱','模拟目标棱下一步的位置','执行一连串规划后看侧色','比较更短的路线而不是单次手速'],mistakes:['为了观察底面频繁转体。','把四条棱看成四个相互独立的小题。'],highlight:bottomEdges,check:stageChecks.cross});
add({id:'CFOP-01-XCROSS',route:'CFOP',group:'01 Cross',title:'XCross：十字与第一对衔接',summary:'十字阶段顺势把第一组角棱配对并插入。',observe:'观察白绿红角与绿红棱，规划十字时让它们在最后一步附近形成组。',principle:'XCross 是十字加一对已还原 F2L，它不是单独的第五条十字棱。后续只剩三个槽。',notation:"F2 R U R'",goal:'白十字与右前 F2L 槽都完成。',steps:['先选定未来右前槽','规划十字与这对角棱的相对运动','到达目标后独立检查底棱、角和中棱'],mistakes:['只找到一块角或棱即称 XCross。'],highlight:['FD','RD','DB','DL','RFD','RF'],check:stageChecks.frontRightPair});
add({id:'CFOP-02-F2L-PAIR',route:'CFOP',group:'02 F2L',title:'角棱配对：先看家，再看关系',summary:'一组 F2L 由一个白角和一个无黄色中层棱组成。',observe:'找白红绿角与红绿棱；两者共享红绿颜色，目标槽在 RF。',principle:'正确配对是两块的共有颜色在同侧，并形成可一起送入槽的形态。U 调整位置，R 打开槽，U 改变相对位置，R\' 关闭。',notation:"U R U' R'",goal:'RF 槽的角与棱均归位，十字完整。',steps:['定位角和棱分别在哪里','检查白色朝向与棱共有侧色','移开目标槽、旋转 U，将两件共同放入','恢复槽口，检查保护的十字'],mistakes:['只让同色贴纸贴在一起，但白角方向不对。','没有考虑空槽，打乱另一对。'],highlight:rightSlot,protectedPieces:protectCross,check:stageChecks.frontRightPair});
add({id:'CFOP-02-HIDE',route:'CFOP',group:'02 F2L',title:'分离、藏角、再配对',summary:'顶层两件粘在错误方向时，先暂时分离。',observe:'对角和棱在 U 层靠近，颜色关系不符合可直接插入的模式。',principle:'暂将角藏入空槽，U 改变棱的位置，再把角带回原层；这样改变的是两块的相对关系，不是盲目转动整层。',notation:"R U2 R' U' R U R'",goal:'右前角棱成对归位，十字仍然完整。',steps:['打开空槽，暂时藏角','调 U 层使棱来到配对位置','带回角并将配好的组合一起插入','观察其他已完成槽有没有改变'],mistakes:['在已经完成的槽内藏角。','只记长公式而不检查共有颜色。'],highlight:rightSlot,protectedPieces:protectCross,check:stageChecks.frontRightPair});
add({id:'CFOP-02-BACK',route:'CFOP',group:'02 F2L',title:'后槽插入与多槽观察',summary:'减少 y 转体；学会使用背后槽。',observe:'目标后右槽的角棱已在顶层。前面不是唯一工作区。',principle:'同一个配对原理在背后槽以镜像手法完成，转体会增加识别负担。慢转时目光提前寻找下一对。',notation:"U' R' U R",goal:firstTwoText,steps:['确定目标在后方而非前方','利用 R\' 打开后槽','U 运送配对，R 关闭','把注意力移向下一组角棱'],mistakes:['看不到后槽就不断转体。','急速转动导致找不到下一对。'],protectedPieces:protectCross,check:stageChecks.f2l});
add({id:'CFOP-03-EO',route:'CFOP',group:'03 Two-look OLL',title:'Two-look OLL · 棱定向',summary:'先只解决四个顶棱，七种角定向情况随后统一识别。',observe:'忽略角和顶层侧色，只识别点、一字、拐角。',principle:'保持 F2L，先把边定向，减少第二眼识别复杂度。',notation:EO,goal:'顶十字完整、F2L 完成。',steps:['读顶面四个边中格','调整 U 摆放','执行翻棱算法后重新识别'],mistakes:['混淆角的朝向与棱朝向。'],prerequisites:stageChecks.f2l,check:stageChecks.topCross,highlight:topEdges});
add({id:'CFOP-03-FULL',route:'CFOP',group:'03 Full OLL',title:'Full OLL：57 类状态的识别',summary:'一次完成所有顶层块定向；完整 case 库用于逐步训练。',observe:'顶面图形提供第一线索，侧面黄色分布区别外观相近的情况。',principle:'OLL 只约束最后一层朝向，角与棱可继续换位。利用同类形状分组训练，再结合 U 层方向辨识。',notation:"r U R' U' r' F R F'",goal:'顶面全黄、F2L 完整。',steps:['数顶面黄棱','辨认角方向','通过侧贴纸区分同形案例','执行案例库对应公式，之后进入 PLL'],mistakes:['仅依靠顶面缩略图不看侧色。','为了保留所有顶层块位置而选择不必要的长公式。'],prerequisites:stageChecks.f2l,check:stageChecks.topFace});
add({id:'CFOP-04-2LOOK',route:'CFOP',group:'04 PLL',title:'Two-look PLL · 先角后棱',summary:'先保证四角配对，再处理四棱。',observe:'寻找两角组成的对眼，确认相邻还是对角交换。',principle:'T 类交换可保持顶面定向与 F2L，用于角归位。棱的排列可以留到第二眼；检查后再用 U 类或 H/Z 类。',notation:T,goal:'顶层角归位，顶面定向及下两层不破坏。',steps:['辨认对眼与相邻角','按案例摆放后执行','调整 U 使角与侧中心对应','剩余棱从 U/H/Z 四类识别'],mistakes:['把已形成同色条的方向和中心配色混淆。'],prerequisites:stageChecks.topFace,check:stageChecks.cornerPlaced});
add({id:'CFOP-04-FULL',route:'CFOP',group:'04 PLL',title:'Full PLL · 两面观察与 AUF',summary:'21 种非完成置换情况；先看对眼、三格同色条及其相对关系。',observe:'利用前面和右面的侧色区别 T/J/R/G 等常见类型，必要时观察第三面。',principle:'PLL 改变角和棱的排列而保持朝向。当所有块排列正确，只剩 AUF，使用最少 U 调整。',notation:`${T} U2`,goal:'六面完全归位。',steps:['寻找已完成面、同色块与对眼','判断案例和摆放方向','执行完整算法','预判最后 AUF 并归位'],mistakes:['忽略侧面相对颜色关系，只看某一固定颜色。'],prerequisites:stageChecks.topFace,check:stageChecks.solved});

add({id:'ROUX-01-FB',route:'Roux',group:'01 First Block',title:'第一桥：建立左侧 1×2×3',summary:'不先做四棱十字，而是在左侧建立五个活动块和中心的连接。',observe:'定位 DL 棱，再找 FL、BL 棱及它们对应的白橙角。',principle:'先形成 1×2×2 小块，再把另一对角棱接入成为完整桥。第一桥前可以自由选择层动作；不必同时解决 DF 和 DB。',notation:"L' U L U' L' U' L",goal:'左面下两行完成且 D/F/B 相邻区域正确，不要求中间层中心。',steps:['定位白橙棱，连接 L 中心','配第一组橙绿角棱','把后一组橙蓝角棱接入','检查左侧完整桥；M 层仍自由'],mistakes:['习惯性先做整个底十字。','只做左面同色而忽略底面/前后面相邻色。'],highlight:rouxLeft,check:stageChecks.leftBlock});
add({id:'ROUX-02-SB',route:'Roux',group:'02 Second Block',title:'第二桥：用 R、r、U、M 保持左桥',summary:'在对侧建立另一个 1×2×3，利用 M 空间减少无效动作。',observe:'左桥已经完成。找 DR、RF、RB 和两个白红角。注意 DF/DB 不属于任何桥。',principle:'R、r、M、U 不触及左桥五个活动块所在区域（r 只含 R 与 M）。把空闲中层当作缓冲，配角棱再关槽。',notation:"r U r' U' R U R'",goal:'两座桥正确，允许 M 和 U 余下六棱任意合法状态。',steps:['锁定左桥的五个活动块','用 M 将待处理棱送进自由通道','用 R/r 和 U 配角棱','核对右侧桥，同时左桥保持'],mistakes:['无理由使用 L、D、F、B 破坏第一桥。','将 M 中心位置变化误判为左桥损坏。'],highlight:rouxRight,protectedPieces:rouxLeft,prerequisites:stageChecks.leftBlock,check:stageChecks.blocks});
add({id:'ROUX-03-O',route:'Roux',group:'03 CMLL',title:'CMLL 简化第一眼 · 四角定向',summary:'两个桥完成后，只处理上层四个角，不要求先做好顶十字。',observe:'比较四个 U 角的黄色贴纸；忽略四个顶棱颜色。',principle:'CMLL 允许剩余六棱发生置换和方向变化，因此比要求保持 F2L 的 OLL/PLL 多一些自由度。本例用熟悉的 Sune 调整角。',notation:SUNE,goal:'两桥完好且四个顶角黄色朝上。',steps:['只观察角，不看棱','摆好小鱼朝向','执行 Sune 后检查四角','若尚未全向上，调整 U 后选择下一次 Sune'],mistakes:['要求顶层十字先完成。'],highlight:topCorners,protectedPieces:[...rouxLeft,...rouxRight],prerequisites:stageChecks.blocks,check:onFaces(f=>blocks(f)&&every(f,'U',cornerIndices,fixed.U))});
add({id:'ROUX-03-P',route:'Roux',group:'03 CMLL',title:'CMLL 第二眼 · 角块置换',summary:'识别对眼；四个顶角要朝向正确且位置正确。',observe:'查看 L/R/F/B 顶层两端角贴纸，位置与中心是否匹配。',principle:'角块任务可以与最后六棱分开；本例用 T 类角换手法，有意忽略棱的变化。全 CMLL 将两眼合并为 42 种情况。',notation:T,goal:'双桥和四个顶角位置、朝向完全正确。',steps:['识别相邻或对角交换','选择角置换动作并完整执行','必要时 AUF 对齐角','剩下棱全交给 LSE'],mistakes:['为了保持顶层棱而增加不必要动作。'],highlight:topCorners,protectedPieces:[...rouxLeft,...rouxRight],prerequisites:stageChecks.blocks,check:stageChecks.rouxCorners});
add({id:'ROUX-04-EO',route:'Roux',group:'04 LSE',title:'EO：识别最后六棱方向',summary:'使用 M 与 U。好棱的白/黄贴纸朝 U/D，坏棱的白/黄贴纸朝侧面。',observe:'确认 U/D 中心采用白黄色轴作为参考，检查 UL、UR、UF、UB、DF、DB 的白黄贴纸。',principle:'M 能够在自由中层改变棱所在位置，U 可把侧顶棱送入自由通道；EO 先解决方向，不追求排列。',notation:"M' U M U2 M' U M",goal:'双桥与顶角完成，并且剩余六条边朝向 U/D。',steps:['找到两个、四个或六个坏棱','用 U 将需调整的棱定位','观察 M 交换 U/D 与 F/B 位置时贴纸怎样变化','完成一段后检查坏棱数'],mistakes:['将中心临时转动后的色当成固定参考。','把棱位置正确误认为棱朝向正确。'],highlight:topEdges,protectedPieces:[...rouxLeft,...rouxRight],prerequisites:stageChecks.rouxCorners,check:stageChecks.eo});
add({id:'ROUX-04-ULUR',route:'Roux',group:'04 LSE',title:'UL/UR 两条侧棱回位',summary:'在 EO 之后把黄橙与黄红棱送到 U 左、右两侧。',observe:'目标为 UL、UR 两条棱，其余四个中层棱暂不处理。',principle:'通过 U 把目标送到 UF/UB；M/M2 可存放或交换棱，最后用 U 对齐已经正确的角。',notation:"U M2 U'",goal:'双桥、四顶角与 UL/UR 归位；六棱定向完成。',steps:['找到黄橙和黄红棱的位置','运用 M2 保存需要的棱','用 U 调整顺序','检查 UL/UR 与对应中心位置'],mistakes:['把 DF/DB 提前对齐成完成状态，反而限制运算。'],protectedPieces:[...rouxLeft,...rouxRight],prerequisites:stageChecks.eo,check:stageChecks.ulur});
add({id:'ROUX-04-L4E',route:'Roux',group:'04 LSE',title:'最后四棱与中心对齐',summary:'在两座桥、顶角、UL/UR 均已完成的条件下，用 M2 与 U2 完成剩余四棱。',observe:'剩余 UF、UB、DF、DB。判断它们在 M 层的排列，确认中心与角颜色一致。',principle:'U2 交换顶层两组对面位置，M2 交换中间轴前后上下棱；交替使用并最终恢复角对齐。M 层中心可跟随转动，最后需要归位。',notation:"M2 U2 M2 U2",goal:'整个魔方完成，中心也正确对齐。',steps:['定位最后四条棱','用 M2 与 U2 交换成对位置','检查中心、角和棱','必要时最后对齐'],mistakes:['发现角暂时错位就改变整体参考朝向。'],prerequisites:stageChecks.ulur,check:stageChecks.solved});

// A genuine sequential example. Each checkpoint is reached before advancing to the next phase.
function staged(id:string,route:Route,title:string,stages:NonNullable<Lesson['stages']>){
  const notation=stages.map(s=>s.notation).join(' ');
  add({id,route,group:'完整练习',title,summary:'一个连续的合法初态，逐段完成每个真实阶段目标。后续练习可关闭公式，使用不同解法。',observe:'先识别当前阶段目标，而不是预读整个解法。',principle:'前一阶段的保护约束是后一阶段的起点；每个阶段独立检查块状态，非简单把普通求解器公式切成数段。',notation,goal:'六面还原。',steps:stages.map(s=>s.label+'：完成后检查当前阶段，再进入下一阶段。'),mistakes:['跳过阶段检查。','认为必须逐字复制演示路线才能成功。'],check:stageChecks.solved,stages});
}
staged('LBL-FULL','LBL','完整跟练：七个真实检查点',[
  {label:'1 底十字',notation:'F2',check:stageChecks.cross},
  {label:'2 底角',notation:SEXY,check:stageChecks.layer},
  {label:'3 中棱',notation:MID_RIGHT,check:stageChecks.f2l},
  {label:'4 顶十字',notation:EO,check:stageChecks.topCross},
  {label:'5 顶面',notation:SUNE,check:stageChecks.topFace},
  {label:'6 顶角',notation:T,check:stageChecks.cornerPlaced},
  {label:'7 顶棱',notation:UA,check:stageChecks.solved},
]);
staged('CFOP-FULL','CFOP','完整跟练：Cross → F2L → OLL → PLL',[
  {label:'1 Cross',notation:'F2',check:stageChecks.cross},
  {label:'2 F2L',notation:"R U R'",check:stageChecks.f2l},
  {label:'3 OLL',notation:`${EO} ${SUNE}`,check:stageChecks.topFace},
  {label:'4 PLL',notation:T,check:stageChecks.solved},
]);
staged('ROUX-FULL','Roux','完整跟练：从第一桥到 LSE',[
  {label:'1 第一桥',notation:LEFT,check:stageChecks.leftBlock},
  {label:'2 第二桥',notation:SEXY,check:stageChecks.blocks},
  {label:'3 CMLL',notation:`${SUNE} ${T}`,check:stageChecks.rouxCorners},
  {label:'4 LSE',notation:"M2 U2 M2 U2",check:stageChecks.solved},
]);

// Route and group order is independent of data declaration order.
const routeOrder:Record<Route,string[]> = {
  LBL:['预备','01 底层十字','02 底层角块','03 中层棱块','04 顶层十字','05A 倒置逐角','05B 小鱼路线','06 顶层角块归位','07 顶层棱块归位','完整练习'],
  CFOP:['01 Cross','02 F2L','03 Two-look OLL','03 Full OLL','04 PLL','完整练习'],
  Roux:['01 First Block','02 Second Block','03 CMLL','04 LSE','完整练习'],
};
export const lessons:Lesson[]=data.sort((a,b)=>a.route===b.route?
  routeOrder[a.route].indexOf(a.group??'')-routeOrder[b.route].indexOf(b.group??''):
  ['LBL','CFOP','Roux'].indexOf(a.route)-['LBL','CFOP','Roux'].indexOf(b.route));
export {SUNE,SEXY,EO,goalTitle};
