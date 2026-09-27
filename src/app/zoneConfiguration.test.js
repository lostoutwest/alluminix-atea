import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeZones,enabledZoneOptions} from './zoneConfiguration.js';
test('unnamed default is one enabled Zone 1',()=>{
  assert.deepEqual(enabledZoneOptions(normalizeZones()),[{index:0,name:'Zone 1'}]);
});
test('disabled channels are hidden without renumbering',()=>{
  const zones=normalizeZones([{name:'Dining',on:true},{name:'Unused',on:false},{name:'  ',on:true},{name:'Pool',on:false}]);
  assert.deepEqual(enabledZoneOptions(zones),[{index:0,name:'Dining'},{index:2,name:'Zone 3'}]);
});
test('a single renamed channel retains its physical index',()=>{
  assert.deepEqual(enabledZoneOptions(normalizeZones([{on:false},{name:'Lounge',on:true}])),[{index:1,name:'Lounge'}]);
});
test('all disabled remains empty',()=>{
  assert.deepEqual(enabledZoneOptions(normalizeZones(Array.from({length:4},()=>({on:false})))),[]);
});
test('legacy saved names are preserved',()=>{
  assert.equal(enabledZoneOptions(normalizeZones(null,['Courtyard']))[0].name,'Courtyard');
});
