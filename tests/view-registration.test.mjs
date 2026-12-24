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
 const x=Object.create(CameraLab.prototype),el=Object.fromEntries(['camFreshCheck','camFreshOK','camArm','camFitMessage','camLastDraft','camDraftCount','camReviewVisit','camDetector','camAlignment'].map(k=>[k,{}]));
 const frame={width:1080,height:1920,gray:empty},full={width:1080,height:1920,gray:fresh};
 Object.assign(x,{stream:{},mode:'result',profile,frame,points:profile.points,el,overlay:{},captureToken:1,video:{videoWidth:1080,videoHeight:1920},setMode(mode,message){this.mode=mode;this.message=message},frameData(frame){return {gray:frame?.gray||fresh,w,h}},async settledFrame(){return {full,f:{gray:fresh,w,h}}},crop(frame){return frame},redraw(){},getVisitCount:()=>0});
 return x;
}
test('actual startup method enters watching after tolerating shifted/exposure-changed camera frame',async()=>{
 const current=transformed(3,-2,.65,40),x=lab(current);
 await x.arm();try{assert.equal(x.mode,'watch',x.message);assert.ok(x.timer);assert.equal(x.empty,current);assert.ok(x.profile.points[0][0]>profile.points[0][0]);console.log('Startup simulation: old gate=',(diff(empty,current).fraction*100).toFixed(1)+'%; new state=',x.mode,x.el.camAlignment.textContent)}finally{clearInterval(x.timer)}
});
test('large movement retains calibration and requires user to verify the new overlay',async()=>{
 const current=transformed(25,-20),x=lab(current);
 await x.arm();assert.equal(x.mode,'result');assert.ok(x.profile.valid);assert.equal(x.el.camArm.disabled,true);assert.equal(x.el.camFreshCheck.hidden,false);assert.equal(x.frame.gray,current);assert.equal(x.timer,null);
 // An unchecked confirmation cannot start the detector.
 await x.arm();assert.equal(x.mode,'result');
});
test('timeout stays on calibration result, not a hidden scoring pause',async()=>{
 const x=lab(empty);x.settledFrame=async()=>null;await x.arm();assert.equal(x.mode,'result');assert.ok(x.profile.valid);assert.match(x.message,/not yet stable/);assert.equal(x.timer,null)
});
test('a dart landed while settling is not silently accepted as an empty board',async()=>{
 const fresh=empty.slice();
 for(let x=200;x<236;x++)for(let y=200;y<203;y++)fresh[y*w+x]=empty[y*w+x]<120?180:35;
 const x=lab(fresh);await x.arm();
 try{assert.equal(x.mode,'result',x.message);assert.match(x.el.camFitMessage.textContent,/local change/);assert.equal(x.el.camArm.disabled,true)}finally{clearInterval(x.timer)}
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
