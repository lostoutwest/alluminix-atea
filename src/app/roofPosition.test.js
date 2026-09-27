import test from 'node:test';
import assert from 'node:assert/strict';
import {roofPosition} from './roofPosition.js';

test('measured feedback takes precedence over the requested target',()=>{
  assert.deepEqual(roofPosition({angle:160,feedback:32,moving:true}),{angle:32,estimated:false,moving:true});
});
test('timed controller live estimate drives the display',()=>{
  assert.deepEqual(roofPosition({angle:0,position:64,feedback:null,moving:true}),{angle:64,estimated:true,moving:true});
});
test('old firmware target is not presented as a moving position',()=>{
  assert.equal(roofPosition({angle:160,feedback:null,moving:true}),null);
});
test('stopped legacy position remains usable and values stay in range',()=>{
  assert.deepEqual(roofPosition({angle:40,moving:false}),{angle:40,estimated:true,moving:false});
  assert.equal(roofPosition({position:200,moving:false}).angle,160);
  assert.equal(roofPosition(undefined),null);
});
