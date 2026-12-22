import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { chooseDragAxis, moveFromDrag } from "./index";
import { getMove } from "../engine/index";
const directions=[new THREE.Vector3(1,0,0),new THREE.Vector3(0,1,0),new THREE.Vector3(0,0,1)];
type Axis=0|1|2;
describe("renderer drag geometry",()=>{
 it("maps all three slices on all axes, both signed quarter and half turns",()=>{
  for(const axis of [0,1,2] as Axis[])for(const layer of [-1,0,1])for(const turns of [-2,-1,1,2]){
   const m=getMove(moveFromDrag(axis,layer,turns));
   expect(m.axis).toBe(axis);expect(m.layers).toEqual([layer]);expect((m.turns-turns+8)%4).toBe(0);
  }
 });
 it("selects the projected intended slice tangent from front, rear, above and below",()=>{
  let tested=0;
  for(const yaw of [.32,1.25,2.25,3.2,4.1,5.35])for(const pitch of [-1.1,-.42,.42,1.1]){
   const camera=new THREE.PerspectiveCamera(36,1.33,.1,100);
   camera.position.set(9*Math.cos(pitch)*Math.sin(yaw),9*Math.sin(pitch),9*Math.cos(pitch)*Math.cos(yaw));camera.lookAt(0,0,0);camera.updateMatrixWorld();camera.updateProjectionMatrix();
   const project=(p:THREE.Vector3)=>{const v=p.clone().project(camera);return new THREE.Vector2(v.x*400,-v.y*300)};
   for(const faceAxis of [0,1,2] as Axis[])for(const sign of [-1,1]){
    const n=directions[faceAxis].clone().multiplyScalar(sign);
    if(camera.position.clone().normalize().dot(n)<.25)continue;
    const p=n.clone().multiplyScalar(1.5);
    for(const axis of [0,1,2] as Axis[])if(axis!==faceAxis){
     for(const s of [-1,1]){
      const forward=project(p.clone().applyAxisAngle(directions[axis],.035)).sub(project(p));
      const drag=forward.clone().normalize().multiplyScalar(s*60);
      const best=chooseDragAxis(n,p,drag,project);
      expect(best?.axis).toBe(axis);expect(Math.sign(best!.v.dot(drag))).toBe(s);tested++;
     }
    }
   }
  }
  expect(tested).toBeGreaterThan(110);
 });
});
