import {inverse} from './engine';
/** The brand animation starts from an ordinary legal scramble, then resolves
 * via its exact inverse. Holding the title is a brand beat, not fake loading. */
export const BRAND_SCRAMBLE="R U R' F2 D L2 U' B";
export const BRAND_TIMING={hold:800,travel:1000,settle:790} as const;
export const brandMoves=()=>inverse(BRAND_SCRAMBLE);
export const brandEase=(p:number)=>1-Math.pow(1-Math.max(0,Math.min(1,p)),3);
