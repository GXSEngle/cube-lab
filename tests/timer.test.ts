import {describe,it,expect} from "vitest";
import {inspectPenalty,truncateSingle,formatTime,average,bestAverage,finalTime,parseManual,cleanRecord,csvExport,csvImport,importData,summary,type SolveRecord} from "../src/features/timer/stats";
describe("WCA style timer/statistics",()=>{
  it("penalizes exact inspection boundaries",()=>{
    expect(inspectPenalty(14999.99)).toBe("OK");expect(inspectPenalty(15000)).toBe("+2");
    expect(inspectPenalty(16999.99)).toBe("+2");expect(inspectPenalty(17000)).toBe("DNF");
  });
  it("truncates singles, including ten minutes",()=>{
    expect(truncateSingle(12349)).toBe(12340);expect(truncateSingle(600999)).toBe(600000);
    expect(formatTime(623100)).toBe("10:23");expect(formatTime(12340)).toBe("12.34");
  });
  it("rounds averages and trims precisely one of tied extrema for Ao5",()=>{
    expect(average([10000,10000,11000,12000,12000],5)).toBe(11000);
    expect(average([10000,10010,10020,10030,99999],5)).toBe(10020);
    expect(average([10000,10020,10030],3)).toBe(10020);
    expect(average([10000,10010],3)).toBeNull();
  });
  it("DNF is worst; one is removable for Ao5, two invalidate it",()=>{
    expect(average([10000,11000,12000,13000,Infinity],5)).toBe(12000);
    expect(average([10000,11000,12000,Infinity,Infinity],5)).toBe(Infinity);
    expect(average([10000,11000,Infinity],3)).toBe(Infinity);
    expect(average(Array.from({length:12},(_,i)=>10000+i*1000),12)).toBe(15500);
  });
  it("best rolling averages exactly match brute-force across DNF windows",()=>{
    const vals=[1000,2000,Infinity,Infinity,3000,4000,5000,6000,7000,2000,3000,4000];
    for(const n of [3,5,12,50]){
      const brute = Array.from({length:Math.max(0,vals.length-n+1)},(_,i)=>average(vals.slice(i,i+n),n)!);
      expect(bestAverage(vals,n)).toBe(brute.length?Math.min(...brute):null);
    }
  });
  it("records penalties and sanitizes backups",()=>{
    const s: SolveRecord={id:"1",rawMs:10239,penalty:"+2",date:Date.now(),scramble:"R U",group:"test",mode:"virtual",splits:[5000],note:'text, "quote"\nline',moves:["R'","U'"]};
    expect(finalTime(s)).toBe(12230);expect(cleanRecord({...s,rawMs:-1})).toBeNull();
    expect(importData({solves:[s]})).toHaveLength(1);expect(csvImport(csvExport([s]))[0].note).toBe(s.note);
    expect(parseManual("1:01.023")).toBe(61023);expect(parseManual("1:60")).toBeNull();
    expect(summary([1000,2000,Infinity]).success).toBeCloseTo(2/3);
  });
});
