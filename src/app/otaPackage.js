export const OTA_NODE32_HARDWARE='atea-nodemcu32s-network-v1';
export const OTA_HARDWARE='atea-c6-nano-hbridge-v1';
export async function inspectOtaPackage(file) {
  if(!file||file.size<800||file.size>0x600000+512)throw Error('Choose a valid Atea .atea package (maximum 6 MiB firmware).');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(new TextDecoder().decode(bytes.slice(0,9))!=='ATEAOTA1\n')throw Error('Use a .atea update package, not a factory or raw binary.');
  let metadata;
  try{metadata=JSON.parse(new TextDecoder().decode(bytes.slice(9,512)).replace(/\0+$/,''));}catch{throw Error('The package header is damaged.');}
  if(![OTA_HARDWARE,OTA_NODE32_HARDWARE].includes(metadata.hardware))throw Error('This package is for a different controller.');
  if(!Number.isInteger(metadata.size)||metadata.size!==bytes.length-512||!metadata.version||typeof metadata.version!=='string'||metadata.version.length>64)throw Error('The package size or version is invalid.');
  if(bytes[512]!==0xe9||new DataView(bytes.buffer).getUint16(524,true)!==(metadata.hardware===OTA_NODE32_HARDWARE?0:13)||new DataView(bytes.buffer).getUint32(544,true)!==0xabcd5432)throw Error('The firmware is not an application image for the selected hardware.');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes.slice(512))),v=>v.toString(16).padStart(2,'0')).join('');
  if(hash!==metadata.sha256)throw Error('Checksum failed. Download a fresh package before continuing.');
  return metadata;
}
export function verifyOtaResult(before,after,expected){
  if(!before?.deviceId||after?.deviceId!==before.deviceId)throw Error('A different controller is connected. Reconnect to the original control box.');
  if(after.firmware!==expected)throw Error(`Controller reports ${after.firmware||'an unknown version'}; expected ${expected}. Update is not confirmed.`);
  return true;
}
