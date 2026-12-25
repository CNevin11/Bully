import fs from 'node:fs';import vm from 'node:vm';import test from 'node:test';import * as domain from '../src/domain.js';
const ctx=new Proxy({}, {get(t,k){if(!t[k])t[k]=()=>{};return t[k]},set(t,k,v){t[k]=v;return true}});
const backing=new Map();
const elementFactory=()=>{const objs=new Map();return id=>{if(!objs.has(id))objs.set(id,{id,style:{},classList:{toggle(){}},dataset:{},innerHTML:'',textContent:'',hidden:false,disabled:false,value:'',clientWidth:360,events:{},addEventListener(name,fn){this.events[name]=fn},setAttribute(name,value){this[name]=value},getContext(){return ctx},width:800,height:800,querySelector(){return null},focus(){}});return objs.get(id)}};
const code=fs.readFileSync(new URL('../src/app.js',import.meta.url),'utf8').replace(/^import .*?;$/gm,'');
class CameraLab{constructor(){this.mode='idle';this.spoken=[]}announceDart(t){this.spoken.push(t)}onVisitConfirmed(){}onNewMatch(){}stop(){}open(){}start(){}}
function env(){const element=elementFactory(), document={documentElement:{dataset:{}},getElementById:element,querySelectorAll(){return []},addEventListener(){}};const localStorage={getItem:k=>backing.get(k)||null,setItem:(k,v)=>backing.set(k,v)};const context={...domain,CameraLab,document,window:{scrollTo(){},addEventListener(){}},localStorage,navigator:{},location:{protocol:'http:',hostname:'localhost'},setTimeout(){},clearTimeout(){},console,Math,Map,Array,JSON,Number,Object,String,Date};vm.createContext(context);return context}
test('existing manual scoring, profiles, analytics, archives and simulated reload',()=>{let c=env();vm.runInContext(code,c);
vm.runInContext(`
function test(ok,msg){if(!ok)throw Error(msg)}
test(db.profiles.length===0,'no demo profiles saved');
test(!db.sessions.length,'no demo history saved');
setTab('stats');test($('statsPanel').innerHTML.includes('Example progress.'),'sample charts explicit');
test($('chartRegion').innerHTML.includes('<svg'),'sample chart renders');
test(($('chartRegion').innerHTML.match(/class="linear-trend"/g)||[]).length===1,'trend shown on sample');
comparePlayer='demo-p2'; renderStats();
test(($('chartRegion').innerHTML.match(/class="linear-trend"/g)||[]).length===2,'trend for both players');
test($('statsPanel').innerHTML.includes('Dashed = linear trend'),'trend legend visible');
const testDays=[{date:'2026-12-01',points:10,darts:3},{date:'2026-12-03',points:20,darts:3},{date:'2026-12-07',points:40,darts:3}];
const t=linearTrend(testDays,metrics.average);
test(Math.abs(t.slope-5)<0.00001 && Math.abs(t.startValue-10)<0.00001 && Math.abs(t.endValue-40)<0.00001,'regression on real dates');
test(linearTrend(testDays.slice(0,1),metrics.average)===null,'no fabricated one-point trend');
console.log('PASS: trend regression uses elapsed days and supports both players; single day has no trend.');
test(route(170,3).join(',')==='T20,T20,50','checkout');
statMetric='checkout';renderStats();
test($('statsPanel').innerHTML.includes('Highest checkout'),'checkout selector and KPI');
const h=blankStats();
addVisit(h,{points:180,darts:['T20','T20','T20'],result:'normal'});
test(h.checkout===null,'180 scoring visit not a checkout');
addVisit(h,{points:0,darts:['S20','S20'],result:'bust'});
test(h.checkout===null,'bust not a checkout');
addVisit(h,{points:121,darts:['T20','T11','D14'],result:'win'});
addVisit(h,{points:40,darts:['D20'],result:'win'});
test(h.checkout===121,'highest successful whole visit');
const agg=mergeStats(blankStats(),h);
test(agg.checkout===121,'checkout aggregate');
const checkoutDays=[{date:'2026-12-01',checkout:121},{date:'2026-12-02',checkout:null},{date:'2026-12-03',checkout:170}];
const checkoutChart=chartMarkup({name:'Test',days:checkoutDays},null,metrics.checkout,340);
test((checkoutChart.match(/<circle /g)||[]).length===2,'days without checkout excluded');
test(checkoutChart.includes('class="linear-trend"'),'checkout trend');
test(chartMarkup({name:'Test',days:[{date:'2026-12-02',checkout:null}]},null,metrics.checkout,340).includes('No successful checkouts yet'),'no fake zero checkout');
console.log('PASS: highest checkout recognizes only wins, uses full visit, aggregates and excludes missing days.');
statMetric='average';
test(route(169,3)===null,'169 not available');
test(calculate(40,[{token:'S20'},{token:'S19'}]).result==='bust','bust');
const ciaran=addProfile('Ciarán'), bro=addProfile('Brother');
test(ciaran.id===addProfile('  CIARÁN ').id,'case-insensitive repeat player');
test(db.profiles.length===2,'unique profiles');
test(!startMatch(501,3,[ciaran,ciaran]),'duplicate game blocked');
startMatch(501,3,[bro,ciaran]);
setTab('play');
add('T20');add('T20');add('T20');confirm();
add('S20');add('S20');add('S20');confirm();
test(db.sessions.length===1,'match stored');
test(profileDays(bro.id)[0].points===180&&profileDays(bro.id)[0].darts===3,'bro visit');
test(profileDays(bro.id)[0].maxes===1,'confirmed 180 counted');
test(profileDays(ciaran.id)[0].maxes===0,'180 isolated to player');
test(profileDays(ciaran.id)[0].points===60,'ciaran separate');
test(metrics.average.value(profileDays(bro.id)[0])===180,'average calculation');
const oldId=state.sessionId;
startMatch(301,1,[ciaran]);
test(receiveCameraDart('T20',[0,0]),'camera proposal accepted to draft');
test(cameraLab.spoken.join(',')==='T20','camera score announced once');
test(state.history.length===0,'camera never commits direct');
add('T20');add('S20');confirm();
test(cameraLab.spoken.join(',')==='T20','manual input and visit confirmation do not repeat callout');
test(db.sessions.length===2,'new game retained first');
test(db.sessions.find(x=>x.id===oldId).history.length===2,'previous session retained');
test(profileDays(ciaran.id)[0].points===200&&profileDays(ciaran.id)[0].darts===6,'weighted lifetime avg');
test(metrics.average.value(profileDays(ciaran.id)[0])===100,'weighted avg');
undo();test(profileDays(ciaran.id)[0].points===60,'undo updates archive');
test(db.sessions.at(-1).history.length===0,'undo removes visit');
confirm();test(db.sessions.at(-1).history.length===1,'reconfirm archive');
statsPlayer=bro.id; comparePlayer=ciaran.id;setTab('stats');
test($('statsPanel').innerHTML.includes('Brother')&&$('statsPanel').innerHTML.includes('Ciarán'),'comparison labels');
test($('statsPanel').innerHTML.includes('<div class="k-label">180s</div><strong>1</strong>'),'180 KPI displays confirmed count');
test($('chartRegion').innerHTML.includes('stroke="var(--chart-secondary,#c7283b)"'),'comparison chart');
statMetric='maxes';renderStats();test($('statsPanel').innerHTML.includes('Number of maximum visits'),'180 chart');
historyFilter=bro.id;renderHistory();test($('fullHistory').innerHTML.includes('Brother vs. Ciarán'),'player history');
test(!$('fullHistory').innerHTML.includes('Unfinished</span></summary><div class="match-visits"><div class="history-row"><div><div class="history-player">Ciarán</div>'),'filter');
saveData();
console.log('PASS: example isolation, persistent IDs, duplicate validation, rules, weighted averages, saved multi-match data, undo/reconfirm, player compare chart, history filter.');
`,c);
const c2=env();vm.runInContext(code,c2);
vm.runInContext(`
if(db.profiles.length!==2||db.sessions.length!==2||state.players[0].name!=='Ciarán')throw Error('reload lost data');
const c=db.profiles.find(p=>p.name==='Ciarán');if(profileDays(c.id)[0].points!==200)throw Error('reload lost stats');
console.log('PASS: simulated browser reload retains player list, current match and stats.');
`,c2);

});

