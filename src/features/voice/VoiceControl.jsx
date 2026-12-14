import React, {useEffect,useRef,useState} from 'react';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {parseVoiceCommand} from './commands';
const Voice=registerPlugin('AteaVoice');
export default function VoiceControl({scope,onCommand}) {
  const [busy,setBusy]=useState(false),[heard,setHeard]=useState(''),[error,setError]=useState('');
  const recognition=useRef(null),active=useRef(true);
  useEffect(()=>{active.current=true;return()=>{active.current=false;recognition.current?.abort();};},[]);
  const listen=async()=>{
    setHeard('');setError('');setBusy(true);
    try {
      let text;
      if(Capacitor.getPlatform()==='android') text=(await Voice.listen()).text;
      else {
        const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
        if(!Speech) throw Error('Voice recognition is unavailable on this device.');
        text=await new Promise((resolve,reject)=>{
          const r=new Speech();recognition.current=r;r.lang='en-NZ';r.interimResults=false;r.maxAlternatives=1;
          r.onresult=e=>resolve(e.results[0][0].transcript);
          r.onerror=()=>reject(Error('Could not hear a command. Please try again.'));
          r.onend=()=>reject(Error('No speech heard. Please try again.'));r.start();
        });
      }
      if(active.current)setHeard(text||'');
    } catch(e) {if(active.current)setError(e.message||'Voice recognition unavailable.');}
    finally {if(active.current)setBusy(false);}
  };
  const command=parseVoiceCommand(heard);
  return <section style={{margin:'12px 20px',padding:12,border:'1px solid #554b3d',borderRadius:14}} aria-label="Voice control">
    <button onClick={listen} disabled={busy}>{busy?'Listening…':'🎙 Tap to talk'}</button>
    <div style={{fontSize:12,marginTop:6}}>Roof and lights: {scope}. Heater: system control.</div>
    <div style={{fontSize:12}}>Try “Open the roof halfway” or “Turn the heater off”.</div>
    <div role="status">{error||heard}</div>
    {heard&&!command&&<p>Please use one roof, light, or heater command at a time.</p>}
    {command&&<><button onClick={()=>{onCommand(command);setHeard('');}}>Apply command</button> <button onClick={()=>setHeard('')}>Cancel</button></>}
  </section>;
}
