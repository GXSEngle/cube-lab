import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {SHELLS,createShellGeometry,createBodyGeometry,createOutlineGeometry,kindFor,shellRings,samplePatch} from './geometry';
import {FINISH,PREMIUM_COLORS,LEGACY_COLORS,V11_COLORS,migratePalette,normalizeAppearance} from './appearance';
import {solved} from '../engine';
describe('premium rendering geometry (mathematics untouched)',()=>{
 it('has independently modeled center, edge, corner shells and tight symmetric front planes',()=>{
  for(const kind of ['center','edge','corner'] as const){const part=SHELLS[kind],shell=createShellGeometry(kind),body=createBodyGeometry(kind),outline=createOutlineGeometry(kind);
   expect(shell.boundingBox!.max.z+part.offset).toBeCloseTo(.493,5);
   expect(shell.boundingBox!.max.x).toBeLessThan(.48);
   expect(shell.boundingBox!.min.x).toBeGreaterThan(-.48);
   body.computeBoundingBox();expect(body.boundingBox!.max.x).toBeLessThan(.493);expect(body.boundingBox!.max.x).toBeGreaterThan(.48);
   expect(outline.attributes.position.count).toBeGreaterThan(50);
   const rings=shellRings(kind);expect(rings).toHaveLength(3);expect(new Set(rings.map(r=>r.length)).size).toBe(1);
   const normals=shell.attributes.normal;for(let i=0;i<normals.count;i++)expect(new THREE.Vector3().fromBufferAttribute(normals,i).length()).toBeCloseTo(1,5);
   shell.dispose();body.dispose();outline.dispose();
  }
  expect(new Set(Object.values(SHELLS).map(s=>s.radius)).size).toBe(3);
  const counts=solved().pieces.reduce((acc,p)=>({...acc,[kindFor(p.stickers.length)]: (acc[kindFor(p.stickers.length)]||0)+1}),{} as Record<string,number>);
  expect(counts).toEqual({corner:8,edge:12,center:6});
 });
 it('mathematically joins adjacent pigmented faces with matching edge positions and normals',()=>{
  const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI/2);
  for(const part of Object.values(SHELLS))for(let i=0;i<=20;i++){
   const y=-part.half+2*part.half*i/20;
   const a=samplePatch(part.half,y,part.half,part.radius);
   const b=samplePatch(-part.half,y,part.half,part.radius);
   expect(a.position.distanceTo(b.position.applyQuaternion(q))).toBeLessThan(1e-8);
   expect(a.normal.distanceTo(b.normal.applyQuaternion(q))).toBeLessThan(1e-8);
   expect(a.normal.length()).toBeCloseTo(1,7);
  }
 });
 it('uses contrasting hues with zero-metal plastic finish profiles and migrations',()=>{
  expect(FINISH.uv.roughness).toBeLessThan(FINISH.frosted.roughness);
  expect(FINISH.uv.clearcoat).toBeGreaterThan(FINISH.frosted.clearcoat);
  expect(new Set(Object.values(PREMIUM_COLORS)).size).toBe(6);
  expect(migratePalette(LEGACY_COLORS)).toBe(undefined);expect(migratePalette(V11_COLORS)).toBe(undefined);
  expect(migratePalette({...LEGACY_COLORS,red:'#AA0000'})?.red).toBe('#AA0000');
  expect(normalizeAppearance({}).focus).toBe(false);
  expect(normalizeAppearance({highlight:false}).highlight).toBe(false);
 });
});