// Real app scoreboard callbacks and real CameraLab processing against controlled
// synthetic frames (no physical camera, no browser rendering).
test('three sequential camera proposals fill drafts, then user correction and confirmation deduct once',async()=>{
 const assert=(await import('node:assert/strict')).default;
 const {CameraLab:RealCameraLab}=await import('../src/camera.js');
 const {LANDMARKS,calibrate,project,polar,scorePixel}=await import('../src/geometry.js');
 backing.clear();const c=env();vm.runInContext(code,c);
 vm.runInContext("startMatch(501,3,[addProfile('Simulation')]);render()",c);
 const profile=calibrate(LANDMARKS.map(l=>[520+l.point[0]*2.8,520-l.point[1]*2.8]),1040,1040);assert.ok(profile.valid);
 const bounds=profile.bounds,w=520,h=520,empty=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const s=scorePixel(profile,[bounds.x+x*bounds.w/w,bounds.y+y*bounds.h/h]);
  empty[y*w+x]=s.token==='M'?40:s.token==='50'?75:s.token==='25'?110:s.token?.startsWith('T')||s.token?.startsWith('D')?90:([20,18,13,10,2,3,7,8,14,12].includes(Number(s.token?.slice(1)))?48:185);
 }
 let gray=empty.slice(),reviewPrompts=0,notifications=[],savedLabels=[];
 const lab=Object.create(RealCameraLab.prototype);
 const el=Object.fromEntries(['camFps','camChange','camMessage','camDetector','camDraftCount','camReviewVisit','camLastDraft','camResume','camAutoDraft','camRecord','camToken','camCandidateTag','camCandidate','camReviewText','camAccept'].map(id=>[id,{}]));
 el.camAutoDraft.checked=true;el.camRecord.checked=true;
 Object.assign(lab,{mode:'watch',stream:{},timer:1,profile,empty,baseline:empty,baselineCrop:{},previous:empty,stable:0,driftFrames:0,lastVideoTime:-1,lastCandidate:null,video:{readyState:4,videoWidth:1040,videoHeight:1040,currentTime:0},el,overlay:{},frameData(full){return{gray:(full?.gray||gray).slice(),w,h}},capture(){return{width:1040,height:1040,gray:gray.slice()}},crop(full){return{gray:full.gray.slice()}},setMode(mode,msg){this.mode=mode;this.el.camMessage.textContent=msg},redraw(){},onDart:vm.runInContext('receiveCameraDart',c),canAccept:vm.runInContext('canAcceptCamera',c),getVisitCount:()=>vm.runInContext('state.pending.length',c),notify(msg){notifications.push(msg)},onStatus(){},reviewVisit(){reviewPrompts++},async saveAutoLabel(s,t){savedLabels.push({proposed:s.proposedToken,verified:t})},pause(m){throw Error(m)}});
 lab.referenceSignature=lab.getSignature({gray:empty,w,h});
 c.liveLab=lab;vm.runInContext('cameraLab=liveLab;render()',c);
 function ticks(n=6){for(let i=0;i<n;i++){lab.video.currentTime+=.2;lab.tick()}}
 function dart(r1,r2,angle,thickness,contrast){
  const conv=r=>{const p=project(profile.inverse,polar(r,angle));return [(p[0]-bounds.x)*w/bounds.w,(p[1]-bounds.y)*h/bounds.h]};
  const a=conv(r1),b=conv(r2),n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])*2);
  for(let i=0;i<=n;i++){const x=Math.round(a[0]+(b[0]-a[0])*i/n),y=Math.round(a[1]+(b[1]-a[1])*i/n);for(let dx=0;dx<thickness;dx++)for(let dy=0;dy<thickness;dy++){const j=(y+dy)*w+x+dx;gray[j]=empty[j]<115?Math.min(255,empty[j]+contrast):Math.max(0,empty[j]-contrast)}}
 }
 const state=()=>JSON.parse(vm.runInContext('JSON.stringify(state)',c));
 const confirmedDisplay=()=>vm.runInContext("$('bigScore').textContent",c);
 // No change, then a strong throw, a thin low-contrast throw and a third throw.
 ticks();assert.equal(state().pending.length,0);
 // A compact shadow requires review once. Repeated on/off changes of the
 // rejected appearance must neither reopen review nor add any score.
 const shadow=(on)=>{for(let y=205;y<225;y++)for(let x=215;x<235;x++){const j=y*w+x;gray[j]=on?Math.max(0,empty[j]-40):empty[j]}};
 shadow(true);ticks(10);assert.equal(lab.mode,'review');assert.equal(state().pending.length,0);
 el.camRecord.checked=false;await lab.reject();el.camRecord.checked=true;
 for(const on of [false,true,false,true,false]){shadow(on);ticks(10);assert.equal(lab.mode,'watch');assert.equal(state().pending.length,0)}
 dart(42,83,0,2,65);ticks();assert.equal(state().pending.length,1);assert.equal(confirmedDisplay(),501);assert.equal(state().history.length,0);
 const first=state().pending[0].token;assert.equal(first,'S20');
 ticks(12);assert.equal(state().pending.length,1,'stationary dart must not be counted twice');
 dart(43,62,90,2,20);ticks();assert.equal(state().pending.length,2);assert.equal(confirmedDisplay(),501);
 const second=state().pending[1].token;assert.equal(second,'S6');
 dart(49,86,180,3,70);ticks();assert.equal(state().pending.length,3);assert.equal(confirmedDisplay(),501);
 const third=state().pending[2].token;assert.equal(third,'S3');assert.equal(reviewPrompts,1);assert.equal(state().history.length,0);assert.equal(savedLabels.length,0);
 // Simulate a user correcting the second draft before committing the visit.
 vm.runInContext("state.selected=1;add('T6')",c);
 assert.equal(state().pending[1].token,'T6');assert.equal(confirmedDisplay(),501);
 vm.runInContext('confirm()',c);assert.equal(confirmedDisplay(),460);assert.equal(state().history.length,1);assert.equal(state().history[0].points,41);assert.equal(lab.mode,'clear');await new Promise(r=>setImmediate(r));assert.deepEqual(savedLabels,[{proposed:'S20',verified:'S20'},{proposed:'S6',verified:'T6'},{proposed:'S3',verified:'S3'}]);
 ticks();assert.equal(el.camResume.disabled,true,'thin landed darts must prevent clear-board gate');
 gray=empty.slice();ticks();assert.equal(el.camResume.disabled,false);lab.resume();assert.equal(lab.mode,'watch');ticks();assert.equal(state().pending.length,0);
 console.log('SIMULATION: 501 stays 501 during S20, S6, S3 proposals; correct S6 to T6; confirm 41 → 460. No duplicate counts, then clear and resume.');
 // Tightly grouped treble 20s with partly overlapping silhouettes.
 function groupedDart(tip,tail){
  const conv=([x,y])=>{const p=project(profile.inverse,[x,y]);return [(p[0]-bounds.x)*w/bounds.w,(p[1]-bounds.y)*h/bounds.h]};
  const a=conv(tip),b=conv(tail),n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])*2);
  for(let i=0;i<=n;i++){const t=i/n,x=Math.round(a[0]+(b[0]-a[0])*t),y=Math.round(a[1]+(b[1]-a[1])*t),thickness=t>.65?4:1;
   for(let dx=0;dx<thickness;dx++)for(let dy=0;dy<thickness;dy++){const j=(y+dy)*w+x+dx;gray[j]=empty[j]<115?Math.min(255,empty[j]+75):Math.max(0,empty[j]-75)}
  }
 }
 const closeGroup=[[[0,101],[-21,63]],[[2.8,103.6],[19,64]],[[-2.8,105.8],[-10,145]]];
 const overlapGroup=[closeGroup[0],[[2.8,103.6],[-26,60]],[[-2.8,105.8],[15,65]]];
 let expected=460;
 for(const [group,overlap] of [[closeGroup,false],[overlapGroup,true]]){
  let predictions=[];
  for(let i=0;i<group.length;i++){
   groupedDart(...group[i]);ticks(10);assert.equal(lab.mode,'watch');assert.equal(state().pending.length,i+1);predictions.push(state().pending[i].token);
   if(state().pending[i].token!=='T20'){assert.ok(overlap,'visible close throws should predict T20');vm.runInContext("state.selected="+i+";add('T20')",c)}
   ticks(10);assert.equal(state().pending.length,i+1);
   if(i===0){groupedDart(...group[0]);ticks(15);assert.equal(state().pending.length,1,'an identical projection cannot count twice')}
  }
  assert.equal(confirmedDisplay(),expected);
  assert.deepEqual(predictions,overlap?['T20','S20','S20']:['T20','T20','T20']);
  console.log('GROUP '+(overlap?'overlapping':'visible')+': '+predictions.join(', ')+'; three distinct drafts, then corrected/confirmed as 180.');
  vm.runInContext('confirm()',c);expected-=180;assert.equal(confirmedDisplay(),expected);
  gray=empty.slice();ticks();lab.resume();assert.equal(lab.mode,'watch');
 }
 // Low certainty/per-dart review is still available; no score until user accepts.
 el.camAutoDraft.checked=false;el.camRecord.checked=false;dart(42,83,0,2,65);ticks();assert.equal(lab.mode,'review');assert.equal(state().pending.length,0);await lab.accept();assert.equal(state().pending.length,1);assert.equal(confirmedDisplay(),100);
});

