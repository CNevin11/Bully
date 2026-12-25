// Startup-only verification of board position against the confirmed frozen image.
// Exposure/contrast changes do not invalidate geometry. Search only a bounded
// translation and require spatially distributed wire patches to agree.
// This is a conservative heuristic, not a general camera-motion tracker.
const median=arr=>{const a=[...arr].sort((x,y)=>x-y);return a[Math.floor(a.length/2)]??0};
function templates(gray,w,h,anchors,r){
 const out=[],seen=new Set();
 for(const p of anchors){
  const x=Math.round(p[0]),y=Math.round(p[1]),key=x+','+y;
  if(seen.has(key)||x<r||y<r||x>=w-r||y>=h-r)continue;seen.add(key);
  const values=[];let sum=0,sum2=0;
  for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const v=gray[(y+dy)*w+x+dx];values.push(v);sum+=v;sum2+=v*v}
  const n=values.length,mean=sum/n,energy=sum2-sum*sum/n;
  if(energy/n<64)continue;out.push({x,y,values:Float32Array.from(values,v=>v-mean),energy});
 }return out;
}
function similarity(t,gray,w,h,dx,dy,r){
 const x=t.x+dx,y=t.y+dy;if(x<r||y<r||x>=w-r||y>=h-r)return null;
 let sum=0,sum2=0,cov=0,i=0;
 for(let j=-r;j<=r;j++)for(let k=-r;k<=r;k++){const v=gray[(y+j)*w+x+k];sum+=v;sum2+=v*v;cov+=v*t.values[i++]}
 const energy=sum2-sum*sum/i;return energy/i<25?-1:cov/Math.sqrt(t.energy*energy);
}
export function registerView(a,b,w,h,anchors,{radius=7,patchRadius=5}={}){
 if(a.length!==w*h||b.length!==a.length)throw Error('View dimensions changed');
 const ts=templates(a,w,h,anchors,patchRadius);
 if(ts.length<8)return{ok:false,reason:'Too few detailed board landmarks',anchors:ts.length};
 let best=null;
 for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
  const values=ts.map(t=>similarity(t,b,w,h,dx,dy,patchRadius)).filter(v=>v!==null);
  if(values.length<Math.max(8,ts.length*.65))continue;
  const quality=median(values),support=values.filter(v=>v>=.72).length/ts.length,score=quality*.70+support*.30;
  if(!best||score>best.score){best={dx,dy,quality,support,score,anchors:ts.length}}
 }
 if(!best)return{ok:false,reason:'Board landmarks outside matching area',anchors:ts.length};
 const limit=Math.max(1,radius-1),ok=best.quality>=.80&&best.support>=.68&&Math.abs(best.dx)<=limit&&Math.abs(best.dy)<=limit;
 return {...best,ok,reason:ok?'Landmarks match':Math.abs(best.dx)>limit||Math.abs(best.dy)>limit?'View moved outside the alignment range':'Landmarks do not agree'};
}

// Fit gain and offset from correspondences and compare only the aligned overlap.
// Useful to distinguish an apparent global exposure change from local changes.
export function alignedReference(a,b,w,h,dx,dy){
 let n=0,sx=0,sy=0,sxx=0,sxy=0;
 for(let y=8;y<h-8;y+=5)for(let x=8;x<w-8;x+=5){
  const u=x-dx,v=y-dy;if(u<0||v<0||u>=w||v>=h)continue;const p=a[v*w+u],q=b[y*w+x];n++;sx+=p;sy+=q;sxx+=p*p;sxy+=p*q;
 }
 const variance=n*sxx-sx*sx,gain=variance>1?Math.min(1.8,Math.max(.55,(n*sxy-sx*sy)/variance)):1,offset=n?(sy-gain*sx)/n:0;
 const gray=b.slice();
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=x-dx,v=y-dy;if(u>=0&&v>=0&&u<w&&v<h)gray[y*w+x]=Math.max(0,Math.min(255,Math.round(a[v*w+u]*gain+offset)))}
 return{gray,gain,offset};
}

