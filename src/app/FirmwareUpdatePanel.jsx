import React,{useEffect,useRef,useState} from 'react';
import {Capacitor} from '@capacitor/core';
import {Browser} from '@capacitor/browser';
import {bleProvisioningService as ble} from '../features/device/bleProvisioningService';
import {inspectOtaPackage,verifyOtaResult} from './otaPackage';
const steps=['Check package','Prepare controller','Transfer firmware','Verify restart'];
export default function FirmwareUpdatePanel({connected}) {
  const [step,setStep]=useState(0),[pin,setPin]=useState(''),[pkg,setPkg]=useState(null),[fileName,setFileName]=useState('');
  const [before,setBefore]=useState(null),[session,setSession]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[verified,setVerified]=useState(false);
  const [remaining,setRemaining]=useState(0),[expiry,setExpiry]=useState(0);
  const alive=useRef(true),fileGeneration=useRef(0);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;fileGeneration.current++;};},[]);
  useEffect(()=>{if(!expiry)return;const tick=()=>setRemaining(Math.max(0,Math.ceil((expiry-Date.now())/1000)));tick();const id=setInterval(tick,1000);return()=>clearInterval(id);},[expiry]);
  async function action(fn){setBusy(true);setError('');try{await fn();}catch(e){if(alive.current)setError(e.message||'The update could not continue.');}finally{if(alive.current)setBusy(false);}}
  async function choose(file){const generation=++fileGeneration.current;setPkg(null);setBefore(null);setError('');setBusy(true);try{const next=await inspectOtaPackage(file);if(alive.current&&generation===fileGeneration.current){setPkg(next);setFileName(file.name);setVerified(false);setStep(1);}}catch(e){if(alive.current&&generation===fileGeneration.current)setError(e.message);}finally{if(alive.current&&generation===fileGeneration.current)setBusy(false);}}
  const prepare=()=>action(async()=>{
    const status=await ble.requestStatus();
    if(!status.deviceId||!status.firmware)throw Error('Controller identity/version is missing. Check the initial USB setup.');
    if(status.firmware===pkg.version)throw Error('This version is already installed. Choose a package with a new version so the update can be verified.');
    const result=await ble.startFirmwareUpdate(pin);
    if(!alive.current)return;
    setBefore(status);
    if(!result.ssid||!result.password||!/^[a-f0-9]{32}$/.test(result.token||''))throw Error('Incomplete update session. Reconnect Bluetooth and close the existing update session before retrying.');
    setSession(result);setExpiry(Date.now()+600000);setStep(2);
  });
  const open=()=>action(async()=>{const url='http://192.168.4.1/#'+session.token;if(Capacitor.isNativePlatform())await Browser.open({url});else window.open(url,'_blank','noopener,noreferrer');});
  const verify=()=>action(async()=>{const status=await ble.requestStatus();verifyOtaResult(before,status,pkg.version);if(alive.current){setVerified(true);setSession(null);setPin('');setExpiry(0);}});
  const cancel=()=>action(async()=>{await ble.cancelFirmwareUpdate(pin);if(alive.current){setSession(null);setExpiry(0);setStep(pkg?1:0);setPin('');}});
  const button={padding:'12px 14px',margin:'8px 8px 0 0',borderRadius:10,border:'1px solid #c4a87a66',background:'#c4a87a18',color:'inherit',font:'inherit'};
  return <section aria-label="Controller firmware update" style={{marginTop:18,padding:16,border:'1px solid #36322d',borderRadius:14}}>
    <h3 style={{marginTop:0}}>Wireless firmware update</h3>
    <p style={{fontSize:13}}>ATEA controller - choose, transfer, then verify.</p>
    <ol style={{fontSize:12,paddingLeft:20}}>{steps.map((label,i)=><li key={label} aria-current={i===step?'step':undefined} style={{opacity:i===step?1:0.55}}>{label}</li>)}</ol>
    {verified?<div role="status"><strong>Version verified: {pkg.version}</strong><p>{before.deviceId} reports the expected firmware. Check roof switches, lights and heater before returning to service.</p><button style={button} onClick={()=>{setVerified(false);setPkg(null);setBefore(null);setStep(0);}}>Another update</button></div>:<>
      {!session&&step<2&&<><label>Choose the supplied .atea package<input style={{display:'block',marginTop:8,maxWidth:'100%'}} type="file" accept=".atea" disabled={busy} onChange={e=>e.target.files?.[0]&&choose(e.target.files[0])}/></label>
        {pkg&&<><p>{fileName}<br/>Target: {pkg.version} · checksum checked</p><p style={{fontSize:12}}>Use a trusted build. The checksum checks file integrity, not its publisher. Normal controls pause during transfer.</p><button style={button} disabled={!connected||busy||pin.length!==6} onClick={prepare}>Prepare update</button></>}
        <label>Installer PIN<input style={{display:'block',padding:10,maxWidth:'100%'}} type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,''))}/></label>
        <p style={{fontSize:12}}>{connected?'Bluetooth connected':'Connect to the control box over Bluetooth first.'}</p>
        <button style={button} disabled={!connected||busy||pin.length!==6} onClick={cancel}>Close an existing update session</button>
      </>}
      {session&&<><p>Controller: {before.deviceId}<br/>{before.firmware} → {pkg.version}</p><p role="status">{remaining?`Session: ${Math.floor(remaining/60)}m ${remaining%60}s remaining`:'Session may have expired. Reconnect and check the version before retrying.'}</p>
        <ol style={{paddingLeft:20,fontSize:13,lineHeight:1.7}}><li>Connect phone Wi-Fi to <strong>{session.ssid}</strong>.</li><li>Password: <strong style={{overflowWrap:'anywhere'}}>{session.password}</strong>. Stay connected without internet.</li><li>Open the updater and select <strong>{fileName}</strong> again. Transfer progress appears on that page.</li><li>Keep power on through restart. Rejoin normal Wi-Fi and reconnect Bluetooth in Installer Mode.</li></ol>
        {!session.rollbackEnabled&&<p style={{fontSize:12}}>Automatic rollback is not enabled. A faulty build may need USB recovery.</p>}
        <button style={button} disabled={busy||!remaining} onClick={open}>Open transfer page</button>
        <button style={button} disabled={busy} onClick={()=>{setStep(3);setError('');}}>Transfer finished — verify</button>
        <details><summary>Manual connection details</summary><p style={{overflowWrap:'anywhere'}}>http://192.168.4.1/ · Session code: {session.token}</p></details>
        {step===3&&<><p>No update is marked successful until this control box reports {pkg.version} over Bluetooth.</p><button style={button} disabled={busy||!connected} onClick={verify}>Check installed version</button>{!connected&&<p>Reconnect Bluetooth above, then check the version.</p>}</>}
        <button style={button} disabled={busy||!connected} onClick={cancel}>Cancel update mode</button>
      </>}
    </>}
    {busy&&<p role="status">Checking…</p>}{error&&<p role="alert" style={{color:'#fca5a5'}}>{error}</p>}
  </section>;
}