test('heatmap uses confirmed scoring tokens and player/date filters; forfeit records outcome without fictional darts',()=>{
 backing.clear();const c=env();vm.runInContext(code,c);
 vm.runInContext(`
 function check(ok,msg){if(!ok)throw Error(msg)}
 const a=addProfile('Ronan'),b=addProfile('Ciaran');startMatch(501,3,[a,b]);
 add('T20');add('S20');add('M');confirm();add('D5');add('25');add('50');confirm();add('T19');
 const first=heatCounts(a.id),second=heatCounts(b.id);
 check(first.total===3&&first.misses===1&&first.counts.T20===1&&first.counts.S20===1&&!first.counts.T19,'heatmap uses only confirmed visits');
 check(second.counts.D5===1&&second.counts['25']===1&&second.counts['50']===1,'player separation and bulls');
 check(heatPanel(a,b,false).includes('T20: 1 hits')&&heatPanel(a,b,false).includes('1 misses'),'heatmap displays scoring segment and misses');
 const old=state.history[0].at;state.history[0].at=Date.now()-40*86400000;saveData();statRange='7';check(heatCounts(a.id).total===0,'date range filters old visit');state.history[0].at=old;saveData();statRange='all';
 const before=JSON.stringify(state.history),remaining=state.players.map(p=>p.remaining).join(',');
 check(finishForfeit(0),'forfeit accepted');check(state.matchOver&&state.pending.length===0&&state.outcome.winnerId===b.id,'winner set and pending cleared');
 check(JSON.stringify(state.history)===before&&state.players.map(p=>p.remaining).join(',')===remaining&&state.players.every(p=>p.legs===0),'no invented visits, scores or legs');
 check(matchResults(a.id).forfeits===1&&matchResults(a.id).losses===1&&matchResults(b.id).wins===1,'forfeit reflected in both player stats');
 check($('fullHistory').innerHTML.includes('Ronan forfeited')&&$('fullHistory').innerHTML.includes('Ciaran wins'),'forfeit history label');
 check(!finishForfeit(1),'cannot forfeit twice');undo();check(!state.matchOver&&state.pending.length===1&&matchResults(a.id).forfeits===0,'undo restores draft and removes outcome');
 finishForfeit(0);startMatch(301,1,[a]);finishPractice();check(matchResults(a.id).forfeits===1&&matchResults(a.id).losses===1,'solo end changes neither losses nor forfeits');
 check(db.sessions.at(-1).finished&&db.sessions.at(-1).history.length===0&&$('fullHistory').innerHTML.includes('Practice ended'),'empty forfeits retained in history');
 `,c);
 const restored=env();vm.runInContext(code,restored);vm.runInContext("if(!state.matchOver||state.outcome.type!=='practice-ended'||db.sessions.length!==2)throw Error('forfeit did not persist')",restored);
});

