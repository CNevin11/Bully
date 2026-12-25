// Visual persistence establishes a possible throw. Learned keypoints refine
// that event, not the number of darts. Low-confidence tips cannot create one.
import {diff,findDartChange} from './vision.js';
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function changedNear(base,gray,w,h,p,r=10){
 const offset=diff(base,gray,18).offset;
 let count=0;
 for(let y=Math.max(0,Math.floor(p[1]-r));y<=Math.min(h-1,Math.ceil(p[1]+r));y++)
  for(let x=Math.max(0,Math.floor(p[0]-r));x<=Math.min(w-1,Math.ceil(p[0]+r));x++)
   if((x-p[0])**2+(y-p[1])**2<=r*r&&Math.abs(gray[y*w+x]-base[y*w+x]-offset)>15)count++;
 return count;
}
// Never accept a weak model tip on its own. One-to-one matching is constrained
// to the NEW change; close old darts are not globally excluded.
export function chooseHybridImpact({base,frame,candidate,visual,tips,toLocal,prior=[]}){
 const {gray,w,h}=frame;
 if(candidate.kind!=='candidate'||candidate.multiple||!visual)return null;
 const accepted=[];
 for(const t of tips||[]){
  if(!t.result?.token||t.result.token==='M'||t.confidence<.35)continue;
  const local=toLocal(t.point),d=distance(local,visual.point),end=Math.min(distance(local,candidate.endpoint),distance(local,candidate.alternative));
  if(end>15||changedNear(base,gray,w,h,local)<4)continue;
  // A recently accepted tip can still have visible flight motion; suppress
  // proposals right on that tip. Visual fallback remains available for a real
  // tightly grouped new dart.
  if(prior.some(p=>distance(local,p)<2.5))continue;
  if(t.confidence<.80&&(d>10||t.result.token!==visual.result.token&&t.confidence<.60))continue;
  accepted.push({...t,local,d,rank:t.confidence-.012*d});
 }
 accepted.sort((a,b)=>b.rank-a.rank);
 const a=accepted[0],ambiguous=accepted[1]&&accepted[1].result.token!==a.result.token&&a.rank-accepted[1].rank<.08;
 if(a&&!ambiguous){
  const agree=a.result.token===visual.result.token;
  return {point:a.local,result:{...a.result,board:a.board},evidence:{...visual.evidence,model:'hybrid',source:'ai+visual',confidence:a.confidence,visualToken:visual.result.token,alternatives:[...new Set([a.result.token,visual.result.token,...(visual.evidence?.alternatives||[])])],review:!agree||a.confidence<.8||a.result.uncertain||!!visual.evidence?.review}};
 }
 return {...visual,evidence:{...visual.evidence,model:'hybrid',source:'visual-fallback',review:true}};
}
export function hybridBoardClear(empty,frame){
 if(!empty)return false;
 const d=diff(empty,frame.gray,18);
 // A missing AI tip is not clearance. Both the whole reference and residual
 // shape must agree; broad motion/occlusion and even faint shafts are blocked.
 if(Math.abs(d.offset)>32||d.fraction>=.003)return false;
 const change=findDartChange(empty,frame.gray,frame.w,frame.h);
 if(change.kind==='none')return true;
 // A small compression/focus residue around existing sisal holes is not a
 // landed shaft. Still require near identity at high contrast, and reject
 // coherent long/thick components even when their total area is tiny.
 const strong=diff(empty,frame.gray,30);
 if(d.fraction>=.0012||strong.fraction>=.00015)return false;
 return change.kind==='uncertain'||change.kind==='candidate'&&!change.multiple&&change.span<12&&change.componentPixels<24;
}
