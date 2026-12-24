import test from 'node:test';
import assert from 'node:assert/strict';
import {proposeCalibration,pointsFromProposal} from '../src/auto-calibration.js';
import {LANDMARKS,inv3,project,calibrate} from '../src/geometry.js';
const W=720,H=540;
function fixture(params,{clutter=false,dim=false,tilted=false}={}){
 const [cx,cy,a,b,c,d,g,h]=params,transform=[a+cx*g,b+cx*h,cx,c+cy*g,d+cy*h,cy,g,h,1],inverse=inv3(transform);
 const data=new Uint8ClampedArray(W*H*4);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const [u,v]=project(inverse,[x,y]),r=Math.hypot(u,v)*170,ang=(Math.atan2(u,-v)*180/Math.PI+360)%360,sector=Math.floor((ang+9)/18)%20;
  const ring=(r>=162&&r<=170)||(r>=99.4&&r<=107.4);
  let rgb=r<6.35?[176,40,52]:r<15.9?[46,112,66]:r>192?[79,72,68]:r>170?[28,26,24]:ring?(sector%2?[46,120,67]:[184,41,43]):sector%2?[208,185,145]:[28,27,26];
  if(r>15.9&&r<170&&((ang+9)%18<.25||(ang+9)%18>17.75))rgb=[125,121,108];
  if(clutter&&((x<95&&y>110&&y<240)||(x>640&&y>320&&y<420)))rgb=[170,58,64];
  const variation=dim?.70+.14*x/W:1,noise=((x*13+y*17)%15)-7;
  const i=(y*W+x)*4;data[i]=rgb[0]*variation+noise;data[i+1]=rgb[1]*variation+noise;data[i+2]=rgb[2]*variation+noise;data[i+3]=255;
 }
 return {data,truth:LANDMARKS.map(l=>project(transform,[l.point[0]/170,-l.point[1]/170]))};
}
function error(points,truth){return Math.sqrt(points.reduce((s,p,i)=>s+(p[0]-truth[i][0])**2+(p[1]-truth[i][1])**2,0)/points.length)}
for(const {name,p,options} of [
 {name:'front-facing board',p:[360,270,205,0,0,205,0,0]},
 {name:'rotated and oblique board',p:[357,263,186,24,-18,203,.1,-.07]},
 {name:'dim board with distracting red objects',p:[380,271,207,12,7,181,.085,.045],options:{clutter:true,dim:true}}
]){
 test(name,()=>{const {data,truth}=fixture(p,options);const proposal=proposeCalibration(data,W,H,W*2,H*2);assert.ok(proposal,'proposal should be found');const points=proposal.points.map(p=>p.map(x=>x/2));const rms=error(points,truth);console.log(name,'RMS',rms.toFixed(2),'px',proposal.metrics);assert.ok(rms<6,'landmark RMS '+rms);assert.equal(pointsFromProposal(proposal,2).length,12);const fit=calibrate(proposal.points,W*2,H*2);assert.ok(fit.visible);});
}
test('non-board image is not accepted',()=>{let d=new Uint8ClampedArray(W*H*4);for(let i=0;i<d.length;i+=4){d[i]=180;d[i+1]=30;d[i+2]=40;d[i+3]=255}assert.equal(proposeCalibration(d,W,H),null)});
test('colour periodicity can be corrected with a two-sector shift',()=>{
 const t=36*Math.PI/180,c=Math.cos(t),s=Math.sin(t),r=190;
 const {data,truth}=fixture([360,270,r*c,-r*s,r*s,r*c,0,0]);
 const p=proposeCalibration(data,W,H);assert.ok(p);
 assert.ok(error(pointsFromProposal(p,2),truth)<6);
});
test('warm cream and dark sisal should not overwhelm red ring recognition',()=>{
 const {data,truth}=fixture([355,266,170,2,3,172,.02,-.02]);
 for(let i=0;i<data.length;i+=4){if(data[i]>170&&data[i+1]>140&&data[i+2]>100){data[i]=238;data[i+1]=202;data[i+2]=139;}else if(data[i]<45&&data[i+1]<45){data[i]=65;data[i+1]=45;data[i+2]=25;}}
 const p=proposeCalibration(data,W,H);assert.ok(p);assert.ok(error(p.points,truth)<6);
});
test('a single decorative outer ring is not enough for a proposal',()=>{
 const {data}=fixture([360,270,200,0,0,200,0,0]);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const r=Math.hypot(x-360,y-270)*170/200;if(r>64&&r<137){const i=(y*W+x)*4;data[i]=data[i+1]=data[i+2]=80}}
 assert.equal(proposeCalibration(data,W,H),null)
});
