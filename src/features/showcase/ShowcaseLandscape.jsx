import React, { useEffect, useRef, useState } from 'react';

const PHOTOS = { morning: 'morning', day: 'morning', sunset: 'evening', dinner: 'evening', party: 'evening', rain: 'rain' };
const CLIPS = { morning: 'garden', day: 'summer', rain: 'raindrops' };
const DROPS = Array.from({length:22},(_,i)=>({left:`${(i*43+11)%100}%`,top:`${(i*29+7)%92}%`,size:`${5+(i%5)*3}px`,delay:`${-(i%9)}s`,duration:`${7+(i%6)*2}s` }));

export default function ShowcaseLandscape({ scene, playing, audioReady, cue }) {
  const videoRef=useRef(null);
  const [reducedMotion,setReducedMotion]=useState(false);
  const [videoFailed,setVideoFailed]=useState(false);
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)');
    const update=()=>setReducedMotion(media.matches);
    update();media.addEventListener('change',update);
    return()=>media.removeEventListener('change',update);
  },[]);
  useEffect(()=>{setVideoFailed(false);},[scene.tone]);
  useEffect(()=>{
    const video=videoRef.current;
    if(!video)return;
    if(playing&&!reducedMotion)void video.play().catch(()=>setVideoFailed(true));
    else video.pause();
    return()=>video.pause();
  },[scene.tone,playing,reducedMotion]);
  const clip=CLIPS[scene.tone];
  return <div className={`showcase__cinema ${playing?'is-moving':''} ${reducedMotion?'is-reduced':''}`} aria-hidden="true">
    {Object.entries(PHOTOS).map(([tone,photo])=><img key={tone} className={`showcase__cinema-photo ${scene.tone===tone?'is-current':''}`} src={`/showcase/${photo}.webp`} alt="" decoding="async"/>)}
    {clip&&<video key={clip} ref={videoRef} className={`showcase__film showcase__film--${scene.tone} ${videoFailed?'has-failed':''}`} src={`/showcase/${clip}.mp4`} muted playsInline loop preload="auto" onError={()=>setVideoFailed(true)}/>}
    <div className="showcase__sunlight"/>
    <div className="showcase__party-glow"/>
    {scene.tone==='rain'&&<>
      <div className="showcase__water">{DROPS.map((drop,i)=><i key={i} style={{left:drop.left,top:drop.top,width:drop.size,height:`calc(${drop.size} * 1.7)`,animationDelay:drop.delay,animationDuration:drop.duration}}/>)}</div>
      {playing&&audioReady&&<div key={cue} className="showcase__storm-flash"/>}
    </>}
    <div className="showcase__cinema-shade"/>
  </div>;
}
