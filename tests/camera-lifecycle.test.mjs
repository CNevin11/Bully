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


test('explicit camera choice requests exact device ID instead of imposing rear-facing mode',async()=>{
 const {lab,track,constraints}=labWithFeed();track.label='Ciarán’s iPhone';
 await lab.start('iphone-continuity');
 assert.equal(lab.mode,'live');assert.deepEqual(constraints().video.deviceId,{exact:'iphone-continuity'});assert.equal(constraints().video.facingMode,undefined);assert.equal(constraints().audio,false);
 assert.match(lab.el.camMeta.textContent,/iPhone/);assert.equal(lab.device.deviceId,'iphone-continuity');lab.stop();
});

test('camera list includes distinct video inputs only, escapes labels and retains selected device',async()=>{
 const {lab}=labWithFeed();Object.assign(lab.el,{camSource:{value:'iphone'},camRefresh:{},camSwitch:{},camSourceHint:{}});
 navigator.mediaDevices.enumerateDevices=async()=>[{kind:'audioinput',deviceId:'mic',label:'Microphone'},{kind:'videoinput',deviceId:'mac',label:'FaceTime Camera'},{kind:'videoinput',deviceId:'iphone',label:'iPhone <Rear>'},{kind:'videoinput',deviceId:'iphone',label:'iPhone <Rear>'},{kind:'videoinput',deviceId:'',label:''}];
 await lab.refreshCameraSources();assert.match(lab.el.camSource.innerHTML,/FaceTime Camera/);assert.doesNotMatch(lab.el.camSource.innerHTML,/Microphone|<Rear>/);assert.match(lab.el.camSource.innerHTML,/iPhone &lt;Rear&gt;/);assert.equal(lab.el.camSource.value,'iphone');
 assert.equal((lab.el.camSource.innerHTML.match(/value="iphone"/g)||[]).length,1);assert.equal(lab.el.camSwitch.hidden,true);
});

test('switching releases old camera and clears live geometry before requesting selected device',async()=>{
 const {lab,track}=labWithFeed();await lab.start('mac');lab.profile={valid:true};lab.referenceFrame={};lab.baseline=new Uint8Array(10);lab.el.camSource={value:'iphone'};
 let next;lab.start=async id=>{next=id;assert.equal(lab.stream,null);assert.equal(lab.profile,null);assert.equal(lab.referenceFrame,null);assert.equal(lab.baseline,null);assert.equal(track.stopped,true)};
 await lab.switchCamera();assert.equal(next,'iphone');
});

test('saved calibration is tied to selected camera as well as resolution',async()=>{
 const {LANDMARKS}=await import('../src/geometry.js');const {lab}=labWithFeed();const profile={valid:true,width:1920,height:1080,points:LANDMARKS.map(p=>p.point),device:'FaceTime Camera',deviceId:'mac'};
 const original=globalThis.localStorage;Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>JSON.stringify(profile)}});
 try{lab.device={label:'iPhone',deviceId:'iphone'};assert.equal(CameraLab.prototype.readProfile.call(lab),null);lab.device={label:'FaceTime Camera',deviceId:'mac'};assert.deepEqual(CameraLab.prototype.readProfile.call(lab),profile);lab.video.videoWidth=1080;assert.equal(CameraLab.prototype.readProfile.call(lab),null)}finally{Object.defineProperty(globalThis,'localStorage',{configurable:true,value:original})}
});

test('two minutes of fresh idle frames, exposure shifts and transient changes never register a dart',()=>{
 const w=100,h=100,base=new Uint8Array(w*h).fill(120);let current=base,events=0;
 const lab=Object.create(CameraLab.prototype);Object.assign(lab,{stream:{},mode:'watch',profile:{width:w,height:h},video:{videoWidth:w,videoHeight:h,readyState:4,currentTime:0},baseline:base,previous:base,stable:0,driftFrames:0,lastVideoTime:-1,referenceSignature:[],getSignature:()=>[],frameData:()=>({gray:current,w,h}),canAccept:()=>true,el:{camMessage:{},camDetector:{},camChange:{},camFps:{}},handleStableChange(){events++;this.baseline=current;this.lastCandidate=null},pause(m){throw Error(m)}});
 function tick(n=1){for(let i=0;i<n;i++){lab.video.currentTime+=.2;lab.tick()}}
 for(let i=0;i<600;i++){current=new Uint8Array(w*h).fill(120+(i%5));tick()}
 assert.equal(events,0);assert.equal(lab.mode,'watch');assert.equal(lab.el.camDetector.textContent,'Watching');
 // A small shaft-like transient is not present on three consecutive frames.
 current=base.slice();for(let x=40;x<53;x++)current[50*w+x]=65;tick(2);assert.equal(events,0);current=base;tick();assert.equal(events,0);
 current=base.slice();for(let x=40;x<53;x++)current[50*w+x]=65;tick(2);assert.equal(events,0);tick();assert.equal(events,1);tick(10);assert.equal(events,1);
});

