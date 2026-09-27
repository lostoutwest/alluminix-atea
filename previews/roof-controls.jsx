import React, {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {IconPlayerPlayFilled,IconPlayerStopFilled,IconSunHigh} from '@tabler/icons-react';
import BladeDial from '../src/app/BladeDial.jsx';
import './roof-controls.css';
import {controlTick,cancelControlTick} from '../src/app/controlHaptics.js';
const theme={bg:'#111110',surface:'#1a1917',border2:'#333130',bronze:'#c4a87a',bronzeDim:'#8a6e50',text:'#f0ece4',textMid:'#a09890'};
const designs=[['blade-icons','01','Blade controls','Flat to close. Tilted to open.']];
function BladeButton({open,onStart,onStop}){
  const held=useRef(false),[pressed,setPressed]=useState(false),releaseRef=useRef(onStop);releaseRef.current=onStop;
  const timer=useRef(null),flash=useRef(null),[beat,setBeat]=useState(false);
  const clearFeedback=()=>{clearInterval(timer.current);clearTimeout(flash.current);cancelControlTick();};
  const release=()=>{if(!held.current)return;held.current=false;clearFeedback();setBeat(false);setPressed(false);releaseRef.current();};
  useEffect(()=>{const hide=()=>{if(document.hidden)release();};window.addEventListener('blur',release);document.addEventListener('visibilitychange',hide);return()=>{window.removeEventListener('blur',release);document.removeEventListener('visibilitychange',hide);clearFeedback();if(held.current)releaseRef.current();};},[]);
  const start=()=>{if(held.current)return;held.current=true;setPressed(true);onStart();const tick=()=>{controlTick();setBeat(true);clearTimeout(flash.current);flash.current=setTimeout(()=>setBeat(false),110);};tick();timer.current=setInterval(tick,360);};
  return <div className="blade-action"><button type="button" className={`blade-button ${pressed?'held':''} ${beat?'beat':''}`} aria-label={`Hold to ${open?'open':'close'}, release to stop`}
    onPointerDown={e=>{if(!e.isPrimary||e.button!==0)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);start();}}
    onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onBlur={release}
    onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();start();}}} onKeyUp={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();release();}}}>
    <span>{open?'OPEN':'CLOSE'}</span>
  </button></div>;
}
function Option({design,selected,onChoose}){
  const [variant,number,title,description]=design;
  const [angle,setAngle]=useState(64),[moving,setMoving]=useState(false);
  const position=useRef(64),run=useRef(null),draft=useRef(64);
  useEffect(()=>{const timer=setInterval(()=>{if(!run.current)return;const {start,from,target}=run.current;const next=from+Math.sign(target-from)*Math.min(Math.abs(target-from),(performance.now()-start)/25000*160);position.current=next;draft.current=next;setAngle(next);if(next===target){run.current=null;setMoving(false);}},100);return()=>clearInterval(timer);},[]);
  const start=target=>{run.current={start:performance.now(),from:position.current,target};setMoving(true);};
  const stop=()=>{run.current=null;setMoving(false);};
  return <section className={`option ${selected?'selected':''}`} aria-label={title}>
    <header><span className="number">{number}</span><h2>{title}</h2><p>{description}</p></header>
    <div className="phone">
      <div className="device-weather-status" aria-label="Sample weather and device status">
        <span><IconSunHigh size={17} stroke={1.7}/><span>Clear · 21°C <small>Demo</small></span></span>
        <span className="device-connected"><i aria-hidden="true"/>Connected <small>Demo</small></span>
      </div>
      <BladeDial angle={angle} setAngle={v=>{draft.current=v;position.current=v;setAngle(v);}} lastARef={draft} onCommit={()=>{}} moving={moving} targetAngle={128} theme={theme}/>
      <div className="target">{moving?'Moving · tap Stop to pause':'Target 80% · 25-second full travel'}</div>
      <div className={`control-design ${variant}`}>
        <BladeButton onStart={()=>start(0)} onStop={stop}/>
        <button className="centre" type="button" aria-label={moving?'Stop':'Play'} style={{borderColor:moving?'#dc7777':'#9bc9a5',transition:'border-color .2s ease'}} onClick={()=>moving?stop():start(128)}>
          <span key={moving?'stop':'play'} className="centre-face">{moving?<IconPlayerStopFilled size={24}/>:<IconPlayerPlayFilled size={24}/>}<span>{moving?'STOP':'PLAY'}</span></span>
        </button>
        <BladeButton open onStart={()=>start(160)} onStop={stop}/>
      </div>
      <div className="hint">Hold CLOSE or OPEN to move · release to stop</div>
      <div className="zones" aria-label="Roof zone selection"><span className="active">Dining</span><span>Lounge</span></div>
    </div>
    <button className="choose" aria-pressed={selected} onClick={onChoose}>{selected?'Selected':'Choose this direction'}</button>
  </section>;
}
function Preview(){const [selected,setSelected]=useState(null);return <main><div className="intro"><span>ATEA / CONTROL STUDY</span><h1>Simple. Tactile.</h1><p>Hold a tile for a gentle pulse. Roll the dial for fine ticks. Preview only.</p></div><div className="options icon-study">{designs.map(d=><Option key={d[0]} design={d} selected={selected===d[0]} onChoose={()=>setSelected(d[0])}/>)}</div></main>;}
createRoot(document.getElementById('root')).render(<Preview/>);
