import React, { useEffect, useRef, useState } from 'react';
import {
  IconArrowLeft,
  IconArrowRight,
  IconBluetooth,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconPlayerStopFilled,
  IconSparkles,
  IconSunrise,
  IconSun,
  IconSunset,
  IconToolsKitchen2,
  IconMusic,
  IconCloudRain,
  IconVolume,
  IconX,
} from '@tabler/icons-react';
import './ShowcaseExperience.css';
import { createShowcaseAudio, PARTY_BPM } from './showcaseAudio.js';
import ShowcaseLandscape from './ShowcaseLandscape.jsx';

const SCENES = [
  {id:'morning',sceneId:'sunrise',name:'Morning Garden',subtitle:'Birdsong · gentle breeze',chapter:'01 / 05 · Sunrise',headline:'Start the day\nwide open.',copy:'Light arrives. The roof opens. The garden wakes up.',roof:75,benchRoof:85,light:24,icon:IconSunrise,tone:'morning'},
  {id:'day',sceneId:'shade',name:'Summer Shade',subtitle:'Cicadas · heat of the day',headline:'Summer outside.\nShade inside.',copy:'The cicadas sing. Find your shade and settle in.',roof:15,benchRoof:0,light:0,icon:IconSun,tone:'day'},
  {id:'sunset',sceneId:'sunrise',name:'Sunset Drinks',subtitle:'Night crickets · evening air',chapter:'02 / 05 · Sunset drinks',headline:'Keep the good\npart going.',copy:'The sun drops. Crickets take over. Stay a little longer.',roof:45,benchRoof:85,light:62,icon:IconSunset,tone:'sunset'},
  {id:'dinner',sceneId:'storm',name:'Dinner Party',subtitle:'Soft lounge · breathing light',chapter:'03 / 05 · Dinner with friends',headline:'Set a place\nfor everyone.',copy:'A slow rhythm. A warm glow. Stay for another course.',roof:50,benchRoof:0,light:38,icon:IconToolsKitchen2,tone:'dinner',pulse:'breathe'},
  {id:'party',sceneId:'sunrise',name:'Party Mode',subtitle:'Dance beat · lighting pulse',chapter:'04 / 05 · After dark',headline:'Turn the roof\ninto the room.',copy:'Music up. Lights alive. The night has somewhere to go.',roof:65,benchRoof:85,light:64,icon:IconMusic,tone:'party',pulse:'beat'},
  {id:'rain',sceneId:'storm',name:'Rain Safe',subtitle:'Rainfall · rolling thunder',chapter:'05 / 05 · Weather ready',headline:'Let the weather\ndo its thing.',copy:'The roof closes. The lights settle. Everyone stays dry.',roof:0,benchRoof:0,light:80,icon:IconCloudRain,tone:'rain'},
];
const SCENE_DURATION = 16000;
const SHOW_DURATION = SCENES.length * SCENE_DURATION;

