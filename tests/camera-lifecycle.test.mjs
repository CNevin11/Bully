import test from 'node:test';
import assert from 'node:assert/strict';
import {CameraLab} from '../src/camera.js';
// Tests only orchestration; a mocked track is not real iPhone validation.
function labWithFeed(getUserMedia){const track={label:'Mock rear camera',stopped:false,getSettings:()=>({width:1920,height:1080,frameRate:30}),addEventListener(){},stop(){this.stopped=true}},stream={getTracks:()=>[track],getVideoTracks:()=>[track]};let constraints;Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async c=>{constraints=c;return getUserMedia?getUserMedia(stream):stream}},wakeLock:{request:async()=>({release:async()=>{}})}}});globalThis.window={isSecureContext:true};const lab=Object.create(CameraLab.prototype);Object.assign(lab,{mode:'idle',captureToken:0,stream:null,open(){},setMode(mode,msg){this.mode=mode;this.message=msg},readProfile(){return null},video:{videoWidth:1920,videoHeight:1080,srcObject:null,play:async()=>{}},el:{camMeta:{},camReuse:{},camSafe:{}}});return{lab,track,stream,constraints:()=>constraints}}
test('camera request explicitly prefers rear video, requests no audio, reports actual frame dimensions',async()=>{const {lab,track,constraints}=labWithFeed();await lab.start();assert.equal(lab.mode,'live');assert.equal(lab.device.width,1920);assert.equal(lab.device.height,1080);assert.equal(constraints().audio,false);assert.equal(constraints().video.facingMode.ideal,'environment');lab.stop();assert.equal(track.stopped,true);assert.equal(lab.mode,'idle');assert.equal(lab.video.srcObject,null)});
test('permission denial preserves manual mode and reports recovery',async()=>{const {lab}=labWithFeed(()=>Promise.reject(Object.assign(Error('denied'),{name:'NotAllowedError'})));await lab.start();assert.equal(lab.mode,'idle');assert.match(lab.message,/permission denied/i)});
test('stop while permission request pending releases late stream',async()=>{let release;const {lab,track,stream}=labWithFeed(()=>new Promise(r=>{release=r}));const starting=lab.start();lab.stop();release(stream);await starting;assert.equal(track.stopped,true);assert.equal(lab.mode,'idle');assert.equal(lab.stream,null)});
test('insecure transport does not request camera',async()=>{const {lab,constraints}=labWithFeed();window.isSecureContext=false;await lab.start();assert.match(lab.message,/secure HTTPS/);assert.equal(constraints(),undefined)});

test('assisted points require individual confirmations; corrections survive revisiting',async()=>{
 const {LANDMARKS}=await import('../src/geometry.js');
 const lab=Object.create(CameraLab.prototype);
 const points=LANDMARKS.map(l=>[960+l.point[0]*2,540-l.point[1]*2]);
 Object.assign(lab,{mode:'mark',points:[],point:null,autoPoints:points,autoProposal:{},editPoints:null,autoBusy:false,reuse:false,frame:{width:1920,height:1080},overlay:{width:1920,height:1080},renderMark(){},redraw(){},notify(m){throw Error(m)},setMode(m){this.mode=m},el:{camDiameter:{},camMedian:{},camError:{},camFitMessage:{},camArm:{},camOrientation:{}}});
 lab.loadPoint();assert.deepEqual(lab.point,points[0]);assert.equal(lab.points.length,0);
 lab.nudge(1,0);const adjusted=[...lab.point];lab.nextPoint();assert.equal(lab.points.length,1);assert.deepEqual(lab.points[0],adjusted);assert.deepEqual(lab.point,points[1]);
 lab.previousPoint();assert.deepEqual(lab.point,adjusted);assert.equal(lab.points.length,0);
 for(let i=0;i<11;i++)lab.nextPoint();
 assert.equal(lab.mode,'mark');assert.equal(lab.profile,undefined);
 lab.nextPoint();assert.equal(lab.mode,'result');assert.ok(lab.profile.valid);
 lab.editCalibration();assert.equal(lab.mode,'mark');assert.deepEqual(lab.point,adjusted);assert.equal(lab.points.length,0);
});
