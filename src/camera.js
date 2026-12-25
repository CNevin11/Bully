import {LANDMARKS,BOARD,calibrate,project,polar,scorePixel,SECTORS} from './geometry.js';
import {proposeCalibration,pointsFromProposal,proposalTop} from './auto-calibration.js';
import {rgbaToGray,diff,findChange,findDartChange,sameChange,estimateImpact,consensusImpact,signature,patchDifference,rejectedReference,rememberRejected,forgetAcceptedChange} from './vision.js';
import {DartAI,TipTracker,modelCrop,projectDetection} from './ai-vision.js';
import {chooseHybridImpact,hybridBoardClear} from './hybrid-vision.js';
import {createScoreVoice} from './score-voice.js';
import {registerView,alignedReference,LiveRegistration} from './view-registration.js';
import {countSamples,saveSample,exportDataset,deleteSamples} from './dataset.js';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const CAMERA_VERSION='0.1.15';
const PROFILE_KEY='bully-camera-calibration-v1';
const label=t=>t==='M'?'Miss (0)':t==='50'?'Bull (50)':t==='25'?'Outer bull (25)':t;
const tokens=['M','25','50',...SECTORS.flatMap(n=>['S'+n,'D'+n,'T'+n])];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uuid=()=>globalThis.crypto?.randomUUID?.()||'sample-'+Date.now()+'-'+Math.random().toString(36).slice(2);
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function jpeg(c){return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Image encoding failed')),'image/jpeg',.82))}
function download(data,name){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function drawOverlay(ctx,profile,color='#29e98b'){const map=p=>project(profile.inverse,p);ctx.save();ctx.lineWidth=Math.max(2,profile.width/650);ctx.strokeStyle=color;ctx.globalAlpha=.85;for(const r of Object.values(BOARD)){ctx.beginPath();for(let i=0;i<=120;i++){const p=map(polar(r,i*3));i?ctx.lineTo(...p):ctx.moveTo(...p)}ctx.stroke()}for(let i=0;i<20;i++){const a=i*18+9;ctx.beginPath();ctx.moveTo(...map(polar(BOARD.outerBull,a)));ctx.lineTo(...map(polar(170,a)));ctx.stroke()}ctx.restore()}
function marker(ctx,p,color,text,scale){if(!p)return;ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=2.5*scale;ctx.beginPath();ctx.arc(p[0],p[1],8*scale,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(p[0]-13*scale,p[1]);ctx.lineTo(p[0]+13*scale,p[1]);ctx.moveTo(p[0],p[1]-13*scale);ctx.lineTo(p[0],p[1]+13*scale);ctx.stroke();if(text){ctx.font='bold '+Math.round(17*scale)+'px system-ui';ctx.fillText(text,p[0]+12*scale,p[1]-12*scale)}ctx.restore()}
function drawGuide(c,l){const ctx=c.getContext('2d');const size=c.width;ctx.clearRect(0,0,size,size);const map=p=>[size/2+p[0]*size/390,size/2-p[1]*size/390];ctx.fillStyle='#14291e';ctx.fillRect(0,0,size,size);for(const r of [170,162,107.4,99.4,15.9,6.35]){ctx.beginPath();ctx.arc(size/2,size/2,r*size/390,0,2*Math.PI);ctx.strokeStyle='#b4c5b9';ctx.lineWidth=1;ctx.stroke()}for(let i=0;i<20;i++){const a=i*18+9;ctx.beginPath();ctx.moveTo(...map(polar(15.9,a)));ctx.lineTo(...map(polar(170,a)));ctx.strokeStyle='#829a86';ctx.stroke();ctx.fillStyle='white';ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(SECTORS[i],...map(polar(184,i*18)))}marker(ctx,map(l.point),'#71ffb3','',.7)}
export class CameraLab{
 constructor(root,{onDart,onStatus,canAccept,getVisitCount,reviewVisit,notify}){this.root=root;this.getVisitCount=getVisitCount;this.reviewVisit=reviewVisit;this.onDart=onDart;this.onStatus=onStatus;this.canAccept=canAccept;this.notify=notify;this.mode='idle';this.stream=null;this.profile=null;this.points=[];this.frame=null;this.captureToken=0;this.samples=0;this.autoSamples=new Map();this.lastVideoTime=-1;this.stable=0;this.driftFrames=0;this.renderBase();this.updateCount();document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.stream)this.stop('Camera paused when app went into the background. Start it again and verify calibration.')});window.addEventListener('pagehide',()=>this.stop());}
 renderBase(){this.root.innerHTML=`
 <div class="panel-head"><div><h2>Camera lab</h2><p>Live camera · stabilised throw tracking</p></div><span class="tag" id="camState">Off</span></div>
 <div class="cam-help" id="camMessage">Connect the camera using HTTPS. Keep the phone stable and out of the throwing and ricochet path. Stop throwing before adjusting or touching the mount.</div>
 <div class="cam-source"><label for="camSource">Camera source</label><select id="camSource"><option value="">Automatic (prefer rear camera)</option></select><div class="cam-source-actions"><button type="button" class="btn outline" id="camRefresh">Refresh cameras</button><button type="button" class="btn green" id="camSwitch" hidden>Switch camera</button></div><p class="cam-source-hint" id="camSourceHint" aria-live="polite">Camera names may appear after allowing camera access. For an iPhone connected to a Mac, enable Continuity Camera.</p></div>
 <div class="cam-stage" id="camStage" hidden><video id="camVideo" muted playsinline autoplay></video><canvas id="camReference" hidden aria-label="Approved empty-board reference"></canvas><canvas id="camOverlay" tabindex="0" hidden aria-label="Calibration and dart tip image. Tap a landmark."></canvas><span class="cam-live" id="camLive" hidden>PREVIEW ONLY</span></div>
 <label class="cam-engine"><span>Detection engine</span><select id="camEngine"><option value="hybrid">Hybrid AI + visual detection (recommended)</option><option value="ai">AI only (diagnostics)</option><option value="classic">Stabilised visual detection (fallback)</option></select></label><label class="cam-check"><input id="camSpeak" type="checkbox" checked> Speak each provisional dart score</label><button type="button" class="btn outline full" id="camVoiceTest">Test voice</button><div class="cam-meta" id="camVoiceStatus" role="status">Tap Test voice before throwing.</div><div class="cam-meta" id="camMeta">v${CAMERA_VERSION} · No stream</div>
 <div class="cam-actions"><button class="btn green" id="camStart">Start camera</button><button class="btn outline" id="camStop" hidden>Stop camera</button></div>
 <div id="camSetup" hidden><label class="cam-check"><input id="camSafe" type="checkbox"> The mount is stable, safely outside the throwing path, and the board is empty.</label><div class="cam-actions"><button class="btn green" id="camCalibrate">Auto-calibrate board</button><button class="btn outline" id="camManualCalibrate">Manual calibration</button><button class="btn outline" id="camReuse" hidden>Verify saved setup</button><button class="btn green" id="camRecoverView" hidden>Verify live overlay</button></div></div>
 <div id="camMark" hidden><div class="cam-mark-grid"><canvas id="camGuide" width="190" height="190" aria-label="Where to tap on the board"></canvas><div><span class="tag green" id="camStep"></span><h3 id="camLandmark"></h3><p id="camPointHint">Tap the precise point in the frozen camera image. Fine-tune using the magnifier and arrows.</p><canvas id="camMagnify" width="132" height="132" aria-label="Magnified selection"></canvas></div></div><div id="camOrientation" hidden><div class="cam-help">Check that the yellow 20 marker sits on the red double-20 segment. The colours repeat, so the labels may be rotated. Shift the labels until 20 is correct before confirming point 1.</div><div class="cam-actions"><button class="btn outline" id="camRotateLeft">↶ Shift labels</button><button class="btn outline" id="camRotateRight">Shift labels ↷</button></div></div><div class="nudge"><button data-nudge="-1,0" aria-label="Move selection left">←</button><button data-nudge="0,-1" aria-label="Move selection up">↑</button><button data-nudge="0,1" aria-label="Move selection down">↓</button><button data-nudge="1,0" aria-label="Move selection right">→</button></div><div class="cam-actions"><button class="btn outline" id="camPrev">Previous point</button><button class="btn green" id="camNext" disabled>Confirm point</button></div></div>
 <div id="camResult" hidden><div class="cam-metrics"><div><span>Projected diameter</span><strong id="camDiameter">–</strong></div><div><span>Check median</span><strong id="camMedian">–</strong></div><div><span>Max error</span><strong id="camError">–</strong></div></div><div class="cam-help" id="camFitMessage"></div><div class="cam-actions"><button class="btn outline" id="camEdit">Edit points</button><button class="btn outline" id="camRedo">Start over</button><button class="btn green" id="camArm">Start watching</button></div></div>
 <div id="camVerify" hidden><h3 class="cam-verify-title">Confirm the live board</h3><p class="cam-help" id="camVerifyMessage">Check that the green rings and radial lines match the actual wires, and the yellow 20 is on double 20. Remove every dart before confirming.</p><div class="cam-actions"><button class="btn green" id="camConfirmLive">Aligned &amp; empty — start scoring</button><button class="btn outline" id="camAdjustLive">Adjust overlay</button></div><p class="cam-help">This uses your visual confirmation instead of repeating automatic alignment. If the overlay is wrong, adjust it; do not start scoring.</p></div>
 <div id="camWatch" hidden><div class="cam-metrics"><div><span>Draft darts</span><strong id="camDraftCount">0 / 3</strong></div><div><span>Last suggestion</span><strong id="camLastDraft">–</strong></div><div><span>Detector</span><strong id="camDetector">Ready</strong></div></div><label class="cam-check"><input id="camShowLive" type="checkbox"> Show live camera preview (diagnostics)</label><label class="cam-check"><input id="camAutoDraft" type="checkbox" checked> Auto-fill provisional dart scores (experimental)</label><div class="cam-actions"><button class="btn green" id="camReviewVisit">Review / confirm visit</button></div><div class="cam-actions"><button class="btn outline" id="camManual">Review current frame</button><button class="btn outline" id="camMiss">Record miss / bounce-out</button></div><button class="btn outline full" id="camCheckView">Recheck board alignment</button><p class="cam-help">Wait for a provisional score before each throw. No throw or miss is inferred from waiting. Record misses manually. Automatic scores are estimates; check and edit all darts before confirming. Unclear changes require individual review. A bounce-out still needs manual entry. Turn off auto-fill to check each dart individually.</p></div>
 <div id="camReview" hidden><div class="cam-review"><span class="tag" id="camCandidateTag">Review required</span><h3 id="camCandidate">Select impact point</h3><p id="camReviewText">Tap the actual contact point, or choose the correct segment.</p><label for="camToken">Correct score</label><select id="camToken"><option value="">Select a score</option>${tokens.map(t=>'<option value="'+t+'">'+label(t)+'</option>').join('')}</select><div class="cam-actions"><button class="btn outline" id="camReject">Not a dart</button><button class="btn green" id="camAccept" disabled>Add to visit</button></div></div></div>
 <div id="camClear" hidden><div class="cam-help">Remove all darts after confirming the visit. Scoring resumes when the empty board is stable. If it stays stuck, use Verify empty board to check the live overlay.</div><div class="cam-actions"><button class="btn green" id="camResume" disabled>Board clear · resume</button><button class="btn outline" id="camVerifyClear">Verify empty board</button><button class="btn outline" id="camRecheck">Recalibrate</button></div></div>
 <details class="cam-data"><summary>Camera diagnostics &amp; training data</summary><p class="cam-help">Images are never emailed or sent to an API. Opt in to retain cropped before/after board images locally. Export only when you are happy to share them.</p><label class="cam-check"><input id="camRecord" type="checkbox"> Save labelled throw samples on this device</label><p class="cam-help">Automatic samples are saved only after you confirm the visit. Turn off auto-fill to label the precise dart contact point as well.</p><div class="cam-metrics"><div><span>Saved samples</span><strong id="camSamples">0</strong></div><div><span>Frame processing</span><strong id="camFps">–</strong></div><div><span>Change area</span><strong id="camChange">–</strong></div><div><span>Frame motion</span><strong id="camMotion">–</strong></div><div><span>Board alignment</span><strong id="camDrift">–</strong></div><div><span>Startup alignment</span><strong id="camAlignment">–</strong></div></div><div class="cam-actions"><button class="btn outline" id="camExport">Export samples</button><button class="btn outline" id="camDelete">Delete samples</button></div><a class="btn outline full" href="./replay.html">Replay exported samples</a></details>
 `;this.el={};for(const el of this.root.querySelectorAll('[id]'))this.el[el.id]=el;const e=this.el;this.video=e.camVideo;this.overlay=e.camOverlay;
 this.voice=createScoreVoice(globalThis,status=>e.camVoiceStatus.textContent=status);
 try{e.camSpeak.checked=localStorage.getItem('bully-score-voice-v1')!=='off'}catch{}
 this.voice.setEnabled(e.camSpeak.checked);
 if(!this.voice.supported){e.camSpeak.disabled=true;e.camVoiceTest.disabled=true;e.camVoiceStatus.textContent='Voice is unavailable in this browser. Visual scores still work.'}
 e.camSpeak.addEventListener('change',()=>{this.voice.setEnabled(e.camSpeak.checked);try{localStorage.setItem('bully-score-voice-v1',e.camSpeak.checked?'on':'off')}catch{}});
 e.camVoiceTest.addEventListener('click',()=>{if(!e.camSpeak.checked){e.camSpeak.checked=true;e.camSpeak.dispatchEvent(new Event('change'))}this.voice.test()});
 const on=(key,fn)=>e[key].addEventListener('click',fn);on('camStart',()=>this.start());on('camRefresh',()=>this.refreshCameraSources());on('camSwitch',()=>this.switchCamera());e.camSource.addEventListener('change',()=>this.updateSourceControls());navigator.mediaDevices?.addEventListener?.('devicechange',()=>{if(!this.root.hidden)this.refreshCameraSources()});on('camStop',()=>this.stop('Camera stopped. Manual scoring still works.'));on('camCalibrate',()=>this.beginCalibration(false,true));on('camManualCalibrate',()=>this.beginCalibration(false,false));on('camReuse',()=>this.beginCalibration(true));on('camRecoverView',()=>this.recoverView());on('camNext',()=>this.nextPoint());on('camPrev',()=>this.previousPoint());on('camRedo',()=>this.beginCalibration(false,true));on('camEdit',()=>this.editCalibration());on('camRotateLeft',()=>this.rotateProposal(-2));on('camRotateRight',()=>this.rotateProposal(2));on('camArm',()=>this.arm());on('camConfirmLive',()=>this.confirmLiveView());on('camAdjustLive',()=>this.adjustLiveView());e.camShowLive.addEventListener('change',()=>this.updateReferenceView());on('camManual',()=>this.manualReview());on('camReviewVisit',()=>this.reviewVisit?.());on('camMiss',()=>this.reviewMiss());on('camCheckView',()=>this.recalibrate());e.camEngine.addEventListener('change',()=>{if(['watch','clear','review'].includes(this.mode))this.pause('Detection engine changed. Verify the empty board and live overlay before resuming.')});on('camReject',()=>this.reject());on('camAccept',()=>this.accept());on('camResume',()=>this.resume());on('camVerifyClear',()=>this.verifyClear());on('camRecheck',()=>this.recalibrate());on('camExport',()=>this.export());on('camDelete',()=>this.clearData());e.camToken.addEventListener('change',()=>this.selectToken());this.overlay.addEventListener('pointerdown',ev=>{this.pointAt(ev);if(this.mode==='mark'&&!this.autoBusy&&ev.isPrimary!==false){this.dragId=ev.pointerId;this.overlay.setPointerCapture?.(ev.pointerId)}});this.overlay.addEventListener('pointermove',ev=>{if(this.mode==='mark'&&this.dragId===ev.pointerId)this.pointAt(ev)});for(const event of ['pointerup','pointercancel','lostpointercapture'])this.overlay.addEventListener(event,()=>{this.dragId=null});this.overlay.addEventListener('keydown',ev=>{const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[ev.key];if(d){ev.preventDefault();this.nudge(...d)}});this.root.querySelectorAll('[data-nudge]').forEach(b=>b.addEventListener('click',()=>this.nudge(...b.dataset.nudge.split(',').map(Number))));this.video.addEventListener('resize',()=>{if(this.profile&&this.stream&&(this.video.videoWidth!==this.profile.width||this.video.videoHeight!==this.profile.height))this.pause('Camera resolution or orientation changed. Recalibrate.')});
 }
 open(){this.root.hidden=false;this.root.scrollIntoView({behavior:'smooth',block:'start'});this.refreshCameraSources();}
 async refreshCameraSources(){
  const e=this.el;if(!e.camSource||!navigator.mediaDevices?.enumerateDevices)return;
  const generation=this.sourceListGeneration=(this.sourceListGeneration||0)+1;
  try{
   const devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'&&d.deviceId);
   if(generation!==this.sourceListGeneration)return;
   const selected=e.camSource.value||'';const unique=[...new Map(devices.map(d=>[d.deviceId,d])).values()];
   if(this.stream&&this.device?.deviceId&&!unique.some(d=>d.deviceId===this.device.deviceId))unique.push({deviceId:this.device.deviceId,label:this.device.label});
   e.camSource.innerHTML='<option value="">Automatic (prefer rear camera)</option>'+unique.map((d,i)=>'<option value="'+esc(d.deviceId)+'">'+esc(d.label||('Camera '+(i+1)))+'</option>').join('');
   e.camSource.value=unique.some(d=>d.deviceId===selected)?selected:'';
   if(e.camSourceHint)e.camSourceHint.textContent=unique.some(d=>d.label)?'Select a camera, then start or switch. If your iPhone is missing, enable Continuity Camera on the iPhone and refresh.':'Camera names may become available after you grant camera access. Start the automatic camera, then refresh.';
   this.updateSourceControls();
  }catch{if(generation===this.sourceListGeneration&&e.camSourceHint)e.camSourceHint.textContent='Camera list unavailable. Allow camera access or refresh after connecting your camera.'}
 }
 updateSourceControls(){const e=this.el;if(!e.camSource)return;const busy=this.mode==='starting';e.camSource.disabled=busy;e.camRefresh.disabled=busy;e.camSwitch.hidden=!this.stream||busy;e.camSwitch.disabled=busy||e.camSource.value===(this.requestedDeviceId||'');}
 async switchCamera(){if(!this.stream||this.mode==='starting')return;const id=this.el.camSource?.value||'';if(id===(this.requestedDeviceId||''))return;this.stop('Switching cameras. The new view must be calibrated.');await this.start(id);}
 setMode(mode,message){this.mode=mode;const e=this.el;this.overlay.style.touchAction=mode==='mark'?'none':'manipulation';const names={idle:'Off',starting:'Connecting',live:'Setup',mark:'Calibrating',result:'Check calibration',arming:'Stabilising',verify:'Verify live view',watch:'Watching',review:'Review needed',clear:'Wait for clear board',paused:'Paused'};e.camState.textContent=names[mode]||mode;e.camState.className='tag '+(['watch','result'].includes(mode)?'green':['review','paused'].includes(mode)?'red':'');if(message)e.camMessage.textContent=message;e.camStage.hidden=!this.stream&&mode!=='starting';e.camStart.hidden=!!this.stream||mode==='starting';e.camStop.hidden=!this.stream&&mode!=='starting';e.camSetup.hidden=!['live','paused'].includes(mode)||!this.stream;e.camMark.hidden=mode!=='mark';e.camResult.hidden=mode!=='result';e.camVerify.hidden=mode!=='verify';e.camWatch.hidden=mode!=='watch';e.camReview.hidden=mode!=='review';e.camClear.hidden=mode!=='clear';const frozen=['mark','result','review'].includes(mode);this.overlay.hidden=!frozen&&mode!=='verify';e.camStage.classList.toggle('live-overlay',mode==='verify');this.video.hidden=frozen;e.camLive.hidden=frozen||!this.stream;e.camLive.textContent=mode==='watch'?'WATCHING · SCORING':mode==='arming'?'SETTLING · DO NOT THROW':mode==='verify'?'VERIFY · NOT SCORING':mode==='clear'?'CLEAR BOARD · NOT SCORING':'PREVIEW · NOT SCORING';e.camLive.className='cam-live '+(mode==='watch'?'scoring':'preview');this.updateReferenceView();this.updateSourceControls();this.onStatus?.(mode,message);}
 async start(requestedId=this.el.camSource?.value||''){
  if(this.stream||this.mode==='starting')return;this.open();
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){this.setMode('idle','Camera access requires a secure HTTPS page (or same-device localhost). Open GitHub Pages in Safari. Manual scoring is available.');return}
  const token=++this.captureToken;this.requestedDeviceId=requestedId;this.setMode('starting','Requesting camera permission…');let stream;
  try{
   const video={width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30,max:30},...(requestedId?{deviceId:{exact:requestedId}}:{facingMode:{ideal:'environment'}})};
   stream=await navigator.mediaDevices.getUserMedia({audio:false,video});
   if(token!==this.captureToken){stream.getTracks().forEach(t=>t.stop());return}
   this.stream=stream;this.video.srcObject=stream;await this.video.play();
   if(!this.video.videoWidth)await new Promise((res,rej)=>{const timer=setTimeout(()=>rej(Error('Camera frame timeout')),7000);this.video.addEventListener('loadedmetadata',()=>{clearTimeout(timer);res()},{once:true})});
   if(token!==this.captureToken)return;
   const track=stream.getVideoTracks()[0],settings=track?.getSettings?.()||{};
   this.device={label:track?.label||'Camera',width:this.video.videoWidth,height:this.video.videoHeight,frameRate:settings.frameRate||null,deviceId:settings.deviceId||requestedId||null};
   this.el.camMeta.textContent='v'+CAMERA_VERSION+' · '+this.device.width+' × '+this.device.height+' px · '+(settings.frameRate?Math.round(settings.frameRate)+' fps requested/negotiated':'frame rate not reported')+' · '+this.device.label;
   track?.addEventListener('ended',()=>{if(this.stream===stream)this.stop('The camera stream ended. Reconnect or select another camera.')});
   track?.addEventListener('mute',()=>{if(this.stream===stream)this.pause('The camera feed was interrupted. Verify setup again.')});
   this.saved=this.readProfile();this.el.camReuse.hidden=!this.saved;if(this.el.camRecoverView)this.el.camRecoverView.hidden=true;this.recoveryProfile=null;this.el.camSafe.checked=false;
   this.setMode('live','Frame the entire board, including the number ring. Keep the selected camera fixed and use consistent lighting. Calibrate when the board is empty.');
   this.refreshCameraSources();
   try{const wake=await navigator.wakeLock?.request('screen');if(token===this.captureToken)this.wake=wake;else await wake?.release()}catch{}
  }catch(err){
   if(token!==this.captureToken)return;const denied=err.name==='NotAllowedError'||err.name==='PermissionDeniedError';
   this.stop(denied?'Camera permission denied. In Safari settings allow camera access, then try again.':'Camera unavailable: '+(err.message||err.name)+'. Refresh cameras or select another camera.');
   this.refreshCameraSources();
  }
 }
 announceDart(token){this.voice?.announce(token)}
 stop(message='Camera stopped.'){this.voice?.cancel();this.captureToken++;clearInterval(this.timer);this.timer=null;const s=this.stream;this.stream=null;this.device=null;if(s)s.getTracks().forEach(t=>t.stop());this.video.srcObject=null;this.wake?.release?.().catch(()=>{});this.wake=null;this.profile=null;this.autoBusy=false;this.autoProposal=null;this.autoPoints=null;this.editPoints=null;this.autoSamples?.clear();this.frame=null;this.referenceFrame=null;this.lastCandidate=null;this.rejectedModel=null;this.baseline=null;this.baselineCrop=null;this.empty=null;this.registration=null;this.aiEpoch=(this.aiEpoch||0)+1;this.pending=null;this.recoveryProfile=null;if(this.el.camRecoverView)this.el.camRecoverView.hidden=true;this.el.camMeta.textContent='v'+CAMERA_VERSION+' · No stream';this.el.camSafe.checked=false;this.setMode('idle',message);}
 pause(msg){if(!this.stream)return;this.aiEpoch=(this.aiEpoch||0)+1;clearInterval(this.timer);this.timer=null;this.recoveryProfile=this.profile?.valid&&this.video.videoWidth===this.profile.width&&this.video.videoHeight===this.profile.height?this.profile:null;this.profile=null;this.pending=null;this.el.camSafe.checked=false;this.setMode('paused',msg);this.saved=this.readProfile();this.el.camReuse.hidden=!this.saved;if(this.el.camRecoverView)this.el.camRecoverView.hidden=!this.recoveryProfile}
 readProfile(){try{const p=JSON.parse(localStorage.getItem(PROFILE_KEY)||'null');if(p?.valid&&p.width===this.video.videoWidth&&p.height===this.video.videoHeight&&Array.isArray(p.points)&&p.points.length===LANDMARKS.length){const device=this.device;if(!device)return null;const same=p.deviceId&&device.deviceId?p.deviceId===device.deviceId:!!(p.device&&device.label!=='Camera'&&p.device===device.label);if(same)return p}}catch{}return null}
 capture(){if(!this.stream||this.video.readyState<2)throw Error('No usable camera frame');const w=this.video.videoWidth,h=this.video.videoHeight;const c=canvas(w,h);c.getContext('2d').drawImage(this.video,0,0,w,h);return c}
 beginCalibration(reuse,auto=false){
  if(!this.stream)return;
  if(!this.el.camSafe.checked){this.notify('Confirm that the board is empty and mount is safe.',true);this.el.camSafe.focus();return}
  try{
   this.frame=this.capture();this.reuse=!!(reuse&&this.saved);this.points=this.reuse?this.saved.points.slice(0,8).map(p=>[...p]):[];
   this.point=null;this.profile=null;this.autoProposal=null;this.autoPoints=null;this.editPoints=null;this.rotation=0;this.autoBusy=false;this.el.camArm.textContent='Start watching';
   this.overlay.width=this.frame.width;this.overlay.height=this.frame.height;
   this.setMode('mark',this.reuse?'Verify four independent landmarks against the saved geometry.':'Select eight fitting landmarks and four validation points. Use the magnifier for precision.');
   this.renderMark();
   if(!auto||this.reuse)return;
   this.autoBusy=true;this.el.camMark.hidden=true;this.el.camMessage.textContent='Looking for the red and green scoring rings…';
   const frame=this.frame,token=this.captureToken;
   // Yield once so the frozen image and progress message paint first.
   setTimeout(()=>{
    if(this.captureToken!==token||this.frame!==frame||this.mode!=='mark')return;
    try{
     const scale=Math.min(1,800/Math.max(frame.width,frame.height)),w=Math.round(frame.width*scale),h=Math.round(frame.height*scale),small=canvas(w,h),ctx=small.getContext('2d',{willReadFrequently:true});
     ctx.drawImage(frame,0,0,w,h);
     this.autoProposal=proposeCalibration(ctx.getImageData(0,0,w,h).data,w,h,frame.width,frame.height);
     this.autoPoints=this.autoProposal?.points||null;
    }catch(err){console.warn('Assisted calibration unavailable',err);this.autoProposal=null;this.autoPoints=null}
    this.autoBusy=false;this.el.camMark.hidden=false;
    this.el.camMessage.textContent=this.autoProposal?'Landmarks suggested. Confirm the number 20, then inspect all twelve points individually. Tap or drag to correct any point.':'Could not reliably find both coloured rings. Continue manually, or stop and improve framing/lighting.';
    this.loadPoint();this.renderMark();
   },35);
  }catch(e){this.notify(e.message,true)}
 }
 loadPoint(){const i=this.points.length,p=this.editPoints?.[i]||this.autoPoints?.[i];this.point=p?[...p]:null}
 rotateProposal(step){if(!this.autoProposal||this.points.length||this.editPoints)return;this.rotation=(this.rotation+step+20)%20;this.autoPoints=pointsFromProposal(this.autoProposal,this.rotation);this.loadPoint();this.renderMark()}
 editCalibration(){if(!this.frame||!this.points.length)return;this.editPoints=this.points.map(p=>[...p]);this.points=[];this.reuse=false;this.point=null;this.profile=null;this.el.camArm.textContent='Start watching';this.loadPoint();this.setMode('mark','Review or adjust any of the previously confirmed points.');this.renderMark()}
 renderMark(){
  const idx=this.points.length,l=LANDMARKS[idx];if(!l)return;
  this.el.camStep.textContent=(idx+1)+' / '+LANDMARKS.length+(l.fit?' · Fit':' · Verify');this.el.camLandmark.textContent=l.label;
  this.el.camPointHint.textContent=this.point?'Check the crosshair in the magnifier. Tap or drag on the frozen image, or use the arrows, to correct it. Confirm only when it matches the named wire.':'Tap the named wire intersection on the frozen camera image (not the small guide). Use the magnifier and arrows for precision.';
  drawGuide(this.el.camGuide,l);this.el.camNext.disabled=!this.point;this.el.camPrev.disabled=idx<=(this.reuse?8:0);this.el.camOrientation.hidden=!this.autoProposal||!!this.editPoints||idx!==0;this.redraw();this.magnify();
 }
 redraw(){if(!this.frame)return;const c=this.overlay,ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(this.frame,0,0);const scale=c.width/1000;if(this.mode==='result'&&this.profile)drawOverlay(ctx,this.profile);if(this.mode==='mark'){const proposed=this.editPoints||this.autoPoints;proposed?.forEach((p,i)=>{if(i>this.points.length)marker(ctx,p,'#ffc65d88',String(i+1),scale*.72)});if(this.autoProposal&&!this.editPoints&&this.points.length===0)marker(ctx,proposalTop(this.autoProposal,this.rotation),'#ffda55','20',scale);this.points.forEach((p,i)=>marker(ctx,p,LANDMARKS[i].fit?'#53e77e':'#eac760',String(i+1),scale));marker(ctx,this.point,'#ffffff','',scale)}if(this.mode==='review'){if(this.pending?.suggestion)marker(ctx,this.pending.suggestion,'#f4d85d','?',scale);if(this.pending?.alternative)marker(ctx,this.pending.alternative,'#f1a4b0','?',scale);marker(ctx,this.point,'#43f6a8','Tip',scale)}}
 magnify(){const c=this.el.camMagnify,ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle='#172b21';ctx.fillRect(0,0,c.width,c.height);if(!this.point)return;const size=34;ctx.imageSmoothingEnabled=false;ctx.drawImage(this.frame,this.point[0]-size/2,this.point[1]-size/2,size,size,0,0,c.width,c.height);ctx.strokeStyle='#51f8a0';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(c.width/2,0);ctx.lineTo(c.width/2,c.height);ctx.moveTo(0,c.height/2);ctx.lineTo(c.width,c.height/2);ctx.stroke()}
 pointAt(ev){if(this.autoBusy||!['mark','review'].includes(this.mode))return;const rect=this.overlay.getBoundingClientRect();this.point=[Math.max(0,Math.min(this.overlay.width-1,Math.round((ev.clientX-rect.left)/rect.width*this.overlay.width))),Math.max(0,Math.min(this.overlay.height-1,Math.round((ev.clientY-rect.top)/rect.height*this.overlay.height)))];if(this.mode==='mark')this.renderMark();else{if(!this.pending||this.pending.eventType==='miss')return;const value=scorePixel(this.profile,this.point);const token=value.token&&value.token!=='M'?value.token:'';this.pending.humanPoint=token?[...this.point]:null;this.el.camToken.value=token;this.pending.token=token;this.el.camCandidateTag.textContent=token?(value.uncertain?'Near wire · verify':'Contact point selected'):'No scoring hit selected';this.el.camCandidate.textContent=token?label(token):'Outside scoring area';this.el.camReviewText.textContent=token?'Check the actual segment against the board. Correct the score below if necessary.':'No miss will be inferred. Select an actual landed dart or choose Not a dart. Use Record miss only after a real attempt.';this.el.camAccept.disabled=!token;this.redraw()}}
 nudge(dx,dy){if(this.autoBusy||this.mode!=='mark'||!this.point)return;this.point=[Math.max(0,Math.min(this.overlay.width-1,this.point[0]+dx)),Math.max(0,Math.min(this.overlay.height-1,this.point[1]+dy))];this.renderMark()}
 nextPoint(){if(this.autoBusy||!this.point)return;if(this.editPoints)this.editPoints[this.points.length]=[...this.point];this.points.push([...this.point]);this.point=null;if(this.points.length<LANDMARKS.length){this.loadPoint();this.renderMark();return}try{this.profile=calibrate(this.points,this.frame.width,this.frame.height);const p=this.profile;this.el.camDiameter.textContent=Math.round(p.minor)+' px';this.el.camMedian.textContent=p.median.toFixed(1)+' mm';this.el.camError.textContent=p.max.toFixed(1)+' mm';this.el.camFitMessage.textContent=p.valid?'Geometry passes the landmark consistency check. Verify the green overlay against all actual wires, including sector numbering.':'Calibration rejected: '+p.errors.join(' ');this.el.camArm.disabled=!p.valid;this.setMode('result',p.valid?'Calibration validated. Verify overlay, then start watching.':'Calibration did not pass. Edit the points or improve framing.');this.redraw()}catch(e){this.notify('Calibration failed: '+e.message,true);this.points.pop();this.renderMark()}}
 previousPoint(){if(this.points.length>(this.reuse?8:0)){if(!this.editPoints)this.editPoints=Array.from({length:LANDMARKS.length},(_,i)=>this.points[i]||this.autoPoints?.[i]||null);this.editPoints[this.points.length]=this.point;this.point=this.points.pop();this.renderMark()}}
 crop(full){const b=this.profile.bounds,c=canvas(b.w,b.h);c.getContext('2d').drawImage(full,b.x,b.y,b.w,b.h,0,0,b.w,b.h);return c}
 // All scoring comparisons use a fixed, calibration-aligned coordinate system.
 scoringFrame(full=null){
  const raw=this.frameData(full);
  if(!this.registration)return raw;
  const match=this.registration.process(raw.gray);
  if(!match.ok)return {...raw,alignment:match,usable:false};
  return {...raw,gray:match.gray,alignment:match,usable:true};
 }
 captureScoring(){
  const raw=this.capture(),f=this.scoringFrame(raw);
  if(f.usable===false)return {full:raw,f};
  const m=f.alignment;
  if(!m||(!m.dx&&!m.dy))return {full:raw,f};
  const full=canvas(raw.width,raw.height),b=this.profile.bounds;
  const ctx=full.getContext('2d');
  ctx.drawImage(raw,-m.dx*b.w/f.w,-m.dy*b.h/f.h);
  return {full,f};
 }
 frameData(full=null){const b=this.profile.bounds,scale=Math.min(1,520/Math.max(b.w,b.h)),w=Math.max(1,Math.round(b.w*scale)),h=Math.max(1,Math.round(b.h*scale));if(!this.small||this.small.width!==w||this.small.height!==h)this.small=canvas(w,h);const ctx=this.small.getContext('2d',{willReadFrequently:true});ctx.drawImage(full||this.video,b.x,b.y,b.w,b.h,0,0,w,h);return{gray:rgbaToGray(ctx.getImageData(0,0,w,h).data),w,h}}
 imagePoint(p,w,h){const b=this.profile.bounds;return[b.x+p[0]*b.w/w,b.y+p[1]*b.h/h]}
 getSignature(f){const b=this.profile.bounds;return signature(f.gray,f.w,f.h,this.profile.points.slice(0,8).map(([x,y])=>[(x-b.x)*f.w/b.w,(y-b.y)*f.h/b.h]))}
 refreshVisitStatus(){if(!this.el.camDraftCount)return;const count=this.getVisitCount?.()??0;this.el.camDraftCount.textContent=count+' / 3';this.el.camReviewVisit.disabled=count===0}
 detectorState(text){if(this.el.camDetector)this.el.camDetector.textContent=text;this.detectorLabel=text;if(this.lastDetectorLabel!==text){this.lastDetectorLabel=text;this.onStatus?.(this.mode,this.el.camMessage?.textContent)}}
 resetWatch(f,full){this.baseline=f.gray;this.baselineCrop=this.crop(full);this.previous=f.gray;this.lastCandidate=null;this.candidateRun=0;this.clearRun=0;this.stable=0}
 // Check a distributed set of actual wire intersections, not whole-frame
 // brightness. These positions are derived from the human-confirmed geometry.
 viewAnchors(profile,f){
  const b=profile.bounds,points=profile.points.concat(Array.from({length:20},(_,i)=>project(profile.inverse,polar(107.4,i*18+9))));
  return points.map(([x,y])=>[(x-b.x)*f.w/b.w,(y-b.y)*f.h/b.h]);
 }
 waitFrame(ms){return delay(ms)}
 async settledFrame(token){
  // Safari may stop updating a display:none video. Make it visible first,
  // explicitly play it and wait for newly presented frames before sampling.
  try{const play=this.video.play?.();if(play?.catch)play.catch(()=>{})}catch{}
  let previous=null,stamp=this.video.currentTime,stable=0;
  for(let i=0;i<32;i++){
   await this.waitFrame(200);
   if(this.captureToken!==token||this.mode!=='arming'||!this.stream)return null;
   if(this.video.videoWidth!==this.profile.width||this.video.videoHeight!==this.profile.height)throw Error('Camera resolution changed. Recalibrate.');
   if(this.video.readyState<2||this.video.currentTime===stamp)continue;
   stamp=this.video.currentTime;
   const f=this.frameData(),d=previous?diff(previous.gray,f.gray,36):null;
   stable=d&&d.fraction<.018&&Math.abs(d.offset)<12?stable+1:0;previous=f;
   if(stable>=3){
    const full=this.capture(),fresh=this.frameData(full),last=diff(f.gray,fresh.gray,36);
    if(last.fraction<.018&&Math.abs(last.offset)<12)return {full,f:fresh};
    stable=0;
   }
  }
  return null;
 }
 // Preserve the approved empty board visually and in detector memory. During
 // scoring, keep the video playing in the DOM behind an opaque reference canvas
 // instead of display:none (which can stall iOS camera playback).
 updateReferenceView(){
  const e=this.el;if(!e.camReference||!e.camStage)return;
  const scoring=['watch','clear'].includes(this.mode),showLive=!!e.camShowLive?.checked&&this.mode==='watch',reference=!!(scoring&&this.referenceFrame&&!showLive);
  e.camReference.hidden=!reference;e.camStage.classList.toggle('reference-visible',!!reference);
  if(scoring)e.camLive.textContent=this.mode==='watch'?(reference?'WATCHING · EMPTY-BOARD REFERENCE':'WATCHING · LIVE PREVIEW'):(reference?'CLEAR BOARD · REFERENCE':'CLEAR BOARD · NOT SCORING');
 }
 drawReference(full){
  this.referenceFrame=full;
  const c=this.el.camReference;if(!c)return;
  c.width=full.width;c.height=full.height;const ctx=c.getContext('2d');ctx.drawImage(full,0,0);drawOverlay(ctx,this.profile);
 }
 recoverView(){
  if(this.mode!=='paused'||!this.recoveryProfile||!this.stream)return;
  if((this.getVisitCount?.()||0)>0){this.notify('Finish or correct the current visit manually, confirm it, and remove all darts before resuming the camera.',true);return}
  if(!this.el.camSafe.checked){this.notify('Confirm the board is empty and the mount is stable first.',true);return}
  const p=this.recoveryProfile;
  if(this.video.videoWidth!==p.width||this.video.videoHeight!==p.height){this.notify('Camera resolution changed. Recalibrate.',true);return}
  this.profile=p;this.verifyLiveView('Previous calibration retained. Scoring is paused until you explicitly confirm this live view.');
 }
 // The fallback is a live transparent overlay, not another frozen
 // calibration cycle. Human visual verification is the explicit decision gate.
 verifyLiveView(message){
  this.points=this.profile.points.map(p=>[...p]);
  this.el.camVerifyMessage.textContent=message+' Check the green lines against the actual wires, and the yellow 20 against double 20. The board must be empty.';
  this.setMode('verify','Calibration retained. Confirm the live view once to start scoring. Do not throw yet.');
  this.drawLiveOverlay();
 }
 drawLiveOverlay(){
  if(!this.profile?.valid)return;
  const c=this.overlay;c.width=this.profile.width;c.height=this.profile.height;
  const ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);drawOverlay(ctx,this.profile);
  marker(ctx,project(this.profile.inverse,polar(166,0)),'#ffda55','20',c.width/1000);
 }
 adjustLiveView(){
  if(this.mode!=='verify'||!this.stream||!this.profile?.valid)return;
  try{
   this.frame=this.capture();this.points=this.profile.points.map(p=>[...p]);
   this.overlay.width=this.frame.width;this.overlay.height=this.frame.height;this.editCalibration();
  }catch(e){this.notify('Unable to capture current view: '+e.message,true)}
 }
 confirmLiveView(){
  if(this.mode!=='verify'||!this.stream||!this.profile?.valid)return;
  // This is the frame the user visually approves. Do not rerun automatic
  // matching or return to calibration merely because matching confidence is low.
  try{
   if(this.video.videoWidth!==this.profile.width||this.video.videoHeight!==this.profile.height){
    this.pause('Camera size or orientation changed. Recalibrate.');return
   }
   const full=this.capture();this.startWatch(full,'Manually verified');
  }catch(e){this.el.camMessage.textContent='Could not start scoring: '+e.message+'. Keep the board empty and try confirming the live view again.'}
 }
 startWatch(full,alignment){
  const p=this.profile,fresh=this.frameData(full);
  this.aiEpoch=(this.aiEpoch||0)+1;this.aiTracker=new TipTracker();this.aiArmed=false;this.aiEmptyRun=0;this.aiNext=0;this.aiLastError=null;this.aiBadRuns=0;this.aiIdleFrame=null;this.aiLastInference=0;this.hybridPrior=[];this.hybridCandidate=null;this.hybridRun=0;this.hybridObservations=[];
  this.rejectedModel=null;this.empty=fresh.gray;this.registration=new LiveRegistration(fresh.gray,fresh.w,fresh.h,this.viewAnchors(p,fresh));this.referenceSignature=this.getSignature(fresh);this.resetWatch(fresh,full);this.drawReference(full);if(this.el.camShowLive)this.el.camShowLive.checked=false;
  // Keep the accepted empty view for recovery/diagnostics, not as a second
  // startup acceptance condition.
  this.frame=null;this.driftFrames=0;this.lastVideoTime=-1;this.lastFrameAt=performance.now();this.el.camLastDraft.textContent='–';this.refreshVisitStatus();this.detectorState('Ready');
  try{localStorage.setItem(PROFILE_KEY,JSON.stringify({...p,device:this.device?.label,deviceId:this.device?.deviceId||null}))}catch{}
  if(this.el.camAlignment)this.el.camAlignment.textContent=alignment;
  clearInterval(this.timer);this.timer=null;
  this.setMode('watch','Watching. The live feed is analysed behind the approved empty-board reference. Throw one dart and wait for a provisional score.');if(this.el.camEngine?.value==='hybrid')this.warmHybrid();this.timer=setInterval(()=>this.tick(),120)
 }
 async arm(){
  if(this.mode!=='result'||!this.profile?.valid||!this.stream||!this.frame)return;
  const token=this.captureToken,profile=this.profile;
  try{
   if(this.video.videoWidth!==profile.width||this.video.videoHeight!==profile.height){this.pause('Camera resolution or orientation changed. Recalibrate.');return}
   const old=this.frameData(this.frame);clearInterval(this.timer);this.timer=null;this.setMode('arming','Waiting for the camera to settle. Keep the mount still, keep the board empty and do not throw until Watching appears.');
   const settled=await this.settledFrame(token);
   if(token!==this.captureToken||this.mode!=='arming'||!this.stream)return;
   // If the camera preview is healthy but timestamps or exposure prevented
   // automatic settlement, permit the explicit current-view verification.
   if(!settled){
    if(this.video.readyState>=2&&this.video.videoWidth===profile.width&&this.video.videoHeight===profile.height){
     this.verifyLiveView('Automatic settling timed out. If the live image is steady and correctly aligned, confirm it.');return
    }
    this.setMode('result','No usable fresh frame. Keep the board empty, then press Start watching again.');return
   }
   const {full,f}=settled,match=registerView(old.gray,f.gray,old.w,old.h,this.viewAnchors(profile,old));
   if(!match.ok){this.verifyLiveView('Automatic alignment could not verify the view ('+match.reason+').');return}
   let corrected=profile;
   if(match.dx||match.dy){
    const sx=match.dx*profile.bounds.w/old.w,sy=match.dy*profile.bounds.h/old.h;
    corrected=calibrate(profile.points.map(([x,y])=>[x+sx,y+sy]),profile.width,profile.height);
    if(!corrected.valid){this.verifyLiveView('Automatic adjustment was not valid. Check the original overlay or adjust the points.');return}
   }
   this.profile=corrected;this.points=corrected.points.map(p=>[...p]);
   const aligned=alignedReference(old.gray,f.gray,old.w,old.h,match.dx,match.dy),change=findChange(aligned.gray,f.gray,f.w,f.h);
   if(change.kind==='candidate'&&!change.multiple&&change.componentPixels>=28&&change.fraction<.018){
    this.verifyLiveView('A local change appeared during startup. Remove any darts and check the board.');return
   }
   this.startWatch(full,match.dx||match.dy?'Aligned '+Math.hypot(match.dx,match.dy).toFixed(1)+' px':'Matched');
  }catch(e){
   if(token!==this.captureToken||this.mode!=='arming'&&this.mode!=='result')return;
   if(this.profile?.valid&&this.video.readyState>=2&&this.video.videoWidth===profile.width&&this.video.videoHeight===profile.height){
    this.verifyLiveView('Automatic startup check failed ('+e.message+').');
   }else if(this.profile?.valid&&this.frame){this.setMode('result','Could not start watching: '+e.message+'. Check the camera and try again.')}
   else this.pause('Could not start watching: '+e.message);
  }
 }
 warmHybrid(){
  if(this.hybridLoad||this.ai?.model||this.hybridLoadFailed)return;
  this.ai??=new DartAI();
  this.hybridLoad=this.ai.init().catch(()=>{this.hybridLoadFailed=true}).finally(()=>{this.hybridLoad=null});
 }
 async hybridTick(){
  if(this.hybridBusy||!this.profile||!this.stream||!['watch','clear'].includes(this.mode))return;
  const epoch=this.aiEpoch,profile=this.profile,mode=this.mode;
  const current=()=>epoch===this.aiEpoch&&profile===this.profile&&mode===this.mode&&!!this.stream;
  const reset=()=>{this.hybridCandidate=null;this.hybridRun=0;this.hybridObservations=[]};
  this.hybridBusy=true;
  try{
   const {full,f}=this.captureScoring();
   if(f.usable===false){reset();this.clearRun=0;this.detectorState('Check board view');return}
   if(!this.baseline||!this.empty){this.detectorState('Verify empty board');return}
   const motion=diff(this.previous||f.gray,f.gray,30).fraction;this.previous=f.gray;
   if(this.el.camMotion)this.el.camMotion.textContent=(motion*100).toFixed(3)+'%';
   if(mode==='clear'){
    const near=hybridBoardClear(this.empty,f)&&motion<.005;
    this.clearRun=near?(this.clearRun||0)+1:0;
    this.el.camResume.disabled=!(near&&this.clearRun>=3&&this.canAccept());
    this.detectorState(near?'Checking empty board':'Waiting for clear board');
    if(!this.el.camResume.disabled){this.rejectedModel=null;this.hybridPrior=[];reset();this.resetWatch(f,full);this.setMode('watch','Board cleared. Watching next visit.');this.detectorState('Hybrid ready')}
    return;
   }
   if(!this.canAccept()){reset();this.detectorState('Visit ready');return}
   const base=rejectedReference(this.baseline,f.gray,this.rejectedModel),candidate=findDartChange(base,f.gray,f.w,f.h);
   if(this.el.camChange)this.el.camChange.textContent=(candidate.fraction*100).toFixed(3)+'%';
   if(motion>.022||candidate.kind==='blocked'||candidate.kind==='none'){reset();this.detectorState(candidate.kind==='blocked'||motion>.022?'Waiting for motion':'Hybrid watching');return}
   const estimate=estimateImpact(base,f.gray,f.w,f.h,candidate,p=>scorePixel(profile,this.imagePoint(p,f.w,f.h)));
   if(!sameChange(this.hybridCandidate,candidate)){this.hybridCandidate=candidate;this.hybridRun=1;this.hybridObservations=[estimate];this.detectorState('Checking new dart');return}
   this.hybridRun++;this.hybridObservations.push(estimate);
   if(this.hybridRun<3){this.detectorState('Checking new dart');return}
   const visual=consensusImpact(this.hybridObservations,estimate);reset();
   if(!this.el.camAutoDraft?.checked||!visual){this.detectorState('Needs review');this.openReview(candidate,f,'change',full);return}
   let tips=[],aiMs=0;
   if(this.ai?.model){
    try{const begin=performance.now();const prediction=await this.ai.infer(full,modelCrop(profile.bounds,profile.width,profile.height),.35);aiMs=Math.round(performance.now()-begin);const observed=projectDetection(prediction,profile);if(observed.ok)tips=observed.tips}
    catch{this.ai?.dispose?.();this.hybridLoadFailed=true}
   }else this.warmHybrid();
   if(!current()||!this.canAccept())return;
   const b=profile.bounds,toLocal=p=>[(p[0]-b.x)*f.w/b.w,(p[1]-b.y)*f.h/b.h];
   const result=chooseHybridImpact({base,frame:f,candidate,visual,tips,toLocal,prior:this.hybridPrior});
   if(!result){this.detectorState('Needs review');this.openReview(candidate,f,'change',full);return}
   const point=this.imagePoint(result.point,f.w,f.h),board=result.result.board,id=uuid(),evidence=result.evidence;
   if(!this.onDart(result.result.token,[board[0]/170,-board[1]/170],id,evidence))return;
   this.hybridPrior??=[];this.hybridPrior.push(result.point);
   if(this.el.camRecord?.checked){this.autoSamples??=new Map();this.autoSamples.set(id,{id,createdAt:Date.now(),eventType:'hybrid-draft',before:this.baselineCrop,after:this.crop(full),candidate,proposedToken:result.result.token,proposedPoint:point,impactEvidence:evidence,profile,device:{...this.device}})}
   forgetAcceptedChange(this.baseline,f.gray,this.rejectedModel);this.resetWatch(f,full);
   if(this.el.camFps)this.el.camFps.textContent=aiMs?aiMs+' ms AI · '+this.ai.accelerator:'Visual fallback';
   this.el.camLastDraft.textContent=label(result.result.token)+'?';this.refreshVisitStatus();this.detectorState(evidence.source==='ai+visual'?'AI + visual dart added':'Visual fallback dart added');
   this.el.camMessage.textContent=label(result.result.token)+' suggested. Review before confirming.';this.notify(label(result.result.token)+' · provisional score');
   if(!this.canAccept())this.reviewVisit?.();
  }catch(e){if(current()){reset();this.detectorState('Check board view');this.el.camMessage.textContent='Hybrid detector could not process this frame: '+e.message}}
  finally{this.hybridBusy=false}
 }
 async aiTick(){
  if(this.aiBusy||performance.now()<(this.aiNext||0))return;
  if(this.aiLastError){this.detectorState('AI unavailable');return}
  if(this.mode==='watch'&&this.aiArmed&&!this.canAccept()){this.detectorState('Visit ready');this.el.camMessage.textContent='Review and confirm the visit before throwing again.';this.refreshVisitStatus();return}
  // Use cheap motion gating only to save inference time, not to decide if a
  // throw happened. Periodically run the model even with no visible motion.
  if(this.mode==='watch'&&this.aiArmed&&!this.aiTracker.pending&&!this.aiTracker.unmatched?.length&&this.aiIdleFrame&&performance.now()-this.aiLastInference<1800){
   try{const probe=this.frameData();if(diff(this.aiIdleFrame,probe.gray,14).changed<10)return}catch(e){this.pause('Camera frame unavailable: '+e.message);return}
  }
  const epoch=this.aiEpoch,profile=this.profile,mode=this.mode;
  const current=()=>epoch===this.aiEpoch&&profile===this.profile&&mode===this.mode&&!!this.stream;
  this.aiBusy=true;
  try{
   this.ai??=new DartAI();
   if(this.hybridLoad)await this.hybridLoad;
   if(!this.ai.model){this.detectorState('Loading AI');this.el.camMessage.textContent='Loading the local dart-tip model. Keep the board empty until AI ready.';await this.ai.init();}
   if(!current())return;
   const full=this.capture(),begin=performance.now();
   this.aiIdleFrame=this.frameData(full).gray;this.aiLastInference=begin;
   let prediction;const crop=modelCrop(profile.bounds,profile.width,profile.height);
   try{prediction=await this.ai.infer(full,crop)}catch(e){
    if(this.ai.accelerator!=='webgpu')throw e;
    this.ai.dispose();await this.ai.init(false);if(!current())return;
    prediction=await this.ai.infer(full,crop);
   }
   if(!current())return;
   const observed=projectDetection(prediction,profile),ms=Math.round(performance.now()-begin);
   if(this.el.camFps)this.el.camFps.textContent=ms+' ms AI · '+this.ai.accelerator;
   if(this.el.camChange)this.el.camChange.textContent=prediction.tips.length+' tip(s)';
   if(this.el.camDrift)this.el.camDrift.textContent=prediction.landmarks.length+' / 8 AI landmarks';
   if(!observed.ok){this.aiBadRuns=(this.aiBadRuns||0)+1;if(this.aiBadRuns>=4&&this.ai.accelerator==='webgpu'){this.ai.dispose();await this.ai.init(false);if(!current())return;this.aiBadRuns=0;this.detectorState('AI switching to CPU');return}this.aiEmptyRun=0;this.aiTracker.pending=null;this.aiTracker.run=0;this.detectorState('AI checking board');this.el.camMessage.textContent=observed.reason+'. Keep the board visible. No score added.';return}
   this.aiBadRuns=0;const tips=observed.tips;
   if(this.mode==='clear'||!this.aiArmed){
    // A missing/invalid board is never an empty board. An actual empty,
    // successfully inferred frame must persist before arming the visit.
    this.aiEmptyRun=tips.length===0?this.aiEmptyRun+1:0;
    if(this.mode==='clear')this.el.camResume.disabled=true;
    if(this.aiEmptyRun>=3&&this.canAccept()){
     this.aiArmed=true;this.aiTracker.reset();this.aiEmptyRun=0;
     const f=this.frameData(full);this.resetWatch(f,full);
     this.setMode('watch','AI ready. Throw one dart and wait for its provisional score.');this.detectorState('AI ready');
    }else{this.detectorState(tips.length?'Remove darts':'AI verifying empty board');this.el.camMessage.textContent=tips.length?'Remove all darts and wait for AI ready.':'Checking that the board is empty and visible.'}
    return
   }
   const next=this.aiTracker.observe(tips);
   if(!next){
    this.detectorState(this.aiTracker.unmatched?.length>1?'Multiple new tips':this.aiTracker.pending?'AI checking dart':'AI watching');
    this.el.camMessage.textContent=this.aiTracker.unmatched?.length>1?'Multiple new tips detected. Use Review current frame to enter them in throw order.':this.aiTracker.pending?'Checking the new tip in a second fresh frame.':'Watching for a new dart tip. Existing darts stay tracked until the visit is confirmed.';
    return
   }
   const f=this.frameData(full),b=profile.bounds,point=[(next.point[0]-b.x)*f.w/b.w,(next.point[1]-b.y)*f.h/b.h];
   const evidence={model:'instadarts-s960',confidence:next.confidence,landmarks:observed.landmarks,review:next.result.uncertain};
   const candidate={kind:'candidate',endpoint:point,alternative:null,fraction:0,model:evidence};
   if(!this.el.camAutoDraft.checked){
    this.openReview(candidate,f,'change',full);
    if(this.pending){this.pending.aiTip=next;this.pending.token=next.result.token;this.el.camToken.value=next.result.token;this.el.camAccept.disabled=false;this.el.camCandidate.textContent=label(next.result.token)+' (AI suggestion)'}
    return
   }
   const id=uuid(),pos=[next.board[0]/170,-next.board[1]/170];
   if(!this.onDart(next.result.token,pos,id,evidence))return;
   this.aiTracker.accept(next);
   if(this.el.camRecord?.checked){this.autoSamples??=new Map();this.autoSamples.set(id,{id,createdAt:Date.now(),eventType:'ai-draft',before:this.baselineCrop,after:this.crop(full),candidate,proposedToken:next.result.token,proposedPoint:next.point,impactEvidence:evidence,profile,device:{...this.device}})}
   this.resetWatch(f,full);this.el.camLastDraft.textContent=label(next.result.token)+'?';this.refreshVisitStatus();this.detectorState('AI dart added');
   this.el.camMessage.textContent=label(next.result.token)+' suggested. '+(this.canAccept()?'Ready for the next dart.':'Review and confirm the visit.');this.notify(label(next.result.token)+' · AI provisional score');
   if(!this.canAccept())this.reviewVisit?.();
  }catch(e){
   if(current()){
    this.aiLastError=e.message||String(e);
    this.detectorState('AI unavailable');this.el.camMessage.textContent='AI could not run: '+this.aiLastError+'. Select Stabilised visual detection or recheck the setup. No dart added.';
   }
  }finally{this.aiBusy=false;this.aiNext=performance.now()+230}
 }
 tick(){
  if(!this.stream||!this.profile||!['watch','clear'].includes(this.mode))return;
  if(this.video.readyState<2){this.lastCandidate=null;this.candidateRun=0;this.stable=0;this.clearRun=0;this.detectorState('Feed not ready');this.el.camMessage.textContent='Camera has no usable live frame. Check the camera connection before throwing.';return}
  if(this.video.videoWidth!==this.profile.width||this.video.videoHeight!==this.profile.height){this.pause('Resolution changed; recalibrate.');return}
  if(this.video.currentTime===this.lastVideoTime){
   if(this.lastFrameAt&&performance.now()-this.lastFrameAt>1500){
    this.lastCandidate=null;this.candidateRun=0;this.stable=0;this.clearRun=0;this.detectorState('Feed stalled');this.el.camMessage.textContent='No new camera frames. Stop throwing and enable Show live camera preview to check the feed.';
    if(this.video.paused)try{this.video.play()?.catch(()=>{})}catch{}
   }return
  }this.lastVideoTime=this.video.currentTime;this.lastFrameAt=performance.now();
  if(this.el.camEngine?.value==='hybrid'){void this.hybridTick();return}
  if(this.el.camEngine?.value==='ai'){void this.aiTick();return}
  let started=performance.now();
  try{
   const f=this.scoringFrame();
   if(f.usable===false){
    this.lastCandidate=null;this.candidateRun=0;this.stable=0;this.clearRun=0;
    this.driftFrames=f.alignment.moved?(this.driftFrames||0)+1:0;
    if(this.el.camDrift)this.el.camDrift.textContent='Unverified';
    if(this.driftFrames>=5){this.pause('Board moved beyond the correction range. Verify the live overlay before scoring.');return}
    this.detectorState('Aligning board');this.el.camMessage.textContent='Board landmarks temporarily obscured or out of alignment. Waiting for a clear view; no score added. Recheck board alignment if this persists.';return
   }
   this.driftFrames=0;
   const motion=diff(this.previous||f.gray,f.gray,30).fraction;this.previous=f.gray;this.stable=motion<.005?this.stable+1:0;
   if(this.el.camMotion)this.el.camMotion.textContent=(motion*100).toFixed(3)+'%';
   if(this.el.camDrift)this.el.camDrift.textContent=f.alignment?Math.round(f.alignment.support*100)+'% · '+f.alignment.dx+','+f.alignment.dy+' px':'–';
   if(this.mode==='clear'){
    const near=this.boardClear(f)&&this.stable>=3;this.el.camResume.disabled=!near;
    this.clearRun=near?(this.clearRun||0)+1:0;
    const canStart=this.canAccept();this.el.camResume.disabled=!near||!canStart;
    this.detectorState(!canStart?'Visit complete':near?'Board clear':'Waiting for clear board');
    this.el.camMessage.textContent=!canStart?'Start the next leg or game before throwing.':near?'Board appears clear. Resuming automatically shortly, or tap Board clear · resume.':'Waiting for empty, stable board. If clear in reality, tap Verify empty board.';
    if(canStart&&this.clearRun>=8)this.resume();
    return
   }
   if(!this.canAccept()){this.lastCandidate=null;this.detectorState('Visit ready');this.el.camMessage.textContent='Review the provisional scores and confirm the current visit before throwing again.';this.refreshVisitStatus();return}
   if(this.stable<2){this.lastCandidate=null;this.detectorState('Stabilising');this.el.camMessage.textContent='Waiting for motion to settle. Keep the board and camera still.';return}
   // Small darts must not be rejected solely by whole-frame change percentage.
   const base=rejectedReference(this.baseline,f.gray,this.rejectedModel),candidate=findDartChange(base,f.gray,f.w,f.h);this.el.camChange.textContent=(candidate.fraction*100).toFixed(3)+'%';this.el.camFps.textContent=Math.round(performance.now()-started)+' ms/frame';
   if(candidate.kind==='blocked'){this.lastCandidate=null;this.detectorState('Obstructed');this.el.camMessage.textContent='Large change or obstruction; clear the view. No dart added.';return}
   if(candidate.kind==='none'){this.lastCandidate=null;this.detectorState('Watching');this.el.camMessage.textContent='Watching the hidden live feed for the next dart. If no draft appears, use Review current frame.';return}
   const impact=this.el.camAutoDraft?.checked?estimateImpact(base,f.gray,f.w,f.h,candidate,p=>scorePixel(this.profile,this.imagePoint(p,f.w,f.h))):null;
   this.el.camFps.textContent=Math.round(performance.now()-started)+' ms/frame';
   if(!sameChange(this.lastCandidate,candidate)){this.impactRun=[impact];this.lastCandidate=candidate;this.candidateRun=1;this.detectorState('Checking');this.el.camMessage.textContent='Visual change detected. Checking persistence across fresh frames.';return}
   // Three distinct fresh observations of the same change. Elapsed time on
   // its own is never evidence of a throw; inactivity cannot fill a dart slot.
   this.impactRun??=[];this.impactRun.push(impact);this.candidateRun=(this.candidateRun||1)+1;if(this.candidateRun<3){this.detectorState('Checking');this.el.camMessage.textContent='Visual change detected. Checking persistence across fresh frames.';return}
   this.lastCandidate=null;this.candidateRun=0;this.handleStableChange(candidate,this.impactRun);this.impactRun=[];
  }catch(e){this.pause('Camera processing paused: '+e.message)}
 }
 handleStableChange(candidate,observations=[]){
  // Reconfirm against one frozen frame; the evidence and new baseline must match.
  const {full,f}=this.captureScoring();if(f.usable===false){this.detectorState('Aligning board');return}const base=rejectedReference(this.baseline,f.gray,this.rejectedModel),verified=findDartChange(base,f.gray,f.w,f.h);
  if(!sameChange(candidate,verified)){this.detectorState('Checking');this.el.camMessage.textContent='Visual change detected. Checking persistence across fresh frames.';return}
  const useAuto=this.el.camAutoDraft?.checked&&verified.kind==='candidate'&&!verified.multiple;
  if(useAuto){
   const estimate=estimateImpact(base,f.gray,f.w,f.h,verified,p=>scorePixel(this.profile,this.imagePoint(p,f.w,f.h)));
   const consensus=consensusImpact(observations.length?observations:[estimate],estimate);
   const proposed=consensus?{...consensus,point:this.imagePoint(consensus.point,f.w,f.h)}:null;
   if(proposed){
    const board=proposed.result.board,pos=[board[0]/170,-board[1]/170];
    const record=!!this.el.camRecord?.checked,id=uuid();
    if(this.onDart(proposed.result.token,pos,id,proposed.evidence)){
     if(record){this.autoSamples??=new Map();if(this.autoSamples.size<12)this.autoSamples.set(id,{id,createdAt:Date.now(),eventType:'auto-draft',before:this.baselineCrop,after:this.crop(full),candidate:verified,proposedToken:proposed.result.token,proposedPoint:proposed.point,alternative:this.imagePoint(proposed.tail,f.w,f.h),impactEvidence:proposed.evidence,profile:this.profile,device:{...this.device}})}
     forgetAcceptedChange(this.baseline,f.gray,this.rejectedModel);this.resetWatch(f,full);this.frame=null;this.el.camLastDraft.textContent=label(proposed.result.token)+'?';this.refreshVisitStatus();this.detectorState('Draft added');
     const number=this.getVisitCount?.(),message=(number?'Dart '+number+'/3: ':'')+label(proposed.result.token)+' suggested. '+(proposed.evidence.review?'Check the amber-marked dart when reviewing. ':'')+(this.canAccept()?'Keep throwing once the next dart is ready.':'Review and confirm the visit before throwing again.');
     this.el.camMessage.textContent=message;this.notify(label(proposed.result.token)+' · provisional score');this.onStatus?.('watch',message);if(!this.canAccept())this.reviewVisit?.();
     return
    }
   }
  }
  this.detectorState('Needs review');this.openReview(verified,f,'change',full);if(verified.kind==='uncertain')this.el.camReviewText.textContent='A compact or overlapping change is visible, but the tip is unclear. Choose the actual landed score, or No dart if nobody threw.';if(verified.multiple)this.el.camReviewText.textContent='More than one separate change was detected. Identify the first dart, then enter any other landed darts with the manual scorer. Wait for each draft before throwing again.';
 }
 openReview(candidate,f,eventType,full=null){try{
  this.frame=full||this.capture();const current=full?f:this.frameData(this.frame),miss=eventType==='miss';
  const points=[candidate.endpoint,candidate.alternative].filter(Boolean).map(p=>this.imagePoint(p,current.w,current.h));
  const onBoard=points.map(point=>({point,result:scorePixel(this.profile,point)})).find(x=>x.result.token&&x.result.token!=='M');
  const suggestion=onBoard?.point||null,alternative=points.find(p=>p!==suggestion)||null;
  this.pending={id:uuid(),createdAt:Date.now(),candidate,suggestion,alternative,before:this.baselineCrop,after:this.crop(this.frame),gray:current.gray,eventType,humanPoint:null,token:miss?'M':onBoard?.result.token||''};
  this.point=null;this.overlay.width=this.frame.width;this.overlay.height=this.frame.height;
  this.el.camToken.innerHTML=miss?'<option value="M">Miss (0)</option>':'<option value="">Select a score</option>'+tokens.filter(t=>t!=='M').map(t=>'<option value="'+t+'">'+label(t)+'</option>').join('');
  this.el.camToken.value=this.pending.token;this.el.camCandidateTag.textContent=miss?'Manual miss · confirm':'Unverified change';
  this.el.camCandidate.textContent=miss?'Miss / bounce-out':onBoard?'Suggested '+label(onBoard.result.token)+' (unverified)':'No scoring hit identified';
  this.el.camReviewText.textContent=miss?'Confirm only if a dart was actually thrown and missed or bounced out.':onBoard?'Verify that a dart was actually thrown and landed. Tap the tip or choose the actual score. If nobody threw, choose No dart — keep watching.':'A change in the image is not proof of a throw. Select the actual hit only if a dart landed. Otherwise choose No dart — keep watching. Misses are entered manually.';
  this.el.camAccept.disabled=!this.pending.token;
  if(this.el.camReject)this.el.camReject.textContent=miss?'Cancel':'No dart — keep watching';
  if(this.el.camAccept)this.el.camAccept.textContent=miss?'Confirm manual miss':'Confirm landed dart';
  this.setMode('review',miss?'Confirm a real missed attempt.':'Verify a real landed dart before adding a score.');if(eventType==='change')this.voice?.speak('Check dart');this.redraw()
 }catch(e){this.notify('Could not capture review: '+e.message,true)}}
 manualReview(){if(this.mode!=='watch'||!this.canAccept()){this.notify('Confirm the current visit first.',true);return}if(this.el.camEngine?.value==='ai'){const full=this.capture(),f=this.frameData(full),tip=this.aiTracker?.pending||this.aiTracker?.unmatched?.[0],b=this.profile.bounds;const candidate=tip?{kind:'candidate',endpoint:[(tip.point[0]-b.x)*f.w/b.w,(tip.point[1]-b.y)*f.h/b.h]}:{kind:'none'};this.openReview(candidate,f,'manual-capture',full);if(this.pending&&tip)this.pending.aiTip=tip;return}const {full,f}=this.captureScoring();if(f.usable===false){this.notify('Verify board alignment before reviewing a camera frame.',true);return}this.openReview(findDartChange(rejectedReference(this.baseline,f.gray,this.rejectedModel),f.gray,f.w,f.h),f,'manual-capture',full)}
 reviewMiss(){if(this.mode!=='watch'||!this.canAccept())return;const {full,f}=this.captureScoring();this.openReview({kind:'none'},f,'miss',full)}
 selectToken(){if(!this.pending)return;const v=this.el.camToken.value;this.pending.token=this.pending.eventType==='miss'?(v==='M'?'M':''):(v!=='M'&&tokens.includes(v)?v:'');this.el.camToken.value=this.pending.token;this.el.camAccept.disabled=!this.pending.token;this.el.camCandidateTag.textContent='Human-selected score';if(this.pending.token)this.el.camCandidate.textContent=label(this.pending.token)}
 async persistReview(outcome){const p=this.pending;if(!p||!this.el.camRecord.checked)return;const suggested=p.suggestion?scorePixel(this.profile,p.suggestion):null;const actual=p.humanPoint?scorePixel(this.profile,p.humanPoint):null;const metadata={id:p.id,createdAt:p.createdAt,eventType:p.eventType,outcome,verifiedToken:outcome==='accepted'?p.token:null,manualPoint:p.humanPoint,manualBoardPoint:actual?.board||null,proposedToken:suggested?.token||null,proposedPoint:p.suggestion,alternative:p.alternative,detector:p.candidate,calibration:{H:this.profile.H,inverse:this.profile.inverse,points:this.profile.points,width:this.profile.width,height:this.profile.height,median:this.profile.median,max:this.profile.max,minor:this.profile.minor,createdAt:this.profile.createdAt},crop:{...this.profile.bounds},device:{label:this.device?.label,width:this.device?.width,height:this.device?.height,frameRate:this.device?.frameRate}};try{const before=p.before?await jpeg(p.before):null,after=await jpeg(p.after);await saveSample({...metadata,before,after});await this.updateCount()}catch(e){this.notify('Sample not saved: '+e.message,true)}}
 async accept(){if(this.accepting||!this.pending?.token||!this.canAccept())return;if(this.pending.token==='M'&&this.pending.eventType!=='miss'){this.pending.token='';this.el.camToken.value='';this.el.camAccept.disabled=true;this.notify('A miss must be entered manually after a real throw.',true);return}this.accepting=true;this.el.camAccept.disabled=true;const p=this.pending;try{const token=p.token;const point=token==='M'?null:p.humanPoint||p.suggestion;const board=point?scorePixel(this.profile,point).board:null;const pos=board?[board[0]/170,-board[1]/170]:null;if(!this.onDart(token,pos)){this.notify('Dart not added. Check the current visit.',true);return}await this.persistReview('accepted');if(this.pending!==p)return;if(p.aiTip)this.aiTracker?.accept(p.aiTip);if(p.eventType!=='miss'){forgetAcceptedChange(this.baseline,p.gray,this.rejectedModel);this.baseline=p.gray;this.baselineCrop=p.after;this.previous=p.gray;}this.pending=null;this.frame=null;this.stable=0;this.lastCandidate=null;this.hybridCandidate=null;this.hybridRun=0;this.hybridObservations=[];this.refreshVisitStatus();this.setMode('watch','Draft score added. Confirm the visit after all throws.');}finally{this.accepting=false;if(this.mode==='review')this.el.camAccept.disabled=false}}
 async reject(){if(this.accepting||!this.pending)return;this.accepting=true;const p=this.pending;try{await this.persistReview('not-dart');if(this.pending!==p)return;if(p.aiTip)this.aiTracker?.reject(p.aiTip);if(p.eventType!=='miss'){this.rejectedModel=rememberRejected(this.baseline,p.gray,this.rejectedModel);this.baseline=p.gray;this.baselineCrop=p.after;this.previous=p.gray}this.pending=null;this.frame=null;this.stable=0;this.lastCandidate=null;this.candidateRun=0;this.hybridCandidate=null;this.hybridRun=0;this.hybridObservations=[];this.setMode('watch','Change marked as not a dart. Known appearance changes will be ignored. Watching again.')}finally{this.accepting=false}}
 async saveAutoLabel(sample,token){
  const {profile:p,device,before,after,...s}=sample;
  try{await saveSample({...s,outcome:'accepted',verifiedToken:token,manualPoint:null,manualBoardPoint:null,detector:s.candidate,calibration:{H:p.H,inverse:p.inverse,points:p.points,width:p.width,height:p.height,median:p.median,max:p.max,minor:p.minor,createdAt:p.createdAt},crop:{...p.bounds},device:{label:device?.label,width:device?.width,height:device?.height,frameRate:device?.frameRate},before:before?await jpeg(before):null,after:await jpeg(after)});await this.updateCount()}catch(e){this.notify('Sample not saved: '+e.message,true)}
 }
 onVisitConfirmed(reviewed=[]){
  // The score is now human-reviewed. Never store a raw prediction as a label.
  const keep=this.el.camRecord?.checked?reviewed.map(d=>[this.autoSamples?.get(d.cameraSampleId),d.token]).filter(([s])=>s):[];
  this.autoSamples?.clear();this.aiEpoch=(this.aiEpoch||0)+1;this.aiEmptyRun=0;this.hybridPrior=[];this.hybridCandidate=null;this.hybridRun=0;this.hybridObservations=[];if(keep.length)(async()=>{for(const [s,t] of keep)await this.saveAutoLabel(s,t)})();
  if(!this.profile?.valid||!this.stream||!this.timer||!['watch','review','clear'].includes(this.mode))return;this.pending=null;this.frame=null;this.stable=0;this.clearRun=0;this.lastCandidate=null;this.el.camLastDraft.textContent='–';this.refreshVisitStatus();this.el.camResume.disabled=true;this.setMode('clear','Visit confirmed. Remove darts; scoring will resume once the board is stable.')}
 onNewMatch(){if(this.stream&&this.profile)this.onVisitConfirmed()}
 boardClear(f){const c=findDartChange(this.empty,f.gray,f.w,f.h);return c.kind==='none'&&c.fraction<.005}
 verifyClear(){if(this.mode!=='clear'||!this.profile?.valid||!this.stream)return;if(!this.canAccept()||(this.getVisitCount?.()||0)>0){this.notify('Start the next empty visit first.',true);return}clearInterval(this.timer);this.timer=null;this.verifyLiveView('Empty-board check requested. Use only when all darts have been removed and the overlay matches.')}
 resume(){if(this.mode!=='clear'||this.el.camResume.disabled||!this.canAccept())return;try{const {full,f}=this.captureScoring();if(f.usable===false||!this.boardClear(f)){this.notify('Board is not yet clear.',true);return}this.rejectedModel=null;this.hybridPrior=[];this.hybridCandidate=null;this.hybridRun=0;this.hybridObservations=[];this.resetWatch(f,full);this.detectorState('Ready');this.refreshVisitStatus();this.setMode('watch','Board cleared. Watching next visit.')}catch(e){this.pause(e.message)}}
 recalibrate(){this.pause('Camera needs a fresh verified reference. Confirm the empty board, then calibrate.')}
 async updateCount(){try{this.samples=await countSamples();this.el.camSamples.textContent=String(this.samples)}catch{this.el.camSamples.textContent='Unavailable'}}
 async export(){try{const data=await exportDataset();download(data,'bully-camera-samples-'+new Date().toISOString().slice(0,10)+'.json');this.notify('Dataset exported locally.');}catch(e){this.notify('Export failed: '+e.message,true)}}
 async clearData(){if(!window.confirm('Delete all locally saved camera samples? Export them first if needed.'))return;try{await deleteSamples();await this.updateCount();this.notify('Camera samples deleted.')}catch(e){this.notify('Delete failed: '+e.message,true)}}
}
