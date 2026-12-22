import { solveTeaching } from './core';
import type { CubeState } from '../../engine/index';
self.onmessage = (event: MessageEvent<CubeState>) => {
 try { self.postMessage({stages:solveTeaching(event.data)}); }
 catch (err) { self.postMessage({error:err instanceof Error?err.message:String(err)}); }
};
