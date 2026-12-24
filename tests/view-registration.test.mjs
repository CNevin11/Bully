import test from 'node:test';
import assert from 'node:assert/strict';
import {registerView,alignedReference} from '../src/view-registration.js';
import {LANDMARKS,calibrate,project,polar,scorePixel} from '../src/geometry.js';
import {diff,findChange} from '../src/vision.js';
import {CameraLab} from '../src/camera.js';

// Board at oblique angle like the supplied iPhone pictures. All paths are
// local synthetic frames; no live device claim.
const profile=calibrate(LANDMARKS.map(l=>[540+l.point[0]*2.12+l.point[1]*.22,960-l.point[1]*2.34+l.point[0]*.13]),1080,1920);
assert.ok(profile.valid);
const b=profile.bounds,w=Math.round(b.w*Math.min(1,520/Math.max(b.w,b.h))),h=Math.round(b.h*Math.min(1,520/Math.max(b.w,b.h)));
const pix=p=>[(p[0]-b.x)*w/b.w,(p[1]-b.y)*h/b.h];
const anchors=profile.points.concat(Array.from({length:20},(_,i)=>project(profile.inverse,polar(107.4,i*18+9)))).map(pix);
const empty=new Uint8Array(w*h);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const s=scorePixel(profile,[b.x+x*b.w/w,b.y+y*b.h/h]),rad=s.r,sector=Math.floor((s.angle+9)/18)%20;
 const v=rad>170?32:rad<6.35?70:rad<15.9?110:s.token?.startsWith('T')||s.token?.startsWith('D')?sector%2?108:62:sector%2?202:39;
 empty[y*w+x]=Math.max(0,Math.min(255,v+(((x*13+y*17)%11)-5)));
}
function transformed(dx,dy,gain=1,offset=0){
 const a=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=x-dx,v=y-dy,p=u>=0&&u<w&&v>=0&&v<h?empty[v*w+u]:32;a[y*w+x]=Math.max(0,Math.min(255,Math.round(p*gain+offset)))}
 return a;
}
test('startup accepts exposure/contrast change that the old whole-frame gate rejected',()=>{
 const current=transformed(0,0,.60,48);
 assert.ok(diff(empty,current).fraction>.025);
 const fit=registerView(empty,current,w,h,anchors);assert.ok(fit.ok,JSON.stringify(fit));assert.equal(fit.dx,0);assert.equal(fit.dy,0);
 const ref=alignedReference(empty,current,w,h,0,0);assert.ok(diff(ref.gray,current).fraction<.002);
});
test('bounded translation is corrected, larger movement is withheld',()=>{
 for(const [dx,dy] of [[3,-2],[-5,4],[0,0]]){
  const current=transformed(dx,dy,.8,18),fit=registerView(empty,current,w,h,anchors);assert.ok(fit.ok,JSON.stringify(fit));assert.equal(fit.dx,dx);assert.equal(fit.dy,dy);
 }
 assert.equal(registerView(empty,transformed(25,-20),w,h,anchors).ok,false);
});
test('blank/blocked preview cannot be verified',()=>assert.equal(registerView(empty,new Uint8Array(w*h).fill(80),w,h,anchors).ok,false));
function lab(fresh){
 const x=Object.create(CameraLab.prototype),el=Object.fromEntries(['camVerifyMessage','camMessage','camArm','camFitMessage','camLastDraft','camDraftCount','camReviewVisit','camDetector','camAlignment'].map(k=>[k,{}]));
 const frame={width:1080,height:1920,gray:empty},full={width:1080,height:1920,gray:fresh};
 Object.assign(x,{stream:{},mode:'result',profile,frame,points:profile.points,el,overlay:{},captureToken:1,video:{videoWidth:1080,videoHeight:1920,readyState:4},setMode(mode,message){this.mode=mode;this.message=message},frameData(frame){return {gray:frame?.gray||fresh,w,h}},async settledFrame(){return {full,f:{gray:fresh,w,h}}},crop(frame){return frame},capture(){return full},drawLiveOverlay(){},redraw(){},getVisitCount:()=>0});
 return x;
}
test('actual startup method enters watching after tolerating shifted/exposure-changed camera frame',async()=>{
 const current=transformed(3,-2,.65,40),x=lab(current);
 await x.arm();try{assert.equal(x.mode,'watch',x.message);assert.ok(x.timer);assert.equal(x.empty,current);assert.ok(x.profile.points[0][0]>profile.points[0][0]);console.log('Startup simulation: old gate=',(diff(empty,current).fraction*100).toFixed(1)+'%; new state=',x.mode,x.el.camAlignment.textContent)}finally{clearInterval(x.timer)}
});
test('large movement retains calibration and requires a single explicit live-view confirmation',async()=>{
 const current=transformed(25,-20),x=lab(current);
 await x.arm();assert.equal(x.mode,'verify');assert.ok(x.profile.valid);assert.equal(x.timer,null);
 assert.match(x.el.camVerifyMessage.textContent,/alignment/);
 // Pressing the original Start Watching again cannot bypass the live-view step.
 await x.arm();assert.equal(x.mode,'verify');
 // User corrects the physical view/visually verifies the live overlay. The
 // accepted frame is captured here, not at a previous automatic check.
 const verified=transformed(0,0,.8,18);
 x.capture=()=>({width:1080,height:1920,gray:verified});
 x.settledFrame=()=>{throw Error('Must not settle again after human confirmation')};
 x.confirmLiveView();try{assert.equal(x.mode,'watch');assert.equal(x.empty,verified);assert.equal(x.referenceFrame.gray,verified);assert.equal(x.el.camAlignment.textContent,'Manually verified');assert.ok(x.timer)}finally{clearInterval(x.timer)}
});
test('settling timeout with healthy video offers live confirmation instead of a calibration loop',async()=>{
 const x=lab(empty);x.settledFrame=async()=>null;await x.arm();assert.equal(x.mode,'verify');assert.ok(x.profile.valid);assert.match(x.el.camVerifyMessage.textContent,/settling timed out/);assert.equal(x.timer,null);
 x.confirmLiveView();try{assert.equal(x.mode,'watch');assert.ok(x.timer)}finally{clearInterval(x.timer)}
});
test('no usable frame still prevents scoring',async()=>{
 const x=lab(empty);x.video.readyState=1;x.settledFrame=async()=>null;await x.arm();assert.equal(x.mode,'result');assert.match(x.message,/No usable fresh frame/);assert.equal(x.timer,null)
});
test('a dart landed while settling is not silently accepted as an empty board',async()=>{
 const fresh=empty.slice();
 for(let x=200;x<236;x++)for(let y=200;y<203;y++)fresh[y*w+x]=empty[y*w+x]<120?180:35;
 const x=lab(fresh);await x.arm();assert.equal(x.mode,'verify',x.message);assert.match(x.el.camVerifyMessage.textContent,/local change/);assert.equal(x.timer,null);
 // User removes the dart and confirms the new live frame.
 x.capture=()=>({width:1080,height:1920,gray:empty});x.confirmLiveView();
 try{assert.equal(x.mode,'watch');assert.equal(x.empty,empty)}finally{clearInterval(x.timer)}
});
test('reference display keeps live video rendered behind the frozen reference',()=>{
 const x=lab(empty),classes=new Set();
 x.el.camReference={};x.el.camStage={classList:{toggle:(k,b)=>b?classes.add(k):classes.delete(k)}};x.el.camShowLive={checked:false};x.el.camLive={};
 x.referenceFrame={width:1080,height:1920,gray:empty};x.mode='watch';x.updateReferenceView();
 assert.equal(x.el.camReference.hidden,false);assert.ok(classes.has('reference-visible'));assert.match(x.el.camLive.textContent,/REFERENCE/);
 x.el.camShowLive.checked=true;x.updateReferenceView();assert.equal(x.el.camReference.hidden,true);assert.ok(!classes.has('reference-visible'));assert.match(x.el.camLive.textContent,/LIVE PREVIEW/);
});
test('settling waits for four newly presented stable frames, then captures a fresh image',async()=>{
 const x=lab(empty);x.mode='arming';x.video.readyState=4;x.video.currentTime=0;
 let waits=0,reads=0,plays=0;
 x.video.play=async()=>{plays++};
 x.waitFrame=async()=>{waits++;x.video.currentTime+=.2};
 x.frameData=(frame)=>{reads++;return{gray:frame?.gray||empty,w,h}};
 x.capture=()=>({width:1080,height:1920,gray:empty});
 const result=await CameraLab.prototype.settledFrame.call(x,1);
 assert.ok(result);assert.equal(waits,4);assert.equal(plays,1);assert.equal(reads,5);
});
test('settling does not arm from a stale preview and cancels when camera stops',async()=>{
 const x=lab(empty);x.mode='arming';x.video.readyState=4;x.video.currentTime=0;x.video.play=async()=>{};
 let waits=0;x.waitFrame=async()=>{waits++};
 assert.equal(await CameraLab.prototype.settledFrame.call(x,1),null);assert.equal(waits,32);
 x.waitFrame=async()=>{x.captureToken++;x.mode='idle';x.stream=null};assert.equal(await CameraLab.prototype.settledFrame.call(x,1),null)
});
test('manual verification starts actual detector and uses a fixed reference plus evolving dart baseline',async()=>{
 const x=lab(transformed(25,-20));await x.arm();assert.equal(x.mode,'verify');
 let live=empty.slice(),drafts=[];
 x.capture=()=>({width:1080,height:1920,gray:live.slice()});
 x.frameData=full=>({gray:full?.gray||live.slice(),w,h});
 Object.assign(x.el,{camAutoDraft:{checked:true},camRecord:{checked:false},camChange:{},camFps:{},camMessage:{}});
 Object.assign(x,{onDart(t){drafts.push(t);return true},canAccept:()=>drafts.length<3,getVisitCount:()=>drafts.length,notify(){},video:{videoWidth:1080,videoHeight:1920,readyState:4,currentTime:0}});
 x.confirmLiveView();assert.equal(x.mode,'watch');assert.deepEqual(x.referenceFrame.gray,empty);
 function ticks(n=6){for(let i=0;i<n;i++){x.video.currentTime+=.2;x.tick()}}
 function dart(r1,r2,a){
  const p=pix(project(profile.inverse,polar(r1,a))),q=pix(project(profile.inverse,polar(r2,a))),steps=Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])*2);
  for(let i=0;i<=steps;i++){const u=Math.round(p[0]+(q[0]-p[0])*i/steps),v=Math.round(p[1]+(q[1]-p[1])*i/steps);for(let j=0;j<2;j++)for(let k=0;k<2;k++){const n=(v+j)*w+u+k;live[n]=empty[n]<100?180:30}}
 }
 try{
  ticks();assert.deepEqual(drafts,[]);
  dart(42,78,0);ticks();assert.deepEqual(drafts,['S20']);ticks(8);assert.deepEqual(drafts,['S20'],'existing dart is not counted again');
  dart(45,77,90);ticks();assert.deepEqual(drafts,['S20','S6']);ticks(8);assert.equal(drafts.length,2);
  dart(48,80,180);ticks();assert.deepEqual(drafts,['S20','S6','S3']);
  assert.deepEqual(x.referenceFrame.gray,empty,'visible empty board stays unchanged');
  assert.deepEqual(x.baseline,live,'current accepted comparison frame evolves after each throw');
  console.log('Manual fallback simulation: hidden live input → S20, S6, S3; reference unchanged; no repeat counts.')
 }finally{clearInterval(x.timer)}
});
