import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  IconArrowLeft,
  IconArrowRight,
  IconBluetooth,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconPlayerStopFilled,
  IconSparkles,
  IconSunrise,
  IconSunset,
  IconToolsKitchen2,
  IconMusic,
  IconCloudRain,
  IconVolume,
  IconX,
} from '@tabler/icons-react';
import './ShowcaseExperience.css';

const SCENES = [
  {id:'morning',sceneId:'sunrise',name:'Morning Garden',subtitle:'Birdsong · gentle breeze',chapter:'01 / 05 · Sunrise',headline:'Start the day\nwide open.',copy:'Light arrives. The roof opens. The garden wakes up.',roof:75,benchRoof:85,light:24,icon:IconSunrise,tone:'morning'},
  {id:'sunset',sceneId:'sunrise',name:'Sunset Drinks',subtitle:'Crickets · soft evening air',chapter:'02 / 05 · Sunset drinks',headline:'Keep the good\npart going.',copy:'Soft light. Long conversations. Nowhere else to be.',roof:45,benchRoof:85,light:62,icon:IconSunset,tone:'sunset'},
  {id:'dinner',sceneId:'storm',name:'Dinner Party',subtitle:'Soft lounge · breathing light',chapter:'03 / 05 · Dinner with friends',headline:'Set a place\nfor everyone.',copy:'A slow rhythm. A warm glow. Stay for another course.',roof:50,benchRoof:0,light:38,icon:IconToolsKitchen2,tone:'dinner',pulse:'breathe'},
  {id:'party',sceneId:'sunrise',name:'Party Mode',subtitle:'Dance beat · lighting pulse',chapter:'04 / 05 · After dark',headline:'Turn the roof\ninto the room.',copy:'Music up. Lights alive. The night has somewhere to go.',roof:65,benchRoof:85,light:64,icon:IconMusic,tone:'party',pulse:'beat'},
  {id:'rain',sceneId:'storm',name:'Rain Safe',subtitle:'Rainfall · roof protection',chapter:'05 / 05 · Weather ready',headline:'Let the weather\ndo its thing.',copy:'The roof closes. The lights settle. Everyone stays dry.',roof:0,benchRoof:0,light:80,icon:IconCloudRain,tone:'rain'},
];

function createAudioEngine() {
  const AudioCtor=window.AudioContext||window.webkitAudioContext;
  if(!AudioCtor)return null;
  const ctx=new AudioCtor();
  const master=ctx.createGain();
  master.gain.value=.18;
  master.connect(ctx.destination);
  let nodes=[],timers=[];
  const keep=node=>{nodes.push(node);return node;};
  const later=(fn,ms)=>{const id=window.setInterval(fn,ms);timers.push(id);return id;};
  const tone=(frequency,duration=.18,volume=.035,type='sine',delay=0)=>{
    const osc=keep(ctx.createOscillator()),gain=keep(ctx.createGain());
    osc.type=type;osc.frequency.setValueAtTime(frequency,ctx.currentTime+delay);
    gain.gain.setValueAtTime(.0001,ctx.currentTime+delay);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),ctx.currentTime+delay+.015);
    gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+delay+duration);
    osc.connect(gain);gain.connect(master);osc.start(ctx.currentTime+delay);osc.stop(ctx.currentTime+delay+duration+.04);
  };
  const noise=(volume,cutoff)=>{
    const length=ctx.sampleRate*2,buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<length;i++)data[i]=(Math.random()*2-1);
    const src=keep(ctx.createBufferSource()),filter=keep(ctx.createBiquadFilter()),gain=keep(ctx.createGain());
    src.buffer=buffer;src.loop=true;filter.type='lowpass';filter.frequency.value=cutoff;gain.gain.value=volume;
    src.connect(filter);filter.connect(gain);gain.connect(master);src.start();return src;
  };
  const stop=()=>{
    timers.forEach(window.clearInterval);timers=[];
    nodes.forEach(node=>{try{node.stop?.();}catch{}try{node.disconnect?.();}catch{}});nodes=[];
  };
  const start=async kind=>{
    stop();if(ctx.state==='suspended')await ctx.resume();
    if(kind==='morning'){
      noise(.045,900);
      const bird=()=>{const f=1450+Math.random()*900;tone(f,.1,.028,'sine');tone(f*1.22,.08,.022,'sine',.12);};
      bird();later(bird,1550);
    }else if(kind==='sunset'){
      noise(.026,650);
      const cricket=()=>{const f=3100+Math.random()*500;tone(f,.055,.018,'square');tone(f,.055,.015,'square',.09);};
      cricket();later(cricket,760);
    }else if(kind==='dinner'){
      noise(.009,480);
      let step=0;const notes=[220,277.18,329.63,415.3];
      const lounge=()=>{tone(notes[step++%notes.length],1.15,.035,'sine');};
      lounge();later(lounge,900);
    }else if(kind==='party'){
      let beat=0;const tick=()=>{
        tone(beat%4===0?62:beat%2===0?110:180,beat%4===0?.22:.08,beat%4===0?.16:.045,beat%2===0?'sine':'triangle');
        if(beat%4===2)noiseBurst();beat++;
      };
      const noiseBurst=()=>{const length=Math.floor(ctx.sampleRate*.08),buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*(1-i/length);const src=keep(ctx.createBufferSource()),g=keep(ctx.createGain());src.buffer=buffer;g.gain.value=.08;src.connect(g);g.connect(master);src.start();};
      tick();later(tick,492);
    }else if(kind==='rain'){
      noise(.12,1800);
      const drop=()=>tone(420+Math.random()*420,.12,.02,'sine');
      later(drop,310);
    }
  };
  return {start,stop,setVolume:value=>{master.gain.setTargetAtTime((value/100)*.28,ctx.currentTime,.04);},close:()=>{stop();void ctx.close();}};
}

