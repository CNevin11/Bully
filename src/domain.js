import {SECTORS as ring} from './geometry.js';
export const score=t=>!t||t==='M'?0:t==='25'?25:t==='50'?50:(+t.slice(1))*(t[0]==='T'?3:t[0]==='D'?2:1);
export const isDouble=t=>!!t&&(t==='50'||t[0]==='D');
export const fmt=t=>t==='M'?'MISS':t==='50'?'BULL':t==='25'?'25':t;
export const validTokens=['M','25','50',...ring.flatMap(n=>['S'+n,'D'+n,'T'+n])];
export function calculate(before,arr){let rem=before,total=0;for(let i=0;i<arr.length;i++){const t=arr[i]?.token??arr[i];if(!t)break;const s=score(t);total+=s;rem-=s;if(rem<0||rem===1||(rem===0&&!isDouble(t)))return{rem:before,total,result:'bust',terminal:i};if(rem===0&&isDouble(t))return{rem:0,total,result:'win',terminal:i}}return{rem,total,result:'normal',terminal:-1}}
const routes=new Map();
const prefix=[...Array.from({length:20},(_,i)=>'T'+(20-i)),...Array.from({length:20},(_,i)=>'S'+(20-i)),...Array.from({length:20},(_,i)=>'D'+(20-i)),'25','50'];
const doubles=['D16','D20','D18','D12','D10','D8','D6','D4','D2','D1','D15','D14','D13','D11','D9','D7','D5','D3','D17','D19','50'];
export function route(rem,n){if(n<1||rem>170||rem<2)return null;let key=rem+'-'+n;if(routes.has(key))return routes.get(key);let best=null;for(let len=1;len<=n&&!best;len++){for(const d of doubles){if(len===1&&score(d)===rem){best=[d];break}if(len===2){const a=prefix.find(x=>score(x)+score(d)===rem&&rem-score(x)>1);if(a){best=[a,d];break}}if(len===3){for(const a of prefix){if(rem-score(a)<=1)continue;const b=prefix.find(x=>score(a)+score(x)+score(d)===rem&&rem-score(a)-score(x)>1);if(b){best=[a,b,d];break}}if(best)break}}}routes.set(key,best);return best}
