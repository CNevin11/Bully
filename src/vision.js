// Low-cost, deterministic change-gate experiment. This measures visible changes,
// not necessarily thrown darts. No claim that the component endpoint is a tip.
export function rgbaToGray(rgba){const gray=new Uint8Array(rgba.length/4);for(let i=0,j=0;i<rgba.length;i+=4,j++)gray[j]=(rgba[i]*77+rgba[i+1]*150+rgba[i+2]*29)>>8;return gray}
// Median sampled exposure shift (histogram avoids sorting every frame).
export function diff(a,b,threshold=26){if(a.length!==b.length)throw Error('Frame dimensions changed');let n=0,total=0;const hist=new Uint32Array(511);for(let i=0;i<a.length;i+=17){hist[b[i]-a[i]+255]++;total++}let cum=0,offset=0;for(let i=0;i<hist.length;i++){cum+=hist[i];if(cum>Math.floor(total/2)){offset=i-255;break}}for(let i=0;i<a.length;i++)if(Math.abs((b[i]-a[i])-offset)>threshold)n++;return{fraction:n/a.length,offset,changed:n}}
export function findChange(a,b,w,h,threshold=18){if(a.length!==w*h||b.length!==a.length)throw Error('Invalid frame');const {fraction,offset,changed}=diff(a,b,threshold);if(fraction>.16||Math.abs(offset)>32)return{kind:'blocked',fraction};if(changed<8)return{kind:'none',fraction};const mask=new Uint8Array(w*h);for(let i=0;i<mask.length;i++)if(Math.abs((b[i]-a[i])-offset)>threshold)mask[i]=1;
// Connect fragmented changed pixels, but score each component from original pixels.
const dilated=new Uint8Array(mask.length);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;if(mask[i]||mask[i-1]||mask[i+1]||mask[i-w]||mask[i+w])dilated[i]=1}const seen=new Uint8Array(mask.length),components=[];for(let seed=0;seed<dilated.length;seed++){if(!dilated[seed]||seen[seed])continue;let queue=[seed],pts=[],head=0;seen[seed]=1;while(head<queue.length){let i=queue[head++],x=i%w,y=Math.floor(i/w);if(mask[i])pts.push([x,y]);for(const ni of [x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1])if(ni>=0&&dilated[ni]&&!seen[ni]){seen[ni]=1;queue.push(ni)}}if(pts.length>=8)components.push(pts)}
components.sort((a,b)=>b.length-a.length);const pts=components[0];if(!pts)return{kind:'none',fraction};if(pts.length>mask.length*.08)return{kind:'uncertain',fraction};const mx=pts.reduce((s,p)=>s+p[0],0)/pts.length,my=pts.reduce((s,p)=>s+p[1],0)/pts.length;let xx=0,xy=0,yy=0;for(const [x,y] of pts){xx+=(x-mx)**2;xy+=(x-mx)*(y-my);yy+=(y-my)**2}// Compact changes (e.g. a shadow patch or focus artifact) are not reliable
// evidence of a shaft. Retain them for human review rather than auto-drafting.
const eigenGap=Math.hypot(xx-yy,2*xy),major=(xx+yy+eigenGap)/2,minor=Math.max(0,(xx+yy-eigenGap)/2);if(major>0&&minor/major>.35)return{kind:'uncertain',fraction};const theta=.5*Math.atan2(2*xy,xx-yy),u=[Math.cos(theta),Math.sin(theta)];const ordered=pts.map(p=>({p,t:(p[0]-mx)*u[0]+(p[1]-my)*u[1]})).sort((a,b)=>a.t-b.t);const lo=ordered[0].t,hi=ordered.at(-1).t,span=hi-lo;if(span<6)return{kind:pts.length>=24?'uncertain':'none',fraction};const thickness=pts.length/Math.max(1,span);if(thickness<.55)return{kind:'none',fraction};const low=ordered.filter(p=>p.t<lo+span*.22).length,high=ordered.filter(p=>p.t>hi-span*.22).length;const endpoint=low<high?ordered[0].p:ordered.at(-1).p,other=low<high?ordered.at(-1).p:ordered[0].p;return{kind:'candidate',fraction,endpoint,alternative:other,componentPixels:pts.length,components:components.length,multiple:components.length>1&&components[1].length>=Math.max(24,pts.length*.4),span,ambiguous:Math.min(low,high)/Math.max(low,high)>.7||components.length>5}}
// Compare a small set of stationary patches around the outer scoring wire.
// This is a conservative pause check, not a proven motion tracker.
export function signature(gray,w,h,anchors){return anchors.map(([x,y])=>{const patch=[];const cx=Math.round(x),cy=Math.round(y);for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){const xx=Math.min(w-1,Math.max(0,cx+dx)),yy=Math.min(h-1,Math.max(0,cy+dy));patch.push(gray[yy*w+xx])}return patch})}
export function patchDifference(a,b){if(!a||!b||a.length!==b.length)return 1;const scores=a.map((p,i)=>{const q=b[i],mean=p.reduce((s,v)=>s+v,0)/p.length,mean2=q.reduce((s,v)=>s+v,0)/q.length;return p.reduce((s,v,j)=>s+Math.abs((v-mean)-(q[j]-mean2)),0)/p.length}).sort((x,y)=>x-y);return scores[Math.floor(scores.length/2)]||0}

