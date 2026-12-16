import type { MqttClient } from 'mqtt';
import type { DeviceCommand, DeviceState, DeviceStateListener } from './device.types';
import { requestMqttSession } from '../auth/supabaseAuthService';
import { validateMqttSession } from './mqttSession.js';

type BrokerSession={url:string;username:string;password:string;tenantId:string;userId:string;deviceId:string;expiresAt:number};
class MqttDeviceService {
  private client:MqttClient|null=null;
  private session:BrokerSession|null=null;
  private listeners=new Set<DeviceStateListener>();
  private state:DeviceState={connection:'unconfigured'};
  private connectPromise:Promise<void>|null=null;
  private retryTimer:ReturnType<typeof setTimeout>|undefined;
  private responseTimer:ReturnType<typeof setTimeout>|undefined;
  private epoch=0;
  private selectedDeviceId:string|undefined;

  subscribe(listener:DeviceStateListener) {
    this.listeners.add(listener);listener(this.state);
    return ()=>this.listeners.delete(listener);
  }
  async commissioningIdentity(deviceId:string) {
    if(this.selectedDeviceId!==deviceId)await this.disconnect();
    this.selectedDeviceId=deviceId;
    const session=validateMqttSession(await requestMqttSession(deviceId)) as BrokerSession;
    return {tenantId:session.tenantId,userId:session.userId,deviceId:session.deviceId};
  }
  async connect() {
    if(this.client?.connected)return;
    if(this.connectPromise)return this.connectPromise;
    const epoch=this.epoch;
    this.patch({connection:'connecting',connectionError:undefined});
    this.connectPromise=this.open(epoch).catch(error=>{
      if(epoch===this.epoch)this.patch({connection:'error',connectionError:error.message});
      throw error;
    }).finally(()=>{if(epoch===this.epoch)this.connectPromise=null;});
    return this.connectPromise;
  }
  private async open(epoch:number) {
    const session=validateMqttSession(await requestMqttSession(this.selectedDeviceId)) as BrokerSession;
    if(epoch!==this.epoch)return;
    const mqtt=(await import('mqtt')).default;
    if(epoch!==this.epoch)return;
    const base=`atea/${session.tenantId}/${session.userId}/${session.deviceId}`;
    const client=mqtt.connect(session.url,{
      username:session.username,password:session.password,
      clientId:`atea-app-${crypto.randomUUID()}`,clean:true,
      connectTimeout:10_000,reconnectPeriod:0,keepalive:30,
    });
    this.client=client;this.session=session;
    const active=()=>epoch===this.epoch&&this.client===client;
    await new Promise<void>((resolve,reject)=>{
      let ready=false;
      const timeout=setTimeout(()=>{reject(Error('MQTT connection timed out.'));client.end(true);},12_000);
      client.once('connect',()=>{
        client.subscribe([`${base}/state`,`${base}/sensors`],{qos:1},error=>{
          clearTimeout(timeout);
          if(error){reject(error);client.end(true);return;}
          if(!active()){client.end(true);resolve();return;}
          ready=true;
          this.responseTimer=setTimeout(()=>{
            if(active()&&this.state.connection==='connecting')this.patch({connection:'offline',connectionError:'Broker connected, but the ESP32 did not answer ping.'});
          },8_000);
          client.publish(`${base}/cmd`,JSON.stringify({cmd:'ping'}),{qos:1});
          // Reauthorize membership and obtain a new short-lived token.
          this.retryTimer=setTimeout(()=>{void this.renew();},Math.max(1000,(session.expiresAt-Date.now()/1000-15)*1000));
          resolve();
        });
      });
      client.on('error',error=>{
        if(active())this.patch({connection:'error',connectionError:error.message});
        if(!ready){clearTimeout(timeout);reject(error);client.end(true);}
      });
      client.on('close',()=>{
        clearTimeout(timeout);
        if(!ready)reject(Error('MQTT connection closed.'));
        if(!active())return;
        this.client=null;this.session=null;
        clearTimeout(this.responseTimer);clearTimeout(this.retryTimer);
        this.patch({connection:'offline'});
        this.retryTimer=setTimeout(()=>{void this.connect().catch(()=>undefined);},3000);
      });
      client.on('message',(topic,payload)=>{
        if(!active()||![`${base}/state`,`${base}/sensors`].includes(topic))return;
        try{
          const update=JSON.parse(payload.toString());
          const {device,status,...state}=update;
          if((state.deviceId||device) && (state.deviceId||device)!==session.deviceId)return;
          clearTimeout(this.responseTimer);
          this.patch({...state,deviceId:session.deviceId,connection:status==='offline'?'offline':'online',connectionError:undefined});
        }catch{this.patch({connection:'error',connectionError:'Received invalid JSON from the device.'});}
      });
    });
  }
  private async renew() {await this.disconnect();await this.connect().catch(()=>undefined);}
  async disconnect(forgetDevice=false) {
    if(forgetDevice)this.selectedDeviceId=undefined;
    this.epoch++;clearTimeout(this.retryTimer);clearTimeout(this.responseTimer);
    const client=this.client;
    this.client=null;this.session=null;this.connectPromise=null;
    if(client)client.end(true);
    this.state={connection:'offline'};this.listeners.forEach(listener=>listener(this.state));
  }
  async send(command:DeviceCommand) {
    const client=this.client,session=this.session;
    if(!client?.connected||!session||session.expiresAt<=Date.now()/1000)
      throw Error('Connect to an authorized roof controller first.');
    const topic=`atea/${session.tenantId}/${session.userId}/${session.deviceId}/cmd`;
    await new Promise<void>((resolve,reject)=>{
      client.publish(topic,JSON.stringify(command),{qos:1},error=>error?reject(error):resolve());
    });
  }
  private patch(update:Partial<DeviceState>) {
    this.state={...this.state,...update};this.listeners.forEach(listener=>listener(this.state));
  }
}
export const mqttDeviceService=new MqttDeviceService();
