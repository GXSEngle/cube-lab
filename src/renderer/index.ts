import * as THREE from "three";
import {createBodyGeometry,createShellGeometry,createOutlineGeometry,kindFor,patchRings,SHELLS,type PieceKind} from "./geometry";
import {FINISH,PREMIUM_COLORS,normalizeAppearance,type CubeAppearance,type Finish,type Interior} from "./appearance";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { apply, getMove, solved, type CubeState } from "../engine/index";
type Axis=0|1|2;
type Vec3=[number,number,number];
type Piece = CubeState["pieces"][number];
type Options={onMove:(move:string)=>void; onPiece?:(id:string)=>void; onError?:(message:string)=>void; onBusy?:(busy:boolean)=>void; onTurnStart?:(move:string)=>void};
type PieceMesh={group:THREE.Group; body:THREE.Mesh; stickers:THREE.Mesh[]; outlines:THREE.Mesh[]; inner:THREE.Mesh; materials:THREE.MeshPhysicalMaterial[]; piece:Piece; kind:PieceKind};
type Finger={x:number;y:number;lastX:number;lastY:number};
type Turn={axis:Axis;layer:number;vec:THREE.Vector3; pxPerRad:number; angle:number; lastTime:number; vel:number};
type Gesture={mode:"candidate"|"orbit"|"turn"|"pinch";x:number;y:number;piece?:PieceMesh;normal?:THREE.Vector3;point?:THREE.Vector3;turn?:Turn;pinchDist?:number;cx?:number;cy?:number};
const DIRS=[new THREE.Vector3(1,0,0),new THREE.Vector3(0,1,0),new THREE.Vector3(0,0,1)];
const COLORS:Record<string,string>={...PREMIUM_COLORS,U:PREMIUM_COLORS.yellow,D:PREMIUM_COLORS.white,R:PREMIUM_COLORS.red,F:PREMIUM_COLORS.green,L:PREMIUM_COLORS.orange,B:PREMIUM_COLORS.blue,y:PREMIUM_COLORS.yellow,w:PREMIUM_COLORS.white,g:PREMIUM_COLORS.green,o:PREMIUM_COLORS.orange,b:PREMIUM_COLORS.blue};
let rendererSequence=0;
const KINDS=['center','edge','corner'] as const;
const makeSet=<T>(fn:(kind:PieceKind)=>T)=>Object.fromEntries(KINDS.map(k=>[k,fn(k)])) as Record<PieceKind,T>;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const eased=(t:number)=>1-Math.pow(1-t,3);
function orientationMatrix(o:number[]){return new THREE.Matrix4().set(o[0],o[1],o[2],0,o[3],o[4],o[5],0,o[6],o[7],o[8],0,0,0,0,1);}
function defaultColor(color:string){return COLORS[color]??COLORS[color.toLowerCase()]??color;}
function dominant(v:THREE.Vector3):Axis {
 return Math.abs(v.x)>Math.abs(v.y) ? (Math.abs(v.x)>Math.abs(v.z)?0:2) : (Math.abs(v.y)>Math.abs(v.z)?1:2);
}
export function moveFromDrag(axis:Axis,layer:number,quarters:number){
 const candidates=["R","M","L","U","E","D","F","S","B"];
 for(const base of candidates) for(const suffix of ["","'","2"]){
  const move=base+suffix;
  const m=getMove(move);
  if(m.axis===axis&&m.layers.length===1&&m.layers[0]===layer&&((m.turns-quarters)%4+4)%4===0) return move;
 }
 throw new Error("No move found for drag");
}

// Pick tangent axis by screen-space derivative of an actual world-space
// slice rotation. This remains correct when the camera faces any cube side.
export function chooseDragAxis(normal:THREE.Vector3,point:THREE.Vector3,drag:THREE.Vector2,project:(p:THREE.Vector3)=>THREE.Vector2){
 const faceAxis=dominant(normal);
 let best:{axis:Axis;score:number;v:THREE.Vector2;len:number}|null=null;
 for(const a of [0,1,2] as Axis[]){
  if(a===faceAxis)continue;
  const pos2=point.clone().applyAxisAngle(DIRS[a],.035);
  const delta=project(pos2).sub(project(point));
  const len=delta.length()/.035;
  if(len<10)continue;
  const v=delta.normalize(),score=Math.abs(v.dot(drag.clone().normalize()));
  if(!best||score>best.score)best={axis:a,score,v,len};
 }
 return best;
}

