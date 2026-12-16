import { createClient } from 'npm:@supabase/supabase-js@2';
import { mqttGrant } from './grant.js';

const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info'};
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
const encode=(value:unknown)=>btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value)))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
Deno.serve(async request=>{
  if(request.method==='OPTIONS')return new Response(null,{headers:cors});
  if(request.method!=='POST')return reply(405,{error:'POST required'});
  const authorization=request.headers.get('Authorization') || '';
  if(!authorization.startsWith('Bearer '))return reply(401,{error:'Sign in required'});
  const url=Deno.env.get('SUPABASE_URL'), key=Deno.env.get('SUPABASE_ANON_KEY');
  const secret=Deno.env.get('MQTT_JWT_SECRET'), brokerUrl=Deno.env.get('MQTT_WSS_URL');
  if(!url||!key||!secret||new TextEncoder().encode(secret).length<32||!brokerUrl?.startsWith('wss://'))
    return reply(503,{error:'Secure broker sessions are not configured'});
  const client=createClient(url,key,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
  const {data:{user},error}=await client.auth.getUser(authorization.slice(7));
  if(error||!user||user.is_anonymous)return reply(401,{error:'Sign in required'});
  try{
    const body=await request.json();
    const {data:profile,error:profileError}=await client.from('profiles').select('id,approved').eq('id',user.id).single();
    if(profileError||!profile?.approved)return reply(403,{error:'Account approval required'});
    let query=client.from('controllers').select('id,tenant_id,serial,status');
    if(body.deviceId)query=query.eq('serial',body.deviceId);
    const {data:controllers,error:controllerError}=await query.limit(2);
    if(controllerError||controllers?.length!==1)return reply(403,{error:'Select one assigned controller'});
    const controller=controllers[0];
    const {data:membership,error:membershipError}=await client.from('controller_memberships').select('controller_id,user_id').eq('controller_id',controller.id).eq('user_id',user.id).single();
    if(membershipError)return reply(403,{error:'Controller membership required'});
    const grant=mqttGrant(user,profile,controller,membership);
    const signingKey=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const unsigned=`${encode({alg:'HS256',typ:'JWT'})}.${encode(grant.claims)}`;
    const signed=new Uint8Array(await crypto.subtle.sign('HMAC',signingKey,new TextEncoder().encode(unsigned)));
    const signature=btoa(String.fromCharCode(...signed)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
    return reply(200,{url:brokerUrl,username:user.id,password:`${unsigned}.${signature}`,
      tenantId:grant.tenantId,userId:grant.userId,deviceId:grant.deviceId,expiresAt:grant.expiresAt});
  }catch{return reply(403,{error:'Unable to authorize controller session'});}
});
