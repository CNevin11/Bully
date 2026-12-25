// InstaDarts s_960 keypoint model (AGPL-3.0-only); independent Bully adapter.
// Model and licence: https://github.com/Instadarts/instadarts
import {fitHomography,project,polar,scorePoint,scorePixel} from './geometry.js';
const SIZE=960, MODEL_URL=new URL('../models/instadarts-s960.tflite',import.meta.url).href;
const RUNTIME_URL=new URL('../vendor/litert/runtime.js',import.meta.url).href;
const WASM_URL=new URL('../vendor/litert/wasm/',import.meta.url).href;
const ANGLES=[45,63,117,135,225,243,297,315]; // labelled outer double-ring intersections
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function modelCrop(bounds,width,height){
 const side=Math.ceil(Math.max(bounds.w,bounds.h)*1.18);
 // Padding is allowed at the image edge; preserve a square without stretching.
 return {x:Math.round(bounds.x+bounds.w/2-side/2),y:Math.round(bounds.y+bounds.h/2-side/2),side,width,height};
}
export function decodeKeypoints(outputs,crop,tipThreshold=.80){
 if(outputs.length!==2||outputs.some(v=>!v?.length))throw Error('Unexpected model output');
 // The model returns [1,10,N] (8 board scores, x,y) and [1,3,N] (tip score,x,y).
 const [board,tip]=outputs;
 if(board.length%10||tip.length%3)throw Error('Unexpected keypoint tensor shape');
 const n=board.length/10,m=tip.length/3,landmarks=[],tips=[];
 const toPixel=(x,y)=>[crop.x+x*crop.side,crop.y+y*crop.side];
 // Model coordinates may be normalized or pixel units; detect using high-confidence points.
 const raw=[];
 for(let c=0;c<8;c++){
  let i=0;for(let j=1;j<n;j++)if(board[c*n+j]>board[c*n+i])i=j;
  if(board[c*n+i]>=.80)raw.push({id:c,confidence:board[c*n+i],x:board[8*n+i],y:board[9*n+i]});
 }
 for(let i=0;i<m;i++)if(tip[i]>=tipThreshold)raw.push({id:8,confidence:tip[i],x:tip[m+i],y:tip[2*m+i]});
 const scale=raw.some(k=>Math.abs(k.x)>2||Math.abs(k.y)>2)?SIZE:1;
 for(const k of raw){
  const x=k.x/scale,y=k.y/scale;
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>1||y>1)continue;
  const point=toPixel(x,y);
  if(k.id===8)tips.push({point,confidence:k.confidence});else landmarks.push({point,id:k.id,confidence:k.confidence});
 }
 tips.sort((a,b)=>b.confidence-a.confidence);
 const unique=[];for(const t of tips){if(!unique.some(u=>distance(u.point,t.point)<crop.side*.003125))unique.push(t);}
 return {landmarks,tips:unique.slice(0,12)};
}
export function projectDetection(detection,profile){
 const anchors=detection.landmarks;
 if(anchors.length<6||new Set(anchors.map(a=>Math.floor(a.id/2))).size<4)return {ok:false,reason:'AI cannot see enough board landmarks'};
 try{
  const pairs=anchors.map(k=>({image:k.point,board:polar(170,ANGLES[k.id])}));
  const H=fitHomography(pairs);
  const errors=pairs.map(p=>distance(project(H,p.image),p.board));
  if(errors.some(e=>!Number.isFinite(e)||e>7))return {ok:false,reason:'AI board geometry inconsistent'};
  // A human-approved setup establishes orientation. Minor corrections are permitted,
  // but do not silently accept a moved mount, flipped board or wrong sector rotation.
  const oldErrors=pairs.map(p=>distance(project(profile.H,p.image),p.board)).sort((a,b)=>a-b);
  if(oldErrors[Math.floor(oldErrors.length/2)]>13||oldErrors.at(-1)>30)return {ok:false,reason:'AI board differs from approved calibration'};
  return {ok:true,H,landmarks:anchors.length,tips:detection.tips.map(t=>{
   // Use the human-verified map when the learned landmarks agree closely.
   const manual=scorePixel(profile,t.point),learned=project(H,t.point);
   const board=oldErrors[Math.floor(oldErrors.length/2)]<=5?manual.board:learned;
   return {...t,board,result:scorePoint(board)};
  }).filter(t=>t.result.token&&t.result.token!=='M')};
 }catch{return {ok:false,reason:'AI board geometry unavailable'};}
}
// Match each tracked tip to at most one observation. Never forget a dart just
// because it is occluded; never emit when a known dart temporarily disappears.
export class TipTracker {
 constructor(){this.reset()}
 reset(){this.tracked=[];this.pending=null;this.run=0;this.ignored=[];this.unmatched=[];}
 observe(tips){
  this.unmatched=[];const available=new Set(tips.map((_,i)=>i)),old=this.tracked;
  for(const t of old){
   let best=-1,d=4;
   for(const i of available){const e=distance(t.board,tips[i].board);if(e<d){best=i;d=e}}
   if(best<0){this.pending=null;this.run=0;return null}available.delete(best);
  }
  for(const i of [...available])if(this.ignored.some(t=>distance(t.board,tips[i].board)<3))available.delete(i);
  this.ignored=this.ignored.filter(t=>tips.some(u=>distance(t.board,u.board)<3));
  const fresh=[...available].map(i=>tips[i]);this.unmatched=fresh;
  if(!fresh.length||(fresh.length>1&&!fresh.every(t=>t.result?.token&&t.result.token===fresh[0].result?.token))){this.pending=null;this.run=0;return null}
  const next=fresh.sort((a,b)=>a.board[0]-b.board[0]||a.board[1]-b.board[1])[0];
  if(this.pending&&distance(this.pending.board,next.board)<=4){this.run++}else{this.run=1}
  this.pending=next;
  return this.run>=2?next:null;
 }
 accept(t){this.tracked.push(t);this.pending=null;this.run=0;}
 reject(t){this.ignored.push(t);this.pending=null;this.run=0;}
}
let runtimeReady;
export class DartAI{
 async init(preferGpu=true){
  if(this.model)return;
  const runtime=await import(RUNTIME_URL);this.runtime=runtime;
  runtimeReady??=runtime.loadLiteRt(WASM_URL).catch(e=>{runtimeReady=null;throw e});await runtimeReady;
  const candidates=preferGpu&&navigator.gpu?['webgpu','wasm']:['wasm'];
  let error;
  for(const accelerator of candidates){try{this.model=await runtime.loadAndCompile(MODEL_URL,{accelerator,...(accelerator==='wasm'?{cpuOptions:{numThreads:1}}:{})});this.accelerator=accelerator;return}catch(e){error=e}}
  throw error||Error('AI model not available');
 }
 async infer(source,crop,tipThreshold=.80){
  if(!this.model)throw Error('AI model is not ready');
  const c=this.canvas??=document.createElement('canvas');c.width=SIZE;c.height=SIZE;
  const ctx=c.getContext('2d',{alpha:false,willReadFrequently:true});
  ctx.fillStyle='#111';ctx.fillRect(0,0,SIZE,SIZE);
  // Drawing with an out-of-bounds source rectangle preserves square framing.
  ctx.drawImage(source,crop.x,crop.y,crop.side,crop.side,0,0,SIZE,SIZE);
  const bytes=ctx.getImageData(0,0,SIZE,SIZE).data,n=SIZE*SIZE,a=this.input??=new Float32Array(n*3);
  for(let i=0;i<n;i++){a[i]=bytes[i*4]/255;a[n+i]=bytes[i*4+1]/255;a[2*n+i]=bytes[i*4+2]/255}
  let tensor=new this.runtime.Tensor(a,[1,3,SIZE,SIZE]),out;
  try{
   if(this.accelerator==='webgpu')tensor=await tensor.moveTo('webgpu');
   out=await this.model.run(tensor);
   const buffers=[];
   for(const t of out){
    let cpu=t;
    try{if(t.accelerator!=='wasm')cpu=await t.moveTo('wasm');buffers.push(cpu.toTypedArray().slice())}
    finally{if(cpu!==t)cpu.delete();t.delete()}
   }
   return decodeKeypoints(buffers,crop,tipThreshold);
  }finally{tensor?.delete();if(out){for(const t of out)t?.delete();out.delete?.();}}
 }
 dispose(){this.model?.delete();this.model=null}
}
