import * as THREE from 'three';
/** A single continuous rounded-cube surface split into six equal face patches.
 * Unlike six inset extruded plates, neighbouring colour caps meet along a shared
 * mathematically identical edge, with identical normals on both sides. */
export type PieceKind='center'|'edge'|'corner';
export const kindFor=(stickers:number):PieceKind=>stickers===1?'center':stickers===2?'edge':'corner';
export const SHELLS:Record<PieceKind,{half:number;radius:number;bevel:number;depth:number;offset:number;body:number;bodyRadius:number}>={
 center:{half:.493,radius:.112,bevel:.040,depth:.083,offset:.370,body:.966,bodyRadius:.1097},
 edge:{half:.493,radius:.091,bevel:.034,depth:.089,offset:.370,body:.966,bodyRadius:.0892},
 corner:{half:.493,radius:.080,bevel:.030,depth:.093,offset:.370,body:.966,bodyRadius:.0784}
};
type Sample={position:THREE.Vector3;normal:THREE.Vector3};
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
/** Positive-Z face of the Minkowski sum of an inner box and a sphere.
 * x/y parameter coordinates are the unrounded cube face. */
export function samplePatch(x:number,y:number,half:number,radius:number,offset=0):Sample{
 const b=half-radius,cx=clamp(x,-b,b),cy=clamp(y,-b,b);
 const normal=new THREE.Vector3(x-cx,y-cy,radius).normalize();
 return {position:new THREE.Vector3(cx,cy,b-offset).addScaledVector(normal,radius),normal};
}
function grid(half:number,radius:number,bevelSegments=6){
 const b=half-radius,out:number[]=[];
 for(let i=0;i<=bevelSegments;i++)out.push(-half+radius*i/bevelSegments);
 out.push(-b*.5,0,b*.5);
 for(let i=0;i<=bevelSegments;i++)out.push(b+radius*i/bevelSegments);
 return out;
}
function facePatch(half:number,radius:number,offset=0):THREE.BufferGeometry{
 const xs=grid(half,radius),n=xs.length,pos:number[]=[],norm:number[]=[],uv:number[]=[],indices:number[]=[];
 for(const y of xs)for(const x of xs){const s=samplePatch(x,y,half,radius,offset);pos.push(...s.position.toArray());norm.push(...s.normal.toArray());uv.push((x+half)/(2*half),(y+half)/(2*half));}
 for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){const a=j*n+i,b=a+1,c=a+n,d=c+1;indices.push(a,b,c,b,d,c);}
 const result=new THREE.BufferGeometry();
 result.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));result.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));result.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));result.setIndex(indices);result.computeBoundingBox();result.computeBoundingSphere();return result;
}
export function createShellGeometry(kind:PieceKind){const p=SHELLS[kind];return facePatch(p.half,p.radius,p.offset);}
/** Complete inner shell built from the same sampling and normals as color patches.
 * It never pokes through a convex edge, as it is homothetically inset. */
export function createBodyGeometry(kind:PieceKind){
 const p=SHELLS[kind],half=p.body*.5,patch=facePatch(half,p.bodyRadius),pos:number[]=[],norm:number[]=[],uv:number[]=[],indices:number[]=[];
 const a=patch.attributes.position,n=patch.attributes.normal,t=patch.attributes.uv,sourceIndex=patch.index!;
 for(const direction of [new THREE.Vector3(1,0,0),new THREE.Vector3(-1,0,0),new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0),new THREE.Vector3(0,0,1),new THREE.Vector3(0,0,-1)]){
  const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),direction),base=pos.length/3;
  for(let i=0;i<a.count;i++){pos.push(...new THREE.Vector3().fromBufferAttribute(a,i).applyQuaternion(q).toArray());norm.push(...new THREE.Vector3().fromBufferAttribute(n,i).applyQuaternion(q).toArray());uv.push(t.getX(i),t.getY(i));}
  for(let i=0;i<sourceIndex.count;i++)indices.push(base+sourceIndex.getX(i));
 }
 patch.dispose();const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeBoundingBox();g.computeBoundingSphere();return g;
}
/** Consistent 32-sample perimeter for CPU rendering, from flat central face to
 * exact shared boundary. Continuous curves and normals use the same equation
 * as the GPU meshes. */
export function squareRing(half:number,segments=6):THREE.Vector2[]{
 const out:THREE.Vector2[]=[];
 for(let i=0;i<segments;i++)out.push(new THREE.Vector2(-half+2*half*i/segments,-half));
 for(let i=0;i<segments;i++)out.push(new THREE.Vector2(half,-half+2*half*i/segments));
 for(let i=0;i<segments;i++)out.push(new THREE.Vector2(half-2*half*i/segments,half));
 for(let i=0;i<segments;i++)out.push(new THREE.Vector2(-half,half-2*half*i/segments));
 return out;
}
function patchPerimeter(half:number,radius:number){const g=grid(half,radius),out:THREE.Vector2[]=[];for(const a of g.slice(0,-1))out.push(new THREE.Vector2(a,-half));for(const a of g.slice(0,-1))out.push(new THREE.Vector2(half,a));for(const a of g.slice(1).reverse())out.push(new THREE.Vector2(a,half));for(const a of g.slice(1).reverse())out.push(new THREE.Vector2(-half,a));return out;}
export function patchRings(half:number,radius:number,offset=0){
 const base=patchPerimeter(half,radius);
 return [0,.5,1].map(t=>base.map(v=>{const k=(half-radius+radius*t)/half;return samplePatch(v.x*k,v.y*k,half,radius,offset);}));
}
export function shellRings(kind:PieceKind){const p=SHELLS[kind];return patchRings(p.half,p.radius,p.offset).map(r=>r.map(s=>s.position));}
export function sampleBodyRing(kind:PieceKind){const p=SHELLS[kind];return squareRing(p.body*.5,6).map(v=>samplePatch(v.x,v.y,p.body*.5,p.bodyRadius).position);}
export function createOutlineGeometry(kind:PieceKind){
 const p=SHELLS[kind],half=p.half-p.radius-.025,pts=squareRing(half,8).map(v=>new THREE.Vector3(v.x,v.y,p.half-p.offset+.004));
 const curve=new THREE.CatmullRomCurve3(pts,true,'centripetal');return new THREE.TubeGeometry(curve,80,.008,5,true);
}
