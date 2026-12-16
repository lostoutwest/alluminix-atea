export type BrokerSession = {
  url:string; username:string; password:string; tenantId:string; userId:string;
  deviceId:string; expiresAt:number;
};
export function validateMqttSession(session:unknown,now?:number):BrokerSession;