// Require a persistent, spatially similar candidate across separate frames.
export function sameChange(a,b){
 if(!a||!b||a.kind!==b.kind||!['candidate','uncertain'].includes(a.kind))return false;
 if(a.kind==='uncertain')return Math.abs(a.fraction-b.fraction)<Math.max(.00008,a.fraction*.35);
 const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
 const direct=Math.max(dist(a.endpoint,b.endpoint),dist(a.alternative,b.alternative)),swapped=Math.max(dist(a.endpoint,b.alternative),dist(a.alternative,b.endpoint));
 return Math.min(direct,swapped)<=8&&Math.abs(a.componentPixels-b.componentPixels)<=Math.max(12,a.componentPixels*.5);
}

// A faint, coherent shaft may fall entirely below contrast 18. Only admit
// that fallback if two lower thresholds describe the same isolated, elongated
// change. The fresh-frame gate and the human visit confirmation still apply.
export function findDartChange(a,b,w,h){
 const primary=findChange(a,b,w,h);
 if(primary.kind!=='none')return primary;
 const faint=findChange(a,b,w,h,15);
 if(faint.kind!=='candidate'||faint.multiple||faint.span<12||faint.componentPixels<16||faint.fraction>.012)return primary;
 const relaxed=findChange(a,b,w,h,12);
 if(relaxed.kind!=='candidate'||relaxed.multiple||!sameChange(faint,relaxed))return primary;
 return {...faint,lowContrast:true};
}

// One per-visit model of explicitly rejected visual changes. Pixels retain the
// two observed appearances (e.g. shadow on/off), not an unconditional mask.
// Anything inconsistent with both appearances remains available to detection.
const clipByte=v=>Math.max(0,Math.min(255,Math.round(v)));
export function rejectedReference(base,frame,model){
 if(!model||model.anchor.length!==base.length||frame.length!==base.length)return base;
 const baseOffset=diff(model.anchor,base).offset,offset=diff(base,frame).offset;
 let reference=null;
 for(let i=0;i<base.length;i++){
  if(!model.mask[i])continue;
  const value=base[i]-baseOffset,a=model.before[i],b=model.after[i];
  const da=Math.abs(value-a),db=Math.abs(value-b);if(Math.min(da,db)>10)continue;
  const other=clipByte(base[i]+(da<=db?b-a:a-b));
  const current=frame[i]-offset;
  // Suppress only a known return/toggle, never an arbitrary difference.
  if(Math.abs(current-other)<=10&&Math.abs(current-base[i])>12){reference??=base.slice();reference[i]=other}
 }
 return reference||base;
}
export function rememberRejected(base,frame,prior){
 if(!base||!frame||base.length!==frame.length)return prior||null;
 const ref=rejectedReference(base,frame,prior),n=base.length;
 const model=prior?.anchor.length===n?prior:{anchor:base.slice(),mask:new Uint8Array(n),before:new Uint8Array(n),after:new Uint8Array(n)};
 const baseOffset=diff(model.anchor,base).offset,offset=diff(base,frame).offset;
 for(let i=0;i<n;i++)if(Math.abs(frame[i]-ref[i]-offset)>12){model.mask[i]=1;model.before[i]=clipByte(ref[i]-baseOffset);model.after[i]=clipByte(frame[i]-offset-baseOffset)}
 return model;
}
export function forgetAcceptedChange(base,frame,model){
 if(!model||!base||base.length!==frame.length)return;
 const ref=rejectedReference(base,frame,model),offset=diff(base,frame).offset;
 // Do not retain a rejected appearance for a pixel subsequently changed by an
 // accepted dart. Other rejected areas can still return without new prompts.
 for(let i=0;i<base.length;i++)if(model.mask[i]&&Math.abs(frame[i]-ref[i]-offset)>12)model.mask[i]=0;
}