export class CubeRenderer{
 readonly canvas:HTMLCanvasElement;
 readonly renderer:THREE.WebGLRenderer|null;
 readonly backend:"webgl"|"canvas2d";
 private cpuContext:CanvasRenderingContext2D|null=null;
 readonly scene=new THREE.Scene();
 readonly camera=new THREE.PerspectiveCamera(36,1,0.1,300);
 private cube=new THREE.Group();
 private turnPivot=new THREE.Group();
 private meshes=new Map<string,PieceMesh>();
 private state:CubeState=solved();
 private bodyGeometry=makeSet(createBodyGeometry);
 private faceGeometry=makeSet(createShellGeometry);
 private outlineGeometry=makeSet(createOutlineGeometry);
 private shellCrossSection=makeSet(k=>{const p=SHELLS[k];return patchRings(p.half,p.radius,p.offset)});
 private bodyCrossSection=makeSet(k=>{const p=SHELLS[k];return patchRings(p.body/2,p.bodyRadius)});
 private connectorGeometry=new THREE.SphereGeometry(.245,16,10);
 private coreGeometry=new RoundedBoxGeometry(2.46,2.46,2.46,3,.28);
 private interiorMaterial=new THREE.MeshPhysicalMaterial({color:0x25282c,roughness:.58,metalness:0,clearcoat:.07});
 private outlineMaterial=new THREE.MeshBasicMaterial({color:0x00b8cc,transparent:true,opacity:.97,depthTest:true,depthWrite:false,toneMapped:false});
 private frostTexture?:THREE.CanvasTexture;
 private core?:THREE.Mesh;
 private hemi=new THREE.HemisphereLight(0xf3f5f3,0xaab0ad,.88);
 private key=new THREE.DirectionalLight(0xfff7e9,1.65);
 private rim=new THREE.DirectionalLight(0xe2eaf4,.40);
 private fill=new THREE.DirectionalLight(0xffffff,.42);
 private finish:Finish='uv';
 private interior:Interior='black';
 private focus=false;
 private highlightEnabled=true;
 private reduced=false;
 private pulseStart=0;
 private pulseUntil=0;
 private arrow:THREE.ArrowHelper|null=null;
 private shadow?:THREE.Mesh;
 private envTarget?:THREE.WebGLRenderTarget;
 private resizeObserver?:ResizeObserver;
 private frame=0;
 private disposed=false;
 private lost=false;
 private transition=false;
 private activePivot=false;
 private transitionRevision=0;
 private pointers=new Map<number,Finger>();
 private gesture:Gesture|null=null;
 private ray=new THREE.Raycaster();
 private yaw=.64;
 private pitch=.42;
 private distance=8.45;
 private fit=1;
 private introScale=1;
 private explode=0;
 private highlight:Set<string>|null=null;
 private trackedId:string|null=null;
 private trajectory:THREE.Line|null=null;
 private targetMarker:THREE.LineSegments|null=null;
 private customColors:Record<string,string>={};
 private ghost=false;
 private style:"stickerless"|"classic"="stickerless";
 private theme:"light"|"dark"="light";
 private sensitivity=1;
 private threshold=.46;
 private gap=1;
 private dpr:number;
 constructor(private readonly container:HTMLElement,private readonly options:Options){
  this.dpr=Math.min(window.devicePixelRatio||1,1.8);
  let canvas=document.createElement("canvas"), glRenderer:THREE.WebGLRenderer|null=null;
  try {
   const context=canvas.getContext("webgl2",{antialias:true,alpha:true,powerPreference:"high-performance"});
   if(context)glRenderer=new THREE.WebGLRenderer({canvas,context,antialias:true,alpha:true,powerPreference:"high-performance"});
  } catch {/* use CPU renderer on platforms without a working GL context */}
  if(glRenderer){
   glRenderer.setPixelRatio(this.dpr);
   glRenderer.outputColorSpace=THREE.SRGBColorSpace;
   glRenderer.toneMapping=THREE.NeutralToneMapping;
   glRenderer.toneMappingExposure=.83;
   glRenderer.setClearColor(0x000000,0);
  }else{
   canvas=document.createElement("canvas");
   this.cpuContext=canvas.getContext("2d",{alpha:true});
   if(!this.cpuContext)throw new Error("This browser does not support Canvas rendering.");
  }
  this.canvas=canvas;
  this.renderer=glRenderer;
  this.backend=glRenderer?"webgl":"canvas2d";
  this.canvas.dataset.backend=this.backend;
  this.canvas.dataset.sceneId=String(++rendererSequence);
  this.canvas.className="cube-webgl";
  Object.assign(this.canvas.style,{display:"block",width:"100%",height:"100%",touchAction:"none",cursor:"grab",outline:"none"});
  this.canvas.tabIndex=0;
  this.canvas.setAttribute("aria-label","可拖动的三维魔方。拖动方块转层，拖动空白旋转视角。");
  this.container.append(this.canvas);
  this.scene.add(this.cube,this.hemi,this.key,this.rim,this.fill);
  this.key.position.set(-4,6,5);
  this.rim.position.set(6,3,-5);this.fill.position.set(1,1,7);
  this.core=new THREE.Mesh(this.coreGeometry,this.interiorMaterial);this.cube.add(this.core);
  const noise=document.createElement('canvas');noise.width=noise.height=64;
  const noiseCtx=noise.getContext('2d');if(noiseCtx){const px=noiseCtx.createImageData(64,64);let seed=17;
   for(let k=0;k<px.data.length;k+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const v=118+((seed>>>25)&15);px.data[k]=px.data[k+1]=px.data[k+2]=v;px.data[k+3]=255}
   noiseCtx.putImageData(px,0,0);this.frostTexture=new THREE.CanvasTexture(noise);this.frostTexture.wrapS=this.frostTexture.wrapT=THREE.RepeatWrapping;this.frostTexture.repeat.set(3,3);this.frostTexture.colorSpace=THREE.NoColorSpace;
  }
  try{
   if(!this.renderer)throw new Error("CPU rendering");
   const pmrem=new THREE.PMREMGenerator(this.renderer);
   // A neutral photography studio with three genuinely broad light cards.
   // No point-source mirrors or highly clipped specular streaks.
   const room=new THREE.Scene();room.background=new THREE.Color(0x72787c);
   const cards:THREE.Mesh[]=[];
   const addCard=(position:Vec3,w:number,h:number,intensity:number)=>{
    const material=new THREE.MeshBasicMaterial({color:new THREE.Color(intensity,intensity,intensity),side:THREE.DoubleSide,toneMapped:false});
    const card=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);card.position.set(...position);card.lookAt(0,0,0);cards.push(card);room.add(card);
   };
   addCard([-4,5,4],4.6,5.6,2.25);addCard([5,2,2],3.4,5.3,1.12);addCard([0,6,-2],5.5,2.5,1.62);
   const target=pmrem.fromScene(room,.12);
   this.envTarget=target;
   this.scene.environment=target.texture;
   cards.forEach(x=>{x.geometry.dispose();(x.material as THREE.Material).dispose()});
   pmrem.dispose();
  }catch{/* environmental reflection remains optional */}
  if(this.renderer)this.createShadow();
  this.createPieces(this.state);
  this.updateCamera();
  this.onResize();
  if(typeof ResizeObserver!=="undefined"){
   this.resizeObserver=new ResizeObserver(this.onResize);
   this.resizeObserver.observe(this.container);
  }else window.addEventListener("resize",this.onResize);
  this.canvas.addEventListener("pointerdown",this.pointerDown);
  this.canvas.addEventListener("pointermove",this.pointerMove);
  this.canvas.addEventListener("pointerup",this.pointerUp);
  this.canvas.addEventListener("pointercancel",this.pointerCancel);
  this.canvas.addEventListener("lostpointercapture",this.pointerCancel);
  this.canvas.addEventListener("wheel",this.wheel,{passive:false});
  this.canvas.addEventListener("contextmenu",this.contextMenu);
  this.canvas.addEventListener("dblclick",this.doubleClick);
  this.canvas.addEventListener("webglcontextlost",this.contextLost);
  this.canvas.addEventListener("webglcontextrestored",this.contextRestored);
  this.renderer?.compile(this.scene,this.camera);
  this.invalidate();
 }
 get busy(){return this.transition||this.gesture?.mode==="turn";}
 private createShadow(){
  const c=document.createElement("canvas");c.width=c.height=128;
  const ctx=c.getContext("2d");if(!ctx)return;
  const g=ctx.createRadialGradient(64,64,8,64,64,64);
  g.addColorStop(0,"rgba(0,0,0,.46)");g.addColorStop(.4,"rgba(0,0,0,.20)");g.addColorStop(1,"rgba(0,0,0,0)");
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  const texture=new THREE.CanvasTexture(c);
  const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,opacity:.8,side:THREE.FrontSide});
  this.shadow=new THREE.Mesh(new THREE.PlaneGeometry(5,5),material);
  this.shadow.rotation.x=-Math.PI/2;this.shadow.position.y=-1.62;
  this.scene.add(this.shadow);
 }

 private createPieces(state:CubeState){
  for(const piece of state.pieces){
   const kind=kindFor(piece.stickers.length),profile=SHELLS[kind];
   const group=new THREE.Group();
   const bodyMat=new THREE.MeshPhysicalMaterial({color:0x24272a,roughness:.57,metalness:0,clearcoat:.06,envMapIntensity:.4});
   const body=new THREE.Mesh(this.bodyGeometry[kind],bodyMat);
   group.add(body);
   const inner=new THREE.Mesh(this.connectorGeometry,this.interiorMaterial);
   // A rounded end-foot extends towards the core. It is purely visual and excluded from picking.
   const outward=piece.stickers.reduce((v,s)=>v.add(new THREE.Vector3(...s.normal)),new THREE.Vector3()).normalize();
   inner.position.copy(outward.clone().multiplyScalar(-.47));inner.scale.set(.95,.95,.95);group.add(inner);
   const stickers:THREE.Mesh[]=[];const outlines:THREE.Mesh[]=[];
   const materials:THREE.MeshPhysicalMaterial[]=[bodyMat];
   for(const sticker of piece.stickers){
    const n=new THREE.Vector3(...sticker.normal);
    const color=this.customColors[sticker.color]??defaultColor(sticker.color);
    const mat=new THREE.MeshPhysicalMaterial({color,metalness:0,...FINISH[this.finish]});
    mat.userData.original=color;
    const mesh=new THREE.Mesh(this.faceGeometry[kind],mat);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),n);
    mesh.position.copy(n).multiplyScalar(profile.offset);
    mesh.userData.isSticker=true;group.add(mesh);stickers.push(mesh);materials.push(mat);
    const outline=new THREE.Mesh(this.outlineGeometry[kind],this.outlineMaterial);
    outline.quaternion.copy(mesh.quaternion);outline.position.copy(mesh.position);outline.visible=false;
    outline.renderOrder=2;group.add(outline);outlines.push(outline);
   }
   const entry:PieceMesh={group,body,stickers,outlines,inner,materials,piece,kind};
   this.meshes.set(piece.id,entry);
   for(const obj of [body,...stickers])obj.userData.pieceId=piece.id;
   this.cube.add(group);
  }
  this.syncPositions();this.refreshMaterials();
 }
 private syncPositions(){
  for(const p of this.state.pieces){
   const item=this.meshes.get(p.id);if(!item)continue;
   item.piece=p;
   if(item.group.parent!==this.cube)this.cube.add(item.group);
   item.group.position.set(...p.pos).multiplyScalar(this.gap*(1+this.explode*.58));
   item.group.quaternion.setFromRotationMatrix(orientationMatrix(p.orientation));
   item.group.updateMatrix();
  }
 }
 setState(state:CubeState){
  this.cancelGesture();
  if(this.transition){this.transitionRevision++;this.transition=false;this.options.onBusy?.(false);}
  this.endPivot();
  if(state.pieces.some(p=>!this.meshes.has(p.id))||state.pieces.length!==this.meshes.size){
   this.clearPieces();this.state=state;this.createPieces(state);
  }else{this.state=state;this.syncPositions();}
  this.refreshMaterials();
  this.invalidate();
 }
 private clearPieces(){
  for(const item of this.meshes.values()){item.group.removeFromParent();item.materials.forEach(m=>m.dispose());}
  this.meshes.clear();
 }
 private onResize=()=>{
  if(this.disposed)return;
  const w=Math.max(1,this.container.clientWidth),h=Math.max(1,this.container.clientHeight);
  this.camera.aspect=w/h;this.fit=Math.max(1,.9/this.camera.aspect);
  this.camera.updateProjectionMatrix();
  if(this.renderer)this.renderer.setSize(w,h,false);
  else {this.canvas.width=Math.max(1,Math.round(w*this.dpr));this.canvas.height=Math.max(1,Math.round(h*this.dpr));}
  this.updateCamera();
 };
 private updateCamera(){
  const d=this.distance*this.fit/Math.max(.15,this.introScale);
  this.camera.position.set(d*Math.cos(this.pitch)*Math.sin(this.yaw),d*Math.sin(this.pitch),d*Math.cos(this.pitch)*Math.cos(this.yaw));
  this.camera.lookAt(0,0,0);
  this.camera.updateMatrixWorld();
  this.invalidate();
 }
 getProjectionMetrics(){
  this.scene.updateMatrixWorld(true);this.camera.updateMatrixWorld(true);
  const w=this.canvas.clientWidth||this.container.clientWidth||1,h=this.canvas.clientHeight||this.container.clientHeight||1;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  const add=(p:THREE.Vector3)=>{p.project(this.camera);const x=(p.x+1)*w*.5,y=(1-p.y)*h*.5;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);};
  for(const item of this.meshes.values()){
   for(const sticker of item.stickers)for(const s of this.shellCrossSection[item.kind][2])add(s.position.clone().applyMatrix4(sticker.matrixWorld));
  }
  if(!Number.isFinite(minX))minX=minY=maxX=maxY=0;
  return {width:maxX-minX,height:maxY-minY,centerX:(minX+maxX)*.5,centerY:(minY+maxY)*.5,minX,minY,maxX,maxY,viewportWidth:w,viewportHeight:h,backend:this.backend};
 }
 setIntroScale(value:number){this.introScale=clamp(value,.15,2.1);this.updateCamera();}
 setPose(yaw:number,pitch:number,distance=this.distance){this.yaw=yaw;this.pitch=clamp(pitch,-Math.PI/2+.009,Math.PI/2-.009);this.distance=clamp(distance,4.65,16);this.updateCamera();}
 resetCamera(){this.setPose(.64,.42,8.45);}
 setTheme(theme:"light"|"dark"){
  this.theme=theme;this.hemi.intensity=theme==="light"?.88:.82;this.key.intensity=theme==="light"?1.65:1.76;
  if(this.shadow)(this.shadow.material as THREE.MeshBasicMaterial).opacity=theme==="dark"?.42:.8;
  this.invalidate();
 }
 setStyle(style:"stickerless"|"classic"){
  this.style=style;this.refreshMaterials();
 }
 setStickerStyle(style:"stickerless"|"classic"){this.setStyle(style);}
 setGap(gap:number){this.gap=clamp(gap,.975,1.13);if(!this.activePivot)this.syncPositions();this.invalidate();}
 setSensitivity(sensitivity:number,threshold=this.threshold){this.sensitivity=clamp(sensitivity,.4,2.5);this.threshold=clamp(threshold,.2,.75);}
 setExplode(amount:number){this.explode=clamp(amount,0,1);this.updateCoreSize();if(!this.activePivot)this.syncPositions();this.invalidate();}
 private updateCoreSize(){this.core?.scale.setScalar(this.ghost?.28:1-this.explode*.69);}
 setAppearance(value:Partial<CubeAppearance>){
  const a=normalizeAppearance(value);
  this.finish=a.finish;this.interior=a.interior;this.highlightEnabled=a.highlight;this.focus=a.focus;this.reduced=a.reduced===true;if(!a.highlight){this.pulseUntil=0;this.clearTrajectory();}
  if(a.style)this.style=a.style;
  this.interiorMaterial.color.set(this.interior==='white'?0xe5e5e0:0x22252a);
  this.canvas.dataset.finish=this.finish;this.canvas.dataset.interior=this.interior;this.canvas.dataset.highlight=String(this.highlightEnabled);this.canvas.dataset.focus=String(this.focus);
  this.setGap(a.gap??1);this.setColors(a.palette??PREMIUM_COLORS);
 }
 setMaterial(finish:Finish){this.finish=finish;this.canvas.dataset.finish=finish;this.refreshMaterials();}
 setHighlight(ids:string[]|null){const next=ids?new Set(ids):null;const changed=(!next!==!this.highlight)||!!(next&&this.highlight&&(next.size!==this.highlight.size||[...next].some(x=>!this.highlight!.has(x))));this.highlight=next;if(changed)this.clearTrajectory();if(changed&&next?.size&&this.highlightEnabled&&!this.reduced&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){this.pulseStart=performance.now();this.pulseUntil=this.pulseStart+820;}this.refreshMaterials();}
 setTransparent(value:boolean){this.ghost=value;this.updateCoreSize();this.refreshMaterials();}
 setTrack(id:string|null){this.trackedId=id;this.clearTrajectory();this.setHighlight(id?[id]:null);}
 setLayerHighlight(move:string|null){const d=move?getMove(move):null;this.setHighlight(d?this.state.pieces.filter(p=>d.layers.includes(p.pos[d.axis])).map(p=>p.id):null);}
 setView(face:"front"|"back"|"left"|"right"|"top"|"bottom"|"default"){if(face==="default"){this.resetCamera();return;}const pose:Record<typeof face,[number,number]>={front:[0,0],back:[Math.PI,0],left:[-Math.PI/2,0],right:[Math.PI/2,0],top:[0,Math.PI/2-.009],bottom:[0,-Math.PI/2+.009]};this.setPose(...pose[face]);}
 setTargetSlot(pos:Vec3|null){
  if(this.targetMarker){this.targetMarker.removeFromParent();this.targetMarker.geometry.dispose();(this.targetMarker.material as THREE.Material).dispose();this.targetMarker=null;}
  if(pos){
   const box=new THREE.BoxGeometry(1.035,1.035,1.035);
   const edge=new THREE.EdgesGeometry(box);box.dispose();
   const mat=new THREE.LineDashedMaterial({color:0x6f9ea9,dashSize:.10,gapSize:.07,transparent:true,opacity:.86,depthTest:false});
   this.targetMarker=new THREE.LineSegments(edge,mat);this.targetMarker.computeLineDistances();this.targetMarker.position.set(...pos).multiplyScalar(this.gap*(1+this.explode*.58));this.targetMarker.renderOrder=3;this.cube.add(this.targetMarker);
  }
  this.invalidate();
 }
 private clearTrajectory(){if(this.trajectory){this.trajectory.removeFromParent();this.trajectory.geometry.dispose();(this.trajectory.material as THREE.Material).dispose();this.trajectory=null;}if(this.arrow){this.arrow.removeFromParent();this.arrow.dispose();this.arrow=null;}}
 private showTrajectory(axis:Axis,layers:number[],turns:number){
  this.clearTrajectory();
  if(!this.highlightEnabled)return;
  const moving=(x:Piece)=>layers.includes(x.pos[axis])&&x.pos.some((v,i)=>i!==axis&&v!==0);const p=this.state.pieces.find(x=>x.id===this.trackedId&&moving(x))??this.state.pieces.find(x=>this.highlightEnabled&&this.highlight?.has(x.id)&&moving(x));
  if(!p)return;
  const start=new THREE.Vector3(...p.pos).multiplyScalar(this.gap*(1+this.explode*.58)+.17);
  const curve=Array.from({length:33},(_,i)=>start.clone().applyAxisAngle(DIRS[axis],turns*Math.PI/2*i/32));
  const geom=new THREE.BufferGeometry().setFromPoints(curve);
  const mat=new THREE.LineDashedMaterial({color:0x71b7c3,transparent:true,opacity:.95,dashSize:.10,gapSize:.05,depthTest:false});
  this.trajectory=new THREE.Line(geom,mat);this.trajectory.computeLineDistances();this.trajectory.renderOrder=4;this.cube.add(this.trajectory);
  const tail=curve[curve.length-3],tip=curve[curve.length-1],dir=tip.clone().sub(tail).normalize();
  this.arrow=new THREE.ArrowHelper(dir,tip.clone().addScaledVector(dir,-.19),.21,0x18c8d6,.14,.10);
  (this.arrow.line.material as THREE.Material).depthTest=false;(this.arrow.cone.material as THREE.Material).depthTest=false;this.arrow.renderOrder=5;this.cube.add(this.arrow);
  this.invalidate();
 }
 setColors(colors:Record<string,string>){
  this.customColors={...PREMIUM_COLORS,...colors};
  for(const item of this.meshes.values())item.piece.stickers.forEach((s,i)=>{
   const mat=item.materials[i+1];const c=this.customColors[s.color]??defaultColor(s.color);mat.userData.original=c;
  });
  this.refreshMaterials();
 }

 private refreshMaterials(){
  const palette=FINISH[this.finish];
  for(const item of this.meshes.values()){
   const selected=this.highlightEnabled&&!!this.highlight?.has(item.piece.id),unfocused=this.highlightEnabled&&this.focus&&!!this.highlight?.size&&!selected;
   const body=item.materials[0];body.color.set(this.style==="classic"?0x101216:(this.interior==='white'?0xe9e9e4:0x24272b));
   // Focus never removes color, never makes pieces transparent, and is opt-in.
   // Explicit ghost mode remains separate for the original experimental view.
   body.transparent=this.ghost;body.opacity=this.ghost?.18:1;body.depthWrite=body.opacity===1;
   for(let i=0;i<item.stickers.length;i++){
    const obj=item.stickers[i],mat=item.materials[i+1],outline=item.outlines[i];
    const scale=this.style==='classic'?.89:1;obj.scale.set(scale,scale,this.style==='classic'?.28:1);
    obj.position.copy(new THREE.Vector3(...item.piece.stickers[i].normal)).multiplyScalar(this.style==='classic'?(.496-(SHELLS[item.kind].depth+SHELLS[item.kind].bevel)*.28):SHELLS[item.kind].offset);
    outline.position.copy(obj.position);outline.scale.copy(obj.scale);outline.visible=selected;
    mat.color.set(mat.userData.original as string);if(unfocused)mat.color.multiplyScalar(.83);
    mat.roughness=palette.roughness;mat.metalness=0;mat.clearcoat=palette.clearcoat;mat.clearcoatRoughness=palette.clearcoatRoughness;mat.specularIntensity=palette.specularIntensity;mat.envMapIntensity=palette.envMapIntensity;
    const bump=this.finish==='frosted'?this.frostTexture??null:null;if(mat.bumpMap!==bump){mat.bumpMap=bump;mat.needsUpdate=true;}mat.bumpScale=palette.bumpScale;
    mat.transparent=this.ghost;mat.opacity=this.ghost?.72:1;mat.depthWrite=mat.opacity===1;
   }
  }
  this.invalidate();
 }
 private invalidate(){
  if(this.disposed||this.lost||this.frame)return;
  this.frame=requestAnimationFrame((now)=>{this.frame=0;if(!this.disposed&&!this.lost){
   const pulsing=now<this.pulseUntil&&this.highlightEnabled&&!!this.highlight?.size;
   this.outlineMaterial.opacity=pulsing?.69+.28*Math.sin(Math.PI*(now-this.pulseStart)/820):.96;
   if(this.renderer)this.renderer.render(this.scene,this.camera);else this.renderCPU();
   if(import.meta.env.DEV)this.canvas.dataset.projection=JSON.stringify(this.getProjectionMetrics());
   if(pulsing)this.invalidate();
  }});
 }
 // CPU fallback shares every Three.js transform, orbit, raycast, and layer
 // animation with WebGL. Only the final projection/rasterizer differs.
 private renderCPU(){
  const ctx=this.cpuContext;if(!ctx)return;
  const w=this.canvas.width/this.dpr,h=this.canvas.height/this.dpr;
  ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
  ctx.clearRect(0,0,w,h);
  this.scene.updateMatrixWorld(true);this.camera.updateMatrixWorld(true);
  const screen=(p:THREE.Vector3)=>{const q=p.clone().project(this.camera);return new THREE.Vector2((q.x+1)*w/2,(1-q.y)*h/2);};
  if(this.pitch>-.12){
   const ground=new THREE.Vector3(0,-1.64,0),center=screen(ground);
   const edge=screen(ground.clone().add(new THREE.Vector3(2.4*Math.cos(this.yaw),0,-2.4*Math.sin(this.yaw))));
   const rx=Math.max(2,center.distanceTo(edge)),ry=Math.max(3,rx*.29*Math.max(.25,Math.sin(this.pitch)+.24));
   ctx.save();ctx.translate(center.x,center.y);ctx.scale(rx,ry);
   const g=ctx.createRadialGradient(0,0,0,0,0,1);
   g.addColorStop(0,this.theme==="dark"?"rgba(0,0,0,.26)":"rgba(17,26,34,.21)");
   g.addColorStop(.52,"rgba(18,26,34,.10)");g.addColorStop(1,"rgba(18,26,34,0)");
   ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  // Rasterize complete colour cap patches, grouped by their rigid cubie.
  // An opaque silhouette backs each cubie, so edge antialiasing cannot open
  // background triangles between colour surfaces.
  type Sample={position:THREE.Vector3;normal:THREE.Vector3};
  type Surface={rings:THREE.Vector2[][];worldRings:Sample[][];depth:number;mat:THREE.MeshPhysicalMaterial;center:THREE.Vector3;normal:THREE.Vector3;highlight:boolean;cap:boolean};
  const z=new THREE.Vector3(0,0,1),keyDir=new THREE.Vector3(-.47,.73,.49).normalize(),fillDir=new THREE.Vector3(.48,.31,.79).normalize(),rimDir=new THREE.Vector3(.73,.40,-.42).normalize();
  const hex=(c:THREE.Color)=>'#'+c.getHexString();
  const white=new THREE.Color(0xf9faf8);
  function hull(points:THREE.Vector2[]){
   const p=points.slice().sort((a,b)=>a.x-b.x||a.y-b.y);
   if(p.length<3)return p;
   const cross=(a:THREE.Vector2,b:THREE.Vector2,c:THREE.Vector2)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
   const low:THREE.Vector2[]=[],up:THREE.Vector2[]=[];
   for(const a of p){while(low.length>=2&&cross(low[low.length-2],low[low.length-1],a)<=0)low.pop();low.push(a);}
   for(const a of p.slice().reverse()){while(up.length>=2&&cross(up[up.length-2],up[up.length-1],a)<=0)up.pop();up.push(a);}
   low.pop();up.pop();return low.concat(up);
  }
  const path=(pts:THREE.Vector2[])=>{ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();};
  const remap=(samples:Sample[][],matrix:THREE.Matrix4)=>samples.map(r=>r.map(s=>({position:s.position.clone().applyMatrix4(matrix),normal:s.normal.clone().transformDirection(matrix)})));
  const centerFor=(r:Sample[])=>r.reduce((v,p)=>v.add(p.position),new THREE.Vector3()).multiplyScalar(1/r.length);
  const depthOf=(p:THREE.Vector3)=>p.clone().applyMatrix4(this.camera.matrixWorldInverse).z;
  const illuminate=(mat:THREE.MeshPhysicalMaterial,n:THREE.Vector3,p:THREE.Vector3,cap:boolean)=>{
   const view=this.camera.position.clone().sub(p).normalize(),rough=this.finish==='uv'?5:2.5;
   // Deep, paint-like diffuse tone; broad view-dependent specular response.
   // No high-energy white outline. The neutral reflection is subordinate to hue.
   const diffuse=.51+.34*Math.max(0,n.dot(keyDir))+.18*Math.max(0,n.dot(fillDir))+.09*Math.max(0,n.dot(rimDir));
   const spec=Math.pow(Math.max(0,n.dot(keyDir.clone().add(view).normalize())),rough);
   const fill=Math.pow(Math.max(0,n.dot(fillDir.clone().add(view).normalize())),3);
   const edge=Math.pow(1-Math.max(0,n.dot(view)),2);
   const amount=cap?(this.finish==='uv'?.0016+.006*spec+.0017*fill+.002*edge:.001+.002*spec):.003+.01*spec;
   const reflected=cap?(this.finish==='uv'?1+.19*spec+.08*fill:1+.065*spec):1;
   return mat.color.clone().multiplyScalar(diffuse*reflected).lerp(white,amount);
  };
  const surface=(samples:Sample[][],matrix:THREE.Matrix4,mat:THREE.MeshPhysicalMaterial,cap:boolean,highlight=false):Surface|null=>{
   const worldRings=remap(samples,matrix),center=centerFor(worldRings[0]),normal=z.clone().transformDirection(matrix),view=this.camera.position.clone().sub(center).normalize();
   // Include grazing visible rounded shoulders even if the face itself is edge-on.
   if(normal.dot(view)<-.15)return null;
   const rings=worldRings.map(r=>r.map(x=>screen(x.position)));
   if(rings[2].some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return null;
   return {rings,worldRings,center,normal,depth:depthOf(center),mat,cap,highlight};
  };
  // Rounded inner chassis lies well behind the user-facing panels. It blocks
  // daylight through the lattice, without protruding between turning pieces.
  const corePos=this.coreGeometry.attributes.position,corePoints:THREE.Vector2[]=[];
  for(let i=0;i<corePos.count;i+=7)corePoints.push(screen(new THREE.Vector3().fromBufferAttribute(corePos,i).applyMatrix4(this.core!.matrixWorld)));
  const coreHull=hull(corePoints);if(coreHull.length>2){path(coreHull);ctx.fillStyle=this.interior==='white'?'#a7aba6':'#202527';ctx.fill();}
  const faces=[...DIRS,...DIRS.map(n=>n.clone().negate())];
  const items=[...this.meshes.values()].map(item=>({item,depth:depthOf(item.group.getWorldPosition(new THREE.Vector3()))})).sort((a,b)=>a.depth-b.depth);
  for(const {item} of items){
   const surfaces:Surface[]=[],silhouette:THREE.Vector2[]=[];
   // Backing faces are actual rounded box faces. Omit the body faces covered by
   // colour panels in stickerless mode to prevent painter-depth conflicts.
   for(const direction of faces){
    const q=new THREE.Quaternion().setFromUnitVectors(z,direction);
    const bodyMatrix=item.body.matrixWorld.clone().multiply(new THREE.Matrix4().makeRotationFromQuaternion(q));
    const isCovered=this.style==='stickerless'&&item.piece.stickers.some(s=>direction.dot(new THREE.Vector3(...s.normal))>.99);
    const a=surface(this.bodyCrossSection[item.kind],bodyMatrix,item.materials[0],false);
    if(a){silhouette.push(...a.rings[2]);if(!isCovered)surfaces.push(a);}
   }
   for(let i=0;i<item.stickers.length;i++){
    const a=surface(this.shellCrossSection[item.kind],item.stickers[i].matrixWorld,item.materials[i+1],true,item.outlines[i].visible);
    if(a){surfaces.push(a);silhouette.push(...a.rings[2]);}
   }
   const silhouetteHull=hull(silhouette);
   if(silhouetteHull.length>2&&!this.ghost){path(silhouetteHull);ctx.fillStyle=this.interior==='white'&&this.style!=='classic'?'#aeb2ad':'#22282a';ctx.fill();}
   // Opaque cap patches and chassis faces touch mathematically. Sort within
   // their individual rigid bodies; neighboring pieces are separately sorted.
   surfaces.sort((a,b)=>a.depth-b.depth);
   for(const face of surfaces){
    const outer=face.rings[2],inner=face.rings[0],worldInner=face.worldRings[0],worldOuter=face.worldRings[2];
    const minX=Math.min(...outer.map(p=>p.x)),maxX=Math.max(...outer.map(p=>p.x)),minY=Math.min(...outer.map(p=>p.y)),maxY=Math.max(...outer.map(p=>p.y));
    const base=illuminate(face.mat,face.normal,face.center,face.cap);
    path(outer);ctx.globalAlpha=face.mat.opacity;
    // The softbox band is broad enough to read as coated material, not a thin
    // white border. Its placement varies continuously with world position.
    const grad=ctx.createLinearGradient(minX,maxY,maxX,minY),phase=.49+Math.sin(face.center.x*.7+face.center.y*.55+face.center.z*.4)*.07;
    const view=this.camera.position.clone().sub(face.center).normalize();
    const reflection=Math.pow(Math.max(0,face.normal.dot(keyDir.clone().add(view).normalize())),4);
    grad.addColorStop(0,hex(base.clone().multiplyScalar(.78)));
    grad.addColorStop(.26,hex(base.clone().multiplyScalar(.93)));
    grad.addColorStop(phase,hex(base.clone().multiplyScalar(face.cap?(this.finish==='uv'?1.10+.13*reflection:1.04):1.04).lerp(white,.003)));
    grad.addColorStop(.79,hex(base.clone().multiplyScalar(face.cap?(this.finish==='uv'?1.15+.10*reflection:1.045):1.035).lerp(white,.004)));
    grad.addColorStop(1,hex(base.clone().multiplyScalar(.99)));
    ctx.fillStyle=grad;ctx.fill();
    // Bevel illumination from continuous sampled geometric normals. Each side
    // receives a feathered gradient, growing into its actual curved boundary.
    // The perfectly matched base path stays underneath every strip.
    const count=outer.length/4;
    for(let side=0;side<4;side++){
     const from=side*count,mid=from+Math.floor(count/2);
     const n=worldOuter[mid].normal,p=worldOuter[mid].position;
     if(n.dot(this.camera.position.clone().sub(p).normalize())<-.04)continue;
     const edgeColor=illuminate(face.mat,n,p,face.cap),innerColor=illuminate(face.mat,worldInner[mid].normal,worldInner[mid].position,face.cap);
     const d=edgeColor.clone().sub(innerColor);
     const strength=clamp(Math.abs(d.r+d.g+d.b)*1.12+.15,.15,face.cap?.72:.48);
     const a=inner[mid],b=outer[mid];if(a.distanceTo(b)<.5)continue;
     const bevel=ctx.createLinearGradient(a.x,a.y,b.x,b.y);
     const ehex=edgeColor.getHexString();const rgba=(a:number)=>'rgba('+parseInt(ehex.slice(0,2),16)+','+parseInt(ehex.slice(2,4),16)+','+parseInt(ehex.slice(4,6),16)+','+a+')';
     bevel.addColorStop(0,rgba(0));
     bevel.addColorStop(.52,rgba(strength*.34));
     bevel.addColorStop(1,rgba(strength));
     const indices=Array.from({length:count+1},(_,i)=>(from+i)%outer.length);
     path([...indices.map(i=>outer[i]),...indices.slice().reverse().map(i=>inner[i])]);ctx.fillStyle=bevel;ctx.fill();
    }
    if(face.highlight){
     const mid=inner.reduce((v,p)=>v.add(p),new THREE.Vector2()).multiplyScalar(1/inner.length);
     path(inner.map(p=>p.clone().lerp(mid,.06)));ctx.save();ctx.globalAlpha=this.outlineMaterial.opacity;ctx.lineJoin='round';ctx.lineWidth=3.0;ctx.strokeStyle='rgba(12,27,32,.65)';ctx.stroke();ctx.lineWidth=1.9;ctx.strokeStyle='#13bfd1';ctx.stroke();ctx.restore();
    }
   }
  }
  ctx.globalAlpha=1;
  // Teaching geometry (tracked piece paths and dashed target slot) is also
  // projected from the same world coordinates; it never substitutes for state.
  const drawSegments=(line:THREE.Line|THREE.LineSegments,segments:boolean)=>{
   const pos=line.geometry.getAttribute("position");
   if(!pos)return;
   ctx.save();ctx.strokeStyle="#72b9c7";ctx.lineWidth=1.6;ctx.setLineDash([5,4]);ctx.beginPath();
   for(let i=0;i<pos.count;i++){
    const p=screen(new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(line.matrixWorld));
    if(i===0||(segments&&i%2===0))ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
   }ctx.stroke();ctx.restore();
  };
  if(this.targetMarker)drawSegments(this.targetMarker,true);
  if(this.trajectory){drawSegments(this.trajectory,false);const pos=this.trajectory.geometry.getAttribute('position');if(pos.count>2){const tip=screen(new THREE.Vector3().fromBufferAttribute(pos,pos.count-1).applyMatrix4(this.trajectory.matrixWorld)),prev=screen(new THREE.Vector3().fromBufferAttribute(pos,pos.count-3).applyMatrix4(this.trajectory.matrixWorld));const angle=Math.atan2(tip.y-prev.y,tip.x-prev.x);ctx.save();ctx.fillStyle='#18c8d6';ctx.beginPath();ctx.moveTo(tip.x,tip.y);ctx.lineTo(tip.x-10*Math.cos(angle-.44),tip.y-10*Math.sin(angle-.44));ctx.lineTo(tip.x-10*Math.cos(angle+.44),tip.y-10*Math.sin(angle+.44));ctx.closePath();ctx.fill();ctx.restore();}}
 }
 private beginPivot(axis:Axis,layers:number[]){
  this.endPivot();
  this.turnPivot.position.set(0,0,0);this.turnPivot.quaternion.identity();this.cube.add(this.turnPivot);
  this.cube.updateMatrixWorld(true);
  for(const item of this.meshes.values())if(layers.includes(item.piece.pos[axis]))this.turnPivot.attach(item.group);
  this.activePivot=true;
 }
 private turnAngle(axis:Axis,angle:number){this.turnPivot.quaternion.setFromAxisAngle(DIRS[axis],angle);this.invalidate();}
 private endPivot(){
  if(!this.activePivot)return;
  this.turnPivot.quaternion.identity();
  for(const child of [...this.turnPivot.children])this.cube.add(child);
  this.turnPivot.removeFromParent();this.activePivot=false;this.syncPositions();
 }
 private animateAngle(axis:Axis,from:number,to:number,duration:number):Promise<boolean>{
  const revision=++this.transitionRevision;
  this.transition=true;this.options.onBusy?.(true);
  return new Promise(resolve=>{
   const start=performance.now();
   const tick=(now:number)=>{
    if(this.disposed||revision!==this.transitionRevision||this.lost){if(revision===this.transitionRevision){this.transition=false;this.options.onBusy?.(false);}resolve(false);return;}
    const t=duration<=0?1:Math.min(1,(now-start)/duration);
    this.turnAngle(axis,from+(to-from)*eased(t));
    if(t<1)requestAnimationFrame(tick);else{this.transition=false;this.options.onBusy?.(false);resolve(true);}
   };
   requestAnimationFrame(tick);
  });
 }
 async animate(move:string,duration=260):Promise<void>{
  if(this.disposed||this.lost)return;
  if(this.transition)throw new Error("CubeRenderer is busy; serialize moves.");
  this.cancelGesture();
  const m=getMove(move);
  this.showTrajectory(m.axis,m.layers,m.turns);
  this.beginPivot(m.axis,m.layers);
  const completed=await this.animateAngle(m.axis,0,m.turns*Math.PI/2,duration);
  if(completed){this.state=apply(this.state,move);this.endPivot();this.invalidate();}
 }
 private projected(point:THREE.Vector3){
  const rect=this.canvas.getBoundingClientRect(),v=point.clone().project(this.camera);
  return new THREE.Vector2((v.x+1)*rect.width/2,(1-v.y)*rect.height/2);
 }
 private hit(x:number,y:number){
  const r=this.canvas.getBoundingClientRect();if(!r.width||!r.height)return null;
  this.ray.setFromCamera(new THREE.Vector2((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2),this.camera);
  this.scene.updateMatrixWorld(true);
  const hit=this.ray.intersectObjects([...this.meshes.values()].flatMap(i=>[i.body,...i.stickers]),false)[0];
  if(!hit||!hit.face)return null;
  const item=this.meshes.get(hit.object.userData.pieceId as string);if(!item)return null;
  const normal=hit.object.userData.isSticker?new THREE.Vector3(0,0,1):hit.face.normal.clone();
  const n=normal.applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();
  return {item,point:hit.point.clone(),normal:n};
 }
 private pointerDown=(e:PointerEvent)=>{
  if(this.disposed||this.lost||this.transition||e.button>2)return;
  this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY});
  this.canvas.setPointerCapture(e.pointerId);
  this.canvas.style.cursor="grabbing";
  if(this.pointers.size>1){
   this.cancelTurn();
   const [a,b]=[...this.pointers.values()];
   this.gesture={mode:"pinch",x:e.clientX,y:e.clientY,pinchDist:Math.hypot(a.x-b.x,a.y-b.y),cx:(a.x+b.x)/2,cy:(a.y+b.y)/2};
   return;
  }
  const hit=e.button===0&&!e.shiftKey?this.hit(e.clientX,e.clientY):null;
  this.gesture=hit?{mode:"candidate",x:e.clientX,y:e.clientY,piece:hit.item,normal:hit.normal,point:hit.point}:{mode:"orbit",x:e.clientX,y:e.clientY};
 };
 private pointerMove=(e:PointerEvent)=>{
  const f=this.pointers.get(e.pointerId),g=this.gesture;if(!f||!g||this.transition)return;
  f.lastX=f.x;f.lastY=f.y;f.x=e.clientX;f.y=e.clientY;
  if(g.mode==="pinch"){
   if(this.pointers.size<2)return;
   const [a,b]=[...this.pointers.values()],dist=Math.hypot(a.x-b.x,a.y-b.y),cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
   if(g.pinchDist&&dist>0)this.distance=clamp(this.distance*g.pinchDist/dist,4.65,16);
   this.yaw-=(cx-(g.cx??cx))*.006;this.pitch=clamp(this.pitch+(cy-(g.cy??cy))*.006,-1.56,1.56);
   g.pinchDist=dist;g.cx=cx;g.cy=cy;this.updateCamera();return;
  }
  const dx=e.clientX-g.x,dy=e.clientY-g.y;
  if(g.mode==="orbit"){
   this.yaw-=(e.clientX-f.lastX)*.006*this.sensitivity;
   this.pitch=clamp(this.pitch+(e.clientY-f.lastY)*.006*this.sensitivity,-1.56,1.56);
   this.updateCamera();return;
  }
  if(g.mode==="candidate"&&Math.hypot(dx,dy)>=6&&g.piece&&g.normal&&g.point){
   const best=chooseDragAxis(g.normal,g.point,new THREE.Vector2(dx,dy),p=>this.projected(p));
   if(!best)return;
   const layer=g.piece.piece.pos[best.axis];
   g.turn={axis:best.axis,layer,vec:new THREE.Vector3(best.v.x,best.v.y,0),pxPerRad:best.len,angle:0,lastTime:e.timeStamp,vel:0};
   g.mode="turn";this.beginPivot(best.axis,[layer]);
  }
  if(g.mode==="turn"&&g.turn){
   const t=g.turn;
   const angle=clamp((dx*t.vec.x+dy*t.vec.y)/t.pxPerRad*this.sensitivity,-Math.PI,Math.PI);
   const elapsed=Math.max(1,e.timeStamp-t.lastTime);t.vel=.4*t.vel+.6*(angle-t.angle)/elapsed;t.lastTime=e.timeStamp;t.angle=angle;
   this.turnAngle(t.axis,t.angle);
  }
 };
 private pointerUp=(e:PointerEvent)=>{
  if(!this.pointers.has(e.pointerId))return;
  const g=this.gesture;this.pointers.delete(e.pointerId);
  if(this.canvas.hasPointerCapture(e.pointerId))this.canvas.releasePointerCapture(e.pointerId);
  if(g?.mode==="pinch"&&this.pointers.size){const [f]=this.pointers.values();this.gesture={mode:"orbit",x:f.x,y:f.y};return;}
  this.gesture=null;this.canvas.style.cursor="grab";
  if(g?.mode==="candidate"&&g.piece)this.options.onPiece?.(g.piece.piece.id);
  if(g?.mode==="turn"&&g.turn){
   const t=g.turn;let quarter=Math.round(t.angle/(Math.PI/2));
   if(!quarter&&Math.abs(t.angle)>.13&&Math.abs(t.vel)>.007&&e.timeStamp-t.lastTime<95)quarter=Math.sign(t.angle);
   else if(!quarter&&Math.abs(t.angle)>this.threshold*Math.PI/2)quarter=Math.sign(t.angle);
   quarter=clamp(quarter,-2,2);
   const target=quarter*Math.PI/2;
   const intended=quarter?moveFromDrag(t.axis,t.layer,quarter):null;
   if(intended)this.options.onTurnStart?.(intended);
   void this.animateAngle(t.axis,t.angle,target,130+Math.abs(target-t.angle)*48).then(done=>{
    if(!done)return;
    if(quarter){
     const move=intended!;
     this.state=apply(this.state,move);this.endPivot();this.invalidate();
     this.options.onMove(move);
    }else{this.endPivot();this.invalidate();}
   }).catch(err=>{this.endPivot();this.options.onError?.(String(err));});
  }
 };
 private cancelTurn(){if(this.gesture?.mode==="turn"){this.endPivot();this.invalidate();}}
 private cancelGesture(){this.cancelTurn();this.gesture=null;this.pointers.clear();this.canvas.style.cursor="grab";}
 private pointerCancel=(e:PointerEvent)=>{
  if(!this.pointers.has(e.pointerId))return;
  this.pointers.delete(e.pointerId);this.cancelTurn();this.gesture=null;
  if(this.pointers.size===1){const [f]=this.pointers.values();this.gesture={mode:"orbit",x:f.x,y:f.y};}
  this.canvas.style.cursor="grab";this.invalidate();
 };
 private wheel=(e:WheelEvent)=>{e.preventDefault();this.distance=clamp(this.distance*Math.exp(e.deltaY*.0011),4.65,16);this.updateCamera();}
 private doubleClick=()=>this.resetCamera();
 private contextMenu=(e:MouseEvent)=>e.preventDefault();
 private contextLost=(e:Event)=>{e.preventDefault();this.lost=true;this.transitionRevision++;this.transition=false;this.cancelGesture();this.endPivot();this.options.onBusy?.(false);this.options.onError?.("三维图形上下文暂时丢失，等待浏览器恢复。");}
 private contextRestored=()=>{this.lost=false;this.syncPositions();this.invalidate();}
 dispose(){
  if(this.disposed)return;
  this.disposed=true;this.transitionRevision++;
  if(this.frame)cancelAnimationFrame(this.frame);
  this.resizeObserver?.disconnect();
  window.removeEventListener("resize",this.onResize);
  for(const [event,handler] of [["pointerdown",this.pointerDown],["pointermove",this.pointerMove],["pointerup",this.pointerUp],["pointercancel",this.pointerCancel],["lostpointercapture",this.pointerCancel],["wheel",this.wheel],["dblclick",this.doubleClick],["contextmenu",this.contextMenu],["webglcontextlost",this.contextLost],["webglcontextrestored",this.contextRestored]] as const)this.canvas.removeEventListener(event,handler as EventListener);
  this.clearTrajectory();this.setTargetSlot(null);this.clearPieces();Object.values(this.bodyGeometry).forEach(g=>g.dispose());Object.values(this.faceGeometry).forEach(g=>g.dispose());Object.values(this.outlineGeometry).forEach(g=>g.dispose());this.connectorGeometry.dispose();this.coreGeometry.dispose();this.interiorMaterial.dispose();this.outlineMaterial.dispose();this.frostTexture?.dispose();this.envTarget?.dispose();
  if(this.shadow){this.shadow.geometry.dispose();const mat=this.shadow.material as THREE.MeshBasicMaterial;mat.map?.dispose();mat.dispose();}
  this.renderer?.dispose();this.canvas.remove();
 }
}
