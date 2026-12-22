import {PREMIUM_COLORS} from '../../renderer/appearance';
import React,{useEffect,useRef,useState,useMemo} from 'react';
import {type CubeState,type Facelets,fromFacelets,solved,applyAlg,facelets,parse,inverse,scramble,isSolved,isPieceSolved,sameFacelets,faces,faceNormals,canonicalState} from '../../engine/index';
import {stageGoals,solveCross} from '../solver/core';
import './challenge.css';

type Algorithm={id:string;name:string;category:string;notation:string;setupMoves?:string};
type Lesson={id:string;route:string;title:string;notation:string;setupMoves?:string;check?:(state:CubeState)=>boolean;goal?:string};
type Props={onLoad:(s:CubeState)=>void;state:CubeState;moveCount:number;algorithms:readonly Algorithm[];lessons:readonly Lesson[];history?:readonly string[];onPlay?:(state:CubeState,notation:string)=>void;onConceal?:(on:boolean)=>void};
type Spec={id:string;title:string;desc:string;group:string};
const specs:Spec[]=[
 {id:'pieces',title:'角块与棱块',desc:'按颜色数量识别组件。',group:'入门'},
 {id:'notation',title:'公式符号识别',desc:'给一个标准动作，判断转层与方向。',group:'入门'},
 {id:'move',title:'指定动作执行',desc:'完成一次随机动作，系统检查状态。',group:'入门'},
 {id:'findEdge',title:'寻找指定棱块',desc:'在当前魔方中找出棱块位置。',group:'入门'},
 {id:'findCorner',title:'寻找指定角块',desc:'辨认三种目标颜色，找出角块位置。',group:'入门'},
 {id:'cross',title:'底层十字',desc:'使底色棱与四个侧中心完全匹配。',group:'阶段'},
 {id:'corners',title:'底层角块',desc:'保持底十字，完成第一层。',group:'阶段'},
 {id:'middle',title:'中层棱块',desc:'保留第一层，把四条中层棱归位。',group:'阶段'},
 {id:'topCross',title:'顶层十字',desc:'顶层四条棱定向，但不必归位。',group:'阶段'},
 {id:'topFace',title:'顶面还原',desc:'让顶面全部正确，同时保持前两层。',group:'阶段'},
 {id:'pll',title:'顶层排列',desc:'配置顶层并还原整个魔方。',group:'阶段'},
 {id:'solve',title:'完整还原',desc:'从随机合法状态还原。',group:'阶段'},
 {id:'crossMin',title:'最少步数十字',desc:'同一状态下，和精确最短面转数（HTM）比较；整魔方转体不计步。',group:'速解'},
 {id:'crossPlan',title:'十字规划',desc:'先观察十字并计划，再动手；目标 8 个面转数以内。',group:'速解'},
 {id:'f2l',title:'单组 F2L',desc:'解决目标角棱对并保持其它槽位。',group:'速解'},
 {id:'f2l4',title:'连续四组 F2L',desc:'保留底十字，完成全部四对。',group:'速解'},
 {id:'ollRec',title:'OLL 识别',desc:'从实际顶面状态辨认 OLL 编号。',group:'速解'},
 {id:'pllRec',title:'PLL 识别',desc:'从侧面贴纸辨认排列情况。',group:'速解'},
 {id:'oll',title:'OLL 执行',desc:'完成最后一层的方向。',group:'速解'},
 {id:'pllExec',title:'PLL Time Attack',desc:'快速完成排列并最终对齐。',group:'速解'},
 {id:'cmllRec',title:'CMLL 识别',desc:'辨认顶层角块情况。',group:'速解'},
 {id:'lse',title:'LSE 专项',desc:'桥式最后六棱与中心对齐。',group:'速解'},
 {id:'timed',title:'完整计时还原',desc:'在虚拟魔方上练习并记录时间。',group:'速解'},
 {id:'limit',title:'限定步数还原',desc:'在限定动作数内完成任务。',group:'趣味'},
 {id:'memory',title:'记忆公式后复现',desc:'记住动作，隐藏后重现目标状态。',group:'趣味'},
 {id:'hidden',title:'观察后隐藏颜色信息',desc:'看一遍状态缩略图，隐藏后回答色块位置。',group:'趣味'},
 {id:'pattern',title:'复现魔方图案',desc:'任意解法都可，达到六面目标图案。',group:'趣味'},
 {id:'daily',title:'每日挑战',desc:'每日一个相同规则、相同种子的合法魔方。',group:'趣味'}
];
type Exercise={id:string;title:string;prompt:string;start:CubeState;goalText:string;goal?:(s:CubeState)=>boolean;choices?:string[];answer?:string;hint?:string;limit?:number;memory?:boolean;target?:CubeState;quizHidden?:boolean;caseId?:string};
type RecordItem={id:string;title:string;time:number;moves:number;hints:number;errors:number;undos:number;success:boolean;date:string;replay:string[];initial?:Facelets;caseId?:string;wrongChoices?:string[];daily?:string};
const loadRecords=()=>{try{const data=JSON.parse(localStorage.getItem('cubelab-challenges-v1')||'[]');return Array.isArray(data)?data.filter(x=>x&&typeof x.id==='string'&&Number.isFinite(x.time)):[]}catch{return []}};
const dayKey=()=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Shanghai'}).format(new Date());
function makeRng(seed:string){let h=2166136261;for(const c of seed)h=Math.imul(h^c.charCodeAt(0),16777619);return ()=>{h+=0x6d2b79f5;let t=h;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}
function choose<T>(arr:readonly T[],r:()=>number):T{return arr[Math.floor(r()*arr.length)]}
const slotOf=(pos:number[])=>faces.filter(f=>pos.reduce((n,x,i)=>n+x*faceNormals[f][i],0)===1).join('');
const alignedHint=(start:CubeState,alg:string,goal:(s:CubeState)=>boolean)=>{for(const pre of ['', 'U', "U'",'U2'])for(const post of ['', 'U', "U'",'U2']){const seq=[pre,alg,post].filter(Boolean).join(' ');if(goal(applyAlg(start,seq)))return seq}return undefined};
const colorLabel:Record<string,string>={yellow:'黄',white:'白',green:'绿',blue:'蓝',red:'红',orange:'橙'};
const uMoves=['R',"R'","U'","F2",'L','D2','B',"M'","Rw"];
function category(a:Algorithm,k:string){return a.category.toLowerCase().includes(k.toLowerCase())||a.id.toLowerCase().startsWith(k.toLowerCase())}
const setupFor=(a:Algorithm)=>a.setupMoves!==undefined?applyAlg(solved(),a.setupMoves):applyAlg(solved(),inverse(a.notation));
const stageSetups:Record<string,string[]>={corners:["R U R' U'","L' U' L U","F' U F U'"],middle:["U R U' R' U' F' U F","U' L' U L U F U' F'"],topCross:["F R U R' U' F'","F U R U' R' F'"],topFace:["R U R' U R U2 R'","R U2 R' U' R U' R'"],pll:["R U R' U' R' F R2 U' R' U' R U R' F'","M2 U M2 U2 M2 U M2"],lse:["M2 U M U2 M' U M2","M U M' U2 M U M'"]};
export function makeExercise(id:string,algorithms:readonly Algorithm[],lessons:readonly Lesson[],seed:string,preferredCase?:string):Exercise{
 const rng=makeRng(seed),s=solved(),spec=specs.find(x=>x.id===id)!;
 const make=(start:CubeState,goal:(t:CubeState)=>boolean,goalText:string,hint?:string,limit?:number):Exercise=>({id,title:spec.title,prompt:spec.desc,start,goalText,goal,hint,limit});
 const quiz=(start:CubeState,prompt:string,choices:string[],answer:string,hidden=false):Exercise=>({id,title:spec.title,prompt,start,goalText:'请选择正确答案',choices,answer,quizHidden:hidden});
 const shuffle=<T,>(a:T[])=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 if(id==='pieces'){const corner=rng()>.5;return quiz(s,corner?'一个有三个不同颜色贴纸的方块属于哪一类？':'一个有两个不同颜色贴纸的方块属于哪一类？',['中心块','棱块','角块'],corner?'角块':'棱块')}
 if(id==='notation'){const m=choose(['R','U','F','L','D','B'],rng),mod=choose(["","'",'2'],rng),names:Record<string,string>={R:'右面',L:'左面',U:'上面',D:'下面',F:'前面',B:'后面'},a=names[m]+(mod==='2'?' 180°':mod==="'"?' 逆时针':' 顺时针');return quiz(s,`面向该面正视，符号 ${m+mod} 表示什么？`,shuffle([a,...[names[m]+' 顺时针',names[m]+' 逆时针',names[m]+' 180°'].filter(x=>x!==a)]),a)}
 if(id==='move'){const m=choose(uMoves,rng);return {...make(s,t=>sameFacelets(t,applyAlg(s,m)),`达到 ${m} 的目标状态`,m),prompt:`请执行 ${m}（从对应面的正视方向判断）。`}}
 if(id==='findEdge'||id==='findCorner'||id==='hidden'){const st=applyAlg(s,scramble(seed,14)),arr=st.pieces.filter(p=>p.stickers.length===(id==='findCorner'?3:2)),target=choose(arr,rng),correct=slotOf(target.pos);const choice=shuffle([correct,...shuffle(arr.map(p=>slotOf(p.pos)).filter(p=>p!==correct)).slice(0,3)]);return quiz(st,`寻找 ${target.stickers.map(x=>colorLabel[x.color]).join('—')} ${target.stickers.length===3?'角块':'棱块'}：它目前位于哪一个空间位置？`,choice,correct,id==='hidden')}
 if(id==='cross'||id==='crossMin'||id==='crossPlan'){const st=applyAlg(s,scramble(seed,18)),solution=solveCross(st);return make(st,t=>stageGoals[0](canonicalState(t)),'底十字的四条棱全部对齐',solution.join(' '),id==='crossMin'?solution.length:id==='crossPlan'?8:undefined)}
 const stageIndex:Record<string,number>={corners:1,middle:2,topCross:3,topFace:4,pll:6,pllExec:6,oll:4};
 const catMap:Record<string,string>={f2l:'F2L',oll:'OLL',ollRec:'OLL',pll:'PLL',pllExec:'PLL',pllRec:'PLL',cmllRec:'CMLL',lse:'LSE'};
 const cat=catMap[id];
 if(cat){const subset=algorithms.filter(a=>category(a,cat));if(subset.length){
   if(id.endsWith('Rec')){const a=subset.find(x=>x.id===preferredCase)??choose(subset,rng),st=setupFor(a),toLabel=(x:Algorithm)=>x.id+' · '+x.name;const options=shuffle([a,...shuffle(subset.filter(x=>x.id!==a.id)).slice(0,3)]).map(toLabel);return {...quiz(st,`观察当前状态，选择对应的 ${cat} 案例。`,options,toLabel(a)),caseId:a.id}}
   const goal=id==='f2l'?stageGoals[2]:id==='oll'?stageGoals[4]:isSolved;
   for(const a of shuffle([...subset]).sort((a,b)=>Number(b.id===preferredCase)-Number(a.id===preferredCase))){const st=setupFor(a),hint=alignedHint(st,a.notation,goal);if(hint&&!goal(st))return {...make(st,goal,id==='f2l'?'前两层完成':id==='oll'?'前两层与顶面全部完成':'完全还原',hint),caseId:a.id}}
 }}
 if(id.endsWith('Rec'))throw new Error('此案例库尚无可用案例。');
 if(id==='f2l4'){const seq=["R U R' U'","y R U' R' y'","y2 U R U' R' U' F' U F y2","y' R U2 R' y"].map(a=>rng()<.5?a:inverse(a).join(' ')).join(' ');const st=applyAlg(s,seq);return make(st,stageGoals[2],'完整前两层',inverse(seq).join(' '))}
 if(id in stageSetups||id==='oll'||id==='pllExec'){
 const source=stageSetups[id==='oll'?'topFace':id==='pllExec'?'pll':id]??stageSetups.topFace;
 const alg=choose(source,rng),st=applyAlg(s,inverse(alg));return make(st,stageGoals[stageIndex[id]??6],spec.desc,alg)
 }
 if(id==='memory'||id==='pattern'){const seq=id==='memory'?choose(["R U R' U'","R U2 F' D","F R U R' U' F'"],rng):choose(["R2 L2 U2 D2 F2 B2","M2 E2 S2","F B' L R' U D' F B'"],rng),target=applyAlg(s,seq);return {...make(s,t=>sameFacelets(t,target),'达到图示目标状态',seq),memory:id==='memory',target}}
 const count=id==='limit'?4:id==='daily'?16:22;const seq=scramble(seed,count),st=applyAlg(s,seq);
 return make(st,isSolved,'六个面均还原',inverse(seq).join(' '),id==='limit'?count:undefined);
}
function MiniNet({state}:{state:CubeState}){const f=facelets(state);return <div className="challenge-mini">{faces.map(k=><div key={k} title={k}>{f[k].map((c,i)=><i key={i} style={{background:PREMIUM_COLORS[c]}}/>)}</div>)}</div>}
export function Challenge({onLoad,state,moveCount,algorithms,lessons,history=[],onPlay,onConceal}:Props){
 const [selected,setSelected]=useState<string|null>(null),[exercise,setExercise]=useState<Exercise|null>(null),[records,setRecords]=useState<RecordItem[]>(loadRecords),[feedback,setFeedback]=useState(''),[shownHint,setShownHint]=useState(false),[errors,setErrors]=useState(0),[hintCount,setHintCount]=useState(0),[conceal,setConceal]=useState(false),[elapsed,setElapsed]=useState(0),[done,setDone]=useState(false);
 const beginTime=useRef(0),baseline=useRef(0),armed=useRef(false),lastMoves=useRef(0),undos=useRef(0),recorded=useRef(false),startHistory=useRef(0),wrongChoices=useRef<string[]>([]);
 const concealCallback=useRef(onConceal);concealCallback.current=onConceal;useEffect(()=>()=>concealCallback.current?.(false),[]);
 const countedMoves=()=>{if(exercise?.id==='crossMin'||exercise?.id==='crossPlan'){return history.slice(startHistory.current).reduce((n,m)=>n+(/^[xyz]/.test(m)?0:/^[MES]/.test(m)?2:1),0)}return Math.max(0,moveCount-baseline.current)};
 const finish=(success:boolean,moves:number)=>{if(recorded.current||!exercise)return;recorded.current=true;const time=Math.max(0,performance.now()-beginTime.current);const rec:RecordItem={id:exercise.id,title:exercise.title,time,moves,hints:hintCount,errors,undos:undos.current,success,date:new Date().toISOString(),replay:history.slice(startHistory.current),initial:facelets(exercise.start),caseId:exercise.caseId,wrongChoices:[...wrongChoices.current],...(exercise.id==='daily'?{daily:dayKey()}: {})};setRecords(a=>{const next=[rec,...a].slice(0,1000);try{localStorage.setItem('cubelab-challenges-v1',JSON.stringify(next))}catch{}return next});setDone(true);setElapsed(time);setFeedback(success?'目标达成。可以尝试更少的动作。':'已达到目标状态，但超出本挑战的动作预算。');};
 const start=(id:string,preferredCase?:string)=>{let ex:Exercise;try{ex=makeExercise(id,algorithms,lessons,id==='daily'?'CubeLab-v1-'+dayKey():id+'-'+Math.random().toString(36),preferredCase);}catch(e){setFeedback(String(e));return}
  onConceal?.(false);setExercise(ex);setSelected(id);setFeedback('');setShownHint(false);setErrors(0);setHintCount(0);setDone(false);setConceal(false);setElapsed(0);beginTime.current=performance.now();baseline.current=moveCount;lastMoves.current=moveCount;startHistory.current=history.length;undos.current=0;wrongChoices.current=[];armed.current=false;recorded.current=false;onLoad(ex.start);
 };
 useEffect(()=>{if(!exercise||done)return;if((exercise.memory||exercise.quizHidden)&&!conceal)return;const t=setInterval(()=>setElapsed(performance.now()-beginTime.current),100);return ()=>clearInterval(t)},[exercise,done,conceal]);
 useEffect(()=>{if(!exercise||done||!exercise.goal)return;if(!armed.current){if(sameFacelets(state,exercise.start)){armed.current=true;baseline.current=moveCount;lastMoves.current=moveCount;startHistory.current=history.length;}return}
  if(moveCount<lastMoves.current)undos.current+=lastMoves.current-moveCount;lastMoves.current=moveCount;
  if(exercise.memory&&!conceal)return;
  if(moveCount===baseline.current)return;
  if(exercise.goal(state)){const moves=countedMoves();finish(exercise.limit===undefined||moves<=exercise.limit,moves)}
 },[exercise,done,state,moveCount,conceal]);
 const answer=(a:string)=>{if(!exercise||done)return;if(a===exercise.answer){onConceal?.(false);finish(true,0)}else{wrongChoices.current.push(a);setErrors(n=>n+1);setFeedback('还不对。重新观察方块的真实位置与方向。')}};
 const best=selected?records.filter(x=>x.id===selected&&x.success).reduce((a,b)=>Math.min(a,b.time),Infinity):Infinity;
 const wins=records.filter(r=>r.success).length;
 const review=useMemo(()=>{const scores=new Map<string,{id:string;title:string;score:number;caseId?:string}>();for(const r of records.slice(0,100)){const key=r.caseId??r.id;const prior=scores.get(key)??{id:r.id,title:r.title,score:0,caseId:r.caseId};prior.score+=r.errors*2+r.hints+(!r.success?3:0);scores.set(key,prior)}return Array.from(scores.values()).filter(r=>r.score>0).sort((a,b)=>b.score-a.score).slice(0,3)},[records]);
 return <section className="challenge-page"><header><div className="feature-kicker">TRAINING LAB</div><h2>训练与挑战</h2><p>按照真实魔方状态判断成败。正确的其他解法也同样认可。</p></header>
 {exercise?<div className="challenge-current"><button className="challenge-back" onClick={()=>{setExercise(null);setSelected(null);setFeedback('');onConceal?.(false)}}>所有挑战</button><div className="challenge-meta"><div><span className="feature-kicker">{exercise.id==='daily'?dayKey()+' · V1':'ACTIVE EXERCISE'}</span><h3>{exercise.title}</h3></div><div className="challenge-clock">{(elapsed/1000).toFixed(1)}<small> 秒</small></div></div><p>{exercise.prompt}</p>
 {exercise.target&&!conceal&&<div><strong>目标状态</strong><MiniNet state={exercise.target}/></div>}{exercise.memory&&!conceal&&<><p className="challenge-alg">{exercise.hint}</p><button onClick={()=>{setConceal(true);beginTime.current=performance.now();setElapsed(0)}}>记住了，隐藏公式</button></>}
 {exercise.quizHidden&&!conceal?<><MiniNet state={exercise.start}/><button onClick={()=>{setConceal(true);onConceal?.(true);beginTime.current=performance.now()}}>{onConceal?'隐藏颜色，开始回答':'隐藏缩略图，开始回答'}</button></>:exercise.choices&&<div className="challenge-answers">{exercise.choices.map(a=><button key={a} onClick={()=>answer(a)} disabled={done}>{a}</button>)}</div>}
 {exercise.goal&&!exercise.memory&&<div className="challenge-target">{exercise.goalText}{exercise.limit!==undefined&&' · 目标 '+exercise.limit+' 步'}</div>}
 {exercise.goal&&<div className="challenge-metrics"><span>{countedMoves()}<small>{exercise.id==='crossMin'||exercise.id==='crossPlan'?'面转数':'动作'}</small></span><span>{hintCount}<small>提示</small></span><span>{Number.isFinite(best)?(best/1000).toFixed(2):'—'}<small>历史最佳 / 秒</small></span></div>}
 <p className="challenge-feedback" role="status">{feedback}</p>
 <div className="challenge-controls">{exercise.hint&&!exercise.memory&&<button onClick={()=>{setShownHint(h=>!h);if(!shownHint)setHintCount(n=>n+1)}}>{shownHint?'收起提示':'显示提示'}</button>}<button onClick={()=>start(exercise.id)}>重新抽题</button></div>{shownHint&&<p className="challenge-alg">{exercise.hint}</p>}</div>:
 <div className="challenge-grid">{['入门','阶段','速解','趣味'].map(group=><section key={group}><h3>{group}</h3>{specs.filter(x=>x.group===group).map(x=><button key={x.id} onClick={()=>start(x.id)}><span>{x.title}<small>{x.desc}</small></span><b>＋</b></button>)}</section>)}</div>}
 {review.length>0&&<div className="challenge-review"><h3>建议再次练习</h3>{review.map(r=><button key={r.caseId??r.id} onClick={()=>start(r.id,r.caseId)}>{r.caseId??r.title} · {r.title}</button>)}</div>}<details className="challenge-history"><summary>训练记录 · {records.length} 次 / {records.length?Math.round(wins/records.length*100):0}% 成功</summary><div className="challenge-records">{records.slice(0,24).map((r,i)=><div key={r.date+'-'+i}><span>{r.title}{r.caseId?' · '+r.caseId:''}<small>{new Date(r.date).toLocaleString('zh-CN')} · 提示 {r.hints} · 错误 {r.errors} · 撤销 {r.undos||0}</small></span><span>{(r.time/1000).toFixed(2)}s<small>{r.moves} 动作 · {r.time>0?(r.moves/(r.time/1000)).toFixed(1):'—'} TPS · {r.success?'✓':'超预算'}</small></span>{r.replay?.length>0&&<details><summary>复盘动作</summary><p className="challenge-alg">{r.replay.join(' ')}</p>{r.initial&&onPlay&&<button onClick={()=>onPlay(fromFacelets(r.initial!),r.replay.join(' '))}>从最初状态播放复盘</button>}</details>}</div>)}</div></details>
 </section>
}
export default Challenge;
