import React, {useEffect,useRef,useState} from 'react';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {IconMicrophone,IconCheck,IconX,IconArrowUpRight} from '@tabler/icons-react';
import './VoiceControl.css';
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
  const expanded=busy||Boolean(heard)||Boolean(error);
  const clear=()=>{recognition.current?.abort();setHeard('');setError('');};
  return <section className="atea-voice" aria-label="Voice control">
    <button type="button" className={'atea-voice-trigger'+(busy?' is-listening':'')} onClick={listen} disabled={busy} aria-expanded={expanded} aria-controls="atea-voice-card">
      <span className="atea-voice-mic"><IconMicrophone size={19} stroke={1.5}/></span>
      <span>{busy?'Listening':'Voice control'}</span>
      <IconArrowUpRight className="atea-voice-arrow" size={14} stroke={1.4}/>
    </button>
    {expanded&&<div className="atea-voice-card" id="atea-voice-card">
      <div className="atea-voice-heading"><span>{busy?'ATEA IS LISTENING':command?'READY WHEN YOU ARE':'VOICE CONTROL'}</span>{!busy&&<button type="button" className="atea-voice-close" aria-label="Dismiss voice command" onClick={clear}><IconX size={17}/></button>}</div>
      {busy?<div className="atea-voice-listening" role="status"><div className="atea-voice-wave" aria-hidden="true">{[0,1,2,3,4].map(n=><i key={n} style={{animationDelay:(n*0.13)+'s'}}/>)}</div><p>What would you like to do?</p><small>Try “Open the roof halfway”</small></div>:<>
        {heard&&<p className="atea-voice-transcript">“{heard}”</p>}
        {error&&<p className="atea-voice-error" role="alert">{error}</p>}
        {heard&&!command&&<p className="atea-voice-hint">Try one roof, light or heater command at a time.</p>}
        {command&&<p className="atea-voice-scope">{command.kind==='heater'?'Heater · system control':'Roof & lights · '+scope}</p>}
        <div className="atea-voice-actions">
          <button type="button" className="atea-voice-secondary" onClick={command?clear:listen}>{command?'Cancel':'Try again'}</button>
          {command&&<button type="button" className="atea-voice-apply" onClick={()=>{onCommand(command);setHeard('');}}><IconCheck size={16} stroke={1.8}/> Apply command</button>}
        </div>
      </>}
    </div>}
  </section>;
}
