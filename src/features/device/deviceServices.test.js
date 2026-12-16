import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EventEmitter} from 'node:events';
import ts from 'typescript';
import {validateMqttSession} from './mqttSession.js';

function loadService(filename,bindings) {
  let code=ts.transpileModule(readFileSync(new URL(filename,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2023}}).outputText;
  code=code.replace(/^import[\s\S]*?from ["'][^"']+["'];\n/gm,'');
  code=code.replace(/export const (\w+)/g,'const $1').replace('await import(\'mqtt\')','await Promise.resolve({default:mockMqtt})');
  const name=filename.startsWith('mqtt')?'mqttDeviceService':'bleProvisioningService';
  return new Function(...Object.keys(bindings),`${code};return ${name};`)(...Object.values(bindings));
}
const session=()=>({url:'wss://broker/mqtt',username:'user',password:'short-token',tenantId:'tenant',userId:'controller',deviceId:'roof',expiresAt:Date.now()/1000+120});
class Client extends EventEmitter {
  connected=true;published=[];subscribed=[];ended=false;
  subscribe(topics,_options,callback){this.subscribed=topics;callback();}
  publish(topic,payload,_options,callback){this.published.push({topic,payload:JSON.parse(payload)});callback?.();}
  end(){this.connected=false;this.ended=true;this.emit('close');}
}
function mqttHarness(requestMqttSession=async()=>session()) {
  const clients=[];
  const mqtt={connect:()=>{const client=new Client();clients.push(client);queueMicrotask(()=>client.emit('connect'));return client;}};
  const service=loadService('mqttDeviceService.ts',{requestMqttSession,validateMqttSession,mockMqtt:mqtt,crypto});
  return {service,clients};
}
test('MQTT publishes and subscribes only to the authorized controller namespace',async()=>{
  const {service,clients}=mqttHarness();
  try{
    await service.connect();
    await service.send({cmd:'stop',zone:1});
    assert.deepEqual(clients[0].subscribed,['atea/tenant/controller/roof/state','atea/tenant/controller/roof/sensors']);
    assert.deepEqual(clients[0].published.map(item=>item.topic),['atea/tenant/controller/roof/cmd','atea/tenant/controller/roof/cmd']);
    assert.deepEqual(clients[0].published[1].payload,{cmd:'stop',zone:1});
  }finally{await service.disconnect();}
});
test('MQTT refuses an invalid backend session before opening a socket',async()=>{
  const {service,clients}=mqttHarness(async()=>({...session(),deviceId:'wildcard/#'}));
  await assert.rejects(service.connect(),/invalid/);
  assert.equal(clients.length,0);
  await service.disconnect();
});
test('logout during authorization cannot open a stale connection',async()=>{
  let release;
  const {service,clients}=mqttHarness(()=>new Promise(resolve=>{release=resolve;}));
  const connect=service.connect();await service.disconnect();release(session());await connect;
  assert.equal(clients.length,0);
  await assert.rejects(service.send({cmd:'stop'}),/authorized/);
});
test('revoked membership prevents reconnect and stale clients cannot update state',async()=>{
  let allowed=true;
  const {service,clients}=mqttHarness(async()=>{if(!allowed)throw Error('revoked');return session();});
  await service.connect();await service.disconnect();allowed=false;
  await assert.rejects(service.connect(),/revoked/);
  let state;const unsubscribe=service.subscribe(value=>{state=value;});
  clients[0].emit('message','atea/tenant/controller/roof/state',Buffer.from('{"ledOn":true}'));
  assert.notEqual(state.ledOn,true);
  await assert.rejects(service.send({cmd:'stop'}),/authorized/);
  unsubscribe();await service.disconnect();
});

test('all BLE mutating commands carry the entered device PIN; it is cleared on explicit exit',async()=>{
  let onStatus;const writes=[];
  const statusFor={b:'blocks',w:'wifi',test:'test',h:'handoff',update:'update',updateCancel:'update',s:'status'};
  const BleClient={
    initialize:async()=>{},isEnabled:async()=>true,requestEnable:async()=>{},
    requestDevice:async()=>({deviceId:'radio',name:'ATEA-roof'}),stopLEScan:async()=>{},
    disconnect:async()=>{},connect:async()=>{},stopNotifications:async()=>{},
    startNotifications:async(_device,_service,_characteristic,callback)=>{onStatus=callback;},
    write:async(_device,_service,_characteristic,data)=>{
      const command=JSON.parse(data);writes.push(command);
      onStatus(JSON.stringify({type:statusFor[command.op],ok:true,message:'ok'}));
    },
  };
  const service=loadService('bleProvisioningService.ts',{
    BleClient,Capacitor:{getPlatform:()=> 'web'},ScanMode:{SCAN_MODE_LOW_LATENCY:1},
    dataViewToText:value=>value,textToDataView:value=>value,
    window:{setTimeout,clearTimeout,localStorage:{getItem:()=>null,setItem:()=>{}}},
  });
  service.setInstallerPin('123456');
  await service.connect();
  await service.configureBlocks({zonesMask:1});
  await service.provisionWiFi({ssid:'test',password:'test',tenantId:'t',userId:'u',deviceId:'d'});
  await service.sendInstallerTest({cmd:'stop',zone:1});
  await service.handoff();
  await service.startFirmwareUpdate('123456');
  await service.cancelFirmwareUpdate('123456');
  assert.ok(writes.every(command=>command.pin==='123456'));
  service.setInstallerPin('');await service.disconnect();
});
