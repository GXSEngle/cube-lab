import React,{useState,useMemo,useRef,useEffect} from 'react';
import { type CubeState,type Face,type Facelets,colors,faces,facelets,solved,applyAlg,scramble,validateFacelets,parse,anatomy,order,inverse } from '../../engine/index';
import {solveFast,type Stage,solveTeaching} from './core';
import './solver.css';
import {PREMIUM_COLORS} from '../../renderer/appearance';
const colorHex:Record<string,string>={...PREMIUM_COLORS,'':'#d1cfca'};
const zh:Record<string,string>={yellow:'黄',red:'红',green:'绿',white:'白',orange:'橙',blue:'蓝','':'未录入'};
const faceLabels:Record<Face,string>={U:'顶面',R:'右面',F:'前面',D:'底面',L:'左面',B:'后面'};
const copy=(f:Facelets)=>Object.fromEntries(faces.map(k=>[k,[...f[k]]])) as Facelets;
const blank=()=>Object.fromEntries(faces.map(k=>[k,Array.from({length:9},(_,i)=>i===4?colors[k]:'')])) as Facelets;
export function FaceNet({data,onPaint}:{data:Facelets,onPaint?:(face:Face,index:number)=>void}){return <div className="solver-net">{faces.map(f=><div key={f} className={'solver-face face-'+f}><span className="face-label">{f} · {faceLabels[f]}</span><div className="solver-facelets">{data[f].map((c,i)=>onPaint?<button key={i} type="button" className="solver-sticker" style={{background:colorHex[c]??colorHex['']}} onClick={()=>onPaint(f,i)} aria-label={`${faceLabels[f]}第${i+1}格 ${zh[c]||c}`} disabled={i===4} title={i===4?'中心块固定':zh[c]}>{i===4?f:!c?'·':''}</button>:<span key={i} className="solver-sticker" style={{background:colorHex[c]??colorHex['']}}/> )}</div></div>)}</div>}
let solverSession:{data:Facelets;history:Facelets[];feedback:string;result:{start:CubeState,notation:string}|null;stages:Stage[]}|null=null;
export function Solver({onLoad,onPlay}:{onLoad:(state:CubeState)=>void,onPlay:(state:CubeState,notation:string)=>void}){
 const [data,setData]=useState<Facelets>(()=>solverSession?.data??blank()),[paint,setPaint]=useState('yellow'),[history,setHistory]=useState<Facelets[]>(()=>solverSession?.history??[]),[view,setView]=useState<'net'|'cube'>('net'),[pose,setPose]=useState({x:-26,y:32}),[feedback,setFeedback]=useState<string>(()=>solverSession?.feedback??''),[busy,setBusy]=useState(false),[result,setResult]=useState<{start:CubeState,notation:string}|null>(()=>solverSession?.result??null),[stages,setStages]=useState<Stage[]>(()=>solverSession?.stages??[]);
 const worker=useRef<Worker|null>(null);
 useEffect(()=>{solverSession={data,history,feedback,result,stages}},[data,history,feedback,result,stages]);
 useEffect(()=>()=>worker.current?.terminate(),[]);
 const checked=useMemo(()=>validateFacelets(data),[data]);
 const counts=Object.fromEntries(Object.values(colors).map(c=>[c,faces.reduce((n,f)=>n+data[f].filter(x=>x===c).length,0)]));
 const replace=(next:Facelets)=>{setHistory(h=>[...h,data].slice(-100));setData(next);setFeedback('');setResult(null);setStages([])};
 const edit=(face:Face,index:number)=>{if(index===4||data[face][index]===paint||busy)return;const next=copy(data);next[face][index]=paint;replace(next)};
 const undo=()=>{if(!history.length||busy)return;setData(history[history.length-1]);setHistory(h=>h.slice(0,-1));setResult(null);setStages([])};
 const run=async (type:'fast'|'teach')=>{
  if(!checked.state){setFeedback('请先修正录入状态。');return}const start=checked.state;
  setBusy(true);setFeedback(type==='fast'?'正在加载并搜索两阶段求解器…':'正在寻找七个阶段的独立目标路径…');setResult(null);setStages([]);
  try{
   if(type==='fast'){
    const notation=await solveFast(start);setResult({start,notation});setFeedback(notation?'求解完成 · 已使用独立魔方引擎复核':'魔方已经还原。');
   }else{
    let plan:Stage[];
    if(typeof Worker==='undefined')plan=solveTeaching(start);
    else{worker.current?.terminate();const w=worker.current=new Worker(new URL('./teaching.worker.ts',import.meta.url),{type:'module'});plan=await new Promise<Stage[]>((resolve,reject)=>{w.onmessage=e=>e.data.error?reject(new Error(e.data.error)):resolve(e.data.stages);w.onerror=e=>reject(new Error(e.message||'教学搜索失败'));w.postMessage(start)});w.terminate();worker.current=null;}
    setStages(plan);setFeedback('七个阶段的目标均已通过数学状态检验。');
   }
  }catch(e){setFeedback(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
 };
 return <section className="solver-page">
   <header className="feature-heading"><div className="feature-kicker">PHYSICAL CUBE</div><h2>让真实魔方回到起点</h2><p>保持黄色朝上、绿色朝前，依次录入六面。背面和底面的行列均按从该面正面观察的方式排列。</p></header>
   <div className="solver-palette" aria-label="选择颜色">{Object.values(colors).map(c=><button key={c} type="button" disabled={busy} onClick={()=>setPaint(c)} className={paint===c?'selected':''}><i style={{background:colorHex[c]}}/>{zh[c]} <small className={counts[c]>9?'bad':''}>{counts[c]}/9</small></button>)}<button onClick={()=>setPaint('')} disabled={busy} className={paint===''?'selected':''}>擦除</button></div>
   <div className="solver-toolbar"><button onClick={()=>setView('net')} className={view==='net'?'active':''}>六面展开</button><button onClick={()=>setView('cube')} className={view==='cube'?'active':''}>立体涂色</button><button disabled={busy||!history.length} onClick={undo}>撤回</button><button disabled={busy} onClick={()=>replace(blank())}>清空</button><button disabled={busy} onClick={()=>replace(facelets(applyAlg(solved(),scramble())))}>试用合法样例</button></div>
   {view==='net'?<FaceNet data={data} onPaint={edit}/>:<div className="solver-paint-cube"><div className="solver-css-scene"><div className="solver-css-cube" style={{transform:`rotateX(${pose.x}deg) rotateY(${pose.y}deg)`}}>{faces.map(f=><div className={'solver-css-face css-face-'+f} key={f}>{data[f].map((c,i)=><button key={i} type="button" className="solver-sticker" style={{background:colorHex[c]??colorHex['']}} disabled={i===4} onClick={()=>edit(f,i)} aria-label={faceLabels[f]+(i+1)}>{i===4?f:!c?'·':''}</button>)}</div>)}</div></div><div className="solver-toolbar"><button onClick={()=>setPose(p=>({...p,y:p.y-90}))}>向左看</button><button onClick={()=>setPose(p=>({...p,y:p.y+90}))}>向右看</button><button onClick={()=>setPose(p=>({...p,x:p.x-90}))}>向上看</button><button onClick={()=>setPose(p=>({...p,x:p.x+90}))}>向下看</button><button onClick={()=>setPose({x:-26,y:32})}>复位视角</button></div></div>}
   <div className={'solver-status '+(checked.ok?'good':'warn')} role="status"><strong>{checked.ok?'状态合法':'状态尚未通过验证'}</strong>{!checked.ok&&<ul>{checked.errors.map((e,i)=><li key={i}>{e}</li>)}</ul>}{checked.ok&&<p>颜色数量、方块配对、扭转、翻转及置换奇偶性均通过。</p>}</div>
   <div className="solver-toolbar solver-actions"><button className="primary" disabled={!checked.ok||busy} onClick={()=>checked.state&&onLoad(checked.state)}>载入实验魔方</button><button disabled={!checked.ok||busy} onClick={()=>run('fast')}>快速求解</button><button disabled={!checked.ok||busy} onClick={()=>run('teach')}>七步教学还原</button></div>
   {feedback&&<p className="solver-feedback" aria-live="polite">{feedback}</p>}
   {result&&<div className="solver-result"><h3>快速求解 · {parse(result.notation).length} 个动作</h3><p className="solver-alg">{result.notation||'无需动作'}</p><button disabled={!result.notation} onClick={()=>onPlay(result.start,result.notation)}>载入并演示</button></div>}
   {stages.length>0&&<div className="solver-stages"><h3>你的七步还原路线</h3><p>逐段载入或播放。完成任一段后，再打开实物录入 / 求解即可继续查看这条路线。</p>{stages.map((s,i)=><details key={s.title} open={i===0}><summary>{s.title}<span>{s.notation?parse(s.notation).length+' 动作':'已达成'}</span></summary><p>{s.explanation}</p><p className="solver-goal">检查目标：{s.goal}</p><div className="solver-alg">{s.notation||'无需额外动作'}</div><div className="solver-toolbar"><button onClick={()=>onLoad(s.start)}>载入本阶段</button><button disabled={!s.notation} onClick={()=>onPlay(s.start,s.notation)}>播放本阶段</button></div></details>)}</div>}
 </section>;
}
export function Analysis({notation}:{notation:string}){
 const [repeat,setRepeat]=useState(1),[frame,setFrame]=useState<number|null>(null);
 const result=useMemo(()=>{try{const moves=parse(notation);if(moves.length>500)return {error:'分析最多支持 500 个动作'};return {analysis:anatomy(Array.from({length:repeat},()=>moves).flat()),period:moves.length<80?order(moves):null}}catch(e){return {error:String(e)}}},[notation,repeat]);
 if(!result.analysis)return <p role="status">{result.error}</p>;
 const {changes,cycles,moves,states}=result.analysis;const current=states[frame===null?states.length-1:Math.min(frame,states.length-1)];
 const summary=[['位置变化',changes.filter(c=>c.kind==='position').map(c=>c.id)],['朝向变化',changes.filter(c=>c.kind==='orientation').map(c=>c.id)],['位置及朝向变化',changes.filter(c=>c.kind==='both').map(c=>c.id)],['曾移动但最终复原',changes.filter(c=>c.kind==='fixed'&&c.temporarilyMoved).map(c=>c.id)],['始终不变',changes.filter(c=>c.kind==='fixed'&&!c.temporarilyMoved).map(c=>c.id)]] as const;
 return <div className="solver-page anatomy"><div className="feature-kicker">ALGORITHM ANATOMY</div><h2>公式解剖</h2><p>从完成态执行公式。观察变换的终点与中间过程；中心块自身转角不计入颜色周期。</p><div className="solver-toolbar">{[1,2,3,6].map(n=><button key={n} onClick={()=>{setRepeat(n);setFrame(null)}} className={repeat===n?'active':''}>×{n}</button>)}</div><p className="solver-alg">{moves.join(' ')}</p><p>公式阶：{result.period??'未计算或超出搜索范围'}</p><input aria-label="解剖时间轴" type="range" min={0} max={moves.length} value={frame??moves.length} onChange={e=>setFrame(Number(e.target.value))}/><span> {frame??moves.length} / {moves.length}</span><FaceNet data={facelets(current)}/><div className="anatomy-cycles"><strong>置换循环</strong>{cycles.length?cycles.map((c,i)=><p key={i} className="solver-alg">({c.join(' → ')} → {c[0]})</p>):<p>无非平凡置换循环</p>}</div>{summary.map(([name,ids])=><div className="anatomy-row" key={name}><strong>{name}</strong><span>{ids.length?ids.join(' · '):'无'}</span></div>)}<p className="solver-alg">逆操作：{inverse(notation).join(' ')}</p></div>
}
export default Solver;