// Refine a plausible dart near a wire at two independent contrast settings.
// Do not admit new events at the lower thresholds: this is tip refinement only.
const distance=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
function scoredEndpoint(c,scoreAt){
 if(c.kind!=='candidate'||c.multiple)return null;
 for(const [point,tail] of [[c.endpoint,c.alternative],[c.alternative,c.endpoint]]){
  const result=scoreAt(point);if(result.token&&result.token!=='M')return {point,tail,result};
 }
 return null;
}
export function estimateImpact(base,frame,w,h,candidate,scoreAt){
 const primary=scoredEndpoint(candidate,scoreAt);if(!primary)return null;
 const alternatives=[primary.result.token], refined=[];
 if(primary.result.boundaryDistance<=3){
  for(const threshold of [12,15]){
   const c=findChange(base,frame,w,h,threshold);
   if(c.kind!=='candidate'||c.multiple)continue;
   // Keep the same physical end of the dart, even if PCA swaps the endpoints.
   const [point,tail]=distance(c.endpoint,primary.point)<=distance(c.alternative,primary.point)?[c.endpoint,c.alternative]:[c.alternative,c.endpoint];
   if(distance(tail,primary.tail)>12||distance(point,primary.point)>20)continue;
   const result=scoreAt(point);if(!result.token||result.token==='M')continue;
   alternatives.push(result.token);
   const axis=[primary.point[0]-primary.tail[0],primary.point[1]-primary.tail[1]];
   const length=Math.hypot(...axis);
   const extension=length?((point[0]-primary.point[0])*axis[0]+(point[1]-primary.point[1])*axis[1])/length:0;
   refined.push({point,tail,result,extension,threshold});
  }
 }
 const agree=refined.length===2&&refined[0].result.token===refined[1].result.token&&distance(refined[0].point,refined[1].point)<=5;
 const useRefined=agree&&refined.every(r=>r.extension>=2)&&refined[1].result.token!==primary.result.token;
 const chosen=useRefined?refined[1]:primary;
 return {...chosen,threshold:useRefined||candidate.lowContrast?15:18,alternatives:[...new Set(alternatives)],
  caution:!!candidate.lowContrast||chosen.result.boundaryDistance<=2.5||alternatives.some(t=>t!==chosen.result.token)||candidate.ambiguous};
}
// Vote only across fresh frames; a frozen re-check is corroboration, not a vote.
export function consensusImpact(observations,verified){
 if(!verified)return null;
 const votes=observations.filter(Boolean),counts=new Map();
 for(const o of votes)counts.set(o.result.token,(counts.get(o.result.token)||0)+1);
 const ranked=[...counts].sort((a,b)=>b[1]-a[1]);
 const majority=ranked[0]&&ranked[0][1]>votes.length/2?ranked[0][0]:null;
 const matching=votes.filter(o=>o.result.token===majority);
 const chosen=majority&&majority!==verified.result.token?matching.reduce((best,o)=>distance(o.point,verified.point)<distance(best.point,verified.point)?o:best):verified;
 const tokens=[...new Set([...votes,verified].flatMap(o=>o.alternatives))];
 const evidence={votes:Object.fromEntries(counts),alternatives:tokens,contrastThreshold:chosen.threshold,
  boundaryDistance:chosen.result.boundaryDistance,review:!majority||majority!==verified.result.token||votes.some(o=>o.caution)||verified.caution||tokens.length>1};
 return {...chosen,evidence};
}
