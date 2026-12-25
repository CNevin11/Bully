import {SECTORS as ring} from './geometry.js';
export const score=t=>!t||t==='M'?0:t==='25'?25:t==='50'?50:(+t.slice(1))*(t[0]==='T'?3:t[0]==='D'?2:1);
export const isDouble=t=>!!t&&(t==='50'||t[0]==='D');
export const fmt=t=>t==='M'?'MISS':t==='50'?'BULL':t==='25'?'25':t;
export const validTokens=['M','25','50',...ring.flatMap(n=>['S'+n,'D'+n,'T'+n])];
export function calculate(before,arr){let rem=before,total=0;for(let i=0;i<arr.length;i++){const t=arr[i]?.token??arr[i];if(!t)break;const s=score(t);total+=s;rem-=s;if(rem<0||rem===1||(rem===0&&!isDouble(t)))return{rem:before,total,result:'bust',terminal:i};if(rem===0&&isDouble(t))return{rem:0,total,result:'win',terminal:i}}return{rem,total,result:'normal',terminal:-1}}
const routes=new Map();
const setupTokens=validTokens.filter(t=>t!=='M');
const byScore=new Map();
for(const t of setupTokens){const points=score(t);if(!byScore.has(points))byScore.set(points,[]);byScore.get(points).push(t)}
// Practical preferences, not a universal checkout chart: common doubles,
// simple singles, high trebles, and avoid bulls/doubles as setup darts.
const doubles=['D20','D16','D12','D18','D10','D8','D6','D4','D2','D14','D15','D13','D11','D9','D7','D5','D3','D1','D17','D19','50'];
const doubleCosts={D20:0,D16:.3,D12:2,D18:2.5,D10:3.5,D8:4,D14:5,D6:6.3,D4:6,D15:7,D13:8,D11:8,D9:9,D17:10,D19:10,D7:12,D5:13,D3:15,D2:16,D1:22,'50':24};
const finishCost=t=>doubleCosts[t];
function setupCost(t){
 if(t==='50'||t==='25')return 45;
 const n=+t.slice(1);
 return t[0]==='T'?2+(20-n)*.9:t[0]==='S'?(20-n)*.18:30+(20-n)*.3;
}
function routeCost(path){return finishCost(path.at(-1))+path.slice(0,-1).reduce((sum,t)=>sum+setupCost(t),0)}
function orderRoutes(a,b){return routeCost(a)-routeCost(b)||score(b[0])-score(a[0])||a.join(',').localeCompare(b.join(','))}
export function checkoutRoutes(rem,n){
 if(!Number.isInteger(rem)||!Number.isInteger(n)||n<1||rem>170||rem<2)return [];
 n=Math.min(n,3);const key=rem+'-'+n;if(routes.has(key))return routes.get(key);
 let ranked=[];
 for(let len=1;len<=n;len++){
  const candidates=[];
  for(const d of doubles){
   const target=rem-score(d);
   if(len===1&&target===0)candidates.push([d]);
   if(len===2)for(const a of byScore.get(target)||[])candidates.push([a,d]);
   if(len===3)for(const a of setupTokens)for(const b of byScore.get(target-score(a))||[])candidates.push([a,b,d]);
  }
  // Prefer the fewest darts. Don't pad a direct double or a short finish with
  // unnecessary throws. Exception: with 50 left, offer larger single targets
  // to set up D16 or D20 as alternatives to the smaller bull.
  if(candidates.length){
   ranked=candidates.sort(orderRoutes);
   if(rem===50&&n>=2)ranked=[['S18','D16'],['S10','D20'],['50']];
   break;
  }
 }
 const seen=new Set(),best=[];
 for(const path of ranked){
  // The same two scoring targets in reverse order aren't a new alternative.
  const signature=path.slice(0,-1).sort().join(',')+'|'+path.at(-1);
  if(seen.has(signature))continue;
  seen.add(signature);best.push(path);if(best.length===3)break;
 }
 routes.set(key,best);return best;
}
export function route(rem,n){return checkoutRoutes(rem,n)[0]||null}
