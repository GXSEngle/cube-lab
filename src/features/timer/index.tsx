import {useState,useEffect,useMemo,useRef,useCallback} from "react";
import {apply,applyAlg,solved,facelets,isSolved,parse,inverse,type CubeState} from "../../engine";
import {CubeRenderer} from "../../renderer";
import {PREMIUM_COLORS,type CubeAppearance} from "../../renderer/appearance";
import {type SolveRecord,type Mode,type Penalty,windows,finalTime,formatTime,inspectPenalty,average,bestAverage,summary,newId,parseManual,importData,csvExport,csvImport,trimCount} from "./stats";
import {readTimerDB,writeTimerDB} from "./storage";
import "./timer.css";

type Phase = "idle"|"holding"|"ready"|"inspection"|"running"|"stopped";
type Settings={hold:number;inspection:boolean;autoPenalty:boolean;sound:boolean;blind:boolean;key:string;};
type Backup={version:number;updatedAt:number;solves:SolveRecord[];groups:string[];settings:Settings;scrambles:string[];scrIndex:number;scrKind:string;group:string;mode:Mode};
const DEFAULT:Settings={hold:300,inspection:false,autoPenalty:true,sound:false,blind:false,key:"Space"};
const KEY="cube-lab.timer.v1";
function load():Backup {
  try{
    const v=JSON.parse(localStorage.getItem(KEY)||"null");
    if(v && typeof v==="object"){
      const settings={...DEFAULT,...v.settings};
      if(!Number.isFinite(settings.hold)||settings.hold<0||settings.hold>2000)settings.hold=DEFAULT.hold;
      if(!["Space","Enter","KeyT"].includes(settings.key))settings.key="Space";
      const solves=importData(v);
      const groups=Array.isArray(v.groups)?v.groups.filter((g:unknown):g is string=>typeof g==="string"&&!!g.trim()).slice(0,200):[];
      const scrambles:string[]=Array.isArray(v.scrambles)?v.scrambles.filter((s:unknown):s is string=>typeof s==="string"&&s.length<2000).slice(-300):[];
      const validGroups=[...new Set(["默认",...groups,...solves.map(s=>s.group)])];
      const scrIndex=Number.isInteger(v.scrIndex)?Math.min(scrambles.length-1,Math.max(0,v.scrIndex)):scrambles.length-1;
      return {version:1,updatedAt:typeof v.updatedAt==="number"?v.updatedAt:0,solves,groups:validGroups,settings,scrambles,scrIndex,scrKind:["333","Cross","F2L","OLL","PLL","CMLL"].includes(v.scrKind)?v.scrKind:"333",group:validGroups.includes(v.group)?v.group:"默认",mode:v.mode==="virtual"?"virtual":"physical"};
    }
  }catch{/* Invalid data remains isolated from current session. */}
  return {version:1,updatedAt:0,solves:[],groups:["默认"],settings:DEFAULT,scrambles:[],scrIndex:-1,scrKind:"333",group:"默认",mode:"physical"};
}
const color=(c:string)=>PREMIUM_COLORS[c]??c;
function Net({state}:{state:CubeState}){
  const faces=facelets(state);
  return <div className="timer-net" aria-label="打乱六面展开图">{(["U","L","F","R","B","D"] as const).map(f=><div className={"timer-net-face "+f} key={f}>{faces[f].map((c,i)=><span key={i} title={f+" "+c} style={{background:color(c)}}/>)}</div>)}</div>;
}
function download(name:string,content:string,type:string){
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const focusControl=(x:EventTarget|null)=>x instanceof HTMLElement && !!x.closest("input,textarea,select,button,a,[contenteditable=true]");
function speak(text:string){try{const u=new SpeechSynthesisUtterance(text);u.lang="zh-CN";speechSynthesis.speak(u);}catch{/* Optional spoken training cue. */}}
export default function Timer({appearance,theme="light"}:{appearance?:Partial<CubeAppearance>;theme?:"light"|"dark"}={}){
  const [boot]=useState(load),[storageReady,setStorageReady]=useState(false);
  const [solves,setSolves]=useState(boot.solves),[groups,setGroups]=useState(boot.groups),[group,setGroup]=useState(boot.group),[settings,setSettings]=useState(boot.settings);
  const [mode,setMode]=useState<Mode>(boot.mode),[phase,setPhase]=useState<Phase>("idle"),[shown,setShown]=useState(0),[penalty,setPenalty]=useState<Penalty>("OK");
  const [scrambles,setScrambles]=useState<string[]>(boot.scrambles), [scrIndex,setScrIndex]=useState(boot.scrIndex),[scrKind,setScrKind]=useState(boot.scrKind),[scrBusy,setScrBusy]=useState(false),[message,setMessage]=useState("");
  const [preview,setPreview]=useState(false),[statsOpen,setStatsOpen]=useState(false),[configOpen,setConfigOpen]=useState(false),[historyOpen,setHistoryOpen]=useState(false);
  const [manual,setManual]=useState(""),[custom,setCustom]=useState(""),[groupInput,setGroupInput]=useState(""),[query,setQuery]=useState(""),[penaltyFilter,setPenaltyFilter]=useState("all");
  const [deleted,setDeleted]=useState<SolveRecord|null>(null),[lastSplits,setLastSplits]=useState<number[]>([]),[storageError,setStorageError]=useState(false),[hoverIndex,setHoverIndex]=useState<number|null>(null),[replayId,setReplayId]=useState<string|null>(null),[replayStep,setReplayStep]=useState(0);
  const [cube,setCube]=useState<CubeState>(solved);
  const renderer=useRef<CubeRenderer|null>(null),cubeRef=useRef<CubeState>(cube),canvasRef=useRef<HTMLDivElement|null>(null),digitsRef=useRef<HTMLDivElement|null>(null),stageRef=useRef<HTMLDivElement|null>(null);
  const phaseRef=useRef<Phase>("idle"),holdOrigin=useRef<Phase>("idle"),pressed=useRef(false),holdTime=useRef(0),inspectTime=useRef(0),startTime=useRef(0),splitTimes=useRef<number[]>([]),announced=useRef(0),penaltyRef=useRef<Penalty>("OK"),movesRef=useRef<string[]>([]),keyboardBusy=useRef(false);
  const mounted=useRef(true),scrambleRequest=useRef(false),scrambleHistory=useRef<string[]>(boot.scrambles);
  function appendScramble(alg:string){const next=[...scrambleHistory.current.slice(-299),alg];scrambleHistory.current=next;setScrambles(next);setScrIndex(next.length-1);}
  const scramble=scrambles[scrIndex]??"";
  const busy=phase==="running"||phase==="inspection"||phase==="holding"||phase==="ready";
  const results=useMemo(()=>solves.filter(s=>s.group===group&&s.mode===mode).sort((a,b)=>a.date-b.date),[solves,group,mode]);
  const times=useMemo(()=>results.map(finalTime),[results]);const base=useMemo(()=>summary(times),[times]);
  const recent=results.at(-1);
  const currents=useMemo(()=>windows.map(n=>({n,current:average(times,n),best:statsOpen?bestAverage(times,n):null})),[times,statsOpen]);
  const displayed=results.filter(s=>(penaltyFilter==="all"||s.penalty===penaltyFilter)&&(!query||[s.scramble,s.note,formatTime(finalTime(s)),new Date(s.date).toLocaleString()].some(x=>x.toLowerCase().includes(query.toLowerCase())))).slice().reverse();
  const notify=(value:string)=>setMessage(value);
  function transition(p:Phase){phaseRef.current=p;setPhase(p);}
  const updateSetting=<K extends keyof Settings>(name:K,value:Settings[K])=>setSettings(s=>({...s,[name]:value}));
  useEffect(()=>{let live=true;void Promise.race([readTimerDB(),new Promise((_,reject)=>setTimeout(()=>reject(new Error("storage timeout")),1800))]).then(raw=>{if(!live||!raw)return;const restored=importData(raw);const saved=(raw as Partial<Backup>);if((saved.updatedAt??0)<=boot.updatedAt)return;if(restored.length||Array.isArray(saved.solves)){setSolves(restored);setGroups([...new Set(["默认",...(Array.isArray(saved.groups)?saved.groups.filter(g=>typeof g==="string"):[]),...restored.map(r=>r.group)])]);}}).catch(()=>{/* localStorage fallback already loaded */}).finally(()=>{if(live)setStorageReady(true)});return()=>{live=false};},[]);
  useEffect(()=>{if(!storageReady)return;const payload:Backup={version:1,updatedAt:Date.now(),solves,groups,settings,scrambles,scrIndex,scrKind,group,mode};let localOK=true;try{localStorage.setItem(KEY,JSON.stringify(payload));}catch{localOK=false;}
   let live=true;void writeTimerDB(payload).then(()=>{if(live)setStorageError(false)}).catch(()=>{if(live)setStorageError(!localOK)});return()=>{live=false};
  },[storageReady,solves,groups,settings,scrambles,scrIndex,scrKind,group,mode]);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const generate=useCallback(async(kind="333")=>{
    if(scrambleRequest.current)return;
    scrambleRequest.current=true;setScrBusy(true);setMessage("");
    try{
      let alg:string;
      if(kind==="333"){
        const {randomScrambleForEvent}=await import("cubing/scramble");
        alg=(await randomScrambleForEvent("333")).toString();
      }else if(kind==="Cross"){
        // Purpose-built short legal drills, not a uniform random-state scramble.
        const choices=["F2","R2","B2","L2","D","D'","U","U'"];
        const selected:string[]=[];while(selected.length<6){const move=choices[Math.floor(Math.random()*choices.length)];if(move[0]!==selected.at(-1)?.[0])selected.push(move);}
        alg=selected.join(" ");
      }else {
        const {algorithms}=await import("../../content/algorithms");
        const options=algorithms.filter(a=>a.category.toLowerCase().includes(kind.toLowerCase()));
        if(!options.length)throw new Error("没有可用的专项案例");
        const choice=options[Math.floor(Math.random()*options.length)];
        alg=choice.setupMoves || inverse(choice.notation).join(" ");
      }
      parse(alg);
      if(!mounted.current)return;
      appendScramble(alg);
    }catch(e){
      if(mounted.current)notify("打乱生成失败，请重试。"+(e instanceof Error?" "+e.message:""));
    } finally {scrambleRequest.current=false;if(mounted.current)setScrBusy(false);}
  },[]);
  useEffect(()=>{if(!scrambles.length)void generate(scrKind);},[generate]); // one initial random-state scramble
  const preloadState=useMemo(()=>{try{return scramble?applyAlg(solved(),scramble):solved();}catch{return solved();}},[scramble,scrIndex]);
  useEffect(()=>{
    cubeRef.current=preloadState;setCube(preloadState);renderer.current?.setState(preloadState);
    splitTimes.current=[];movesRef.current=[];setLastSplits([]);pressed.current=false;inspectTime.current=0;
    transition("idle");setShown(0);setPenalty("OK");penaltyRef.current="OK";if(mode==="physical")stageRef.current?.focus({preventScroll:true});
  },[preloadState,mode]);
  function chooseScramble(delta:number){
    if(busy||scrBusy)return;
    if(delta<0&&scrIndex>0)setScrIndex(i=>i-1);
    else if(delta>0&&scrIndex<scrambles.length-1)setScrIndex(i=>i+1);
    else if(delta>0)void generate(scrKind);
  }
  function useCustom(){
    if(busy)return;
    try{const normalized=parse(custom);if(!normalized.length)throw new Error("请输入有效公式");const alg=normalized.join(" ");appendScramble(alg);setCustom("");setMessage("已加载自定义打乱。");}catch(e){notify(e instanceof Error?e.message:"公式无法解析");}
  }
  function saveSolve(rawMs:number,kind:Penalty,modeOverride=mode,recordMoves?:string[]){
    const raw=Math.max(0,Math.floor(rawMs));
    const solve:SolveRecord={id:newId(),rawMs:raw,penalty:kind,scramble,date:Date.now(),group,mode:modeOverride,splits:[...splitTimes.current],note:"",moves:recordMoves};
    setSolves(prev=>[...prev,solve]);setShown(raw);setPenalty(kind);setLastSplits(solve.splits);
    transition("stopped");pressed.current=false;inspectTime.current=0;movesRef.current=[];
  }
  function beginRunning(now:number){
    penaltyRef.current=settings.inspection&&settings.autoPenalty&&inspectTime.current?inspectPenalty(now-inspectTime.current):"OK";
    setPenalty(penaltyRef.current);
    startTime.current=now;splitTimes.current=[];movesRef.current=[];
    transition("running");setShown(0);
  }
  function beginInspection(now=performance.now()){
    if(!scramble||phaseRef.current==="running")return;
    inspectTime.current=now;announced.current=0;setShown(15000);setPenalty("OK");transition("inspection");
  }
  function cancel(){pressed.current=false;inspectTime.current=0;startTime.current=0;splitTimes.current=[];movesRef.current=[];setShown(0);setPenalty("OK");transition("idle");if(mode==="virtual"){cubeRef.current=preloadState;setCube(preloadState);renderer.current?.setState(preloadState);}notify("本次计时已取消，未保存成绩。");}
  function down(){
    if(!storageReady||mode!=="physical"||!scramble||scrBusy||pressed.current)return;
    pressed.current=true;const now=performance.now(),p=phaseRef.current;
    if(p==="running"){saveSolve(now-startTime.current,penaltyRef.current);return;}
    if(p==="stopped"){pressed.current=false;chooseScramble(1);return;}
    if(p==="idle"&&settings.inspection){holdOrigin.current="idle";holdTime.current=now;transition("holding");return;}
    holdOrigin.current=p==="inspection"?"inspection":"idle";holdTime.current=now;transition(settings.hold===0?"ready":"holding");
  }
  function up(){
    if(!pressed.current)return;
    pressed.current=false;const now=performance.now(),p=phaseRef.current;
    if(p!=="holding"&&p!=="ready")return;
    if(settings.inspection&&holdOrigin.current==="idle"&&!inspectTime.current){beginInspection(now);return;}
    if(p==="ready"||now-holdTime.current>=settings.hold)beginRunning(now);
    else transition(holdOrigin.current==="inspection"?"inspection":"idle");
  }
  function split(){if(phaseRef.current==="running"){splitTimes.current.push(Math.floor(performance.now()-startTime.current));setLastSplits([...splitTimes.current]);}}
  const handlers=useRef({down,up,cancel,split});handlers.current={down,up,cancel,split};
  useEffect(()=>{
    const keyDown=(e:KeyboardEvent)=>{
      if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||focusControl(e.target))return;
      if(e.code==="Escape"){handlers.current.cancel();return;}
      if(e.code==="KeyS"&&mode==="physical"&&phaseRef.current==="running"){handlers.current.split();return;}
      if(e.code===settings.key&&mode==="physical"){e.preventDefault();handlers.current.down();}
    };
    const keyUp=(e:KeyboardEvent)=>{if(e.code===settings.key&&mode==="physical"&&pressed.current){e.preventDefault();handlers.current.up();}};
    const lose=()=>{if(phaseRef.current==="holding"||phaseRef.current==="ready"){pressed.current=false;transition(holdOrigin.current==="inspection"?"inspection":"idle");}};
    const visibility=()=>{if(document.hidden)lose()};
    window.addEventListener("keydown",keyDown);window.addEventListener("keyup",keyUp);window.addEventListener("blur",lose);document.addEventListener("visibilitychange",visibility);
    return()=>{window.removeEventListener("keydown",keyDown);window.removeEventListener("keyup",keyUp);window.removeEventListener("blur",lose);document.removeEventListener("visibilitychange",visibility);};
  },[settings.key,mode]);
  useEffect(()=>{
    if(!busy)return;
    let raf=0;
    const tick=()=>{
      const now=performance.now(),p=phaseRef.current;
      if(p==="running"&&digitsRef.current)digitsRef.current.textContent=settings.blind?"••.••":formatTime(now-startTime.current,true);
      if(p==="holding"&&now-holdTime.current>=settings.hold)transition("ready");
      const inspecting=p==="inspection"||((p==="holding"||p==="ready")&&holdOrigin.current==="inspection");
      if(inspecting&&inspectTime.current){
        const elapsed=now-inspectTime.current;
        const pen=settings.autoPenalty?inspectPenalty(elapsed):"OK";setPenalty(pen);if(digitsRef.current)digitsRef.current.textContent=pen==="DNF"?"DNF":pen==="+2"?"+2":formatTime(Math.max(0,15000-elapsed),true);
        if(elapsed>=8000&&announced.current<8){announced.current=8;if(settings.sound)speak("八秒");}
        if(elapsed>=12000&&announced.current<12){announced.current=12;if(settings.sound)speak("十二秒");}
        if(elapsed>=17000&&settings.autoPenalty){saveSolve(0,"DNF");return;}
      }
      if(["running","inspection","holding","ready"].includes(phaseRef.current))raf=requestAnimationFrame(tick);
    };raf=requestAnimationFrame(tick);return()=>cancelAnimationFrame(raf);
  },[busy,settings,mode,group,scramble]);
  const startMoveRef=useRef<(move:string)=>void>(()=>{});
  startMoveRef.current=(move)=>{if(storageReady&&mode==="virtual"&&scramble&&phaseRef.current!=="stopped"&&phaseRef.current!=="running"&&!/^[xyz]/.test(move))beginRunning(performance.now());};
  const onMoveRef=useRef<(move:string)=>void>(()=>{});
  onMoveRef.current=(move)=>{
    if(!storageReady||mode!=="virtual"||!scramble||phaseRef.current==="stopped") {renderer.current?.setState(cubeRef.current);return;}
    startMoveRef.current(move);
    const next=apply(cubeRef.current,move);cubeRef.current=next;setCube(next);renderer.current?.setState(next);
    if(phaseRef.current==="running") {movesRef.current.push(move);if(isSolved(next))saveSolve(performance.now()-startTime.current,penaltyRef.current,"virtual",[...movesRef.current]);}
  };
  useEffect(()=>{
    if(!canvasRef.current||(!preview&&mode!=="virtual"))return;
    try{
      const r=new CubeRenderer(canvasRef.current,{onMove:(move:string)=>onMoveRef.current(move),onTurnStart:(move:string)=>startMoveRef.current(move),onError:(message:string)=>notify(message)});renderer.current=r;r.setState(cubeRef.current);
      r.setTheme(theme);if(appearance)r.setAppearance(appearance);
      return()=>{r.dispose();renderer.current=null;};
    }catch{notify("三维预览无法启动，请检查浏览器 WebGL 支持。");}
  },[mode,preview]);
  useEffect(()=>{renderer.current?.setTheme(theme);if(appearance)renderer.current?.setAppearance(appearance);},[appearance,theme]);
  useEffect(()=>{
    if(mode!=="virtual")return;
    const key=(e:KeyboardEvent)=>{
      if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||(e.target instanceof HTMLElement&&e.target.closest("input,textarea,select,[contenteditable=true]"))||keyboardBusy.current||phaseRef.current==="stopped"||!storageReady)return;
      const face=e.key.toUpperCase();if(!"RLUDFBMESXYZ".includes(face)||face.length!==1)return;
      e.preventDefault();const move=("XYZ".includes(face)?face.toLowerCase():face)+(e.shiftKey?"'":"");
      if(!renderer.current){onMoveRef.current(move);return;}
      keyboardBusy.current=true;startMoveRef.current(move);
      void renderer.current.animate(move,100).then(()=>onMoveRef.current(move)).catch(()=>notify("转动未完成")).finally(()=>{keyboardBusy.current=false;});
    };window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key);
  },[mode,storageReady]);
  function manualSave(){
    if(!storageReady)return;const ms=parseManual(manual);if(ms===null){notify("请输入秒数（如 12.34）或分:秒（如 1:02.34）。");return;}
    splitTimes.current=[];saveSolve(ms,"OK");setManual("");notify("手动成绩已保存。");
  }
  function editPenalty(id:string,p:Penalty){setSolves(all=>all.map(s=>s.id===id?{...s,penalty:p}:s));}
  function remove(s:SolveRecord){setSolves(all=>all.filter(x=>x.id!==s.id));setDeleted(s);notify("已删除成绩，可撤销。");}
  function restore(){if(deleted){setSolves(all=>[...all,deleted]);setDeleted(null);notify("已恢复成绩。");}}
  async function upload(file:File){
    try{if(!storageReady)throw new Error("本地记录正在载入");const raw=await file.text();const parsed=file.name.toLowerCase().endsWith(".csv")?null:JSON.parse(raw);const data=parsed===null?csvImport(raw):importData(parsed);const ownBackup=parsed&&parsed.version===1&&Array.isArray(parsed.solves);if(!data.length&&!ownBackup)throw new Error("备份没有可识别的成绩");
      if(ownBackup){if(Array.isArray(parsed.groups))setGroups(old=>[...new Set([...old,...parsed.groups.filter((g:unknown):g is string=>typeof g==="string"&&!!g.trim())])]);if(parsed.settings&&typeof parsed.settings==="object"){const s=parsed.settings;setSettings(old=>({...old,hold:typeof s.hold==="number"&&s.hold>=0&&s.hold<=2000?s.hold:old.hold,inspection:typeof s.inspection==="boolean"?s.inspection:old.inspection,autoPenalty:typeof s.autoPenalty==="boolean"?s.autoPenalty:old.autoPenalty,sound:typeof s.sound==="boolean"?s.sound:old.sound,blind:typeof s.blind==="boolean"?s.blind:old.blind,key:["Space","Enter","KeyT"].includes(s.key)?s.key:old.key}));}}
      setSolves(old=>{const ids=new Set(old.map(s=>s.id)),fresh=data.filter(s=>!ids.has(s.id));return [...old,...fresh]});setGroups(old=>[...new Set([...old,...data.map(s=>s.group)])]);notify("已读取 "+data.length+" 条成绩。重复 ID 自动略过。");
    }catch(e){notify("导入失败："+(e instanceof Error?e.message:String(e)));}
  }
  function addGroup(){const name=groupInput.trim().slice(0,100);if(!name)return;setGroups(old=>[...new Set([...old,name])]);setGroup(name);setGroupInput("");}
  const graph=times.slice(-120), graphGood=graph.filter(Number.isFinite);
  const graphMin=graphGood.length?Math.min(...graphGood):0, graphMax=graphGood.length?Math.max(...graphGood):1;
  const graphX=(i:number)=>10+i*580/Math.max(1,graph.length-1);
  const graphY=(t:number)=>110-(t-graphMin)*98/Math.max(10,graphMax-graphMin);
  const graphPath=graph.map((t,i)=>Number.isFinite(t)?(i===0||!Number.isFinite(graph[i-1])?"M":"L")+graphX(i)+" "+graphY(t):"").join(" ");
  const av5=graph.map((_,i)=>average(times.slice(0,Math.max(0,times.length-graph.length+i+1)),5));
  const avGood=av5.filter((x):x is number=>x!==null&&Number.isFinite(x));
  const avPath=av5.map((t,i)=>t!==null&&Number.isFinite(t)?(i===0||av5[i-1]===null||!Number.isFinite(av5[i-1])?"M":"L")+graphX(i)+" "+Math.max(0,Math.min(120,graphY(t))):"").join(" ");
  const daily=useMemo(()=>{const counts=new Map<string,number>();for(const r of results){const day=new Date(r.date).toLocaleDateString("zh-CN");counts.set(day,(counts.get(day)||0)+1)}return [...counts].slice(-14)},[results]);
  const phaseMeans=useMemo(()=>{const segmentTimes:number[][]=[];for(const r of results.filter(s=>s.penalty!=="DNF"&&s.splits.length)){let previous=0;[...r.splits,r.rawMs].forEach((end,i)=>{(segmentTimes[i]??=[]).push(Math.max(0,end-previous));previous=end;})}return segmentTimes.map(a=>a.reduce((n,t)=>n+t,0)/a.length)},[results]);
  const personalBestHistory=useMemo(()=>{let best=Infinity;return results.filter(s=>{const t=finalTime(s);if(t<best){best=t;return true}return false}).slice(-8)},[results]);
  const replayRecord=results.find(r=>r.id===replayId);const replayCube=useMemo(()=>{if(!replayRecord?.moves)return null;try{return applyAlg(applyAlg(solved(),replayRecord.scramble),replayRecord.moves.slice(0,replayStep));}catch{return null}},[replayRecord,replayStep]);
  const inspectionDisplay=phase==="inspection"||((phase==="holding"||phase==="ready")&&holdOrigin.current==="inspection");
  const running=phase==="running";
  const primaryTime=inspectionDisplay?(penalty==="DNF"?"DNF":penalty==="+2"?"+2":formatTime(Math.max(0,15000-(performance.now()-inspectTime.current)),true)):
    (running?(settings.blind?"••.••":formatTime(performance.now()-startTime.current,true)):phase==="stopped"?formatTime(penalty==="DNF"?Infinity:shown+(penalty==="+2"?2000:0)):formatTime(shown,true));
  return <section className={"timer-page "+(running?"timer-running":"")}>
    <header className="timer-head"><div><p className="timer-eyebrow">TRAINING / 3×3×3</p><h1>计时器 <span>Timer</span></h1></div>
      <div className="timer-head-actions"><button className={mode==="physical"?"active":""} disabled={busy} onClick={()=>setMode("physical")}>实体</button><button className={mode==="virtual"?"active":""} disabled={busy} onClick={()=>setMode("virtual")}>虚拟</button><button aria-expanded={configOpen} onClick={()=>setConfigOpen(v=>!v)}>设置</button></div></header>
    <div className="timer-scramble">
      <div className="timer-scr-meta"><label htmlFor="timer-kind">打乱方式</label><select id="timer-kind" value={scrKind} disabled={busy||scrBusy} onChange={e=>{setScrKind(e.target.value);void generate(e.target.value);}}><option value="333">三阶 · 随机状态</option><option>Cross</option><option>F2L</option><option>OLL</option><option>PLL</option><option>CMLL</option></select><span>{scrIndex>=0?String(scrIndex+1).padStart(2,"0"):"—"} / {scrambles.length}</span></div>
      <p className="timer-notation">{scrBusy?"正在生成打乱…":scramble||"尚未获得打乱，点击下一条重试。"}</p>
      <div className="timer-mini-actions"><button disabled={busy||scrIndex<=0} onClick={()=>chooseScramble(-1)}>上一条</button><button disabled={busy||scrBusy} onClick={()=>chooseScramble(1)}>下一条</button><button disabled={!scramble} onClick={()=>void navigator.clipboard.writeText(scramble).then(()=>notify("已复制打乱。")).catch(()=>notify("复制失败，请选中公式复制。"))}>复制</button><button aria-expanded={preview} onClick={()=>setPreview(v=>!v)}>预览</button><button aria-expanded={historyOpen} onClick={()=>setHistoryOpen(v=>!v)}>打乱历史</button></div>
      {historyOpen&&<div className="timer-scr-history">{scrambles.map((s,i)=><button key={i} disabled={busy} className={i===scrIndex?"active":""} onClick={()=>setScrIndex(i)}>{i+1}. {s}</button>)}</div>}
    </div>
    {(preview||mode==="virtual")&&<div className="timer-preview-content"><div className={"timer-cube "+(mode==="physical"?"read-only":"")} ref={canvasRef}/><Net state={mode==="virtual"?cube:preloadState}/>{mode==="virtual"&&<p>拖动方块、或按 R / U / F 等键。Shift + 字母逆转。第一次转层开始，完整还原自动停止。</p>}</div>}
    <div className={"timer-stage "+phase} ref={stageRef} role="region" aria-label="计时操作区" tabIndex={0}
      onPointerDown={e=>{if(mode==="physical"&&e.isPrimary&&e.button===0){e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);down();}}}
      onPointerUp={e=>{if(e.isPrimary)up()}} onPointerCancel={()=>{pressed.current=false;if(phaseRef.current==="holding"||phaseRef.current==="ready")transition(holdOrigin.current==="inspection"?"inspection":"idle");}}>
      <div className="timer-status">{phase==="running"?"SOLVING · 计时中":phase==="ready"?"准备就绪 · 松手开始":phase==="holding"?"保持按住":inspectionDisplay?"INSPECTION · 观察":phase==="stopped"?"COMPLETE · 成绩已记录":"READY"}</div>
      <div className="timer-digits" ref={digitsRef} aria-live={running?"off":"polite"}>{primaryTime}</div>
      <div className="timer-instruction">{mode==="virtual"?(phase==="stopped"?"点击下一条开始新的打乱":settings.inspection?"先开始观察，再转动第一层":"第一次转层开始计时"):
        phase==="running"?"再按一次停止 · S 记录分段":phase==="stopped"?"按键或点击继续下一条":inspectionDisplay?"按住，准备好后松手开始":settings.inspection?"按键或轻触开始观察":`按住 ${settings.key==="Space"?"空格":settings.key==="Enter"?"Enter":"T"} 或长按屏幕，松手开始`}</div>
      {phase==="stopped"&&penalty==="+2"&&<small>原始时间 {formatTime(shown)} · +2</small>}
    </div>
    <div className="timer-controls">{mode==="virtual"&&settings.inspection&&phase==="idle"&&<button disabled={!scramble} onClick={()=>{if(storageReady)beginInspection()}}>开始观察</button>}{busy&&<button onClick={cancel}>取消 (Esc)</button>}{running&&<button onClick={split}>记录分段</button>}{phase==="stopped"&&<button onClick={()=>chooseScramble(1)}>下一次训练</button>}{lastSplits.length>0&&<span>分段：{lastSplits.map(t=>formatTime(t)).join(" / ")}</span>}</div>
    <div className="timer-statline">{[{name:"上次",value:recent?finalTime(recent):null},{name:"个人最佳",value:base.pb},...currents.filter(w=>w.n<=100).map(w=>({name:w.n===3?"Mo3":"Ao"+w.n,value:w.current}))].map(s=><div key={s.name}><span>{s.name}</span><strong>{formatTime(s.value)}</strong></div>)}</div>
    <div className="timer-workbench">
      <div className="timer-row"><div><h2>训练记录 <span>{results.length} 次</span></h2><p>实体与虚拟成绩分别统计。</p></div><div className="timer-head-actions"><select aria-label="训练分组" disabled={busy} value={group} onChange={e=>setGroup(e.target.value)}>{groups.map(g=><option key={g}>{g}</option>)}</select><button aria-expanded={statsOpen} onClick={()=>setStatsOpen(v=>!v)}>统计 {statsOpen?"−":"+"}</button></div></div>
      {statsOpen&&<div className="timer-analytics"><div className="timer-statline">{[{name:"Mean",value:base.mean},{name:"Median",value:base.median},{name:"σ",value:base.std},{name:"Ao1000",value:currents.at(-1)?.current??null}].map(s=><div key={s.name}><span>{s.name}</span><strong>{formatTime(s.value===null?null:Math.round(s.value/10)*10)}</strong></div>)}<div><span>成功率</span><strong>{(base.success*100).toFixed(1)}%</strong></div><div><span>累计练习</span><strong>{formatTime(results.reduce((n,r)=>n+r.rawMs,0))}</strong></div></div>
        <div className="timer-trends"><div><h3>成绩趋势</h3><small>最近 {graph.length} 次 · 单次 / Ao5 · DNF 不绘制</small></div>{graphGood.length>0?<svg viewBox="0 0 600 124" aria-label="成绩趋势图" onPointerLeave={()=>setHoverIndex(null)} onPointerMove={e=>{const rect=e.currentTarget.getBoundingClientRect();setHoverIndex(Math.max(0,Math.min(graph.length-1,Math.round((e.clientX-rect.left)/rect.width*(graph.length-1)))));}}><path d={graphPath} fill="none" stroke="currentColor" strokeWidth="1.8"/>{avGood.length>0&&<path d={avPath} fill="none" stroke="#1e9f7a" strokeWidth="2" strokeDasharray="5 4"/>}{graph.map((t,i)=>Number.isFinite(t)&&<circle key={i} cx={graphX(i)} cy={graphY(t)} r={i===hoverIndex?4:2} fill="currentColor"/>)}{hoverIndex!==null&&<line x1={graphX(hoverIndex)} x2={graphX(hoverIndex)} y1="0" y2="124" stroke="currentColor" opacity=".2"/>}</svg>:<p>完成一次有效还原后显示趋势。</p>}{hoverIndex!==null&&<p>{formatTime(graph[hoverIndex]??null)}</p>}
        {times.filter(Number.isFinite).length>0&&<div className="timer-distribution"><h3>成绩分布</h3>{Array.from({length:8},(_,i)=>{const lo=graphMin+(graphMax-graphMin)*i/8,hi=graphMin+(graphMax-graphMin)*(i+1)/8;const count=graphGood.filter(t=>t>=lo&&(i===7?t<=hi:t<hi)).length;return <div key={i} title={formatTime(lo)+"–"+formatTime(hi)+": "+count}><span style={{height:Math.max(2,count/Math.max(1,graphGood.length)*100)+"%"}}/><small>{formatTime(lo)}</small></div>;})}</div>}</div>
        <div className="timer-averages"><h3>滚动平均与历史最佳</h3>{currents.map(x=><div key={x.n}><span>{x.n===3?"Mo3":"Ao"+x.n}</span><strong>{formatTime(x.current)}</strong><strong>{formatTime(x.best)}</strong><small>{trimCount(x.n)?`去除最快和最慢各 ${trimCount(x.n)} 次`:"不去除成绩"}</small></div>)}</div>
        <div className="timer-daily"><h3>每日练习</h3>{daily.length?daily.map(([day,count])=><div key={day}><span>{day}</span><i style={{width:Math.max(2,count/Math.max(1,...daily.map(d=>d[1]))*100)+"%"}}/><strong>{count}</strong></div>):<p>还没有训练记录。</p>}</div>
        {phaseMeans.length>0&&<div className="timer-segments"><h3>平均分段</h3>{phaseMeans.map((v,i)=><span key={i}>阶段 {i+1} <strong>{formatTime(Math.round(v/10)*10)}</strong></span>)}</div>}
        {personalBestHistory.length>0&&<div className="timer-pbs"><h3>个人最佳纪录</h3>{personalBestHistory.map(r=><span key={r.id}>{new Date(r.date).toLocaleDateString("zh-CN")} <strong>{formatTime(finalTime(r))}</strong></span>)}</div>}
        <p className="timer-rule">按 <a href="https://www.worldcubeassociation.org/regulations/#article-9-events" target="_blank" rel="noreferrer">WCA 9f</a> 计算单次与 Mo3 / Ao5：单次截断至百分秒，平均四舍五入；10 分钟以上按秒处理。较长 AoN 采用双侧各去除 5%（向上取整）的训练规则。DNF 为最差成绩；无法被去除时平均为 DNF。Mean / Median / σ 仅基于有效成绩，σ 为总体标准差。</p>
      </div>}
      <div className="timer-manual"><form onSubmit={e=>{e.preventDefault();manualSave();}}><input aria-label="手动输入用时" disabled={busy} value={manual} onChange={e=>setManual(e.target.value)} placeholder="12.34 或 1:02.34"/><button disabled={!storageReady||busy||!manual}>录入成绩</button></form><form onSubmit={e=>{e.preventDefault();addGroup();}}><input aria-label="新训练分组" disabled={busy} value={groupInput} onChange={e=>setGroupInput(e.target.value)} placeholder="新训练分组"/><button disabled={!storageReady||busy||!groupInput}>添加</button></form></div>
      <div className="timer-record-tools"><input placeholder="筛选公式、备注或时间…" aria-label="筛选成绩" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="筛选判罚" value={penaltyFilter} onChange={e=>setPenaltyFilter(e.target.value)}><option value="all">所有成绩</option><option value="OK">正常</option><option>+2</option><option>DNF</option></select>{deleted&&<button onClick={restore}>撤销删除</button>}</div>
      {!displayed.length?<p className="timer-empty">这组还没有成绩。开始第一次练习吧。</p>:<div className="timer-records">{displayed.map(s=><details key={s.id} className="timer-record"><summary><strong>{formatTime(finalTime(s))}{s.penalty==="+2"&&"+"}</strong><span>{new Date(s.date).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})}</span><small>{s.scramble}</small></summary><div className="timer-record-detail"><p>原始 {formatTime(s.rawMs,true)} · {s.mode==="virtual"?"虚拟":"实体"} · {s.scramble}</p>{s.moves?.length?<><p>复盘动作：{s.moves.join(" ")} · {(s.moves.length/Math.max(.01,s.rawMs/1000)).toFixed(2)} TPS（记号计步）</p><button onClick={()=>{setReplayId(replayId===s.id?null:s.id);setReplayStep(0);}}>逐步复盘</button>{replayId===s.id&&replayCube&&<div className="timer-replay"><Net state={replayCube}/><div><p className="timer-notation">{replayStep===0?"初始状态":s.moves[replayStep-1]} · {replayStep}/{s.moves.length}</p><input aria-label="复盘进度" type="range" min="0" max={s.moves.length} value={replayStep} onChange={e=>setReplayStep(Number(e.target.value))}/><div className="timer-mini-actions"><button disabled={replayStep<=0} onClick={()=>setReplayStep(i=>i-1)}>上一步</button><button disabled={replayStep>=s.moves!.length} onClick={()=>setReplayStep(i=>i+1)}>下一步</button></div></div></div>}</>:null}{s.splits.length>0&&<p>分段：{s.splits.map(t=>formatTime(t)).join(" / ")}</p>}<div className="timer-mini-actions">{(["OK","+2","DNF"] as const).map(p=><button className={s.penalty===p?"active":""} key={p} onClick={()=>editPenalty(s.id,p)}>{p}</button>)}<button onClick={()=>remove(s)}>删除</button></div><label>备注 <input value={s.note} onChange={e=>setSolves(list=>list.map(r=>r.id===s.id?{...r,note:e.target.value}:r))}/></label></div></details>)}</div>}
      <div className="timer-data"><button onClick={()=>download("cube-lab-timer.json",JSON.stringify({version:1,solves,groups,settings,scrambles,scrIndex,scrKind,group,mode},null,2),"application/json")}>JSON 备份</button><button onClick={()=>download("cube-lab-timer.csv",csvExport(solves),"text/csv")}>CSV 导出</button><label className="timer-upload">导入 JSON / CSV<input type="file" accept=".json,.txt,.csv,application/json,text/csv" onChange={e=>{if(e.target.files?.[0])void upload(e.target.files[0]);e.currentTarget.value="";}}/></label><small>{storageError?"本地存储失败，请导出备份。":"成绩保存在此设备（IndexedDB，失败时使用本地存储）；支持 Cube Lab 备份和常见 csTimer JSON 成绩导入。"}</small></div>
    </div>
    {configOpen&&<section className="timer-config"><h2>计时设置</h2><label>观察时间（15 秒）<input type="checkbox" disabled={busy} checked={settings.inspection} onChange={e=>updateSetting("inspection",e.target.checked)}/></label><label>自动判罚<input type="checkbox" disabled={busy} checked={settings.autoPenalty} onChange={e=>updateSetting("autoPenalty",e.target.checked)}/></label><label>8 秒 / 12 秒语音提醒<input type="checkbox" checked={settings.sound} onChange={e=>updateSetting("sound",e.target.checked)}/></label><label>计时中隐藏数字<input type="checkbox" checked={settings.blind} onChange={e=>updateSetting("blind",e.target.checked)}/></label><label>启动保持 {settings.hold} ms<input type="range" min="0" max="1200" step="50" disabled={busy} value={settings.hold} onChange={e=>updateSetting("hold",Number(e.target.value))}/></label><label>启动快捷键<select value={settings.key} disabled={busy} onChange={e=>updateSetting("key",e.target.value)}><option value="Space">空格</option><option value="Enter">Enter</option><option value="KeyT">T</option></select></label><p className="timer-rule">WCA A4d：15.00 秒开始为 +2，17.00 秒为 DNF；实体魔方其他违规判罚由练习者自行记录。<a href="https://www.worldcubeassociation.org/regulations/#article-A-speedsolving" target="_blank" rel="noreferrer">规则来源</a></p><form onSubmit={e=>{e.preventDefault();useCustom()}}><input disabled={busy} value={custom} placeholder="自定义打乱 R U R'" onChange={e=>setCustom(e.target.value)}/><button disabled={busy||!custom}>载入</button></form><button onClick={()=>setConfigOpen(false)}>关闭设置</button></section>}
    {message&&<div className="timer-message" role="status">{message}<button onClick={()=>notify("")}>×</button></div>}
    <footer className="timer-footer">CUBE LAB · RANDOM STATE BY <a href="https://js.cubing.net/cubing/scramble/" target="_blank" rel="noreferrer">CUBING.JS</a></footer>
  </section>
}
