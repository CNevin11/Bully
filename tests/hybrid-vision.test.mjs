import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseHybridImpact,hybridBoardClear} from '../src/hybrid-vision.js';
import {decodeKeypoints} from '../src/ai-vision.js';
import {CameraLab} from '../src/camera.js';
import {createScoreVoice,spokenScore} from '../src/score-voice.js';
const w=100,h=100,base=new Uint8Array(w*h).fill(150),gray=base.slice();
for(let x=40;x<65;x++)for(let y=49;y<52;y++)gray[y*w+x]=60;
const frame={gray,w,h},candidate={kind:'candidate',endpoint:[40,50],alternative:[64,50],multiple:false};
const visual={point:[40,50],result:{token:'S20',board:[0,125]},evidence:{review:false,alternatives:['S20']}};
const tip=(point,token,confidence)=>({point,confidence,result:{token},board:[0,100]});
const choose=(tips=[],prior=[])=>chooseHybridImpact({base,frame,candidate,visual,tips,prior,toLocal:p=>p});
test('hybrid uses local strong corroboration, rejects distant and previously accepted tips, falls back to visual',()=>{
 assert.equal(choose([tip([40,50],'T20',.95)]).result.token,'T20');
 assert.equal(choose([tip([80,80],'T20',.99)]).evidence.source,'visual-fallback');
 assert.equal(choose([tip([40,50],'T20',.45)]).result.token,'S20');
 assert.equal(choose([tip([41,50],'S20',.45)]).evidence.source,'ai+visual');
 assert.equal(choose([tip([40,50],'T20',.99)],[[40,50]]).evidence.source,'visual-fallback');
 assert.equal(choose([]).result.token,'S20');
 assert.equal(chooseHybridImpact({base,frame,candidate:{kind:'uncertain'},visual:null,tips:[tip([40,50],'T20',.99)],toLocal:p=>p}),null);
});
test('weak keypoints require an explicit lower threshold, AI-only defaults unchanged',()=>{
 const b=new Float32Array(10);b.fill(.95,0,8);b[8]=.5;b[9]=.5;
 const t=new Float32Array([.5,.4,.5]);
 assert.equal(decodeKeypoints([b,t],{x:0,y:0,side:960}).tips.length,0);
 assert.equal(decodeKeypoints([b,t],{x:0,y:0,side:960},.35).tips.length,1);
});
test('clearance requires actual reference match, including a dart omitted by AI',()=>{
 assert.equal(hybridBoardClear(base,{gray:base,w,h}),true);
 assert.equal(hybridBoardClear(base,frame),false);
 assert.equal(hybridBoardClear(base,{gray:new Uint8Array(w*h).fill(210),w,h}),false);
});
test('hybrid idle never drafts, requires three fresh candidate frames and never duplicates unchanged dart',async()=>{
 const l=Object.create(CameraLab.prototype);let active={gray:base,w,h},drafts=[];
 Object.assign(l,{profile:{bounds:{x:0,y:0,w,h},H:[1,0,-50,0,-1,50,0,0,1]},stream:{},mode:'watch',empty:base,baseline:base,previous:base,aiEpoch:1,hybridLoadFailed:true,el:{camAutoDraft:{checked:true},camLastDraft:{},camMessage:{},camResume:{}},captureScoring:()=>({full:{},f:active}),crop:()=>({}),onDart:t=>{drafts.push(t);return true},canAccept:()=>drafts.length<3,notify(){},openReview(){throw Error('unexpected review')}});
 for(let i=0;i<20;i++)await l.hybridTick();assert.equal(drafts.length,0);
 active=frame;await l.hybridTick();await l.hybridTick();assert.equal(drafts.length,0);
 await l.hybridTick();assert.equal(drafts.length,1);
 for(let i=0;i<12;i++)await l.hybridTick();assert.equal(drafts.length,1);
});
test('spoken names, mute, and a missing speech API cannot throw into game',()=>{
 const said=[];let stopped=0;
 const voice=createScoreVoice({speechSynthesis:{speak:u=>said.push(u.text),getVoices:()=>[],cancel:()=>stopped++},SpeechSynthesisUtterance:class{constructor(text){this.text=text}}});
 assert.equal(spokenScore('T20'),'Treble 20');assert.equal(spokenScore('D12'),'Double 12');assert.equal(spokenScore('50'),'Bullseye, 50');assert.equal(spokenScore('25'),'Outer bull, 25');assert.equal(spokenScore('S1'),'Single 1');assert.equal(spokenScore('M'),'Miss');assert.equal(spokenScore('T99'),'');
 voice.announce('T20');voice.announce('T20');voice.setEnabled(false);voice.announce('D20');
 assert.deepEqual(said,['Treble 20','Treble 20']);assert.equal(stopped,1);
 assert.equal(createScoreVoice({}).announce('S20'),false);
});
