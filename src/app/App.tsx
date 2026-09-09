// @ts-ignore - the application is maintained as JSX while the rest of the project migrates to TypeScript.
import { useEffect, useState } from "react";
import Application from "./App.jsx";
import UltimateShowcaseExperience from "../features/showcase/UltimateShowcaseExperience";
import { mqttDeviceService } from "../features/device/mqttDeviceService";
import "../features/showcase/UltimateShowcaseExperience.css";

export default function App() {
  const [showcaseOpen, setShowcaseOpen] = useState(false);
  const [homeownerVisible, setHomeownerVisible] = useState(false);
  const [connected, setConnected] = useState(false);
  const [hardwareMode, setHardwareMode] = useState("");

  useEffect(() => {
    let alive = true;
    const detectHomeowner = () => {
      if (!alive) return;
      const blocked = document.querySelector(".atea-login, .atea-installer-shell, .atea-splash");
      setHomeownerVisible(!blocked);
    };
    detectHomeowner();
    const observer = new MutationObserver(detectHomeowner);
    observer.observe(document.body, { childList: true, subtree: true });
    const timer = window.setInterval(detectHomeowner, 500);
    return () => { alive = false; observer.disconnect(); window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    const unsubscribe = mqttDeviceService.subscribe((state) => {
      setConnected(state.connection === "online");
      setHardwareMode(state.hardwareMode || "");
    });
    return unsubscribe;
  }, []);

  const send = (command) => { void mqttDeviceService.send(command).catch(() => undefined); };
  const closeShowcase = () => { send({ cmd: "stop" }); setShowcaseOpen(false); };
  const applyScene = (scene) => {
    send({ cmd: "scene", sceneId: scene.id });
    send({ cmd: "led", on: scene.brightness > 0, brightness: Math.round(scene.brightness * 2.55) });
    if (scene.id === "rain") send({ cmd: "louver", open: false, angle: 0 });
    if (scene.id === "morning") send({ cmd: "louver", open: true, angle: 85 });
  };

  return (
    <>
      <Application />
      {homeownerVisible && !showcaseOpen && (
        <button type="button" aria-label="Open Atea experience" onClick={() => setShowcaseOpen(true)} style={{position:"fixed",right:18,top:18,zIndex:420,border:"1px solid rgba(196,168,122,.45)",borderRadius:999,padding:"11px 16px",background:"linear-gradient(110deg,#92702a,#c4a87a)",color:"#090806",fontFamily:"inherit",fontSize:10,fontWeight:700,letterSpacing:1.2,cursor:"pointer",boxShadow:"0 12px 34px rgba(0,0,0,.38)"}}>EXPERIENCE →</button>
      )}
      {showcaseOpen && (
        <UltimateShowcaseExperience
          connected={connected}
          hardwareMode={hardwareMode}
          onClose={closeShowcase}
          onScene={applyScene}
          onBrightness={(value) => send({ cmd: "led", on: value > 0, brightness: Math.round(value * 2.55) })}
          onRoof={(direction) => send({ cmd: "louver", open: direction === "open", angle: direction === "open" ? 85 : 0 })}
          onStop={() => send({ cmd: "stop" })}
        />
      )}
    </>
  );
}