test('checkout panel shows ranked complete routes and recalculates as darts arrive or are edited',()=>{
 backing.clear();const c=env();vm.runInContext(code,c);
 vm.runInContext(`
 function check(ok,msg){if(!ok)throw Error(msg)}
 startMatch(501,3,[addProfile('Ronan')]);state.players[0].remaining=141;render();
 const html=()=>$('checkoutRoute').innerHTML;
 check((html().match(/class="checkout-option/g)||[]).length===3,'three distinct alternatives');
 check(html().includes('Recommended: T20, T19, D12'),'usual 141 finish first');
 add('T20');check(html().includes('Recommended: T19, D12'),'recalculate 81 with two darts');
 add('T19');check(html().includes('Recommended: D12'),'recalculate 24 with one dart');
 check((html().match(/class="checkout-option/g)||[]).length===1,'no unnecessary alternatives');
 add('D12');check($('checkoutTitle').textContent==='Checkout hit','pending finish');
 check($('bigScore').textContent===141,'confirmed score unchanged before confirmation');
 state.selected=1;add('S19');check(!html().includes('Recommended:'),'no available darts after edit');
 `,c);
});

test('theme preference persists independently from player data and restores on reload',()=>{
 backing.clear();const c=env();vm.runInContext(code,c);
 vm.runInContext(`
 if(document.documentElement.dataset.theme!=='light')throw Error('default theme');
 startMatch(501,3,[addProfile('Ronan')]);add('T20');
 const saved=localStorage.getItem(STORAGE_KEY);
 $('themeToggle').events.click();
 if(document.documentElement.dataset.theme!=='dark'||$('themeToggle')['aria-pressed']!=='true')throw Error('dark state');
 if(localStorage.getItem(THEME_KEY)!=='dark'||localStorage.getItem(STORAGE_KEY)!==saved)throw Error('isolated preference');
 `,c);
 const d=env();vm.runInContext(code,d);
 vm.runInContext(`
 if(document.documentElement.dataset.theme!=='dark'||$('themeToggle')['aria-pressed']!=='true')throw Error('restore');
 $('themeToggle').events.click();
 if(document.documentElement.dataset.theme!=='light'||$('themeToggle')['aria-pressed']!=='false')throw Error('light state');
 `,d);
});

