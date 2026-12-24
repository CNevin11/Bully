import test from 'node:test';
import assert from 'node:assert/strict';
import {diff,findChange,rgbaToGray,signature,patchDifference} from '../src/vision.js';
test('no change and uniform exposure shift do not emit a candidate',()=>{const f=new Uint8Array(10000).fill(100);assert.equal(findChange(f,f,100,100).kind,'none');assert.notEqual(findChange(f,new Uint8Array(10000).fill(130),100,100).kind,'candidate')});
test('synthetic stable elongated component yields two endpoints; not a verified tip',()=>{const a=new Uint8Array(10000).fill(150),b=a.slice();for(let x=20;x<=68;x++)for(let y=50;y<52+(x>57?4:0);y++)b[y*100+x]=45;const c=findChange(a,b,100,100);assert.equal(c.kind,'candidate');assert.ok(c.endpoint[0]<=22);assert.ok(c.alternative[0]>=66);assert.ok(c.span>40)});
test('large occlusion is withheld',()=>{const a=new Uint8Array(10000).fill(120),b=a.slice();for(let i=0;i<3000;i++)b[i]=0;assert.equal(findChange(a,b,100,100).kind,'blocked')});
test('frame dimensions must match',()=>assert.throws(()=>diff(new Uint8Array(5),new Uint8Array(6))));
test('gray conversion and fixed-reference patch compare',()=>{const g=rgbaToGray(new Uint8Array([255,255,255,255,0,0,0,255]));assert.deepEqual([...g],[255,0]);const a=new Uint8Array(400).fill(100);const p=signature(a,20,20,[[10,10]]);assert.equal(patchDifference(p,p),0);const b=a.slice();for(let i=7;i<14;i++)for(let j=7;j<14;j++)b[i*20+j]=(i+j)%2?20:230;assert.ok(patchDifference(p,signature(b,20,20,[[10,10]]))>16)});
