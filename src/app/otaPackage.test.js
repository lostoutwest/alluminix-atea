import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectOtaPackage,verifyOtaResult,OTA_HARDWARE} from './otaPackage.js';
async function sample(change={}){
 const image=new Uint8Array(288);image[0]=0xe9;new DataView(image.buffer).setUint16(12,13,true);new DataView(image.buffer).setUint32(32,0xabcd5432,true);
 const sha=Buffer.from(await crypto.subtle.digest('SHA-256',image)).toString('hex');
 const meta={hardware:OTA_HARDWARE,version:'v1.2.3',size:image.length,sha256:sha,...change};
 const bytes=new Uint8Array(512+image.length);bytes.set(new TextEncoder().encode('ATEAOTA1\n'+JSON.stringify(meta)));bytes.set(image,512);
 return new Blob([bytes]);
}
test('checks a complete C6 application package',async()=>assert.equal((await inspectOtaPackage(await sample())).version,'v1.2.3'));
test('rejects wrong board, size and checksum',async()=>{for(const m of [{hardware:'other'},{size:9},{sha256:'0'.repeat(64)}])await assert.rejects(inspectOtaPackage(await sample(m)));});
test('does not confirm a different controller or old version',()=>{
 const before={deviceId:'roof1'};assert.throws(()=>verifyOtaResult(before,{deviceId:'roof2',firmware:'v2'},'v2'));
 assert.throws(()=>verifyOtaResult(before,{deviceId:'roof1',firmware:'v1'},'v2'));
 assert.equal(verifyOtaResult(before,{deviceId:'roof1',firmware:'v2'},'v2'),true);
});
