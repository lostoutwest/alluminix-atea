import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMqttSession} from './mqttSession.js';
import {mqttGrant} from '../../../supabase/functions/mqtt-session/grant.js';
const user={id:'user'};
const profile={id:'user',approved:true};
const controller={id:'controller',tenant_id:'tenant',serial:'roof',status:'installed'};
const membership={user_id:'user',controller_id:'controller'};
test('broker grant is scoped to the selected controller and expires in two minutes',()=>{
 const grant=mqttGrant(user,profile,controller,membership,1000);
 assert.equal(grant.expiresAt,1120);
 assert.deepEqual(grant.claims.permissions,{publish:['atea/tenant/controller/roof/cmd'],subscribe:['atea/tenant/controller/roof/state','atea/tenant/controller/roof/sensors']});
});
test('guest, unapproved, revoked, suspended and cross-controller grants fail',()=>{
 for(const inputs of [
  [{...user,is_anonymous:true},profile,controller,membership],
  [user,{...profile,approved:false},controller,membership],
  [user,profile,controller,null],
  [user,profile,{...controller,status:'suspended'},membership],
  [user,profile,controller,{...membership,controller_id:'other'}],
  [user,profile,controller,{...membership,user_id:'other'}],
  [user,{...profile,id:'other'},controller,membership],
  [user,profile,{...controller,serial:'roof/+/cmd'},membership],
 ])assert.throws(()=>mqttGrant(...inputs));
});
test('topic identity stays stable across account changes',()=>{
 const first=mqttGrant(user,profile,controller,membership,1000);
 const second=mqttGrant({id:'new-user'},{id:'new-user',approved:true},controller,{...membership,user_id:'new-user'},1000);
 assert.equal(first.userId,second.userId);
 assert.notEqual(first.claims.sub,second.claims.sub);
});
test('client rejects unsafe topic segments, insecure brokers and expired or long-lived credentials',()=>{
 const valid={url:'wss://broker/mqtt',username:'user',password:'token',tenantId:'tenant',userId:'controller',deviceId:'roof',expiresAt:1120};
 assert.equal(validateMqttSession(valid,1000),valid);
 for(const patch of [{url:'ws://broker'}, {tenantId:'+'}, {deviceId:'a/#'}, {username:''}, {password:''}, {expiresAt:1000}, {expiresAt:1400}])
  assert.throws(()=>validateMqttSession({...valid,...patch},1000));
});
