import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeKeypoints,projectDetection,TipTracker,modelCrop} from '../src/ai-vision.js';
import {calibrate,LANDMARKS,polar,project} from '../src/geometry.js';
import {CameraLab} from '../src/camera.js';
const profile=calibrate(LANDMARKS.map(l=>[540+l.point[0]*2,960-l.point[1]*2]),1080,1920);
const angles=[45,63,117,135,225,243,297,315];
const crop=modelCrop(profile.bounds,1080,1920);
const pixel=p=>project(profile.inverse,p);
const landmark=angles.map((a,id)=>({id,point:pixel(polar(170,a)),confidence:.99}));
const detection=(points)=>({landmarks:landmark,tips:points.map(p=>({point:pixel(p),confidence:.97}))});
test('actual tensor layout: anchor class argmax and duplicate keypoint suppression',()=>{
 const board=new Float32Array(10*2),tip=new Float32Array(3*3);
 for(let i=0;i<8;i++)board[i*2]=.95;
 board[16]=.4;board[18]=.6;
 tip.set([.98,.9,.85,.5,.501,.6,.45,.451,.7]);
 const d=decodeKeypoints([board,tip],{x:0,y:0,side:960});
 assert.equal(d.landmarks.length,8);assert.equal(d.tips.length,2);
 assert.ok(Math.abs(d.tips[0].point[0]-480)<.1);
});
test('model landmarks validate orientation and compute single, treble, double and bulls',()=>{
 const points=[polar(65,0),polar(103,0),polar(166,0),[0,0],[0,12]];
 const d=projectDetection(detection(points),profile);
 assert.ok(d.ok);assert.deepEqual(d.tips.map(t=>t.result.token),['S20','T20','D20','50','25']);
 assert.equal(projectDetection({landmarks:landmark.slice(0,4),tips:[]},profile).ok,false);
 const shifted=landmark.map(k=>({...k,point:[k.point[0]+120,k.point[1]]}));
 assert.equal(projectDetection({landmarks:shifted,tips:[]},profile).ok,false);
});
const tip=(x,y,token='T20')=>({board:[x,y],result:{token},confidence:.96});
test('fresh empty frames and one transient tip never create a dart',()=>{
 const t=new TipTracker();for(let i=0;i<300;i++)assert.equal(t.observe([]),null);
 assert.equal(t.observe([tip(0,103)]),null);assert.equal(t.observe([]),null);assert.equal(t.tracked.length,0);
});
test('three closely grouped T20s count separately and existing darts never repeat',()=>{
 const t=new TipTracker(),tips=[tip(0,101),tip(4.5,102),tip(-4.5,102)];
 for(let i=0;i<3;i++){const a=tips.slice(0,i+1);assert.equal(t.observe(a),null);const next=t.observe(a);assert.ok(next);t.accept(next);for(let j=0;j<6;j++)assert.equal(t.observe(a),null)}
 assert.equal(t.tracked.length,3);assert.equal(t.observe([]),null);assert.equal(t.observe(tips),null);
});
test('two different new tip scores require manual ordering; repeated same score can be staged',()=>{
 const t=new TipTracker();assert.equal(t.observe([tip(0,103),tip(20,100,'S1')]),null);assert.equal(t.unmatched.length,2);
 assert.equal(t.observe([tip(0,103),tip(20,100,'S1')]),null);
 const same=[tip(-5,103),tip(5,103)];assert.equal(t.observe(same),null);assert.ok(t.observe(same));
});
test('rejected false tip does not block later real detection when it disappears',()=>{
 const t=new TipTracker();const fake=tip(40,40);t.reject(fake);
 t.observe([]);const real=tip(0,103);assert.equal(t.observe([real]),null);assert.deepEqual(t.observe([real]),real);
});
test('camera AI path arms on valid empty board, drafts three hits exactly once, and waits for confirmation',async()=>{
 const lab=Object.create(CameraLab.prototype);let points=[],drafts=[],mode='watch';
 const full={width:1080,height:1920};const f={gray:new Uint8Array(100),w:10,h:10};
 const el=Object.fromEntries(['camMessage','camFps','camChange','camDrift','camResume','camLastDraft','camDetector','camDraftCount','camReviewVisit'].map(k=>[k,{}]));el.camAutoDraft={checked:true};
 Object.assign(lab,{mode,stream:{},profile,aiTracker:new TipTracker(),aiArmed:false,aiEmptyRun:0,aiEpoch:1,ai:{model:{},accelerator:'mock',infer:async()=>detection(points)},el,capture:()=>full,frameData:()=>f,crop:()=>full,canAccept:()=>drafts.length<3,onDart(token){drafts.push(token);return true},getVisitCount:()=>drafts.length,notify(){},setMode(m){this.mode=m},reviewVisit(){this.reviewed=true}});
 const tick=async(n=1)=>{for(let i=0;i<n;i++){lab.aiNext=0;lab.aiLastInference=-Infinity;await lab.aiTick()}};
 await tick(3);assert.ok(lab.aiArmed);assert.deepEqual(drafts,[]);
 for(const p of [[0,103],[5,103],[-5,103]]){points.push(p);await tick(2);await tick(3)}
 assert.deepEqual(drafts,['T20','T20','T20']);assert.ok(lab.reviewed);assert.equal(lab.mode,'watch');
});
test('stale model result after camera changes cannot draft a dart',async()=>{
 const lab=Object.create(CameraLab.prototype);let resolve;
 Object.assign(lab,{mode:'watch',stream:{},profile,aiEpoch:1,aiArmed:true,aiTracker:new TipTracker(),ai:{model:{},infer:()=>new Promise(r=>resolve=r)},el:{camMessage:{}},canAccept:()=>true,capture:()=>({}),frameData:()=>({gray:new Uint8Array(10)}),onDart:()=>{throw Error('stale draft')},detectorState(){}});
 const p=lab.aiTick();lab.aiEpoch++;resolve(detection([[0,103]]));await p;assert.equal(lab.aiBusy,false);
});
