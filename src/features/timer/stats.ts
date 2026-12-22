export type Penalty = "OK" | "+2" | "DNF";
export type Mode = "physical" | "virtual";
export interface SolveRecord {
  id: string;
  rawMs: number;
  penalty: Penalty;
  scramble: string;
  date: number;
  group: string;
  mode: Mode;
  splits: number[];
  note: string;
  moves?: string[];
}
export const windows = [3, 5, 12, 50, 100, 1000];
export const trimCount = (n: number) => n <= 3 ? 0 : Math.ceil(n * .05);
export const inspectPenalty = (ms: number): Penalty => ms >= 17000 ? "DNF" : ms >= 15000 ? "+2" : "OK";
export const truncateSingle = (ms: number) => Math.floor(Math.max(0, ms) / (ms >= 600000 ? 1000 : 10)) * (ms >= 600000 ? 1000 : 10);
export const roundAverage = (ms: number) => Number.isFinite(ms) ? Math.round(ms / (ms >= 600000 ? 1000 : 10)) * (ms >= 600000 ? 1000 : 10) : ms;
export const finalTime = (s: SolveRecord) => s.penalty === "DNF" ? Infinity : truncateSingle(s.rawMs + (s.penalty === "+2" ? 2000 : 0));
export function average(times: number[], n = times.length): number | null {
  if (times.length < n || n < 1) return null;
  const ordered = times.slice(-n).sort((a,b) => a-b);
  const trim = trimCount(n), use = ordered.slice(trim, n-trim);
  if (use.some(x=>!Number.isFinite(x))) return Infinity;
  return roundAverage(use.reduce((a,b)=>a+b, 0) / use.length);
}
export function bestAverage(times: number[], n: number): number | null {
  if (times.length < n) return null;
  let best=Infinity;
  // Incrementally maintain the sorted window so very large windows stay responsive.
  const ordered=times.slice(0,n).sort((a,b)=>a-b);
  const trim=trimCount(n);
  for(let i=n;; i++) {
    const first=ordered[trim], last=ordered[n-trim-1];
    if(Number.isFinite(first)&&Number.isFinite(last)){
      let sum=0;
      for(let k=trim;k<n-trim;k++) sum+=ordered[k];
      best=Math.min(best,roundAverage(sum/(n-2*trim)));
    }
    if(i===times.length) break;
    const remove=ordered.indexOf(times[i-n]); if(remove>=0) ordered.splice(remove,1);
    let lo=0,hi=ordered.length; while(lo<hi){const mid=(lo+hi)>>1;if(ordered[mid]<times[i])lo=mid+1;else hi=mid;}
    ordered.splice(lo,0,times[i]);
  }
  return best;
}
export function summary(times:number[]) {
  const finite = times.filter(Number.isFinite), sorted=finite.slice().sort((a,b)=>a-b);
  const mean = finite.length ? finite.reduce((a,b)=>a+b,0)/finite.length : null;
  const mid=Math.floor(sorted.length/2);
  const median=sorted.length ? sorted.length%2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2 : null;
  const std=mean===null?null:Math.sqrt(finite.reduce((a,b)=>a+(b-mean)**2,0)/finite.length);
  return {pb:sorted[0]??null,mean,median,std,success:times.length?finite.length/times.length:0,count:times.length};
}
export function formatTime(ms:number|null, live=false):string {
  if(ms===null)return "—";
  if(!Number.isFinite(ms))return "DNF";
  const int=Math.floor(Math.max(0,ms)/10), seconds=Math.floor(int/100), min=Math.floor(seconds/60);
  const frac=String(int%100).padStart(2,"0");
  if(ms>=600000&&!live)return `${min}:${String(seconds%60).padStart(2,"0")}`;
  return (min?`${min}:${String(seconds%60).padStart(2,"0")}`:`${seconds}`)+"."+frac;
}
export const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export function parseManual(input:string):number|null {
  let x=input.trim();
  if(!/^(?:\d+:)?\d+(?:\.\d{1,3})?$/.test(x))return null;
  const a=x.split(":").map(Number);
  if(a.length===2 && a[1]>=60)return null;
  const sec=a.length===2?a[0]*60+a[1]:a[0];
  return sec>=0&&sec<1e7?Math.round(sec*1000):null;
}
export function cleanRecord(input:unknown):SolveRecord|null {
  if(!input || typeof input!=="object") return null;
  const s=input as Partial<SolveRecord>;
  if(typeof s.rawMs!=="number"||!Number.isFinite(s.rawMs)||s.rawMs<0||s.rawMs>1e10 ||
     !["OK","+2","DNF"].includes(String(s.penalty)) ||
     typeof s.scramble!=="string"||s.scramble.length>2000 ||
     typeof s.date!=="number"||!Number.isFinite(s.date)||Math.abs(s.date)>8e15) return null;
  return {id:typeof s.id==="string"?s.id:newId(),rawMs:s.rawMs,penalty:s.penalty as Penalty,scramble:s.scramble,date:s.date,
    group:typeof s.group==="string"&&s.group.trim()?s.group.slice(0,100):"默认",
    mode:s.mode==="virtual"?"virtual":"physical",
    splits:Array.isArray(s.splits)?s.splits.filter(n=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=s.rawMs!):[],
    note:typeof s.note==="string"?s.note.slice(0,1000):"",
    moves:Array.isArray(s.moves)?s.moves.filter(m=>typeof m==="string").slice(0,10000):undefined};
}
export function importData(data:unknown):SolveRecord[]{
  if(Array.isArray(data))return data.map(cleanRecord).filter((s):s is SolveRecord=>!!s);
  if(!data||typeof data!=="object")return [];
  const obj=data as Record<string,unknown>;
  if(Array.isArray(obj.solves))return importData(obj.solves);
  const output:SolveRecord[]=[];
  for(const [group, records] of Object.entries(obj)){
    if(!/^session\d+$/.test(group)||!Array.isArray(records))continue;
    for(const row of records){
      if(!Array.isArray(row)||!Array.isArray(row[0]))continue;
      const [penalty,ms]=row[0] as number[],date=typeof row[3]==="number"?row[3]*1000:Date.now();
      const cleaned=cleanRecord({id:newId(),rawMs:ms,penalty:penalty===-1?"DNF":penalty===2000?"+2":"OK",
        scramble:typeof row[1]==="string"?row[1]:"",note:typeof row[2]==="string"?row[2]:"",date,group,mode:"physical",splits:[]});
      if(cleaned)output.push(cleaned);
    }
  }
  return output;
}
export function csvExport(records:SolveRecord[]):string {
  const escape=(value:unknown)=>'"'+String(value??"").replaceAll('"','""')+'"';
  return ["date,group,mode,raw_ms,penalty,final_ms,scramble,notes,splits_ms,moves",...records.map(s=>[new Date(s.date).toISOString(),s.group,s.mode,s.rawMs,s.penalty,Number.isFinite(finalTime(s))?finalTime(s):"DNF",s.scramble,s.note,s.splits.join(";"),s.moves?.join(" ")].map(escape).join(","))].join("\r\n");
}
export function csvImport(input:string):SolveRecord[] {
  const rows:string[][]=[];let row:string[]=[],field="",quote=false;
  for(let i=0;i<input.length;i++){
    const c=input[i];if(c==='"'){if(quote&&input[i+1]==='"'){field+='"';i++;}else quote=!quote;}
    else if(c===","&&!quote){row.push(field);field="";}
    else if(c==="\n"&&!quote){row.push(field.replace(/\r$/,""));rows.push(row);row=[];field="";}
    else field+=c;
  }
  if(field||row.length){row.push(field.replace(/\r$/,""));rows.push(row);}
  if(rows[0]?.[0]?.replace(/^\uFEFF/,"")!=="date")return [];
  return rows.slice(1).map(r=>cleanRecord({id:newId(),date:Date.parse(r[0]),group:r[1],mode:r[2],rawMs:Number(r[3]),penalty:r[4],scramble:r[6],note:r[7],splits:r[8]?.split(";").filter(Boolean).map(Number),moves:r[9]?.split(" ").filter(Boolean)})).filter((s):s is SolveRecord=>!!s);
}