export default function ShowcaseExperience({connected,hardwareMode,onClose,onScene,onBrightness,onRoof,onStop}) {
  const [running,setRunning]=useState(false);
  const [paused,setPaused]=useState(false);
  const [finished,setFinished]=useState(false);
  const [active,setActive]=useState(0);
  const [elapsed,setElapsed]=useState(0);
  const [volume,setVolume]=useState(70);
  const [handoff,setHandoff]=useState(false);
  const [guestSeconds,setGuestSeconds]=useState(120);
  const engineRef=useRef(null);
  const scene=SCENES[active];
  const Icon=scene.icon;
  const isBench=hardwareMode==='prototype-hbridge';
  const roofLabel=isBench?(scene.benchRoof>0?'OPEN':'CLOSED'):`${scene.roof}°`;
  const progress=Math.min(100,(elapsed/80000)*100);
  const remaining=Math.max(0,Math.ceil((80000-elapsed)/1000));

  useEffect(()=>()=>engineRef.current?.close(),[]);
  useEffect(()=>{engineRef.current?.setVolume(volume);},[volume]);

  useEffect(()=>{
    if(!running||paused||finished)return;
    const timer=window.setInterval(()=>setElapsed(value=>Math.min(80000,value+250)),250);
    return()=>window.clearInterval(timer);
  },[running,paused,finished]);

  useEffect(()=>{
    if(!running||finished)return;
    const next=Math.min(4,Math.floor(elapsed/16000));
    if(next!==active)setActive(next);
    if(elapsed>=80000){setRunning(false);setFinished(true);engineRef.current?.stop();}
  },[elapsed,running,finished,active]);

  useEffect(()=>{
    if(!running||paused||finished)return;
    onScene(scene);
    void engineRef.current?.start(scene.tone);
  },[active,running,paused,finished]);

  useEffect(()=>{
    if(!running||paused||finished||!scene.pulse)return;
    const epoch=performance.now();
    const update=()=>{
      const seconds=(performance.now()-epoch)/1000;
      const next=scene.pulse==='breathe'
        ?32+Math.round(12*(.5-.5*Math.cos((Math.PI*2*seconds)/7)))
        :45+Math.round(35*Math.exp(-((seconds%(60/122))*8.5)));
      onBrightness(next);
    };
    update();const timer=window.setInterval(update,scene.pulse==='beat'?492:350);
    return()=>window.clearInterval(timer);
  },[active,running,paused,finished,scene.pulse,onBrightness]);

  useEffect(()=>{
    if(!handoff)return;
    const timer=window.setInterval(()=>setGuestSeconds(value=>{
      if(value<=1){window.clearInterval(timer);onStop();setHandoff(false);return 120;}
      return value-1;
    }),1000);
    return()=>window.clearInterval(timer);
  },[handoff,onStop]);

  const start=()=>{
    if(!engineRef.current)engineRef.current=createAudioEngine();
    setFinished(false);setPaused(false);setElapsed(0);setActive(0);setRunning(true);
  };
  const togglePause=()=>{
    if(!running)return;
    setPaused(value=>{const next=!value;if(next)engineRef.current?.stop();return next;});
  };
  const stop=()=>{setRunning(false);setPaused(false);engineRef.current?.stop();onStop();};
  const pick=index=>{setFinished(false);setActive(index);setElapsed(index*16000);if(!running)setRunning(true);setPaused(false);};
  const close=()=>{engineRef.current?.stop();onStop();onClose();};
  const beginHandoff=()=>{engineRef.current?.stop();setRunning(false);setFinished(false);setGuestSeconds(120);setHandoff(true);};
  const guestScene=index=>{
    if(!engineRef.current)engineRef.current=createAudioEngine();
    setActive(index);onScene(SCENES[index]);void engineRef.current?.start(SCENES[index].tone);
  };
  const endHandoff=()=>{engineRef.current?.stop();onStop();setHandoff(false);setGuestSeconds(120);};

  return <div className={`showcase showcase--${scene.tone}`} role="dialog" aria-modal="true" aria-label="Alluminix home show showcase">
    <img className="showcase__photo" src="/brand/alluminix-splash.png" alt="" />
    <div className="showcase__veil"/>
    <header className="showcase__header">
      <img className="showcase__logo" src="/brand/alluminix-wordmark.png" alt="Alluminix"/>
      <div className={`showcase__status ${connected?'is-online':''}`}><IconBluetooth size={16}/>{connected?'Roof connected':'Visual demo · roof offline'}</div>
      <button className="showcase__icon-button" onClick={close} aria-label="Close showcase"><IconX size={22}/></button>
    </header>
    <div className="showcase__progress"><span style={{width:`${progress}%`}}/></div>

    {!running&&!finished&&!handoff&&<section className="showcase__welcome">
      <div className="showcase__eyebrow">SELL THE FEELING, THEN THE ROOF</div>
      <h1>Five moments.<br/>One outdoor room.</h1>
      <p>Roof, light, image and sound move together. Connect your Bluetooth speaker, then press play.</p>
      <button className="showcase__primary" onClick={start}><IconPlayerPlayFilled size={24}/>Play the 80-second showcase</button>
      <span className="showcase__connection-note">{connected?'Live control is armed':'The experience will play visually; connect the ESP32 for roof and lighting control'}</span>
    </section>}

    {(running||paused)&&<main className="showcase__stage">
      <div className="showcase__copy">
        <div className="showcase__eyebrow">{scene.chapter}</div>
        <h1>{scene.headline.split('\n').map((line,index)=><React.Fragment key={line}>{line}{index===0&&<br/>}</React.Fragment>)}</h1>
        <p>{scene.copy}</p>
      </div>
      <div className="showcase__instrument">
        <div className="showcase__rings"><Icon size={56} stroke={1.35}/></div>
        <strong>{scene.name}</strong>
        <span>{scene.subtitle}</span>
        <div className="showcase__metrics"><b>ROOF {roofLabel}</b><i/><b>LIGHT {scene.light}%</b></div>
      </div>
      <div className="showcase__transport">
        <button onClick={()=>pick(Math.max(0,active-1))} disabled={active===0} aria-label="Previous scene"><IconArrowLeft/></button>
        <button className="is-main" onClick={togglePause} aria-label={paused?'Resume':'Pause'}>{paused?<IconPlayerPlayFilled/>:<IconPlayerPauseFilled/>}</button>
        <button onClick={stop} aria-label="Stop roof and showcase"><IconPlayerStopFilled/></button>
        <button onClick={()=>pick(Math.min(4,active+1))} disabled={active===4} aria-label="Next scene"><IconArrowRight/></button>
      </div>
      <div className="showcase__volume"><IconVolume size={19}/><input aria-label="Showcase volume" type="range" min="0" max="100" value={volume} onChange={event=>setVolume(Number(event.target.value))}/><span>{volume}%</span></div>
      <div className="showcase__time">{active+1} / 5 · {remaining} sec</div>
    </main>}

    {finished&&!handoff&&<section className="showcase__welcome showcase__finish">
      <IconSparkles size={46}/>
      <div className="showcase__eyebrow">ALLUMINIX SMART OUTDOOR LIVING</div>
      <h1>Imagine this<br/>at your place.</h1>
      <p>One roof. Five atmospheres. Ready for whatever Auckland brings.</p>
      <button className="showcase__primary" onClick={beginHandoff}><IconSparkles size={22}/>Your turn — try the roof</button>
      <button className="showcase__secondary" onClick={start}><IconPlayerPlayFilled size={20}/>Play it again</button>
    </section>}

    {handoff&&<section className="showcase__handoff">
      <div className="showcase__eyebrow">CUSTOMER HAND-OFF · {Math.floor(guestSeconds/60)}:{String(guestSeconds%60).padStart(2,'0')}</div>
      <h1>Your outdoor room.<br/>Your mood.</h1>
      <p>Pick a moment, then try the roof and light. Release either roof button to stop.</p>
      <div className="showcase__guest-scenes">
        {[0,2,4].map(index=>{const item=SCENES[index];const SceneIcon=item.icon;return <button key={item.id} onClick={()=>guestScene(index)} className={active===index?'is-active':''}><SceneIcon size={28}/><strong>{item.name}</strong><span>{item.subtitle}</span></button>;})}
      </div>
      <div className="showcase__roof-control">
        <span>ROOF · HOLD TO MOVE</span>
        <div>
          <button onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);onRoof('close');}} onPointerUp={onStop} onPointerCancel={onStop}>CLOSE</button>
          <button className="is-stop" onClick={onStop}><IconPlayerStopFilled size={18}/>STOP</button>
          <button onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);onRoof('open');}} onPointerUp={onStop} onPointerCancel={onStop}>OPEN</button>
        </div>
      </div>
      <label className="showcase__guest-light"><span>LIGHTING</span><input type="range" min="0" max="100" defaultValue="55" onChange={event=>onBrightness(Number(event.target.value))}/></label>
      <button className="showcase__secondary" onClick={endHandoff}>End guest session</button>
      <small>Session ends automatically and sends STOP after two minutes.</small>
    </section>}

    {!handoff&&<nav className="showcase__scenes" aria-label="Showcase scenes">
      {SCENES.map((item,index)=>{const SceneIcon=item.icon;return <button key={item.id} className={index===active?'is-active':''} onClick={()=>pick(index)}><SceneIcon size={22}/><span>{item.name}</span></button>;})}
    </nav>}
  </div>;
}