test('dedicated practice requires a player, allows unlimited checkouts and saves without competitive outcomes',()=>{
 backing.clear();const c=env();vm.runInContext(code,c);
 vm.runInContext(`
 function check(ok,msg){if(!ok)throw Error(msg)}
 const a=addProfile('Ronan'),b=addProfile('Ciaran');
 $('practiceBtn').events.click();
 check($('modalRoot').innerHTML.includes('Who is playing?')&&!$('modalRoot').innerHTML.includes('Player 2')&&!$('modalRoot').innerHTML.includes('Best of legs'),'dedicated solo setup');
 check($('profile0').value==='','no automatically selected player');
 $('startScore').value='301';
 $('newForm').events.submit({preventDefault(){}});
 check(state.demo,'no unnamed practice begins');
 $('profile0').value=b.id;
 $('newForm').events.submit({preventDefault(){}});
 check(state.practice&&state.players.length===1&&state.players[0].id===b.id&&state.best===null,'named practice starts');
 check($('playTitle').textContent==='Practice mode'&&$('forfeitBtn').textContent==='End practice','practice layout');
 check(receiveCameraDart('T20',[0,0]),'camera draft supported');
 add('T20');add('T20');confirm();
 check(state.players[0].remaining===121&&state.active===0,'same active player after visit');
 add('T20');add('T11');add('D14');confirm();
 check(state.legFinished&&!state.matchOver&&state.players[0].legs===1,'checkout completes leg not session');
 nextLeg();check(state.leg===2&&state.players[0].remaining===301,'next practice leg resets score');
 for(let i=0;i<3;i++){add('T20');add('T20');add('T20');confirm();add('T20');add('T11');add('D14');confirm();check(state.legFinished&&!state.matchOver,'unlimited practice');nextLeg()}
 add('S1');$('forfeitBtn').events.click();
 check($('modalRoot').innerHTML.includes('Ciaran')&&!$('modalRoot').innerHTML.includes('Forfeiting player'),'end practice confirmation');
 $('endPracticeConfirm').events.click();
 check(state.matchOver&&state.outcome.type==='practice-ended'&&state.pending.length===0,'end session cleanly');
 check(profileDays(b.id)[0].maxes===4&&profileDays(b.id)[0].checkout===121&&profileDays(b.id)[0].legs===4,'practice scoring stats');
 check(profileDays(a.id).length===0&&heatCounts(a.id).total===0&&heatCounts(b.id).total===24,'player stats and heatmap isolation');
 check(matchResults(b.id).wins===0&&matchResults(b.id).losses===0&&matchResults(b.id).forfeits===0,'not a competitive outcome');
 check($('fullHistory').innerHTML.includes('Practice ended')&&$('fullHistory').innerHTML.includes('Practice · 301'),'history distinguishes practice');
 `,c);
 const d=env();vm.runInContext(code,d);
 vm.runInContext(`
 if(!state.practice||!state.matchOver||state.outcome.type!=='practice-ended'||state.players[0].legs!==4)throw Error('practice reload');
 $('practiceBtn').events.click();$('profile0').value='__new__';$('profile0').events.change();$('name0').value='Guest';$('startScore').value='701';$('newForm').events.submit({preventDefault(){}});
 if(state.players[0].name!=='Guest'||state.game!==701||db.profiles.length!==3)throw Error('new practice profile');
 $('newGameBtn').events.click();$('profile0').value=db.profiles[0].id;$('profile1').value=db.profiles[1].id;$('startScore').value='501';$('bestOf').value='3';$('newForm').events.submit({preventDefault(){}});
 if(state.practice||state.players.length!==2||state.best!==3)throw Error('competitive mode regression');
 `,d);
});
