import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import ShowcaseExperience from '../src/features/showcase/ShowcaseExperience.jsx';
import '../src/shared/styles/globals.css';

function Preview() {
  const [open,setOpen]=useState(true);
  const [light,setLight]=useState(true);
  const [brightness,setBrightness]=useState(60);
  // Preview the actual component; no BLE, cloud, or physical-device commands.
  return open?<ShowcaseExperience connected={false} hardwareMode="preview" lightingOn={light} brightness={brightness} onClose={()=>setOpen(false)} onScene={scene=>{setLight(scene.light>0);setBrightness(scene.light);}} onLighting={setLight} onBrightness={setBrightness} onRoof={()=>{}} onStop={()=>{}}/>:<button onClick={()=>setOpen(true)}>Open Home Show preview</button>;
}
createRoot(document.getElementById('root')).render(<Preview/>);
