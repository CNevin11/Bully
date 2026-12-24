// Local, dependency-free colour/geometry proposal. Never accepts calibration.
// Detect red/green ring components, hypothesize ellipses, then refine a
// projective two-ring template against image pixels. The number 20 must be
// verified by the user: alternating colours repeat every two sectors.
import {LANDMARKS,fitHomography,project} from './geometry.js';

const TAU=2*Math.PI, DEG=Math.PI/180;
function colorMask(data,w,h){
 const m=new Int8Array(w*h);
 for(let i=0,j=0;i<m.length;i++,j+=4){
  const r=data[j],g=data[j+1],b=data[j+2];
  if(r>54&&r-g>Math.max(17,r*.20,(g-b)*1.15)&&r-b>Math.max(13,r*.16))m[i]=1;
  else if(g>42&&g-r>Math.max(8,g*.07)&&g-b>Math.max(12,g*.10))m[i]=-1;
 }return m;
}
function components(mask,w,h){
 const seen=new Uint8Array(mask.length),stack=new Int32Array(mask.length),out=[];
 for(let i=0;i<mask.length;i++){
  if(seen[i]||!mask[i])continue;
  let head=0,tail=1,sx=0,sy=0,minX=w,maxX=0,minY=h,maxY=0;stack[0]=i;seen[i]=1;
  const col=mask[i];
  while(head<tail){
   const j=stack[head++],x=j%w,y=(j-x)/w;sx+=x;sy+=y;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   for(const k of [x>0?j-1:-1,x<w-1?j+1:-1,y>0?j-w:-1,y<h-1?j+w:-1])if(k>=0&&!seen[k]&&mask[k]===col){seen[k]=1;stack[tail++]=k}
  }
  if(tail>=Math.max(5,w*h*.000009)&&tail<w*h*.035&&Math.max(maxX-minX,maxY-minY)<Math.min(w,h)*.36)out.push({x:sx/tail,y:sy/tail,n:tail,col});
 }
 return out.sort((a,b)=>b.n-a.n).slice(0,100);
}
function solve(A,b){
 const M=A.map((r,i)=>[...r,b[i]]);
 for(let k=0;k<b.length;k++){
  let l=k;for(let j=k+1;j<b.length;j++)if(Math.abs(M[j][k])>Math.abs(M[l][k]))l=j;
  if(Math.abs(M[l][k])<1e-9)return null;
  [M[l],M[k]]=[M[k],M[l]];const v=M[k][k];for(let i=k;i<=b.length;i++)M[k][i]/=v;
  for(let j=0;j<b.length;j++)if(j!==k){const t=M[j][k];for(let i=k;i<=b.length;i++)M[j][i]-=t*M[k][i]}
 }return M.map(r=>r[b.length]);
}
function ellipse(points,w,h){
 const scale=Math.max(w,h),cx=w/2,cy=h/2,rows=points.map(p=>{const x=(p.x-cx)/scale,y=(p.y-cy)/scale;return[x*x,x*y,y*y,x,y]});
 const A=Array.from({length:5},()=>Array(5).fill(0)),B=Array(5).fill(0);
 for(const row of rows)for(let j=0;j<5;j++){B[j]+=row[j];for(let k=0;k<5;k++)A[j][k]+=row[j]*row[k]}
 const z=solve(A,B);if(!z)return null;
 const [a,b,c,d,e]=z,det=4*a*c-b*b;if(det<=1e-9)return null;
 const x=(b*e-2*c*d)/det,y=(b*d-2*a*e)/det,k=1-a*x*x-b*x*y-c*y*y-d*x-e*y;
 const theta=.5*Math.atan2(b,a-c),u=(a+c)/2+Math.hypot((a-c)/2,b/2),v=(a+c)/2-Math.hypot((a-c)/2,b/2);
 if(k/u<=0||k/v<=0)return null;
 // Component centers fall around 166 mm; expand ellipse to the outer wire.
 const f=170/165.5,ru=Math.sqrt(k/u)*scale*f,rv=Math.sqrt(k/v)*scale*f,C=Math.cos(theta),S=Math.sin(theta);
 const X=x*scale+cx,Y=y*scale+cy;
 if(!Number.isFinite(ru+rv)||Math.min(ru,rv)<Math.min(w,h)*.13||Math.max(ru,rv)>Math.max(w,h)*.76||Math.min(ru,rv)/Math.max(ru,rv)<.38||X<0||X>w||Y<0||Y>h)return null;
 return [X,Y,ru*C*C+rv*S*S,(ru-rv)*C*S,(ru-rv)*C*S,ru*S*S+rv*C*C,0,0];
}
// Coordinates are normalized by double diameter radius; y positive down.
function map(p,x,y){const q=1+p[6]*x+p[7]*y;return [p[0]+(p[2]*x+p[3]*y)/q,p[1]+(p[4]*x+p[5]*y)/q]}
function rotate(p,t){const c=Math.cos(t),s=Math.sin(t);return [p[0],p[1],p[2]*c+p[3]*s,-p[2]*s+p[3]*c,p[4]*c+p[5]*s,-p[4]*s+p[5]*c,p[6]*c+p[7]*s,-p[6]*s+p[7]*c]}
function support(p,comps){
 const d=p[2]*p[5]-p[3]*p[4];if(Math.abs(d)<1)return -1;
 const outer=new Set(),inner=new Set();let error=0;
 for(const c of comps){const dx=c.x-p[0],dy=c.y-p[1],x=(p[5]*dx-p[3]*dy)/d,y=(-p[4]*dx+p[2]*dy)/d,r=Math.hypot(x,y),bin=Math.floor((Math.atan2(y,x)+Math.PI)/TAU*24);if(Math.abs(r-.974)<.10){outer.add(bin);error+=Math.abs(r-.974)}else if(Math.abs(r-.608)<.085){inner.add(bin);error+=Math.abs(r-.608)}}
 return outer.size+inner.size*.9-error*.7;
}
// Use both scoring rings' component centroids to infer perspective from
// an approximate ellipse. Refit only matched, correctly coloured sectors.
function matchCentroids(p,comps){
 const rad=Math.sqrt(Math.abs(p[2]*p[5]-p[3]*p[4])),pairs=[],used=new Set();
 for(const r of [165.3/170,103.0/170])for(let i=0;i<20;i++){
  const a=i*18*DEG,x=r*Math.sin(a),y=-r*Math.cos(a),target=map(p,x,y),col=i%2?-1:1;
  let best=null,dist=rad*.145;
  for(let j=0;j<comps.length;j++){const c=comps[j];if(c.col!==col||used.has(j))continue;const d=Math.hypot(c.x-target[0],c.y-target[1]);if(d<dist){dist=d;best=j}}
  if(best!==null){used.add(best);pairs.push({image:[x,y],board:[comps[best].x,comps[best].y]})}
 }
 if(pairs.length<18)return null;
 try{
  let H=fitHomography(pairs);
  const subset=pairs.filter(({image,board})=>{const q=project(H,image);return Math.hypot(q[0]-board[0],q[1]-board[1])<rad*.055});
  if(subset.length>=16)H=fitHomography(subset);
  const [a,b,c,d,e,f,g,h]=H;
  return [c,f,a-c*g,b-c*h,d-f*g,e-f*h,g,h];
 }catch{return null}
}
const samples=[];
for(let i=0;i<20;i++){
 const col=i%2?-1:1;
 for(const off of [-7.8,-5,-2,2,5,7.8]){const a=(i*18+off)*DEG,x=Math.sin(a),y=-Math.cos(a);
  for(const [r,weight,expected] of [[.967,1,col],[.986,.8,col],[.953,.35,col],[.995,.35,col],[.601,1,col],[.619,.8,col],[.587,.35,col],[.627,.35,col],[.936,.65,0],[1.015,.65,0],[.568,.65,0],[.646,.65,0],[.946,.25,0],[1.006,.25,0],[.579,.25,0],[.636,.25,0]])samples.push([r*x,r*y,weight,expected]);
 }
}
const weightTotal=samples.reduce((s,p)=>s+p[2],0);
function evaluate(p,mask,w,h,details=false){
 if(Math.abs(p[6])+Math.abs(p[7])>.43||p[2]*p[5]-p[3]*p[4]<100)return details?null:-Infinity;
 let score=0,outer=0,inner=0,no=0,ni=0,opposite=0;
 for(const [x,y,weight,expected] of samples){
  const [u,v]=map(p,x,y),ix=Math.round(u),iy=Math.round(v);
  if(ix<0||ix>=w||iy<0||iy>=h){score-=weight;continue}
  const value=mask[iy*w+ix];
  score+=weight*(expected?(value===expected?1:value===-expected?-.8:-.4):(value===0?1:-.9));
  if(details&&expected){const r=Math.hypot(x,y);if(r>.8){no++;if(value===expected)outer++}else{ni++;if(value===expected)inner++}if(value===-expected)opposite++}
 }
 return details?{score:score/weightTotal,outer:outer/Math.max(no,1),inner:inner/Math.max(ni,1),opposite:opposite/Math.max(no+ni,1)}:score/weightTotal;
}
function refine(start,mask,w,h){
 let p=[...start],best=evaluate(p,mask,w,h);
 const size=Math.sqrt(Math.abs(p[2]*p[5]-p[3]*p[4]));
 for(const step of [.055,.028,.014,.007,.0035])for(let pass=0;pass<3;pass++){
  let improved=false;
  for(let i=0;i<8;i++)for(const direction of [-1,1]){
   const q=[...p];q[i]+=direction*step*(i<6?size:1);const s=evaluate(q,mask,w,h);
   if(s>best+1e-6){p=q;best=s;improved=true}
  }
  if(!improved)break;
 }
 return p;
}
export function proposalTop(proposal,rotation=0){const p=rotate(proposal.transform,rotation*18*DEG),q=map(p,0,-.974);return [q[0]*proposal.scaleX,q[1]*proposal.scaleY]}
export function pointsFromProposal(proposal,rotation=0){
 const p=rotate(proposal.transform,rotation*18*DEG);
 return LANDMARKS.map(l=>{const q=map(p,l.point[0]/170,-l.point[1]/170);return [q[0]*proposal.scaleX,q[1]*proposal.scaleY]});
}
export function proposeCalibration(data,w,h,originalWidth=w,originalHeight=h){
 if(!data||data.length!==w*h*4||Math.min(w,h)<100)return null;
 const mask=colorMask(data,w,h),comps=components(mask,w,h);if(comps.length<15)return null;
 let seed=7203;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
 const candidates=[];
 function consider(p){if(!p)return;const s=support(p,comps);if(s<13)return;
  // Retain near-distinct geometries, not hundreds of slightly different duplicates.
  const near=candidates.findIndex(c=>Math.hypot(c.p[0]-p[0],c.p[1]-p[1])<8&&Math.hypot(c.p[2]-p[2],c.p[5]-p[5])<12&&Math.abs(c.p[3]-p[3])<10);
  if(near>=0){if(candidates[near].s>=s)return;candidates.splice(near,1)}
  candidates.push({p,s});candidates.sort((a,b)=>b.s-a.s);if(candidates.length>18)candidates.pop();
 }
 for(let k=0;k<1800;k++){
  const pool=k%3===0?Math.min(comps.length,24):k%3===1?Math.min(comps.length,42):comps.length,ids=new Set();
  while(ids.size<5)ids.add(rnd(pool));consider(ellipse([...ids].map(i=>comps[i]),w,h));
 }
 if(!candidates.length)return null;
 const oriented=[];
 for(const {p} of candidates){
  let best=-Infinity,selected;
  for(let a=-18;a<18;a+=3){const q=rotate(p,a*DEG);for(const candidate of [q,matchCentroids(q,comps)]){if(!candidate)continue;const s=evaluate(candidate,mask,w,h);if(s>best){best=s;selected=candidate}}}
  oriented.push({p:selected,s:best});
 }
 oriented.sort((a,b)=>b.s-a.s);
 let best=null;
 for(const candidate of oriented.slice(0,5)){
  const p=refine(candidate.p,mask,w,h),metrics=evaluate(p,mask,w,h,true);if(metrics&&(!best||metrics.score>best.metrics.score))best={p,metrics};
 }
 if(!best||best.metrics.outer<.57||best.metrics.inner<.53||best.metrics.opposite>.20||best.metrics.score<.48)return null;
 const proposal={transform:best.p,scaleX:originalWidth/w,scaleY:originalHeight/h,metrics:best.metrics};
 const points=pointsFromProposal(proposal);
 if(points.some(([x,y])=>!Number.isFinite(x+y)||x<0||x>=originalWidth||y<0||y>=originalHeight))return null;
 return {...proposal,points};
}