// Continuous registration against an immutable empty-board image. Cache the
// landmark templates; search the last known neighbourhood before a wider
// search. All output coordinates remain in the approved calibration frame.
export class LiveRegistration {
 constructor(gray,w,h,anchors){
  this.reference=gray.slice();this.w=w;this.h=h;this.radius=5;
  this.templates=templates(gray,w,h,anchors,this.radius);this.dx=0;this.dy=0;
 }
 fit(gray){
  const {w,h,radius:r,templates:ts}=this;
  if(gray.length!==w*h)throw Error('Frame dimensions changed');
  if(ts.length<8)return {ok:false,reason:'Not enough visible wire detail',anchors:ts.length};
  const search=(cx,cy,range)=>{
   let best=null;
   for(let dy=Math.max(-10,cy-range);dy<=Math.min(10,cy+range);dy++)
    for(let dx=Math.max(-10,cx-range);dx<=Math.min(10,cx+range);dx++){
     const scores=ts.map(t=>similarity(t,gray,w,h,dx,dy,r)).filter(v=>v!==null);
     if(scores.length<Math.max(8,ts.length*.7))continue;
     const quality=median(scores),support=scores.filter(v=>v>=.65).length/ts.length;
     const score=.75*quality+.25*support-.0001*Math.hypot(dx-this.dx,dy-this.dy);
     if(!best||score>best.score)best={dx,dy,quality,support,score};
    }
   return best;
  };
  const good=m=>m&&m.quality>=.73&&m.support>=.64;
  let match=search(this.dx,this.dy,2);
  if(!good(match))match=search(0,0,10);
  if(!good(match))return {...match,ok:false,reason:'Board detail temporarily obscured or changed'};
  if(Math.abs(match.dx)>=10||Math.abs(match.dy)>=10)return {...match,ok:false,moved:true,reason:'Board movement outside correction range'};
  this.dx=match.dx;this.dy=match.dy;
  return {...match,ok:true};
 }
 normalize(gray,match){
  const {w,h,reference}=this,{dx,dy}=match;
  // Align incoming image to the fixed coordinate system, never the reverse.
  const aligned=new Uint8Array(gray.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const u=x+dx,v=y+dy;aligned[y*w+x]=u>=0&&u<w&&v>=0&&v<h?gray[v*w+u]:reference[y*w+x];
  }
  // Robust affine photometric fit. Fit on distributed board pixels, trim
  // residual outliers (new darts, shadows, occlusions) then refit.
  const pairs=[];
  for(let y=12;y<h-12;y+=7)for(let x=12;x<w-12;x+=7){
   const i=y*w+x,a=reference[i],b=aligned[i];if(a>8&&a<247&&b>8&&b<247)pairs.push([a,b]);
  }
  function fit(p){
   let n=p.length,sx=0,sy=0,sxx=0,sxy=0;
   for(const [a,b] of p){sx+=a;sy+=b;sxx+=a*a;sxy+=a*b;}
   const variance=n*sxx-sx*sx;
   if(n<40||variance/n/n<100)return {gain:1,offset:n?median(p.map(([a,b])=>b-a)):0};
   const gain=Math.max(.5,Math.min(2,(n*sxy-sx*sy)/variance));
   return {gain,offset:(sy-gain*sx)/n};
  }
  let light=fit(pairs);
  const good=pairs.filter(([a,b])=>Math.abs(b-a*light.gain-light.offset)<20);
  if(good.length>=pairs.length*.55)light=fit(good);
  if(Math.abs(light.gain-1)<.015&&Math.abs(light.offset)<2)return {...match,gray:aligned,...light};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*w+x,u=x+dx,v=y+dy;
   if(u<0||v<0||u>=w||v>=h)continue;
   aligned[i]=Math.max(0,Math.min(255,Math.round((aligned[i]-light.offset)/light.gain)));
  }
  return {...match,gray:aligned,...light};
 }
 process(gray){const match=this.fit(gray);return match.ok?this.normalize(gray,match):match;}
}