export default function ShowcaseExperience({connected,localControlActive=false,hardwareMode,lightingOn,brightness,onClose,onScene,onLighting,onBrightness,onRoof,onStop}) {
  const [running,setRunning]=useState(false);
  const [paused,setPaused]=useState(false);
  const [finished,setFinished]=useState(false);
  const [active,setActive]=useState(0);
  const [elapsed,setElapsed]=useState(0);
  const [volume,setVolume]=useState(70);
  const [musicVolume,setMusicVolume]=useState(65);
  const [effectsVolume,setEffectsVolume]=useState(80);
  const [audioStatus,setAudioStatus]=useState('idle');
  const [audioRequest,setAudioRequest]=useState(0);
  const [credits,setCredits]=useState(false);
  const [immersive,setImmersive]=useState(false);
  const [handoff,setHandoff]=useState(false);
  const [guestSeconds,setGuestSeconds]=useState(120);
  const engineRef=useRef(null);
  const onSceneRef=useRef(onScene);
  onSceneRef.current=onScene;
  const scene=SCENES[active];
  const isBench=hardwareMode==='prototype-hbridge';
  const roofLabel=isBench?(scene.benchRoof>0?'OPEN':'CLOSED'):`${scene.roof}°`;
  const progress=Math.min(100,(elapsed/SHOW_DURATION)*100);
  const remaining=Math.max(0,Math.ceil((SHOW_DURATION-elapsed)/1000));

  useEffect(()=>()=>{engineRef.current?.close();engineRef.current=null;},[]);
  useEffect(()=>{engineRef.current?.setMix({volume,music:musicVolume,effects:effectsVolume});},[volume,musicVolume,effectsVolume]);
  useEffect(()=>{
    if(!localControlActive)return;
    setPaused(true);
    setImmersive(false);
  },[localControlActive]);

  useEffect(()=>{
    if(!running||paused||finished)return;
    const timer=window.setInterval(()=>setElapsed(value=>Math.min(SHOW_DURATION,value+250)),250);
    return()=>window.clearInterval(timer);
  },[running,paused,finished]);

  useEffect(()=>{
    if(!running||finished)return;
    const next=Math.min(SCENES.length-1,Math.floor(elapsed/SCENE_DURATION));
    if(next!==active)setActive(next);
    if(elapsed>=SHOW_DURATION){setRunning(false);setFinished(true);engineRef.current?.stop();}
  },[elapsed,running,finished,active]);

  useEffect(()=>{
    if(!running||paused||finished)return;
    onSceneRef.current(scene);
    void engineRef.current?.start(scene.tone);
  },[scene,running,paused,finished,audioRequest]);

  useEffect(()=>{
    const hide=()=>{
      if(document.hidden){
        engineRef.current?.stop();
        if(running)setPaused(true);
      }
    };
    document.addEventListener('visibilitychange',hide);
    return()=>document.removeEventListener('visibilitychange',hide);
  },[running]);

  useEffect(()=>{
    if(!running||paused||finished||!scene.pulse)return;
    const epoch=performance.now();
    const update=()=>{
      const seconds=(performance.now()-epoch)/1000;
      const next=scene.pulse==='breathe'
        ?32+Math.round(12*(.5-.5*Math.cos((Math.PI*2*seconds)/7)))
        :45+Math.round(35*Math.exp(-((seconds%(60/PARTY_BPM))*8.5)));
      onBrightness(next);
    };
    update();const timer=window.setInterval(update,scene.pulse==='beat'?(60000/PARTY_BPM):350);
    return()=>window.clearInterval(timer);
  },[active,running,paused,finished,scene.pulse,onBrightness]);

  useEffect(()=>{
    if(!handoff)return;
    const timer=window.setInterval(()=>setGuestSeconds(value=>{
      if(value<=1){window.clearInterval(timer);engineRef.current?.stop();onStop();setHandoff(false);return 120;}
      return value-1;
    }),1000);
    return()=>window.clearInterval(timer);
  },[handoff,onStop]);

  const prepareAudio=()=>{
    if(!engineRef.current)engineRef.current=createShowcaseAudio({onStatus:setAudioStatus});
    if(!engineRef.current){setAudioStatus('error');return;}
    engineRef.current.setMix({volume,music:musicVolume,effects:effectsVolume});
    void engineRef.current.unlock();
  };
  const start=()=>{
    prepareAudio();
    setImmersive(true);
    setAudioRequest(value=>value+1);
    setFinished(false);setPaused(false);setElapsed(0);setActive(0);setRunning(true);
  };
  const togglePause=()=>{
    if(!running)return;
    prepareAudio();
    setPaused(value=>{const next=!value;if(next)engineRef.current?.stop();return next;});
  };
  const stop=()=>{setRunning(false);setPaused(false);setImmersive(false);engineRef.current?.stop();onStop();};
  const pick=index=>{prepareAudio();setAudioRequest(value=>value+1);setFinished(false);setActive(index);setElapsed(index*SCENE_DURATION);if(!running)setRunning(true);setPaused(false);};
  const close=()=>{engineRef.current?.stop();onStop();onClose();};
  const beginHandoff=()=>{engineRef.current?.stop();setRunning(false);setFinished(false);setGuestSeconds(120);setHandoff(true);};
  const guestScene=index=>{
    prepareAudio();
    setActive(index);onScene(SCENES[index]);void engineRef.current?.start(SCENES[index].tone);
  };
  const endHandoff=()=>{engineRef.current?.stop();onStop();setHandoff(false);setGuestSeconds(120);};

  const audioControls=<div className="showcase__audio">
    <div className="showcase__volume"><button onClick={()=>setVolume(value=>value===0?70:0)} aria-label={volume===0?'Unmute showcase':'Mute showcase'} aria-pressed={volume===0}><IconVolume size={19}/></button><input aria-label="Showcase volume" type="range" min="0" max="100" value={volume} onChange={event=>setVolume(Number(event.target.value))}/><span>{volume}%</span></div>
    <details className="showcase__mix"><summary>Sound mix</summary><label>Music<input aria-label="Music volume" type="range" min="0" max="100" value={musicVolume} onChange={event=>setMusicVolume(Number(event.target.value))}/></label><label>Nature &amp; thunder<input aria-label="Effects volume" type="range" min="0" max="100" value={effectsVolume} onChange={event=>setEffectsVolume(Number(event.target.value))}/></label></details>
    <div className="showcase__audio-status" role="status">{audioStatus==='loading'?'Loading sound…':audioStatus==='error'?<button onClick={()=>{prepareAudio();void engineRef.current?.start(scene.tone);}}>Sound unavailable · tap to retry</button>:volume===0?'Sound muted':audioStatus==='playing'?'Sound on · recorded audio':''}</div>
  </div>;

  return <div className={`showcase showcase--${scene.tone} ${(running&&!paused)||handoff?'is-playing':'is-still'} ${immersive&&running&&!paused?'is-immersive':''}`} role="dialog" aria-modal="true" aria-label="Alluminix home show showcase">
    <ShowcaseLandscape scene={scene} playing={(running&&!paused)||handoff} audioReady={audioStatus==='playing'} cue={audioRequest}/>
    {immersive&&running&&!paused&&<button className="showcase__wake" onClick={()=>setImmersive(false)} aria-label="Show showcase controls"><span>{scene.name}<small>Tap anywhere for controls</small></span></button>}
    <header className="showcase__header">
      <img className="showcase__logo" src="/brand/alluminix-wordmark.png" alt="Alluminix"/>
      <div className={`showcase__status ${connected&&!localControlActive?'is-online':''}`}><IconBluetooth size={16}/>{localControlActive?'Wall switch control':connected?'Roof connected':'Roof offline · wall controls available'}</div>
      {running&&!paused&&<button className="showcase__screensaver" onClick={()=>setImmersive(true)}>Screensaver</button>}
      <button className="showcase__icon-button" onClick={close} aria-label="Close showcase"><IconX size={22}/></button>
    </header>
    <div className="showcase__progress"><span style={{width:`${progress}%`}}/></div>

    {!running&&!finished&&!handoff&&<section className="showcase__welcome">
      <div className="showcase__eyebrow">Your outdoor room, reimagined</div>
      <h1>A whole day.<br/>One outdoor room.</h1>
      <p>Morning birds. Summer cicadas. Crickets after dark. Step into six moments of outdoor living.</p>
      <button className="showcase__primary" onClick={start}><IconPlayerPlayFilled size={24}/>Play the {SHOW_DURATION/1000}-second showcase</button>
      <span className="showcase__connection-note">{connected?'Live control is armed':'The experience will play visually; connect the ESP32 for roof and lighting control'}</span>
    </section>}

    {(running||paused)&&<main className="showcase__stage">
      <div className="showcase__copy">
        <div className="showcase__eyebrow">{String(active+1).padStart(2,'0')} / {String(SCENES.length).padStart(2,'0')} · {scene.name}</div>
        <h1>{scene.headline.split('\n').map((line,index)=><React.Fragment key={line}>{line}{index===0&&<br/>}</React.Fragment>)}</h1>
        <p>{scene.copy}</p>
      </div>
      <div className="showcase__scene-space"/>
      <div className="showcase__metrics"><b>Roof {roofLabel}</b><i/><b>Light {scene.light}%</b><span>{paused?'Paused':'Showcase scene'}</span></div>
      <div className="showcase__transport">
        <button onClick={()=>pick(Math.max(0,active-1))} disabled={active===0} aria-label="Previous scene"><IconArrowLeft/></button>
        <button className="is-main" onClick={togglePause} aria-label={paused?'Resume':'Pause'}>{paused?<IconPlayerPlayFilled/>:<IconPlayerPauseFilled/>}</button>
        <button onClick={stop} aria-label="Stop roof and showcase"><IconPlayerStopFilled/></button>
        <button onClick={()=>pick(Math.min(SCENES.length-1,active+1))} disabled={active===SCENES.length-1} aria-label="Next scene"><IconArrowRight/></button>
      </div>
      {audioControls}
      <div className="showcase__time">{active+1} / {SCENES.length} · {remaining} sec</div>
    </main>}

    {finished&&!handoff&&<section className="showcase__welcome showcase__finish">
      <IconSparkles size={46}/>
      <div className="showcase__eyebrow">ALLUMINIX SMART OUTDOOR LIVING</div>
      <h1>Imagine this<br/>at your place.</h1>
      <p>One roof. Six atmospheres. Make more of your outdoors.</p>
      <button className="showcase__primary" onClick={beginHandoff}><IconSparkles size={22}/>Your turn — try the roof</button>
      <button className="showcase__secondary" onClick={start}><IconPlayerPlayFilled size={20}/>Play it again</button>
    </section>}

    {handoff&&<section className="showcase__handoff">
      <div className="showcase__eyebrow">CUSTOMER HAND-OFF · {Math.floor(guestSeconds/60)}:{String(guestSeconds%60).padStart(2,'0')}</div>
      <h1>Your outdoor room.<br/>Your mood.</h1>
      <p>Pick a moment, then try the roof and light. Release either roof button to stop.</p>
      <div className="showcase__guest-scenes">
        {SCENES.map((item,index)=>{const SceneIcon=item.icon;return <button key={item.id} onClick={()=>guestScene(index)} className={active===index?'is-active':''}><SceneIcon size={28}/><strong>{item.name}</strong><span>{item.subtitle}</span></button>;})}
      </div>
      <div className="showcase__roof-control">
        <span>ROOF · HOLD TO MOVE</span>
        <div>
          <button onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);onRoof('close');}} onPointerUp={onStop} onPointerCancel={onStop} onLostPointerCapture={onStop}>CLOSE</button>
          <button className="is-stop" onClick={onStop}><IconPlayerStopFilled size={18}/>STOP</button>
          <button onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);onRoof('open');}} onPointerUp={onStop} onPointerCancel={onStop} onLostPointerCapture={onStop}>OPEN</button>
        </div>
      </div>
      <section className="showcase__guest-light" aria-label="Lighting controls">
        <div className="showcase__light-heading"><span>LIGHTING</span><button type="button" className={lightingOn?'is-on':''} role="switch" aria-checked={lightingOn} onClick={()=>onLighting(!lightingOn)}>{lightingOn?'ON':'OFF'}</button></div>
        <label><span>DIMMING</span><output>{brightness}%</output><input aria-label="Lighting brightness" type="range" min="0" max="100" value={brightness} disabled={!lightingOn} onChange={event=>onBrightness(Number(event.target.value))}/></label>
      </section>
      {audioControls}
      <button className="showcase__secondary" onClick={endHandoff}>End guest session</button>
      <small>Session ends automatically and sends STOP after two minutes.</small>
    </section>}

    <button className="showcase__credits-toggle" onClick={()=>setCredits(true)}>Sound credits</button>
    {credits&&<section className="showcase__credits" role="dialog" aria-modal="true" aria-label="Sound credits">
      <button className="showcase__icon-button" onClick={()=>setCredits(false)} aria-label="Close sound credits"><IconX/></button>
      <h2>Sounds of the outdoors</h2>
      <p>“Airport Lounge” by Kevin MacLeod (<a href="https://incompetech.com/" target="_blank" rel="noreferrer">incompetech.com</a>), licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Excerpt trimmed, levelled and faded.</p>
      <p>“Funky Days” by <a href="https://soundcloud.com/peyruis" target="_blank" rel="noreferrer">Peyruis</a>. Royalty Free Music by <a href="https://www.free-stock-music.com/peyruis-funky-days.html" target="_blank" rel="noreferrer">free-stock-music.com</a>. <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>. Edited excerpt.</p>
      <p>Nature and rain footage from Mixkit under its Stock Video Free License. Pergola backgrounds are AI-generated visualisations, with animated weather overlays.</p>
      <p>“Morning birds”, “Crickets and insects in the wild ambience”, “Light rain loop” and “Thunder deep rumble” from <a href="https://mixkit.co/license/#sfxFree" target="_blank" rel="noreferrer">Mixkit</a>, under the Sound Effects Free License.</p>
      <p>“Cicada 2, long” by Joseph SARDIN / <a href="https://bigsoundbank.com/cicada-2-long-s2399.html" target="_blank" rel="noreferrer">BigSoundBank</a>, CC0. Edited excerpt.</p>
      <p>Weather is a demonstration scene. Automatic weather protection requires compatible sensors and configuration.</p>
    </section>}
    {!handoff&&<nav className="showcase__scenes" aria-label="Showcase scenes">
      {SCENES.map((item,index)=>{const SceneIcon=item.icon;return <button key={item.id} className={index===active?'is-active':''} onClick={()=>pick(index)}><SceneIcon size={22}/><span>{item.name}</span></button>;})}
    </nav>}
  </div>;
}
