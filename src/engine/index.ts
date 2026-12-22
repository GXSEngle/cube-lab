// Cube Lab discrete engine. World axes: +X=R, +Y=U, +Z=F.
// Every piece has a fixed identity/sticker set; turns multiply exact signed permutations.
export type Vec3 = [number,number,number];
export type Axis = 0|1|2;
export type Piece = {id:string; pos:Vec3; orientation:number[]; stickers:{normal:Vec3;color:string}[]};
export type CubeState = {pieces:Piece[]};
export type MoveGeometry = {axis:Axis;layers:number[];turns:number};
export const faces = ['U','R','F','D','L','B'] as const;
export type Face = (typeof faces)[number];
export type Facelets = Record<Face,string[]>;
export const colors:Record<Face,string>={U:'yellow',R:'red',F:'green',D:'white',L:'orange',B:'blue'};
export const faceNormals:Record<Face,Vec3>={U:[0,1,0],R:[1,0,0],F:[0,0,1],D:[0,-1,0],L:[-1,0,0],B:[0,0,-1]};
const faceRight:Record<Face,Vec3>={U:[1,0,0],R:[0,0,-1],F:[1,0,0],D:[1,0,0],L:[0,0,1],B:[-1,0,0]};
const faceUp:Record<Face,Vec3>={U:[0,0,-1],R:[0,1,0],F:[0,1,0],D:[0,0,1],L:[0,1,0],B:[0,1,0]};
export const IDENTITY=[1,0,0,0,1,0,0,0,1];
export function dot(a:Vec3,b:Vec3):number{return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
export function transform(m:number[],v:Vec3):Vec3{return [m[0]*v[0]+m[1]*v[1]+m[2]*v[2],m[3]*v[0]+m[4]*v[1]+m[5]*v[2],m[6]*v[0]+m[7]*v[1]+m[8]*v[2]].map(n=>n||0) as Vec3}
export function multiply(a:number[],b:number[]):number[]{const m:number[]=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)m.push((a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j])||0);return m}
export function rotationMatrix(axis:Axis, turns:number):number[]{let r=IDENTITY.slice();const q=axis===0?[1,0,0,0,0,-1,0,1,0]:axis===1?[0,0,1,0,1,0,-1,0,0]:[0,-1,0,1,0,0,0,0,1];for(let i=0;i<((turns%4)+4)%4;i++)r=multiply(q,r);return r}
export function rotateVector(v:Vec3,axis:Axis,turns:number):Vec3{return transform(rotationMatrix(axis,turns),v)}
const eqVec=(a:Vec3,b:Vec3)=>a.every((n,i)=>n===b[i]);
const sameMatrix=(a:number[],b:number[])=>a.length===b.length&&a.every((v,i)=>v===b[i]);
export function solved():CubeState{
 const pieces:Piece[]=[];
 for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
 const pos:Vec3=[x,y,z];
 if(!x&&!y&&!z)continue;
 const fs=faces.filter(f=>dot(pos,faceNormals[f])===1);
 pieces.push({id:fs.join(''),pos,orientation:IDENTITY.slice(),stickers:fs.map(f=>({normal:[...faceNormals[f]] as Vec3,color:colors[f]}))});
 }
 return {pieces};
}
export function clone(state:CubeState):CubeState{return {pieces:state.pieces.map(p=>({id:p.id,pos:[...p.pos] as Vec3,orientation:p.orientation.slice(),stickers:p.stickers.map(s=>({normal:[...s.normal] as Vec3,color:s.color}))}))}}
const moveDefs:Record<string,MoveGeometry>={
 R:{axis:0,layers:[1],turns:-1},L:{axis:0,layers:[-1],turns:1},
 U:{axis:1,layers:[1],turns:-1},D:{axis:1,layers:[-1],turns:1},
 F:{axis:2,layers:[1],turns:-1},B:{axis:2,layers:[-1],turns:1},
 M:{axis:0,layers:[0],turns:1},E:{axis:1,layers:[0],turns:1},S:{axis:2,layers:[0],turns:-1},
 Rw:{axis:0,layers:[0,1],turns:-1},Lw:{axis:0,layers:[-1,0],turns:1},
 Uw:{axis:1,layers:[0,1],turns:-1},Dw:{axis:1,layers:[-1,0],turns:1},
 Fw:{axis:2,layers:[0,1],turns:-1},Bw:{axis:2,layers:[-1,0],turns:1},
 x:{axis:0,layers:[-1,0,1],turns:-1},y:{axis:1,layers:[-1,0,1],turns:-1},z:{axis:2,layers:[-1,0,1],turns:-1}
};
const primeRE=/[’‘′＇｀`]/g;
const aliases:Record<string,string>={r:'Rw',l:'Lw',u:'Uw',d:'Dw',f:'Fw',b:'Bw'};
export class NotationError extends Error{ constructor(message:string,public position:number){super(`${message}（第 ${position+1} 个字符）`);this.name='NotationError'} }
const maxLength=100000;
function normalizeNotation(s:string):string{return s.replace(primeRE,"'").replace(/（/g,'(').replace(/）/g,')').replace(/【/g,'[').replace(/】/g,']').replace(/，/g,',').replace(/：/g,':').replace(/\u3000/g,' ')}
export function getMove(raw:string):MoveGeometry{
 const m=normalizeNotation(raw).match(/^([RLUDFB]w?|[MESxyzrludfb])(2'?|'2?)?$/);
 if(!m)throw new NotationError('无法识别动作 '+raw,0);
 const base=aliases[m[1]]??m[1],mod=m[2]??'',d=moveDefs[base];
 return {axis:d.axis,layers:d.layers.slice(),turns:d.turns*(mod.includes('2')?2:mod.includes("'")?-1:1)};
}
const inverseOne=(m:string)=>m.endsWith('2')?m:m.endsWith("'")?m.slice(0,-1):m+"'";
class Parser{
 i=0; constructor(readonly source:string){}
 ws(){while(this.i<this.source.length&&/\s/.test(this.source[this.i]))this.i++}
 error(message:string):never{throw new NotationError(message,this.i)}
 add(dst:string[],s:string[]){if(dst.length+s.length>maxLength)this.error('公式展开过长');for(const m of s)dst.push(m)}
 repeat(group:string[]):string[]{
  this.ws();let n=1,rev=false,match=this.source.slice(this.i).match(/^\d+/);
  if(match){n=Number(match[0]);this.i+=match[0].length;if(!Number.isSafeInteger(n)||n<1||n>maxLength)this.error('重复次数超出范围')}
  if(this.source[this.i]==="'"){rev=true;this.i++}
  if(group.length*n>maxLength)this.error('公式展开过长');
  const seq=rev?group.slice().reverse().map(inverseOne):group,out:string[]=[];
  for(let k=0;k<n;k++)for(const m of seq)out.push(m);
  return out;
 }
 sequence(stops:string[]=[],depth=0):string[]{
  if(depth>60)this.error('嵌套深度超出范围');
  const out:string[]=[];
  while(this.i<this.source.length){
   this.ws();if(this.i===this.source.length)break;const ch=this.source[this.i];
   if(stops.includes(ch))break;
   if(ch==='('){this.i++;const g=this.sequence([')'],depth+1);if(this.source[this.i]!==')')this.error('缺少右括号');this.i++;if(!g.length)this.error('括号内为空');this.add(out,this.repeat(g));continue}
   if(ch==='['){this.i++;const left=this.sequence([',',':',']'],depth+1);const sep=this.source[this.i];if(sep!==','&&sep!==':')this.error('交换子需逗号或冒号');this.i++;const right=this.sequence([']'],depth+1);if(this.source[this.i]!==']')this.error('缺少右方括号');this.i++;if(!left.length||!right.length)this.error('交换子两边都需要动作');const g=[...left,...right,...left.slice().reverse().map(inverseOne),...(sep===','?right.slice().reverse().map(inverseOne):[])];this.add(out,this.repeat(g));continue}
   const m=this.source.slice(this.i).match(/^([RLUDFB]w?|[MESxyzrludfb])(2'?|'2?)?/);if(!m)this.error('无法识别符号 '+ch);
   const mod=m[2]??'',base=aliases[m[1]]??m[1];
   this.i+=m[0].length;this.add(out,[base+(mod.includes('2')?'2':mod.includes("'")?"'":'')]);
  }
  return out;
 }
}
export function parse(notation:string):string[]{return new Parser(normalizeNotation(notation)).sequence()}
export function inverse(moves:string|string[]):string[]{return (typeof moves==='string'?parse(moves):moves.flatMap(parse)).slice().reverse().map(inverseOne)}
export function apply(state:CubeState,move:string):CubeState{
 const d=getMove(move),r=rotationMatrix(d.axis,d.turns);
 return {pieces:state.pieces.map(p=>d.layers.includes(p.pos[d.axis])?{...p,pos:transform(r,p.pos),orientation:multiply(r,p.orientation)}:p)};
}
export function applyAlg(state:CubeState,moves:string|string[]):CubeState{return (typeof moves==='string'?parse(moves):moves.flatMap(parse)).reduce(apply,state)}
export function pieceAt(state:CubeState,p:Vec3):Piece|undefined{return state.pieces.find(x=>eqVec(x.pos,p))}
export function faceletPosition(face:Face,index:number):Vec3{const n=faceNormals[face],r=faceRight[face],u=faceUp[face],col=index%3-1,row=1-Math.floor(index/3);return n.map((v,i)=>v+col*r[i]+row*u[i]) as Vec3}
export function faceletIndex(face:Face,pos:Vec3):number{return (1-dot(pos,faceUp[face]))*3+dot(pos,faceRight[face])+1}
export function facelets(state:CubeState):Facelets{
 const out=Object.fromEntries(faces.map(f=>[f,Array<string>(9).fill('')])) as Facelets;
 for(const p of state.pieces)for(const s of p.stickers){
  const n=transform(p.orientation,s.normal),f=faces.find(q=>eqVec(n,faceNormals[q]));if(f)out[f][faceletIndex(f,p.pos)]=s.color;
 }
 return out;
}
export function isSolved(state:CubeState):boolean{const f=facelets(state);return faces.every(k=>f[k].every(c=>c!==''&&c===f[k][4]))}
export function isSame(a:CubeState,b:CubeState):boolean{return a.pieces.length===b.pieces.length&&a.pieces.every(p=>{const q=b.pieces.find(x=>x.id===p.id);return q&&eqVec(p.pos,q.pos)&&sameMatrix(p.orientation,q.orientation)})}
export function sameFacelets(a:CubeState,b:CubeState):boolean{const x=facelets(a),y=facelets(b);return faces.every(f=>x[f].every((c,i)=>c===y[f][i]))}
export function scramble(seed?:number|string,length=25):string[]{
 let h=typeof seed==='number'?seed|0:2166136261;
 if(typeof seed==='string')for(const c of seed){h=Math.imul(h^c.charCodeAt(0),16777619)}
 if(seed===undefined)h=(Math.random()*4294967296)|0;
 const random=()=>{h=(h+0x6d2b79f5)|0;let t=h;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296};
 const options=['R','L','U','D','F','B'],out:string[]=[];let prev=-1;
 while(out.length<Math.max(0,Math.floor(length))){const n=Math.floor(random()*6);if(Math.floor(n/2)===prev)continue;prev=Math.floor(n/2);out.push(options[n]+['',"'","2"][Math.floor(random()*3)])}
 return out;
}
export function moveCount(input:string|string[],metric:'HTM'|'QTM'|'STM'='HTM'):number{const seq=typeof input==='string'?parse(input):input.flatMap(parse);return seq.reduce((n,m)=>n+(/[xyz]/.test(m[0])?0:metric==='QTM'&&m.endsWith('2')?2:1),0)}

// Import legality is assessed relative to the center reference orientation, not
// a hard-coded camera direction. The 24 possible proper cube rotations suffice.
function transpose(m:number[]):number[]{return [m[0],m[3],m[6],m[1],m[4],m[7],m[2],m[5],m[8]]}
function rotations():number[][]{
 const arr=[IDENTITY.slice()];for(let i=0;i<arr.length;i++)for(const a of [0,1,2] as Axis[]){const m=multiply(rotationMatrix(a,1),arr[i]);if(!arr.some(x=>sameMatrix(x,m)))arr.push(m)}
 return arr;
}
export const cubeRotations=rotations();
function positionFor(fs:string):Vec3{return fs.split('').reduce<Vec3>((v,f)=>v.map((x,i)=>x+faceNormals[f as Face][i]) as Vec3,[0,0,0])}
const corners=['URF','UFL','ULB','UBR','DFR','DLF','DBL','DRB'];
const edges=['UR','UF','UL','UB','DR','DF','DL','DB','FR','FL','BL','BR'];
const sorted=(s:string)=>s.split('').sort().join('');
const faceByColor=Object.fromEntries(Object.entries(colors).map(([face,color])=>[color,face])) as Record<string,Face>;
function normalizeColor(value:string):string{const k=String(value??'').trim();return colors[k.toUpperCase() as Face]??k.toLowerCase()}
export function rotateWhole(state:CubeState,r:number[]):CubeState{return {pieces:state.pieces.map(p=>({...p,pos:transform(r,p.pos),orientation:multiply(r,p.orientation)}))}}
export function centerRotation(state:CubeState):number[]|undefined{return cubeRotations.find(m=>state.pieces.filter(p=>p.stickers.length===1).every(p=>eqVec(transform(m,p.stickers[0].normal),p.pos)))}
export function canonicalState(state:CubeState):CubeState{const m=centerRotation(state);return m?rotateWhole(state,transpose(m)):state}
function parity(p:number[]):number{return p.reduce((s,n,i)=>s+p.slice(i+1).filter(k=>k<n).length,0)%2}
export type ValidationResult={ok:boolean;valid:boolean;errors:string[];state?:CubeState;cornerTwist?:number;edgeFlip?:number;cornerParity?:number;edgeParity?:number};
function validateCubies(state:CubeState):ValidationResult{
 const errors:string[]=[];const rot=centerRotation(state);
 if(!rot)return {ok:false,valid:false,errors:['中心块的相对颜色不符合真实三阶魔方（不是合法整体转体）']};
 const normalized=rotateWhole(state,transpose(rot));const cp:number[]=[],ep:number[]=[];let twist=0,flip=0;
 for(const cs of corners){
  const c=pieceAt(normalized,positionFor(cs));if(!c||c.stickers.length!==3){errors.push('角块缺失：'+cs);continue}
  cp.push(corners.findIndex(x=>sorted(x)===sorted(c.id)));
  const s=c.stickers.find(x=>x.color===colors.U||x.color===colors.D);
  const n=s&&transform(c.orientation,s.normal);const index=n?cs.split('').findIndex(f=>eqVec(faceNormals[f as Face],n)):-1;
  if(index<0)errors.push('角块朝向不合法：'+cs);else twist+=index;
 }
 for(const es of edges){
  const e=pieceAt(normalized,positionFor(es));if(!e||e.stickers.length!==2){errors.push('棱块缺失：'+es);continue}
  const index=edges.findIndex(x=>sorted(x)===sorted(e.id));ep.push(index);
  const original=edges[index];const s=original&&e.stickers.find(x=>x.color===colors[original[0] as Face]);
  const n=s&&transform(e.orientation,s.normal);const orientation=n?es.split('').findIndex(f=>eqVec(faceNormals[f as Face],n)):-1;
  if(orientation<0)errors.push('棱块朝向不合法：'+es);else flip+=orientation;
 }
 if(cp.includes(-1)||new Set(cp).size!==8)errors.push('角块不存在或重复');
 if(ep.includes(-1)||new Set(ep).size!==12)errors.push('棱块不存在或重复');
 if(twist%3)errors.push('角块扭转总和不合法：可能存在单角扭转');
 if(flip%2)errors.push('棱块翻转总和不合法：可能存在单棱翻转');
 if(parity(cp)!==parity(ep))errors.push('角块与棱块置换奇偶性不一致：可能存在仅两块互换');
 return {ok:!errors.length,valid:!errors.length,errors,state:!errors.length?state:undefined,cornerTwist:twist%3,edgeFlip:flip%2,cornerParity:parity(cp),edgeParity:parity(ep)};
}
export function validateFacelets(input:Record<string,string[]>):ValidationResult{
 const errors:string[]=[];
 for(const f of faces)if(!Array.isArray(input[f])||input[f].length!==9)errors.push(f+' 面需要 9 个色块');
 if(errors.length)return {ok:false,valid:false,errors};
 const data=Object.fromEntries(faces.map(f=>[f,input[f].map(normalizeColor)])) as Facelets;
 for(const c of Object.values(colors)){const count=faces.reduce((n,f)=>n+data[f].filter(x=>x===c).length,0);if(count!==9)errors.push(c+' 色块数量为 '+count+'，应为 9')}
 if(errors.length)return {ok:false,valid:false,errors};
 const original=solved().pieces,used=new Set<string>(),pieces:Piece[]=[];
 for(const slot of original){
  const target=slot.stickers.map(s=>{const f=faces.find(x=>eqVec(faceNormals[x],s.normal))!;return {normal:s.normal,color:data[f][faceletIndex(f,slot.pos)]}});
  const targetColors=target.map(t=>t.color).sort().join('|');
  const piece=original.find(p=>p.stickers.map(x=>x.color).sort().join('|')===targetColors);
  if(!piece){errors.push('不存在的方块：'+slot.id+' ('+targetColors+')');continue}
  if(used.has(piece.id)){errors.push('重复方块：'+piece.id);continue}
  const orientation=cubeRotations.find(r=>piece.stickers.every(s=>target.some(t=>t.color===s.color&&eqVec(t.normal,transform(r,s.normal)))));
  if(!orientation){errors.push('方块颜色顺序镜像或朝向非法：'+slot.id);continue}
  used.add(piece.id);pieces.push({...piece,pos:[...slot.pos] as Vec3,orientation:orientation.slice()});
 }
 if(errors.length)return {ok:false,valid:false,errors};
 return validateCubies({pieces});
}
export function fromFacelets(input:Record<string,string[]>):CubeState{const result=validateFacelets(input);if(!result.state)throw new Error(result.errors.join('；'));return result.state}
export function validate(state:CubeState):ValidationResult{return validateFacelets(facelets(state))}
export function faceletString(state:CubeState):string{
 const data=facelets(canonicalState(state));return faces.flatMap(f=>data[f].map(c=>faceByColor[c])).join('');
}
export function faceletsFromString(s:string):Facelets{
 const input=s.replace(/\s+/g,'');if(input.length!==54)throw new Error('需要 54 个面编号');return Object.fromEntries(faces.map((f,i)=>[f,input.slice(i*9,i*9+9).split('').map(normalizeColor)])) as Facelets;
}
// A solved piece means the ID matches its home under center-relative reference
// and its visible stickers are oriented; center torsion is irrelevant.
export function isPieceSolved(state:CubeState,id:string):boolean{
 const p=canonicalState(state).pieces.find(x=>sorted(x.id)===sorted(id)),home=solved().pieces.find(x=>sorted(x.id)===sorted(id));
 return !!(p&&home&&eqVec(p.pos,home.pos)&&p.stickers.every(s=>eqVec(transform(p.orientation,s.normal),s.normal)));
}
/** Standard cubie orientation relative to the occupied slot (not the camera). */
export function cubieOrientation(p:Piece):number{
 const labels=p.stickers.length===3?corners:p.stickers.length===2?edges:[];
 if(!labels.length)return 0;
 const home=labels.find(x=>sorted(x)===sorted(p.id)),slot=labels.find(x=>eqVec(positionFor(x),p.pos));
 if(!home||!slot)return -1;
 const sticker=p.stickers.find(s=>s.color===colors[home[0] as Face])!;
 const current=transform(p.orientation,sticker.normal);
 return slot.split('').findIndex(f=>eqVec(faceNormals[f as Face],current));
}
export type PieceChange={id:string;kind:'fixed'|'position'|'orientation'|'both';from:Vec3;to:Vec3;temporarilyMoved:boolean;orientationBefore:number;orientationAfter:number};
export function anatomy(input:string|string[],initial=solved()){
 const moves=typeof input==='string'?parse(input):input.flatMap(parse),states=[initial];for(const m of moves)states.push(apply(states[states.length-1],m));
 const end=states[states.length-1],changes:PieceChange[]=initial.pieces.map(p=>{
  const q=end.pieces.find(x=>x.id===p.id)!;const moved=!eqVec(p.pos,q.pos),orientationBefore=cubieOrientation(p),orientationAfter=cubieOrientation(q),oriented=orientationBefore!==orientationAfter;
  const temporarilyMoved=states.slice(1,-1).some(st=>{const r=st.pieces.find(x=>x.id===p.id)!;return !eqVec(r.pos,p.pos)||p.stickers.some(s=>!eqVec(transform(p.orientation,s.normal),transform(r.orientation,s.normal)))});
  return {id:p.id,kind:moved?(oriented?'both':'position'):(oriented?'orientation':'fixed'),from:p.pos,to:q.pos,temporarilyMoved,orientationBefore,orientationAfter}
 });
 const cycles:string[][]=[];const remaining=new Set(initial.pieces.map(p=>p.id));
 while(remaining.size){const start=remaining.values().next().value as string,cycle:string[]=[];let id=start;
  while(remaining.has(id)){remaining.delete(id);cycle.push(id);const p=end.pieces.find(x=>x.id===id)!;const next=pieceAt(initial,p.pos);if(!next)break;id=next.id}
  if(cycle.length>1)cycles.push(cycle);
 }
 return {moves,initial,end,changes,cycles,states};
}
export function order(input:string|string[],max=1260):number|null{const seq=typeof input==='string'?parse(input):input,base=solved();let s=base;for(let n=1;n<=max;n++){s=applyAlg(s,seq);if(sameFacelets(s,base))return n}return null}
// History tracks exact discrete states, with optional independent timeline playback.
export class History{
 private frames:CubeState[];private moves:string[]=[];private pointer=0;
 constructor(state=solved()){this.frames=[clone(state)]}
 get state(){return this.frames[this.pointer]}
 get index(){return this.pointer}
 get history(){return this.moves.slice()}
 get canUndo(){return this.pointer>0}
 get canRedo(){return this.pointer<this.frames.length-1}
 push(move:string){this.frames=this.frames.slice(0,this.pointer+1);this.moves=this.moves.slice(0,this.pointer);for(const m of parse(move)){this.moves.push(m);this.frames.push(apply(this.frames[this.frames.length-1],m));this.pointer++}return this.state}
 undo(){if(this.canUndo)this.pointer--;return this.state}
 redo(){if(this.canRedo)this.pointer++;return this.state}
 seek(n:number){this.pointer=Math.max(0,Math.min(this.moves.length,Math.trunc(n)));return this.state}
 reset(s=solved()){this.frames=[clone(s)];this.moves=[];this.pointer=0;return this.state}
}
export class Timeline{
 readonly moves:string[];readonly states:CubeState[];index=0;speed=1;playing=false;loop=false;stepLoop=false;direction:1|-1=1;private timer:ReturnType<typeof setTimeout>|undefined;
 constructor(base:CubeState,sequence:string|string[],private onChange:(state:CubeState,index:number)=>void=()=>{}){this.moves=typeof sequence==='string'?parse(sequence):sequence.flatMap(parse);this.states=[clone(base)];for(const m of this.moves)this.states.push(apply(this.states[this.states.length-1],m))}
 get state(){return this.states[this.index]}
 seek(n:number){this.index=Math.max(0,Math.min(this.moves.length,Math.trunc(n)));this.onChange(this.state,this.index);return this.state}
 next(){return this.seek(this.index+1)}
 previous(){return this.seek(this.index-1)}
 reset(){this.pause();return this.seek(0)}
 reverse(){this.direction=this.direction===1?-1:1}
 setSpeed(s:number){if(Number.isFinite(s)&&s>0)this.speed=s}
 pause(){this.playing=false;if(this.timer)clearTimeout(this.timer);this.timer=undefined}
 play(){if(this.playing||!this.moves.length)return;this.playing=true;
  const tick=()=>{if(!this.playing)return;const boundary=this.direction===1?this.moves.length:0;
   if(this.index===boundary){if(!this.loop){this.pause();return}this.seek(this.direction===1?0:this.moves.length)}
   else this.seek(this.index+this.direction);
   if(this.stepLoop)this.direction=this.direction===1?-1:1;
   if(this.playing)this.timer=setTimeout(tick,400/this.speed);
  };tick();
 }
}

// Top-face corner orientation: independent of exact corner permutation. This
// encodes which of U/R/F/L/B faces bears U's center color at each U corner.
export function topOrientationKey(state:CubeState):string{
 const top=facelets(state).U[4];
 return corners.slice(0,4).map(name=>{
 const p=pieceAt(state,positionFor(name))!;
 const s=p.stickers.find(c=>c.color===top);
 return s?name.split('').findIndex(f=>eqVec(transform(p.orientation,s.normal),faceNormals[f as Face])):'?';
 }).join('');
}
export function firstTwoLayersSolved(state:CubeState):boolean{
 const data=facelets(state);return data.D.every(c=>c===data.D[4])&&(['R','F','L','B'] as Face[]).every(f=>data[f].slice(3).every(c=>c===data[f][4]))
}
export function topCrossSolved(state:CubeState):boolean{const u=facelets(state).U;return [1,3,5,7].every(i=>u[i]===u[4])}
export function topFaceSolved(state:CubeState):boolean{const u=facelets(state).U;return u.every(c=>c===u[4])}
export type OrientationPlan={moves:string[];groups:{notation:string;description:string;key:string}[];finalState:CubeState};
const sune="R U R' U R U2 R'",sexy="R U R' U'";
/** Minimal-number-of-groups BFS across 27 corner orientation states.
 * U placements and forward Sune only; no anti-Sune or hidden solve steps.
 */
export function sunePath(state:CubeState):OrientationPlan{
 if(!firstTwoLayersSolved(state)||!topCrossSolved(state))throw new Error('请先还原前两层并完成顶层十字');
 type Node={state:CubeState;groups:OrientationPlan['groups']};const queue:Node[]=[{state,groups:[]}],seen=new Set([topOrientationKey(state)]);
 for(let i=0;i<queue.length;i++){const node=queue[i];if(topFaceSolved(node.state)){return {moves:node.groups.flatMap(g=>parse(g.notation)),groups:node.groups,finalState:node.state}}
 for(const alg of ["U","U'","U2",sune]){
  const next=applyAlg(node.state,alg),key=topOrientationKey(next);
  if(seen.has(key))continue;seen.add(key);
  queue.push({state:next,groups:[...node.groups,{notation:alg,description:alg===sune?'执行一次完整小鱼，改变顶角朝向':'仅调整顶层摆放方向',key}]});
 }
 }
 throw new Error('顶层角块定向状态无法用小鱼完成；请检查录入');
}
/** Invert x2, handle exactly one DFR location at a time. Each full sexy
 * group is atomic; check same target piece and its sticker after each group.
 */
export function invertedCornerPath(state:CubeState):OrientationPlan{
 if(!firstTwoLayersSolved(state)||!topCrossSolved(state))throw new Error('请先还原前两层并完成顶层十字');
 let s=state;
 const groups:OrientationPlan['groups']=[];
 function push(notation:string,description:string){s=applyAlg(s,notation);groups.push({notation,description,key:topOrientationKey(s)})}
 const targetColor=facelets(s).U[4];
 if(topFaceSolved(s))return {moves:[],groups,finalState:s};
 push('x2','倒置魔方，原顶面朝下');
 const targetPos:Vec3=[1,-1,1];
 for(let k=0;k<4;k++){
 const piece=pieceAt(s,targetPos)!;
 const target=piece.stickers.find(st=>st.color===targetColor);
 if(!target)throw new Error('目标位置不是原顶层角块');
 let count=0;
 while(true){
 const p=pieceAt(s,targetPos)!;
 if(p.id===piece.id&&eqVec(transform(p.orientation,target.normal),faceNormals.D))break;
 if(++count>6)throw new Error('角块不能正常定向');
 push(sexy,'执行完整四步：上左下右；观察同一角块，不转动整体');
 }
 push('D','只转动当前底层，送来下一个角块');
 }
 push('x2','恢复原观察参考方向；检查前两层和十字');
 if(!firstTwoLayersSolved(s)||!topFaceSolved(s))throw new Error('逐角定向未能恢复此前区域，停止演示');
 return {moves:groups.flatMap(g=>parse(g.notation)),groups,finalState:s};
}

// Optimal cross in HTM. Reverse BFS uses only the four tracked D edges,
// so all 12P4 * 2^4 = 190,080 projected legal placements are covered.
const crossMoves=['R',"R'","R2",'L',"L'","L2",'U',"U'","U2",'D',"D'","D2",'F',"F'","F2",'B',"B'","B2"];
const crossTarget=['DR','DF','DL','DB'];
const edgeSlotPositions=edges.map(positionFor);
const crossCode=(v:number[])=>v[0]+24*v[1]+576*v[2]+13824*v[3];
const crossDigits=(code:number)=>[code%24,Math.floor(code/24)%24,Math.floor(code/576)%24,Math.floor(code/13824)%24];
const crossGoal=crossCode(crossTarget.map(x=>edges.indexOf(x)*2));
const edgeTransition=crossMoves.map(m=>{
 const d=getMove(m);
 return Array.from({length:24},(_,n)=>{
  const index=Math.floor(n/2),which=n%2,pos=edgeSlotPositions[index],normal=faceNormals[edges[index][which] as Face];
  const turns=d.layers.includes(pos[d.axis])?d.turns:0;
  const nextPos=rotateVector(pos,d.axis,turns),nextNormal=rotateVector(normal,d.axis,turns),nextIndex=edgeSlotPositions.findIndex(p=>eqVec(p,nextPos)),nextWhich=edges[nextIndex].split('').findIndex(f=>eqVec(faceNormals[f as Face],nextNormal));
  return nextIndex*2+nextWhich;
 });
});
let crossTable:{distance:Int8Array;next:Uint8Array;covered:number;maxDistance:number}|undefined;
function makeCrossTable(){
 if(crossTable)return crossTable;
 const distance=new Int8Array(24**4).fill(-1),next=new Uint8Array(24**4).fill(255),queue=new Uint32Array(24**4);
 let tail=1,maxDistance=0;queue[0]=crossGoal;distance[crossGoal]=0;
 const inv=crossMoves.map(m=>crossMoves.indexOf(inverse(m)[0]));
 for(let head=0;head<tail;head++){
  const at=queue[head],a=crossDigits(at),d=distance[at]+1;
  for(let mi=0;mi<edgeTransition.length;mi++){
   const mapping=edgeTransition[mi],p=crossCode(a.map(n=>mapping[n]));if(distance[p]!==-1)continue;
   distance[p]=d;next[p]=inv[mi];queue[tail++]=p;if(d>maxDistance)maxDistance=d;
  }
 }
 crossTable={distance,next,covered:tail,maxDistance};return crossTable;
}
function currentCrossCode(state:CubeState):number{
 const f=facelets(state),color=f.D[4],current:number[]=[];
 for(const target of crossTarget){
  const other=f[target[1] as Face][4],p=state.pieces.find(p=>p.stickers.length===2&&p.stickers.some(s=>s.color===color)&&p.stickers.some(s=>s.color===other));
  if(!p)throw new Error('目标底十字棱块不存在');
  const slot=edgeSlotPositions.findIndex(x=>eqVec(x,p.pos)),normal=transform(p.orientation,p.stickers.find(s=>s.color===color)!.normal);
  if(slot<0)throw new Error('目标棱块位置不合法');
  const orientation=edges[slot].split('').findIndex(x=>eqVec(faceNormals[x as Face],normal));
  if(orientation<0)throw new Error('目标棱块方向不合法');
  current.push(slot*2+orientation);
 }
 return crossCode(current);
}
export function crossSolved(state:CubeState):boolean{return currentCrossCode(state)===crossGoal}
export function crossDistance(state:CubeState):number{return makeCrossTable().distance[currentCrossCode(state)]}
export function crossShortest(state:CubeState):string[]{
 const table=makeCrossTable(),out:string[]=[];let at=currentCrossCode(state);
 if(table.distance[at]<0)throw new Error('十字状态不可达');
 while(at!==crossGoal){const mi=table.next[at];if(mi===255)throw new Error('十字解路径不存在');out.push(crossMoves[mi]);at=crossCode(crossDigits(at).map(n=>edgeTransition[mi][n]))}
 return out;
}
export function crossOptimalFirstMoves(state:CubeState):string[]{
 const table=makeCrossTable(),at=currentCrossCode(state),d=table.distance[at];if(d<=0)return [];
 return crossMoves.filter((_,i)=>table.distance[crossCode(crossDigits(at).map(n=>edgeTransition[i][n]))]===d-1);
}
export function crossTableSummary(){const t=makeCrossTable();return {covered:t.covered,maxDistance:t.maxDistance,metric:'HTM'}}
