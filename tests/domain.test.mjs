import test from 'node:test';
import assert from 'node:assert/strict';
import {score,isDouble,validTokens,calculate,route} from '../src/domain.js';
test('180 counts 3 trebles and 170 checkout is a bull finish',()=>{assert.deepEqual(calculate(501,['T20','T20','T20']),{rem:321,total:180,result:'normal',terminal:-1});assert.deepEqual(calculate(170,['T20','T20','50']),{rem:0,total:170,result:'win',terminal:2})});
test('double-out busts and terminal behavior',()=>{for(const darts of [['S20','S19'],['S20','S20'],['T20']])assert.equal(calculate(40,darts).result,'bust');assert.equal(calculate(40,['D20','T20']).terminal,0);assert.equal(calculate(50,['50']).result,'win');assert.equal(calculate(40,['M','D20']).terminal,1)});
test('all legal results have correct sum, finish on double and respect available darts',()=>{for(let n=1;n<=3;n++)for(let remaining=2;remaining<=180;remaining++){const path=route(remaining,n);if(path){assert.ok(path.length<=n);assert.equal(path.reduce((sum,t)=>sum+score(t),0),remaining);assert.ok(isDouble(path.at(-1)));assert.equal(calculate(remaining,path).result,'win')}}assert.equal(route(169,3),null);assert.equal(route(60,1),null);assert.deepEqual(route(170,3),['T20','T20','50'])});
test('token representation preserves equal-valued distinct segments',()=>{assert.equal(validTokens.length,63);assert.equal(score('D6'),score('S12'));assert.equal(isDouble('D6'),true);assert.equal(isDouble('S12'),false)});

test('ranked checkout options use conventional 141 and recalculate with fewer darts',async()=>{
 const {checkoutRoutes}=await import('../src/domain.js');
 assert.deepEqual(checkoutRoutes(141,3)[0],['T20','T19','D12']);
 assert.equal(checkoutRoutes(141,3).length,3);
 assert.deepEqual(checkoutRoutes(81,2)[0],['T19','D12']);
 assert.deepEqual(checkoutRoutes(24,1),[['D12']]);
 assert.deepEqual(checkoutRoutes(40,3),[['D20']]);
 assert.deepEqual(checkoutRoutes(50,1),[['50']]);
 assert.deepEqual(checkoutRoutes(50,2),[['S18','D16'],['S10','D20'],['50']]);
 assert.deepEqual(checkoutRoutes(170,3),[['T20','T20','50']]);
 assert.deepEqual(checkoutRoutes(169,3),[]);
});
test('every possible double-out score is covered and each displayed route is legal and distinct',async()=>{
 const {checkoutRoutes}=await import('../src/domain.js');
 // Independent enumeration of reachable totals by number of darts.
 const hits=validTokens.filter(t=>t!=='M'),finishes=hits.filter(isDouble);
 const possible=[new Set(finishes.map(score))];
 for(let i=1;i<3;i++){const set=new Set(possible[i-1]);for(const subtotal of possible[i-1])for(const t of hits)set.add(subtotal+score(t));possible.push(set)}
 for(let n=1;n<=3;n++)for(let rem=2;rem<=180;rem++){
  const paths=checkoutRoutes(rem,n);
  assert.equal(paths.length>0,possible[n-1].has(rem),rem+' in '+n);
  assert.ok(paths.length<=3);
  const keys=new Set();
  for(const path of paths){
   assert.ok(path.length<=n&&path.every(t=>hits.includes(t)));
   assert.equal(calculate(rem,path).result,'win');
   assert.equal(calculate(rem,path).terminal,path.length-1);
   const key=path.slice(0,-1).sort().join(',')+'|'+path.at(-1);
   assert.ok(!keys.has(key));keys.add(key);
  }
 }
});
