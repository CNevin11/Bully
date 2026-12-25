import test from 'node:test';
import assert from 'node:assert/strict';
import {diff,findChange,rgbaToGray,signature,patchDifference} from '../src/vision.js';
test('no change and uniform exposure shift do not emit a candidate',()=>{const f=new Uint8Array(10000).fill(100);assert.equal(findChange(f,f,100,100).kind,'none');assert.notEqual(findChange(f,new Uint8Array(10000).fill(130),100,100).kind,'candidate')});
test('synthetic stable elongated component yields two endpoints; not a verified tip',()=>{const a=new Uint8Array(10000).fill(150),b=a.slice();for(let x=20;x<=68;x++)for(let y=50;y<52+(x>57?4:0);y++)b[y*100+x]=45;const c=findChange(a,b,100,100);assert.equal(c.kind,'candidate');assert.ok(c.endpoint[0]<=22);assert.ok(c.alternative[0]>=66);assert.ok(c.span>40)});
test('large occlusion is withheld',()=>{const a=new Uint8Array(10000).fill(120),b=a.slice();for(let i=0;i<3000;i++)b[i]=0;assert.equal(findChange(a,b,100,100).kind,'blocked')});
test('frame dimensions must match',()=>assert.throws(()=>diff(new Uint8Array(5),new Uint8Array(6))));
test('gray conversion and fixed-reference patch compare',()=>{const g=rgbaToGray(new Uint8Array([255,255,255,255,0,0,0,255]));assert.deepEqual([...g],[255,0]);const a=new Uint8Array(400).fill(100);const p=signature(a,20,20,[[10,10]]);assert.equal(patchDifference(p,p),0);const b=a.slice();for(let i=7;i<14;i++)for(let j=7;j<14;j++)b[i*20+j]=(i+j)%2?20:230;assert.ok(patchDifference(p,signature(b,20,20,[[10,10]]))>16)});

test('thin and low-contrast synthetic darts below the old global threshold are detected locally',()=>{
 const w=520,h=520,a=new Uint8Array(w*h).fill(120),b=a.slice();
 for(let x=200;x<225;x++)for(let y=220;y<222;y++)b[y*w+x]=100;
 assert.equal(diff(a,b).fraction,0);const c=findChange(a,b,w,h);
 assert.equal(c.kind,'candidate');assert.ok(c.fraction<.00035);assert.equal(c.componentPixels,50);
});
test('isolated sensor speckles are not a coherent dart',()=>{
 const w=520,h=520,a=new Uint8Array(w*h).fill(120),b=a.slice();
 for(let x=12;x<510;x+=23)for(let y=12;y<510;y+=23)b[y*w+x]=80;
 assert.equal(findChange(a,b,w,h).kind,'none');
});
test('two distinct strong changes are flagged for individual review instead of silent auto-drafting',()=>{
 const w=520,h=520,a=new Uint8Array(w*h).fill(120),b=a.slice();
 for(const [x0,y0] of [[140,145],[280,250]])for(let x=x0;x<x0+36;x++)for(let y=y0;y<y0+2;y++)b[y*w+x]=60;
 const c=findChange(a,b,w,h);assert.equal(c.kind,'candidate');assert.equal(c.multiple,true);
});

test('compact shadow or focus patch is not an automatic dart candidate',()=>{
 const w=100,h=100,a=new Uint8Array(w*h).fill(120),b=a.slice();for(let y=40;y<54;y++)for(let x=40;x<54;x++)b[y*w+x]=76;
 assert.equal(findChange(a,b,w,h).kind,'uncertain');
});

test('rejected shadow toggles without hiding a new visible dart in that area',async()=>{
 const {rejectedReference,rememberRejected,forgetAcceptedChange}=await import('../src/vision.js');
 const w=100,h=100,a=new Uint8Array(w*h).fill(120),b=a.slice();
 for(let y=40;y<60;y++)for(let x=40;x<60;x++)b[y*w+x]=80;
 const model=rememberRejected(a,b);
 assert.equal(findChange(rejectedReference(b,a,model),a,w,h).kind,'none');
 assert.equal(findChange(rejectedReference(a,b,model),b,w,h).kind,'none');
 const c=a.slice();for(let x=30;x<70;x++)for(let y=48;y<50+(x>60?3:0);y++)c[y*w+x]=200;
 assert.equal(findChange(rejectedReference(b,c,model),c,w,h).kind,'candidate');
 forgetAcceptedChange(b,c,model);
 const d=c.slice();for(let y=40;y<60;y++)for(let x=40;x<60;x++)if(c[y*w+x]===120)d[y*w+x]=80;
 assert.equal(findChange(rejectedReference(c,d,model),d,w,h).kind,'none');
 assert.equal(findChange(rejectedReference(d,c,model),c,w,h).kind,'none');
});
test('visually identical overlapping dart cannot produce a new change',()=>{
 const w=100,h=100,a=new Uint8Array(w*h).fill(120);
 for(let x=30;x<70;x++)for(let y=48;y<50;y++)a[y*w+x]=180;
 assert.equal(findChange(a,a.slice(),w,h).kind,'none');
});

