import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveDimmer} from './liveDimmer.js';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const led=brightness=>({cmd:'led',brightness});
test('slow transport skips stale levels and delivers final next',async()=>{
  const sent=[],release=[];
  const d=createLiveDimmer((c,f)=>{sent.push([c.brightness,f]);return new Promise(r=>release.push(r));},assert.fail,0);
  d.set(led(1));await tick();
  for(let i=2;i<100;i++)d.set(led(i));
  d.set(led(100),true);assert.deepEqual(sent,[[1,false]]);
  release.shift()();await tick();assert.deepEqual(sent,[[1,false],[100,true]]);
  release.shift()();await tick();d.dispose();
});
test('status does not pull back a drag or unsettled final value',async()=>{
  const d=createLiveDimmer(()=>{},assert.fail,0);
  d.set(led(120));await tick();assert.equal(d.acceptsStatus(10),false);
  d.set(led(130),true);await tick();assert.equal(d.acceptsStatus(10),false);
  assert.equal(d.acceptsStatus(130),true);d.dispose();
});
test('cancel drops pending values when switching controls',async()=>{
  const sent=[];let release;
  const d=createLiveDimmer(c=>{sent.push(c.brightness);return new Promise(r=>release=r);},assert.fail,0);
  d.set(led(10));await tick();d.set(led(200));d.cancel();release();await tick();
  assert.deepEqual(sent,[10]);d.dispose();
});
test('previews are rate limited and release bypasses the delay',async()=>{
  const sent=[];const d=createLiveDimmer((c,f)=>sent.push([c.brightness,f]),assert.fail,1000);
  d.set(led(10));await tick();d.set(led(20));await tick();assert.equal(sent.length,1);
  d.set(led(30),true);await tick();assert.deepEqual(sent,[[10,false],[30,true]]);d.dispose();
});
test('a failed send does not strand the final value',async()=>{
  const sent=[],errors=[];let reject;
  const d=createLiveDimmer(c=>{sent.push(c.brightness);if(sent.length===1)return new Promise((_,r)=>reject=r);},e=>errors.push(e.message),0);
  d.set(led(10));await tick();d.set(led(30),true);reject(new Error('disconnected'));await tick();
  assert.deepEqual(sent,[10,30]);assert.deepEqual(errors,['disconnected']);d.dispose();
});
