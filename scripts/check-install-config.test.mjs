import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('./check-install-config.mjs',import.meta.url));
function run(extra={}){
  const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('VITE_')));
  return spawnSync(process.execPath,[script],{env:{...env,...extra},encoding:'utf8'});
}
test('distribution without installer configuration stops',()=>{
  assert.notEqual(run().status,0);
});
test('explicit local-only configuration can be packaged',()=>{
  assert.equal(run({VITE_INSTALLER_ACCESS_PIN:'123456'}).status,0);
});
test('partial cloud configuration stops rather than producing a broken cloud APK',()=>{
  assert.notEqual(run({VITE_INSTALLER_ACCESS_PIN:'123456',VITE_MQTT_URL:'wss://broker.example/mqtt'}).status,0);
});
test('complete cloud configuration passes without logging values',()=>{
  const privateValue='test-password-that-must-not-be-logged';
  const result=run({VITE_INSTALLER_ACCESS_PIN:'123456',VITE_MQTT_URL:'wss://broker.example/mqtt',VITE_MQTT_USERNAME:'app',VITE_MQTT_PASSWORD:privateValue,VITE_MQTT_TENANT_ID:'t1',VITE_MQTT_USER_ID:'u1',VITE_MQTT_DEVICE_ID:'display'});
  assert.equal(result.status,0);
  assert.equal((result.stdout+result.stderr).includes(privateValue),false);
});
