import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {mqttGrant} from '../../../supabase/functions/mqtt-session/grant.js';
function endpoint({approved=true,anonymous=false,member=true,status='installed',configured=true}={}) {
 const user={id:'user',is_anonymous:anonymous};
 const records={profiles:[{id:'user',approved}],controllers:[{id:'controller',tenant_id:'tenant',serial:'roof',status}],controller_memberships:member?[{controller_id:'controller',user_id:'user'}]:[]};
 const createClient=()=>({
  auth:{getUser:async token=>({data:{user:token==='valid'?user:null},error:token==='valid'?null:Error('invalid')})},
  from:table=>{
   let rows=records[table];
   const query={select:()=>query,eq:(key,value)=>{rows=rows.filter(row=>row[key]===value);return query;},limit:async()=>({data:rows,error:null}),single:async()=>({data:rows[0],error:rows.length===1?null:Error('missing')})};
   return query;
  },
 });
 const config={SUPABASE_URL:'https://test.supabase.co',SUPABASE_ANON_KEY:'public-test',MQTT_WSS_URL:'wss://broker/mqtt',MQTT_JWT_SECRET:configured?'a'.repeat(32):''};
 let handler;
 const Deno={env:{get:name=>config[name]},serve:fn=>{handler=fn;}};
 const source=readFileSync(new URL('../../../supabase/functions/mqtt-session/index.ts',import.meta.url),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2023}}).outputText.replace(/^import[^\n]+\n/gm,'');
 new Function('Deno','createClient','mqttGrant',code)(Deno,createClient,mqttGrant);
 return handler;
}
const request=(body={},token='valid')=>new Request('https://example.test/mqtt-session',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body)});
test('Edge Function issues a correctly signed and scoped short-lived JWT',async()=>{
 const response=await endpoint()(request({deviceId:'roof'}));assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'no-store');
 const session=await response.json();assert.equal(session.deviceId,'roof');
 const [header,body,signature]=session.password.split('.');
 const claims=JSON.parse(Buffer.from(body,'base64url'));
 assert.equal(claims.sub,'user');assert.equal(claims.aud,'atea-mqtt');
 assert.equal(claims.exp-claims.iat,120);
 assert.deepEqual(claims.permissions.publish,['atea/tenant/controller/roof/cmd']);
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode('a'.repeat(32)),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 assert.equal(await crypto.subtle.verify('HMAC',key,Buffer.from(signature,'base64url'),new TextEncoder().encode(`${header}.${body}`)),true);
});
test('Edge Function denies invalid identity, guests, approval and membership gaps',async()=>{
 for(const options of [{approved:false},{anonymous:true},{member:false},{status:'retired'}])
  assert.ok((await endpoint(options)(request())).status>=400);
 assert.equal((await endpoint()(request({},'invalid'))).status,401);
 assert.equal((await endpoint()(request({deviceId:'other'}))).status,403);
 assert.equal((await endpoint({configured:false})(request())).status,503);
});