test('near-wire refinement recovers faint shaft tip without lowering the incident gate',async()=>{
 const {estimateImpact}=await import('../src/vision.js');
 const w=100,h=100,a=new Uint8Array(w*h).fill(120),b=a.slice();
 for(let x=30;x<=70;x++)for(let y=50;y<52+(x>60?4:0);y++)b[y*w+x]=60;
 for(let x=20;x<30;x++)for(let y=50;y<52;y++)b[y*w+x]=103;
 const scoreAt=([x])=>({token:x<28?'T20':'T1',boundaryDistance:x<28?4:1});
 const c=findChange(a,b,w,h),estimate=estimateImpact(a,b,w,h,c,scoreAt);
 assert.equal(scoreAt(c.endpoint).token,'T1');
 assert.equal(estimate.result.token,'T20');
 assert.equal(estimate.threshold,15);
 assert.equal(estimate.caution,true);
 assert.deepEqual(estimate.alternatives,['T1','T20']);
 const unchanged=a.slice();assert.equal(estimateImpact(a,unchanged,w,h,findChange(a,unchanged,w,h),scoreAt),null);
});
test('a single relaxed threshold cannot override a score, and blocked changes cannot draft',async()=>{
 const {estimateImpact}=await import('../src/vision.js');
 const w=100,h=100,a=new Uint8Array(w*h).fill(120),b=a.slice();
 for(let x=30;x<=70;x++)for(let y=50;y<52+(x>60?4:0);y++)b[y*w+x]=60;
 for(let x=20;x<30;x++)for(let y=50;y<52;y++)b[y*w+x]=106;
 const scoreAt=([x])=>({token:x<28?'T20':'T1',boundaryDistance:1});
 assert.equal(estimateImpact(a,b,w,h,findChange(a,b,w,h),scoreAt).result.token,'T1');
 assert.equal(estimateImpact(a,b,w,h,{kind:'uncertain'},scoreAt),null);
});
test('fresh-frame majority is retained with explicit caution when the frozen frame disagrees',async()=>{
 const {consensusImpact}=await import('../src/vision.js');
 const observation=(token,x)=>({point:[x,0],result:{token,boundaryDistance:4},threshold:18,alternatives:[token],caution:false});
 const a=observation('T20',10),b=observation('T20',11),c=observation('T1',12);
 const estimate=consensusImpact([a,b,c],c);
 assert.equal(estimate.result.token,'T20');
 assert.deepEqual(estimate.evidence.votes,{T20:2,T1:1});
 assert.equal(estimate.evidence.review,true);
 assert.equal(consensusImpact([a,b,a],a).evidence.review,false);
 assert.equal(consensusImpact([a,b,c],null),null);
});

test('low contrast fallback requires two thresholds, an isolated shaft and a nonzero visible change',async()=>{
 const {findDartChange,estimateImpact,rejectedReference,rememberRejected}=await import('../src/vision.js');
 const w=150,h=150,a=new Uint8Array(w*h).fill(120),b=a.slice();
 for(let x=40;x<80;x++)for(let y=60;y<62+(x>73?2:0);y++)b[y*w+x]=104;
 assert.equal(findChange(a,b,w,h).kind,'none');
 const c=findDartChange(a,b,w,h);assert.equal(c.kind,'candidate');assert.equal(c.lowContrast,true);
 const e=estimateImpact(a,b,w,h,c,()=>({token:'S20',boundaryDistance:12}));assert.equal(e.caution,true);assert.equal(e.threshold,15);
 assert.equal(findDartChange(a,a,w,h).kind,'none');
 const compact=a.slice();for(let x=60;x<74;x++)for(let y=60;y<74;y++)compact[y*w+x]=104;
 assert.equal(findDartChange(a,compact,w,h).kind,'none');
 const noise=a.slice();for(let x=10;x<140;x+=13)for(let y=10;y<140;y+=13)noise[y*w+x]=104;
 assert.equal(findDartChange(a,noise,w,h).kind,'none');
 const model=rememberRejected(a,b);
 assert.equal(findDartChange(rejectedReference(b,a,model),a,w,h).kind,'none');
 assert.equal(findDartChange(rejectedReference(a,b,model),b,w,h).kind,'none');
});
