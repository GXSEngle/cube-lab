/** Quick sequences use a short acceleration/deceleration envelope while each
 * turn still executes via the exact same eased 3D pivot animation. */
export function quickTurnDuration(index:number,total:number,speed=1,reduced=false):number{
 if(reduced)return 0;
 const edge=Math.min(index,total-1-index);
 const duration=edge===0?126:edge===1?101:77;
 return Math.max(48,Math.round(duration/Math.max(.25,Math.min(4,speed))));
}