test('off-board camera endpoint cannot preselect a miss, even via a board tap or manipulated select; explicit miss remains available',async()=>{
 const {LANDMARKS,calibrate,project,polar}=await import('../src/geometry.js');const profile=calibrate(LANDMARKS.map(l=>[960+l.point[0]*2,540-l.point[1]*2]),1920,1080);assert.ok(profile.valid);
 const f={gray:new Uint8Array(100),w:10,h:10},full={width:1920,height:1080},drafts=[];const lab=Object.create(CameraLab.prototype);
 Object.assign(lab,{mode:'watch',profile,stream:{},baselineCrop:{},baseline:f.gray,el:Object.fromEntries(['camToken','camCandidate','camCandidateTag','camReviewText','camAccept','camReject','camRecord'].map(k=>[k,{}])),overlay:{getBoundingClientRect:()=>({left:0,top:0,width:1920,height:1080})},imagePoint:p=>p,frameData:()=>f,capture:()=>full,crop:()=>({}),redraw(){},setMode(m){this.mode=m},notify(){},canAccept:()=>true,onDart(t,pos){drafts.push([t,pos]);return true},persistReview:async()=>{}});
 lab.openReview({kind:'candidate',endpoint:[0,0],alternative:[100,100]},f,'change',full);
 assert.equal(lab.pending.token,'');assert.equal(lab.el.camAccept.disabled,true);assert.doesNotMatch(lab.el.camToken.innerHTML,/value="M"/);
 lab.pointAt({clientX:5,clientY:5});assert.equal(lab.pending.token,'');assert.equal(lab.el.camAccept.disabled,true);
 lab.el.camToken.value='M';lab.selectToken();assert.equal(lab.pending.token,'');lab.pending.token='M';await lab.accept();assert.deepEqual(drafts,[]);
 await lab.reject();assert.equal(lab.mode,'watch');assert.deepEqual(drafts,[]);
 lab.openReview({kind:'candidate',endpoint:[0,0],alternative:project(profile.inverse,polar(50,0))},f,'change',full);assert.equal(lab.pending.token,'S20');await lab.reject();
 lab.reviewMiss();assert.equal(lab.pending.token,'M');assert.equal(lab.el.camAccept.disabled,false);lab.pointAt({clientX:960,clientY:540});assert.equal(lab.pending.token,'M');await lab.accept();assert.deepEqual(drafts,[['M',null]]);assert.equal(lab.mode,'watch');
});

test('a fresh match with an active camera automatically resumes only after a sustained clear board',()=>{
 const w=100,h=100,empty=new Uint8Array(w*h).fill(120);let gray=empty.slice(),allowed=true,events=0;
 const full=()=>({width:w,height:h,gray:gray.slice()});
 const lab=Object.create(CameraLab.prototype);
 const el=Object.fromEntries(['camMessage','camDetector','camChange','camFps','camResume','camLastDraft','camDraftCount','camReviewVisit'].map(k=>[k,{}]));
 Object.assign(lab,{mode:'watch',stream:{},timer:1,profile:{width:w,height:h,valid:true},video:{readyState:4,videoWidth:w,videoHeight:h,currentTime:0},empty,baseline:empty,previous:empty,stable:0,driftFrames:0,lastVideoTime:-1,el,referenceSignature:[],getSignature:()=>[],frameData:f=>({gray:f?.gray||gray.slice(),w,h}),capture:full,crop:f=>f,canAccept:()=>allowed,getVisitCount:()=>0,notify(){},setMode(mode,msg){this.mode=mode;el.camMessage.textContent=msg},handleStableChange(){events++;this.baseline=gray.slice()},pause(m){throw Error(m)}});
 const ticks=n=>{for(let i=0;i<n;i++){lab.video.currentTime+=.2;lab.tick()}};
 const dart=()=>{for(let x=25;x<55;x++)for(let y=40;y<42;y++)gray[y*w+x]=104};
 dart();lab.onNewMatch();assert.equal(lab.mode,'clear');
 ticks(30);assert.equal(lab.mode,'clear','faint landed dart prevents automatic rearm');assert.equal(events,0);
 gray=empty.slice();allowed=false;ticks(20);assert.equal(lab.mode,'clear','finished leg cannot rearm');
 allowed=true;lab.onNewMatch();ticks(20);assert.equal(lab.mode,'watch','empty camera auto-rearms for new session');assert.equal(events,0);
 dart();ticks(10);assert.equal(events,1,'first faint dart detected after rearm');
 ticks(15);assert.equal(events,1,'stationary dart never counts twice');
});
