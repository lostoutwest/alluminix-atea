// ═══════════════════════════════════════════════════════════
//  ATEA AUTOMATION  ·  Complete Platform
//  Login → Tenant Splash → Homeowner App
//  PIN → Installer Commissioning Tool
// ═══════════════════════════════════════════════════════════

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createLiveDimmer } from './liveDimmer.js';
import FirmwareUpdatePanel from './FirmwareUpdatePanel.jsx';
import { App as CapacitorApp } from '@capacitor/app';
import { controlTick, cancelControlTick } from './controlHaptics.js';
import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  IconArrowDown,
  IconArrowUp,
  IconAdjustmentsHorizontal,
  IconArrowsMaximize,
  IconBrandGoogle,
  IconBluetooth,
  IconBulb,
  IconCalendarClock,
  IconCloudRain,
  IconSunHigh,
  IconEye,
  IconEyeOff,
  IconHome,
  IconLock,
  IconMail,
  IconMapPin,
  IconMoon,
  IconMusic,
  IconPalette,
  IconPlayerPlayFilled,
  IconPlayerStopFilled,
  IconSettings,
  IconShieldCheck,
  IconSparkles,
  IconSun,
  IconSunrise,
  IconTemperature,
  IconTool,
  IconWind,
} from '@tabler/icons-react';
import { bleProvisioningService } from '@/features/device/bleProvisioningService';
import { mqttDeviceService } from '@/features/device/mqttDeviceService';
import { getCurrentUser, handleAuthCallbackUrl, isSupabaseConfigured, loadProfile, onAuthStateChange, registerAccount, sendPasswordReset, signInWithEmail, signInWithGoogle, signOut } from '@/features/auth/supabaseAuthService';
import Logo from '@/shared/components/Logo';
import './AteaAuth.css';
import BladeDial from "./BladeDial";
import { roofPosition } from './roofPosition';
import { loadZoneConfiguration, saveZoneConfiguration, useZoneConfiguration, enabledZoneOptions, zoneLabel } from './zoneConfiguration';
import ShowcaseExperience from '@/features/showcase/ShowcaseExperience';

const C = {
  bg:"#111110", surface:"#1a1917", surface2:"#222120",
  border:"#2a2826", border2:"#333130",
  bronze:"#c4a87a", bronzeDim:"#8a6e50",
  stone:"#7a7068", text:"#f0ece4",
  textDim:"#6a6460", textMid:"#a09890",
};

const HOME_SHOW_DEMO = import.meta.env.MODE === "demo";

// ── Demo tenant data (white-label per louver company) ─────
const TENANTS = {
  "skyshade": { name:"SkyShade Outdoors",  logo:"🌤", tagline:"Premium Louvre Roofing",   color:"#0ea5e9", accent:"#0284c7" },
  "alfresco": { name:"Alfresco Living",     logo:"🌿", tagline:"Outdoor Living Specialists",color:"#22c55e", accent:"#16a34a" },
  "demo":     { name:"Alluminix",           logo:"",   tagline:"Powered by Atea Automation",color:"#c4a87a",accent:"#8a6e50" },
};

const ZONES = ["Zone 1"];
const DAYS   = ["S","M","T","W","T","F","S"];
const SCENES = [
  {id:"entertain",name:"Entertain",icon:"✦",desc:"Open skies, warm light",   angle:75,bri:65, heaterOn:false},
  {id:"shade",    name:"Shade",    icon:"◐",desc:"Full shade, cool comfort", angle:15,bri:30, heaterOn:false},
  {id:"evening",  name:"Evening",  icon:"◑",desc:"Warm glow, heated comfort",angle:50,bri:45, heaterOn:true },
  {id:"storm",    name:"Storm",    icon:"◈",desc:"Sealed & protected",       angle:0, bri:0,  heaterOn:false},
  {id:"sunrise",  name:"Sunrise",  icon:"○",desc:"Greet the morning",        angle:85,bri:90, heaterOn:false},
  {id:"open",     name:"Full Open",icon:"◎",desc:"Full panorama",            angle:85,bri:0,  heaterOn:false},
];
const SCENE_SETTINGS_KEY = "atea.sceneSettings";
const defaultSceneSettings = sc => ({
  entertain:{name:sc.name,angle:75,heaterOn:false,heaterTemp:22,lightsOn:true,brightness:65,rgbOn:false,rgbLevel:35,weather:true,musicOn:true,volume:55},
  shade:{name:sc.name,angle:15,heaterOn:false,heaterTemp:22,lightsOn:true,brightness:30,rgbOn:false,rgbLevel:20,weather:true,musicOn:false,volume:45},
  evening:{name:sc.name,angle:50,heaterOn:true,heaterTemp:22,lightsOn:true,brightness:45,rgbOn:false,rgbLevel:25,weather:true,musicOn:true,volume:45},
  storm:{name:sc.name,angle:0,heaterOn:false,heaterTemp:20,lightsOn:false,brightness:0,rgbOn:false,rgbLevel:0,weather:true,musicOn:false,volume:0},
  sunrise:{name:sc.name,angle:85,heaterOn:false,heaterTemp:20,lightsOn:true,brightness:90,rgbOn:false,rgbLevel:25,weather:true,musicOn:true,volume:30},
  open:{name:sc.name,angle:85,heaterOn:false,heaterTemp:22,lightsOn:false,brightness:0,rgbOn:false,rgbLevel:0,weather:true,musicOn:false,volume:0},
}[sc.id]||{name:sc.name,angle:sc.angle,heaterOn:sc.heaterOn,heaterTemp:22,lightsOn:sc.bri>0,brightness:sc.bri,rgbOn:false,rgbLevel:sc.bri,weather:true,musicOn:false,volume:68});
const loadSceneSettings = () => {
  try { const saved=JSON.parse(localStorage.getItem(SCENE_SETTINGS_KEY)||"null"); return Object.fromEntries(SCENES.map(sc=>[sc.id,{...defaultSceneSettings(sc),...(saved?.[sc.id]||{})}])); }
  catch { return Object.fromEntries(SCENES.map(sc=>[sc.id,defaultSceneSettings(sc)])); }
};
const SCENE_ICONS={entertain:IconSparkles,shade:IconMoon,evening:IconSun,storm:IconCloudRain,sunrise:IconSunrise,open:IconArrowsMaximize};
function SceneIcon({scene,size=22,color="currentColor"}){const SceneGlyph=SCENE_ICONS[scene?.id]||IconSparkles;return <SceneGlyph size={size} stroke={1.65} color={color}/>;}
const SERVICES = [
  {id:"spotify",   name:"Spotify",      color:"#1DB954", icon:"♫", url:"https://open.spotify.com/"},
  {id:"soundcloud",name:"SoundCloud",   color:"#ff5500", icon:"◉", url:"https://soundcloud.com/"},
  {id:"apple",     name:"Apple Music",  color:"#fc3c44", icon:"♩", url:"https://music.apple.com/"},
  {id:"tidal",     name:"TIDAL",        color:"#00d4d4", icon:"◈", url:"https://listen.tidal.com/"},
];
const TRACKS = [
  {id:1,title:"Golden Hour",     artist:"JVKE",           duration:"3:29",service:"spotify"},
  {id:2,title:"As It Was",       artist:"Harry Styles",   duration:"2:37",service:"apple"},
  {id:3,title:"Moth To A Flame", artist:"Swedish House Mafia",duration:"3:56",service:"tidal"},
  {id:4,title:"Blinding Lights", artist:"The Weeknd",     duration:"3:20",service:"soundcloud"},
  {id:5,title:"Levitating",      artist:"Dua Lipa",       duration:"3:23",service:"bluetooth"},
  {id:6,title:"Heat Waves",      artist:"Glass Animals",  duration:"3:59",service:"spotify"},
  {id:7,title:"Shivers",         artist:"Ed Sheeran",     duration:"3:27",service:"spotify"},
  {id:8,title:"Midnight Rain",   artist:"Taylor Swift",   duration:"5:06",service:"apple"},
];

function useWeather() {
  const [w,setW]=useState({location:"Auckland",temp:19,rain:false,wind:11,condition:"Clear",loaded:false});
  useEffect(()=>{
    (async()=>{
      try{
        const r=await fetch("https://api.open-meteo.com/v1/forecast?latitude=-36.8485&longitude=174.7633&current=temperature_2m,precipitation,weather_code,wind_speed_10m&timezone=auto");
        const d=await r.json();const c=d.current;
        const cond=c.weather_code===0?"Clear":c.weather_code<=2?"Partly Cloudy":c.weather_code>=51?"Rain":"Cloudy";
        setW({location:"Auckland",temp:c.temperature_2m,rain:c.precipitation>0.1||c.weather_code>=51,wind:c.wind_speed_10m,condition:cond,loaded:true});
      }catch{setW(p=>({...p,loaded:true}));}
    })();
    const iv=setInterval(()=>setW(p=>({...p,wind:Math.max(0,p.wind+(Math.random()-.5)*1.2)})),9000);
    return()=>clearInterval(iv);
  },[]);
  return w;
}

function vibrate(ms=8){try{if(navigator?.vibrate)navigator.vibrate(ms);}catch{}}
function formatTime(seconds=0){
  if(!Number.isFinite(seconds)||seconds<0)return "0:00";
  const mins=Math.floor(seconds/60);
  return `${mins}:${String(Math.floor(seconds%60)).padStart(2,"0")}`;
}

const BluetoothAudio = registerPlugin('BluetoothAudio');

// ═══════════════════════════════════════════════════════════
//  ROOT ROUTER
// ═══════════════════════════════════════════════════════════
export default function App() {
  const [phase,setPhase]   = useState("login");   // login|splash|app|showcase|installer
  const [tenant,setTenant] = useState(TENANTS.demo);
  const [userName,setUN]   = useState(HOME_SHOW_DEMO ? "Home Show Guest" : "Sarah");
  const [authError,setAuthError] = useState("");
  const guestActive=useRef(false);
  const enterGuest=()=>{guestActive.current=true;setAuthError("");setTenant(TENANTS.demo);setUN("Home Show Guest");setPhase("showcase");};
  const leaveGuest=()=>{guestActive.current=false;setPhase("login");};

  const handleLogin = (result, legacyName) => {
    const profile = typeof result === "object" ? result.profile : null;
    const tenantKey = profile?.tenantId === "t1" ? "skyshade" : "demo";
    const name = profile?.name || legacyName || "Homeowner";
    setAuthError("");
    setTenant(TENANTS[tenantKey]||TENANTS.demo);
    setUN(name);
    setPhase(profile?.role === "installer" ? "installer" : "splash");
  };

  useEffect(()=>{
    if(HOME_SHOW_DEMO)return;
    if(!isSupabaseConfigured)return;
    let active=true;
    const hydrate=async(user)=>{
      if(guestActive.current)return;
      if(!user){if(active){setPhase("login");setAuthError("");}return;}
      try{const profile=await loadProfile(user);if(active&&!guestActive.current)handleLogin({profile});}
      catch(error){if(active&&!guestActive.current){setAuthError(error instanceof Error?error.message:"Account profile is not ready yet.");setPhase("login");}}
    };
    void getCurrentUser().then(hydrate).catch(error=>setAuthError(error instanceof Error?error.message:"Could not restore your account session."));
    const unsubscribe=onAuthStateChange(user=>{void hydrate(user);});
    let removeUrlListener;
    if(Capacitor.isNativePlatform()){
      void CapacitorApp.addListener("appUrlOpen",({url})=>{
        void handleAuthCallbackUrl(url).then(user=>hydrate(user)).catch(error=>{
          if(active&&!guestActive.current){setAuthError(error instanceof Error?error.message:"Could not complete the email sign-in link.");setPhase("login");}
        });
      }).then(handle=>{removeUrlListener=()=>handle.remove();});
    }
    return ()=>{unsubscribe();void removeUrlListener?.();};
  },[]);

  useEffect(()=>{
    if(phase==="splash"){
      const t=setTimeout(()=>setPhase("app"),7500);
      return()=>clearTimeout(t);
    }
  },[phase]);

  if(phase==="login")     return <LoginScreen onLogin={handleLogin} onInstaller={()=>setPhase("installer")} onHomeShow={enterGuest} authError={authError}/>;
  if(phase==="splash")    return <SplashScreen onComplete={()=>setPhase("app")}/>;
  if(phase==="app")       return <HomeownerApp tenant={tenant} userName={userName} onLogout={()=>{void signOut();setPhase("login")}} onInstaller={()=>setPhase("installer")}/>;
  if(phase==="showcase")  return <HomeownerApp tenant={tenant} userName="Guest" onLogout={leaveGuest} onInstaller={()=>setPhase("installer")}/>;
  if(phase==="installer") return <InstallerApp onBack={()=>setPhase("login")}/>;
  return null;
}

// ═══════════════════════════════════════════════════════════
//  LOGIN SCREEN — Atea Automation branding
// ═══════════════════════════════════════════════════════════
function LoginScreen({onLogin, onInstaller, onHomeShow, authError=""}) {
  const [email,setEmail] = useState("");
  const [pass,setPass] = useState("");
  const [name,setName] = useState("");
  const [mode,setMode] = useState("signin");
  const [remember,setRemember] = useState(true);
  const [showPass,setShowPass] = useState(false);
  const [showInstallerGate,setShowInstallerGate] = useState(false);
  const [installerAccessPin,setInstallerAccessPin] = useState("");
  const [loading,setLoading]= useState(false);
  const [err,setErr] = useState("");
  const installerAccessPinRequired=import.meta.env.VITE_INSTALLER_ACCESS_PIN;

  const DEMO_ACCOUNTS = [
    {email:"sarah@home.com",    pass:"demo", tenant:"skyshade", name:"Sarah"},
    {email:"linda@home.com",    pass:"demo", tenant:"alfresco", name:"Linda"},
    {email:"guest@atea.app",    pass:"demo", tenant:"demo",     name:"Guest"},
  ];

  const doLogin = async (event) => {
    event?.preventDefault();
    const form=event?.currentTarget;
    const data=form?new FormData(form):null;
    const submittedEmail=String(data?.get("email")||email).trim().toLowerCase();
    const submittedPass=String(data?.get("password")||pass);
    setErr(authError||""); setLoading(true);
    if(isSupabaseConfigured){
      try{
        if(mode==="register"){
          if(!name.trim()){setErr("Enter your name.");setLoading(false);return;}
          const result=await registerAccount(submittedEmail,submittedPass,name);
          if(!result.session){setErr("Account created. Check your email to verify the account, then sign in.");setLoading(false);return;}
          const profile=await loadProfile(result.user);
          onLogin({profile});
        }else{
          const user=await signInWithEmail(submittedEmail,submittedPass);
          const profile=await loadProfile(user);
          onLogin({profile});
        }
      }catch(error){setErr(error instanceof Error?error.message:"Account request failed.");}
      finally{setLoading(false);}
      return;
    }
    setTimeout(()=>{
      const acct=DEMO_ACCOUNTS.find(a=>a.email===submittedEmail&&a.pass===submittedPass);
      if(!submittedEmail||!submittedPass){
        setErr("Enter your email and password."); setLoading(false); return;
      }
      if(submittedEmail.length<2){
        setErr("Enter your email address or username."); setLoading(false); return;
      }
      const emailName=submittedEmail.split("@")[0]
        .split(/[._-]+/)
        .filter(Boolean)
        .map(part=>part.charAt(0).toUpperCase()+part.slice(1))
        .join(" ")||"Homeowner";
      onLogin(acct?.tenant||"demo",acct?.name||emailName);
    },350);
  };

  const doGoogleLogin = async () => {
    setErr("");
    setLoading(true);
    if(!isSupabaseConfigured){setTimeout(()=>onLogin("demo", "Guest"),600);return;}
    try{const user=await signInWithGoogle();if(user){const profile=await loadProfile(user);onLogin({profile});}}catch(error){setErr(error instanceof Error?error.message:"Google sign-in failed.");}finally{setLoading(false);}
  };
  const recoverPassword=async()=>{
    if(!email.trim()){setErr("Enter your email first.");return;}
    if(!isSupabaseConfigured){setErr("Password recovery requires the cloud account service.");return;}
    try{await sendPasswordReset(email.trim().toLowerCase());setErr("Password reset email sent.");}catch(error){setErr(error instanceof Error?error.message:"Could not send password reset email.");}
  };
  const unlockInstaller=(pin=installerAccessPin)=>{
    if(!installerAccessPinRequired){setErr("Installer access PIN is not configured for this build.");return;}
    if(pin!==installerAccessPinRequired){setErr("Incorrect installer access PIN.");setInstallerAccessPin("");return;}
    setErr("");
    setInstallerAccessPin("");
    onInstaller();
  };
  const enterInstallerDigit=(digit)=>{
    const next=`${installerAccessPin}${digit}`.slice(0,6);
    setInstallerAccessPin(next);
    setErr("");
    if(next.length===6) window.setTimeout(()=>unlockInstaller(next),0);
  };

  return (
    <div className="atea-login">
      <div className="atea-login__backdrop" aria-hidden="true" />
      <video className="atea-login__video-preload" aria-hidden="true" muted playsInline preload="auto" tabIndex={-1}>
        <source src="/brand/atea-louver-splash.mp4" type="video/mp4" />
      </video>
      <main className="atea-login__content">
        {showInstallerGate?<section aria-label="Installer access" style={{width:"100%",maxWidth:320,margin:"0 auto",padding:"24px 0",textAlign:"center"}}>
          <div aria-label="Six digit PIN entry" style={{display:"flex",justifyContent:"center",gap:13,marginBottom:28}}>{Array.from({length:6},(_,index)=><span key={index} style={{width:15,height:15,borderRadius:"50%",background:index<installerAccessPin.length?"#c4a87a":"transparent",border:"1px solid #c4a87a",boxShadow:index<installerAccessPin.length?"0 0 12px rgba(196,168,122,0.55)":"none"}}/>)}</div>
          {err&&<p className="atea-login__message" role="alert">{err}</p>}
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10}}>{[1,2,3,4,5,6,7,8,9,"clear",0,"back"].map(key=>{
            const label=key==="clear"?"Clear PIN":key==="back"?"Delete PIN digit":String(key);
            const action=key==="clear"?()=>setInstallerAccessPin(""):key==="back"?()=>setInstallerAccessPin(value=>value.slice(0,-1)):()=>enterInstallerDigit(key);
            return <button key={key} aria-label={label} onClick={action} style={{height:58,borderRadius:10,border:"1px solid rgba(196,168,122,0.28)",background:"rgba(7,7,6,0.78)",color:"#f0ece4",fontSize:key==="clear"||key==="back"?12:20,cursor:"pointer"}} type="button">{key==="clear"?"Clear":key==="back"?"Back":key}</button>;
          })}</div>
          <button aria-label="Return to sign in" onClick={()=>{setInstallerAccessPin("");setShowInstallerGate(false);setErr("");}} style={{marginTop:20,background:"transparent",border:0,color:"#a09890",fontSize:12,cursor:"pointer"}} type="button">Cancel</button>
        </section>:<>
        <header className="atea-login__brand">
          <Logo size={44} variant="wordmark" />
          <span className="atea-login__brand-rule" />
          <p>Smart Outdoor Living</p>
        </header>

        <form className="atea-login__form" onSubmit={doLogin}>
          {mode==="register"&&<><label className="atea-login__label" htmlFor="atea-name">Name</label><div className="atea-login__field"><IconHome aria-hidden="true" size={20} stroke={1.5}/><input autoComplete="name" id="atea-name" name="name" onChange={event=>setName(event.target.value)} placeholder="Your name" type="text" value={name}/></div></>}
          <label className="atea-login__label" htmlFor="atea-email">Email address</label>
          <div className="atea-login__field">
            <IconMail aria-hidden="true" size={20} stroke={1.5} />
            <input
              autoComplete="username"
              id="atea-email"
              name="email"
              onChange={event=>setEmail(event.target.value)}
              placeholder="Email or username"
              type="text"
              value={email}
            />
          </div>

          <label className="atea-login__label" htmlFor="atea-password">Password</label>
          <div className="atea-login__field">
            <IconLock aria-hidden="true" size={20} stroke={1.5} />
            <input
              autoComplete="current-password"
              id="atea-password"
              name="password"
              onChange={event=>setPass(event.target.value)}
              placeholder="Enter your password"
              type={showPass ? "text" : "password"}
              value={pass}
            />
            <button
              aria-label={showPass ? "Hide password" : "Show password"}
              className="atea-login__visibility"
              onClick={()=>setShowPass(value=>!value)}
              type="button"
            >
              {showPass ? <IconEyeOff size={20} stroke={1.5} /> : <IconEye size={20} stroke={1.5} />}
            </button>
          </div>

          <div className="atea-login__options">
            <label className="atea-login__remember">
              <input
                checked={remember}
                onChange={event=>setRemember(event.target.checked)}
                type="checkbox"
              />
              <span>Remember me</span>
            </label>
            <button onClick={recoverPassword} type="button">Forgot password?</button>
          </div>

          {err && <p className="atea-login__message" role="alert">{err}</p>}

          <button className="atea-login__submit" disabled={loading} type="submit">
            {loading ? "Connecting…" : mode==="register" ? "Create account" : "Sign In"}
          </button>

          {onHomeShow&&<button className="atea-login__google" onClick={onHomeShow} type="button">
            <IconSparkles aria-hidden="true" size={22} stroke={2} />
            <span>Continue as Guest</span>
          </button>}

          <div className="atea-login__divider"><span>or</span></div>

          <button className="atea-login__google" disabled={loading} onClick={doGoogleLogin} type="button">
            <IconBrandGoogle aria-hidden="true" size={22} stroke={2} />
            <span>Sign in with Google</span>
          </button>

          <button className="atea-login__create" onClick={()=>{setMode(mode==="signin"?"register":"signin");setErr("");}} type="button">
            {mode==="signin"?"Create an account":"Already have an account? Sign in"}
          </button>
          <button className="atea-login__installer" onClick={()=>{setErr("");setShowInstallerGate(true);}} type="button">Installer mode</button>
        </form>
        </>}
      </main>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  SPLASH SCREEN — Tenant branding + Atea attribution
// ═══════════════════════════════════════════════════════════
function SplashScreen({onComplete}) {
  const [videoReady,setVideoReady]=useState(false);
  const [ending,setEnding]=useState(false);
  const finishTimer=useRef(null);
  const finish=()=>{
    if(finishTimer.current)return;
    setEnding(true);
    finishTimer.current=window.setTimeout(onComplete,320);
  };
  useEffect(()=>()=>{
    if(finishTimer.current)window.clearTimeout(finishTimer.current);
  },[]);
  return (
    <div className="atea-splash">
      <video
        aria-label="Motorised louver roof opening in warm architectural light"
        autoPlay
        className={`atea-splash__video${videoReady?" is-ready":""}${ending?" is-ending":""}`}
        muted
        onCanPlay={()=>setVideoReady(true)}
        onEnded={finish}
        onError={onComplete}
        playsInline
        poster="/brand/alluminix-splash.png"
        preload="auto"
      >
        <source src="/brand/atea-louver-splash.mp4" type="video/mp4" />
      </video>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  HOMEOWNER APP
// ═══════════════════════════════════════════════════════════
function HomeownerApp({tenant, userName, onLogout, onInstaller, initialShowcase=false}) {
  const [screen,setScreen]       = useState("home");
  const [selectedZoneIndex,setZone] = useState(0);
  const [angle,setAngle]         = useState(0);
  const [ledOn,setLedOn]         = useState(true);
  const [brightness,setBri]      = useState(55);
  const [ledColor,setLedColor]   = useState({r:255,g:190,b:120});
  const [heaterOn,setHOn]        = useState(false);
  const [heaterTemp,setHTemp]    = useState(22);
  const [lockRequested,setLocked] = useState(true);
  const [activeScene,setAS]      = useState(null);
  const [weatherAuto,setWA]      = useState(true);
  const [sunriseMode,setSunrise]  = useState(false);
  const [moving,setMoving]       = useState(false);
  const [toast,setToast]         = useState(null);
  const [musicOpen,setMusicOpen] = useState(false);
  const [showcaseOpen,setShowcaseOpen] = useState(initialShowcase);
  const [playing,setPlaying]     = useState(false);
  const [track,setTrack]         = useState({id:"local",title:"Choose an audio file",artist:"Device audio",duration:"0:00",service:"spotify"});
  const [svcId,setSvcId]         = useState("spotify");
  const [volume,setVol]          = useState(68);
  const [btConn,setBt]           = useState(false);
  const [progress,setProgress]   = useState(0);
  const [audioSrc,setAudioSrc]   = useState("");
  const [audioDuration,setAudioDuration] = useState(0);
  const [deviceState,setDeviceState] = useState({connection:"unconfigured"});
  const zoneConfiguration=useZoneConfiguration();
  const availableZones=enabledZoneOptions(zoneConfiguration);
  const zone=availableZones.some(item=>item.index===selectedZoneIndex)?selectedZoneIndex:(availableZones[0]?.index??0);
  const locked=lockRequested&&availableZones.length>1;
  const [sceneSettings,setSceneSettings]=useState(loadSceneSettings);
  const customScenes=SCENES.map(sc=>({...sc,...sceneSettings[sc.id]}));
  const [schedules,setSched]     = useState(()=>{
    const fallback=[
      {id:1,name:"Morning light",time:"07:00",days:[1,2,3,4,5],sceneId:"sunrise",on:true},
      {id:2,name:"Evening gather",time:"18:30",days:[5,6],sceneId:"evening",on:true},
      {id:3,name:"Night seal",time:"22:30",days:[0,1,2,3,4,5,6],sceneId:"storm",on:false},
    ];
    try{const saved=JSON.parse(localStorage.getItem("atea.schedules")||"null");return Array.isArray(saved)?saved:fallback;}catch{return fallback;}
  });

  const weather  = useWeather();
  const lastARef = useRef(angle);
  const progRef  = useRef(0);
  const audioRef = useRef(null);
  const audioUrlRef = useRef("");
  const moveTimerRef = useRef(null);

  const notify = useCallback((msg)=>{setToast(msg);setTimeout(()=>setToast(null),2600);},[]);

  const dimmerRef = useRef(null);
  useEffect(()=>{
    const dimmer=createLiveDimmer(
      (command,final)=>bleProvisioningService.supportsLiveBrightness()
        ? bleProvisioningService.sendLiveBrightness(command.brightness)
        : mqttDeviceService.send(command,{live:!final}),
      error=>notify(error.message),
    );
    dimmerRef.current=dimmer;
    return ()=>{dimmer.dispose();dimmerRef.current=null;};
  },[notify]);
  const sendDeviceCommand = useCallback((command)=>{
    if(command.cmd==="led"||command.cmd==="scene")dimmerRef.current?.cancel();
    const request=command.cmd==="led"&&bleProvisioningService.isConnected()
      ? bleProvisioningService.sendInstallerTest(command)
      : mqttDeviceService.send(command);
    void request.catch((error)=>notify(error.message));
  },[notify]);

  const syncSchedules=useCallback(async(items)=>{
    try{
      for(let id=1;id<=8;id++)await mqttDeviceService.send({cmd:"schedule",action:"clear",id});
      for(const [index,item] of items.slice(0,8).entries()){
        const [hour,minute]=String(item.time||"00:00").split(":").map(Number);
        const daysMask=(item.days||[]).reduce((mask,day)=>mask|(1<<day),0);
        const sceneDefinition=SCENES.find(scene=>scene.id===item.sceneId)||SCENES[0];
        const scene={...defaultSceneSettings(sceneDefinition),...(sceneSettings[sceneDefinition.id]||{})};
        await mqttDeviceService.send({
          cmd:"schedule",action:"set",id:index+1,on:Boolean(item.on),hour,minute,daysMask,sceneId:sceneDefinition.id,
          angle:scene.angle,lightsOn:scene.lightsOn,brightness:Math.round((scene.lightsOn?scene.brightness:0)*2.55),
          heaterOn:scene.heaterOn,heaterTarget:scene.heaterTemp,weather:scene.weather,
        });
      }
    }catch(error){notify(error instanceof Error?error.message:"Could not sync schedules to the controller");}
  },[notify,sceneSettings]);

  const retryDevice=useCallback(async()=>{
    try{
      await mqttDeviceService.disconnect();
      await mqttDeviceService.connect();
      notify("Checking the ESP32 connection");
    }catch(error){notify(error instanceof Error?error.message:"Unable to reconnect");}
  },[notify]);

  useEffect(()=>{
    const unsubscribe=mqttDeviceService.subscribe(setDeviceState);
    void mqttDeviceService.connect().catch((error)=>notify(error.message));
    return unsubscribe;
  },[notify]);

  useEffect(()=>{
    if(deviceState.connection==="online")syncSchedules(schedules);
  },[deviceState.connection,syncSchedules,schedules]);

  useEffect(()=>{
    const selectedZone=deviceState.zones?.find((item)=>item.index===(locked?(availableZones[0]?.index??0)+1:zone+1));
    const position=roofPosition(selectedZone);
    if(position){setAngle(position.angle);lastARef.current=position.angle;}
    if(selectedZone)setMoving(Boolean(selectedZone.moving));
    if(typeof deviceState.ledOn==="boolean")setLedOn(deviceState.ledOn);
    if(typeof deviceState.brightness==="number"&&dimmerRef.current?.acceptsStatus(deviceState.brightness))setBri(Math.round((deviceState.brightness/255)*100));
    if(Number.isFinite(deviceState.ledR)&&Number.isFinite(deviceState.ledG)&&Number.isFinite(deviceState.ledB))setLedColor({r:deviceState.ledR,g:deviceState.ledG,b:deviceState.ledB});
    if(typeof deviceState.heaterOn==="boolean")setHOn(deviceState.heaterOn);
    if(typeof deviceState.heaterTarget==="number")setHTemp(deviceState.heaterTarget);
    if(typeof deviceState.zonesLocked==="boolean")setLocked(deviceState.zonesLocked);
    if(typeof deviceState.autoCloseRain==="boolean")setWA(deviceState.autoCloseRain);
    if(deviceState.activeScene)setAS(deviceState.activeScene);
  },[deviceState,locked,zone]);

  const animateTo = useCallback((target,sendCommand=true)=>{
    if(!availableZones.length){notify("Enable a roof zone in Installer Mode first");return;}
    const safeTarget=Math.max(0,Math.min(160,target));
    if(moveTimerRef.current)clearInterval(moveTimerRef.current);
    if(!HOME_SHOW_DEMO||deviceState.connection==="online"){
      if(deviceState.connection!=="online"){notify("Connect to the roof controller first");return;}
      setMoving(true);
      if(sendCommand)void mqttDeviceService.send({cmd:"louver",zone:locked?undefined:zone+1,open:safeTarget>0,angle:safeTarget}).catch(error=>{setMoving(false);notify(error.message);});
      return;
    }
    // Guest demo only: emulate a 25-second calibrated full stroke.
    const start=lastARef.current,diff=safeTarget-start;
    if(diff===0) return;
    setMoving(true);const started=performance.now(),duration=Math.abs(diff)/160*25000;
    const iv=setInterval(()=>{
      const progress=Math.min(1,(performance.now()-started)/duration);
      const next=start+(safeTarget-start)*progress;
      setAngle(next);lastARef.current=next;
      if(progress>=1){clearInterval(iv);moveTimerRef.current=null;setMoving(false);}
    },100);
    moveTimerRef.current=iv;
  },[locked,deviceState.connection,notify,zone,availableZones.length]);

  const stopMovement=useCallback(()=>{
    if(moveTimerRef.current){clearInterval(moveTimerRef.current);moveTimerRef.current=null;}
    setMoving(false);
    if(!HOME_SHOW_DEMO||deviceState.connection==="online")sendDeviceCommand({cmd:"stop",zone:locked?undefined:zone+1});
    notify("Stop requested");
  },[deviceState.connection,locked,notify,sendDeviceCommand,zone]);

  useEffect(()=>()=>{if(moveTimerRef.current)clearInterval(moveTimerRef.current);},[]);

  const setLighting=(next)=>{setLedOn(next);sendDeviceCommand({cmd:"led",zone:locked?undefined:zone+1,on:next});};
  const setBrightness=(next,final=false)=>{
    const value=Math.max(0,Math.min(100,next));
    setBri(value);
    dimmerRef.current?.set({cmd:"led",zone:locked?undefined:zone+1,brightness:Math.round(value*2.55)},final);
  };
  useEffect(()=>{dimmerRef.current?.cancel();},[zone,locked,screen,deviceState.connection]);
  const runShowcaseScene=useCallback((nextScene)=>{
    const target=deviceState.hardwareMode==="prototype-hbridge"?nextScene.benchRoof:nextScene.roof;
    setAS(nextScene.sceneId);setLedOn(nextScene.light>0);setBri(nextScene.light);
    animateTo(target);
    sendDeviceCommand({cmd:"led",zone:locked?undefined:zone+1,on:nextScene.light>0,brightness:Math.round(nextScene.light*2.55)});
  },[animateTo,deviceState.hardwareMode,locked,sendDeviceCommand,zone]);
  const runShowcaseBrightness=useCallback((next)=>{
    const level=Math.max(0,Math.min(100,Math.round(next)));
    setLedOn(level>0);setBri(level);
    sendDeviceCommand({cmd:"led",zone:locked?undefined:zone+1,on:level>0,brightness:Math.round(level*2.55)});
  },[locked,sendDeviceCommand,zone]);
  const runShowcaseRoof=useCallback((direction)=>animateTo(direction==="open"?160:0),[animateTo]);
  const setLedColour=(color)=>{setLedColor(color);sendDeviceCommand({cmd:"led",zone:locked?undefined:zone+1,r:color.r,g:color.g,b:color.b});};
  const setHeating=(next)=>{setHOn(next);sendDeviceCommand({cmd:"heater",on:next,target:heaterTemp});};
  const setHeaterTarget=(next)=>{setHTemp(next);sendDeviceCommand({cmd:"heater",on:heaterOn,target:next});};
  const setZonesLocked=(next)=>{setLocked(next);sendDeviceCommand({cmd:"zonesLocked",locked:next});};
  useEffect(()=>{
    if(availableZones.length<=1&&deviceState.connection==="online"&&deviceState.zonesLocked===true)
      sendDeviceCommand({cmd:"zonesLocked",locked:false});
  },[availableZones.length,deviceState.connection,deviceState.zonesLocked,sendDeviceCommand]);
  const setWeatherResponse=(next)=>{setWA(next);sendDeviceCommand({cmd:"autoClose",enabled:next});};
  const applyScene=(sc)=>{
    const brightnessValue=Math.round((sc.lightsOn?sc.brightness:0)*2.55);
    setAS(sc.id);setBri(sc.lightsOn?sc.brightness:0);setLedOn(sc.lightsOn);setHOn(sc.heaterOn);setHTemp(sc.heaterTemp);setWA(sc.weather);setPlaying(sc.musicOn);setVol(sc.volume);
    sendDeviceCommand({cmd:"scene",sceneId:sc.id,angle:sc.angle,lightsOn:sc.lightsOn,brightness:brightnessValue,heaterOn:sc.heaterOn,heaterTarget:sc.heaterTemp,weather:sc.weather});
    notify(`${sc.name} activated`);
  };

  const saveSceneSettings=next=>setSceneSettings(current=>{const value=typeof next==="function"?next(current):next;try{localStorage.setItem(SCENE_SETTINGS_KEY,JSON.stringify(value));}catch{}return value;});

  const loadAudioFile=useCallback((file)=>{
    if(!file)return;
    if(audioUrlRef.current)URL.revokeObjectURL(audioUrlRef.current);
    const url=URL.createObjectURL(file);
    audioUrlRef.current=url;
    setAudioSrc(url);
    setAudioDuration(0);
    setProgress(0);progRef.current=0;
    setTrack({id:`local-${file.name}-${file.lastModified}`,title:file.name.replace(/\.[^.]+$/,""),artist:"Local audio",duration:"0:00",service:svcId});
    setPlaying(true);
    notify(`Loaded ${file.name}`);
  },[notify,svcId]);

  useEffect(()=>{
    const audio=audioRef.current;
    if(!audio)return;
    if(playing&&audioSrc){
      void audio.play().catch(()=>{setPlaying(false);notify("Select an audio file or open a streaming service");});
    }else audio.pause();
  },[audioSrc,playing,notify]);

  useEffect(()=>{if(audioRef.current)audioRef.current.volume=volume/100;},[volume]);
  useEffect(()=>()=>{if(audioUrlRef.current)URL.revokeObjectURL(audioUrlRef.current);},[]);

  const seekAudio=useCallback((nextProgress)=>{
    const audio=audioRef.current;
    if(!audio||!Number.isFinite(audio.duration)||audio.duration<=0)return;
    audio.currentTime=(Math.max(0,Math.min(100,nextProgress))/100)*audio.duration;
  },[]);

  const openProvider=useCallback((service)=>{
    setSvcId(service.id);
    window.open(service.url,"_blank","noopener,noreferrer");
    notify(`${service.name} opened · audio follows your phone output`);
  },[notify]);

  const openBluetoothSettings=useCallback(async()=>{
    try{
      if(Capacitor.getPlatform()==="android")await BluetoothAudio.openSettings();
      else if(Capacitor.getPlatform()==="web")window.open("https://support.google.com/android/answer/9075925","_blank","noopener,noreferrer");
      setBt(true);
      notify(Capacitor.getPlatform()==="ios"?"Select your speaker from iOS Control Centre audio output":"Select your Bluetooth speaker, then return to Atea");
    }catch{
      notify("Open Android Bluetooth settings and select your speaker");
    }
  },[notify]);

  const liveWeather={...weather,rain:deviceState.rain??weather.rain,wind:deviceState.wind??weather.wind};
  const safetyRain=weatherAuto&&liveWeather.rain;
  const safetyWind=weatherAuto&&liveWeather.wind>40;
  useEffect(()=>{
    if(safetyRain&&!safetyWind){animateTo(0);notify("Rain detected · closing automatically");}
    if(safetyWind){animateTo(70);notify("Wind protection · adjusting position");}
  },[safetyRain,safetyWind,animateTo,notify]);

  const svc = SERVICES.find(s=>s.id===svcId);
  const pct = Math.round((angle/160)*100);
  const skipNext=()=>{if(audioRef.current&&Number.isFinite(audioRef.current.duration))audioRef.current.currentTime=Math.min(audioRef.current.duration,audioRef.current.currentTime+15);};
  const skipPrev=()=>{if(audioRef.current)audioRef.current.currentTime=Math.max(0,audioRef.current.currentTime-15);};

  const TABS = [{id:"home",icon:IconHome,label:"Roof"},{id:"accessories",icon:IconAdjustmentsHorizontal,label:"Accessories"},{id:"scenes",icon:IconSparkles,label:"Scenes"},{id:"schedule",icon:IconCalendarClock,label:"Schedule"},{id:"settings",icon:IconSettings,label:"Settings"}];

  return (
    <div className="atea-app-shell" style={{height:"100dvh",minHeight:"100vh",background:"radial-gradient(circle at 50% -12%,#26221d 0%,#0a0908 34%,#020202 100%)",fontFamily:"var(--font-ui)",color:C.text,maxWidth:430,margin:"0 auto",position:"relative",overflowX:"hidden",overflowY:"auto",WebkitOverflowScrolling:"touch",overscrollBehaviorY:"contain"}}>
      <GS/>
      {showcaseOpen&&<ShowcaseExperience
        connected={deviceState.connection==="online"}
        hardwareMode={deviceState.hardwareMode}
        lightingOn={ledOn}
        brightness={brightness}
        onClose={()=>setShowcaseOpen(false)}
        onScene={runShowcaseScene}
        onLighting={setLighting}
        onBrightness={runShowcaseBrightness}
        onRoof={runShowcaseRoof}
        onStop={stopMovement}
      />}
      <audio
        ref={audioRef}
        src={audioSrc||undefined}
        onLoadedMetadata={event=>{
          const duration=event.currentTarget.duration||0;
          setAudioDuration(duration);
          setTrack(current=>({...current,duration:formatTime(duration)}));
        }}
        onTimeUpdate={event=>{
          const audio=event.currentTarget;
          const next=audio.duration?(audio.currentTime/audio.duration)*100:0;
          progRef.current=next;setProgress(next);
        }}
        onEnded={()=>{setPlaying(false);setProgress(100);progRef.current=100;}}
      />
      {toast&&<Toast msg={toast}/>}
      {!showcaseOpen&&screen==="home"&&(
        <button className="showcase-launch" onClick={()=>setShowcaseOpen(true)}>
          <IconSparkles size={21}/>
          <span><strong>Home Show Showcase</strong><span>6 scenes · roof, light and sound</span></span>
          <IconArrowUp size={18}/>
        </button>
      )}

      {/* Safety ribbon */}
      {(safetyRain||safetyWind)&&(
        <div style={{background:"rgba(196,168,122,0.07)",borderBottom:`1px solid ${C.border}`,padding:"7px 20px",display:"flex",justifyContent:"space-between"}}>
          <span style={{fontSize:11,color:C.bronzeDim,letterSpacing:0.5}}>{safetyRain?"◈  Rain · closing automatically":"◈  Wind protection active"}</span>
          <span style={{fontSize:10,color:C.textDim}}>Auto</span>
        </div>
      )}

      {/* Now-playing ticker */}
      {playing&&(
        <div onClick={()=>setMusicOpen(true)} style={{background:C.surface,borderBottom:`1px solid ${C.border}`,padding:"8px 20px",cursor:"pointer",overflow:"hidden",position:"relative"}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <IconMusic size={18} stroke={1.7} color={svc?.color} style={{flexShrink:0,animation:"pulse 2s infinite"}}/>
            <div style={{overflow:"hidden",flex:1}}>
              <div style={{whiteSpace:"nowrap",animation:"ticker 16s linear infinite",display:"inline-block"}}>
                <span style={{fontSize:11,color:C.textMid,letterSpacing:0.2,fontWeight:400}}>
                  Now playing &nbsp;·&nbsp; {track.title} &nbsp;—&nbsp; {track.artist} &nbsp;&nbsp;&nbsp;&nbsp;
                  Now playing &nbsp;·&nbsp; {track.title} &nbsp;—&nbsp; {track.artist} &nbsp;&nbsp;&nbsp;&nbsp;
                </span>
              </div>
            </div>
            <span style={{fontSize:11,color:C.textDim,flexShrink:0}}>↑</span>
          </div>
          <div style={{position:"absolute",bottom:0,left:0,height:1,width:`${progress}%`,background:`linear-gradient(90deg,${C.bronzeDim},${svc?.color})`,transition:"width 0.3s linear"}}/>
        </div>
      )}

      {/* SCREENS */}
      {screen==="home"&&(
        <HomeScreen angle={angle} pct={pct} moving={moving} animateTo={animateTo} stopMovement={stopMovement}
          zone={zone} setZone={setZone} locked={locked} setLocked={setZonesLocked} weather={liveWeather} notify={notify}
          deviceState={deviceState} retryDevice={retryDevice} setAS={setAS} zoneOptions={availableZones}/>
      )}
      {screen==="accessories"&&<AccessoriesScreen ledOn={ledOn} setLedOn={setLighting} brightness={brightness} setBri={setBrightness}
        ledColor={ledColor} previewLedColor={setLedColor} setLedColor={setLedColour} heaterOn={heaterOn} setHOn={setHeating}
        heaterTemp={heaterTemp} setHTemp={setHeaterTarget} weather={liveWeather} playing={playing} track={track}
        onOpenMusic={()=>setMusicOpen(true)} svc={svc}/>}
      {screen==="scenes"&&<ScenesScreen scenes={customScenes} activeScene={activeScene} applyScene={applyScene} onSaveScene={saveSceneSettings} weatherAuto={weatherAuto} setWA={setWeatherResponse} sunriseMode={sunriseMode} setSunrise={setSunrise} notify={notify}/>}
      {screen==="schedule"&&<ScheduleScreen schedules={schedules} setSched={setSched} notify={notify} scenes={customScenes} deviceOnline={deviceState.connection==="online"}/>}
      {screen==="settings"&&<SettingsScreen zones={availableZones} angle={angle} locked={locked} setLocked={setZonesLocked} weatherAuto={weatherAuto} setWA={setWeatherResponse} sunriseMode={sunriseMode} setSunrise={setSunrise} tenant={tenant} onLogout={onLogout} onInstaller={onInstaller} deviceState={deviceState} scenes={customScenes} onSaveScene={saveSceneSettings}/>}

      {/* Bottom nav */}
      <div style={{position:"fixed",bottom:0,left:"50%",transform:"translateX(-50%)",width:"100%",maxWidth:430,background:"rgba(5,5,5,0.94)",backdropFilter:"blur(24px)",borderTop:`1px solid ${C.border}`,display:"flex",justifyContent:"space-around",padding:"12px 0 22px",zIndex:100,boxShadow:"0 -14px 40px rgba(0,0,0,0.38)"}}>
        {TABS.map(t=>(
          <button key={t.id} aria-label={t.label} title={t.label} onClick={()=>setScreen(t.id)} style={{width:56,height:44,background:screen===t.id?"rgba(196,168,122,0.1)":"transparent",border:`1px solid ${screen===t.id?"rgba(196,168,122,0.18)":"transparent"}`,borderRadius:16,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",padding:0,fontFamily:"inherit",boxShadow:screen===t.id?"0 8px 24px rgba(196,168,122,0.12)":"none",transition:"all .22s ease"}}>
            <t.icon size={29} stroke={1.65} color={screen===t.id?C.bronze:"#8c8782"}/>
          </button>
        ))}
      </div>

      {/* Music sheet */}
      {musicOpen&&<MusicSheet onClose={()=>setMusicOpen(false)} playing={playing} setPlaying={setPlaying} track={track} svcId={svcId} setSvcId={setSvcId} volume={volume} setVol={setVol} btConn={btConn} skipNext={skipNext} skipPrev={skipPrev} progress={progress} setProgress={v=>{setProgress(v);progRef.current=v;seekAudio(v);}} notify={notify} svc={svc} audioSrc={audioSrc} audioDuration={audioDuration} loadAudioFile={loadAudioFile} openProvider={openProvider} openBluetoothSettings={openBluetoothSettings}/>} 
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  HOME SCREEN
// ═══════════════════════════════════════════════════════════
export function HomeScreen({angle,pct,moving,animateTo,stopMovement,zone,setZone,locked,setLocked,weather,notify,setAS,deviceState,retryDevice,zoneNames=ZONES,zoneOptions=zoneNames.map((name,index)=>({name,index}))}) {
  const ROOF_MAX_ANGLE=160;
  const [weatherView,setWeatherView]=useState(0);
  const [dialAngle,setDialAngle]=useState(angle);
  const [dialPending,setDialPending]=useState(false);
  const dialRef=useRef(angle);
  const [showSelection,setShowSelection]=useState(false);
  const [targetAngle,setTargetAngle]=useState(angle);
  const targetRef=useRef(angle);
  useEffect(()=>{const timer=window.setInterval(()=>setWeatherView(value=>(value+1)%3),4200);return()=>window.clearInterval(timer);},[]);
  useEffect(()=>{
    if(moving)setShowSelection(false);
    if(moving||!showSelection){setDialAngle(angle);dialRef.current=angle;}
    if(!moving&&!showSelection){targetRef.current=angle;setTargetAngle(angle);}
  },[angle,moving,showSelection]);
  const chooseDialAngle=value=>{setDialAngle(value);dialRef.current=value;setDialPending(true);setShowSelection(true);};
  const beginJog=(target,label)=>{targetRef.current=target;setTargetAngle(target);setShowSelection(false);setDialPending(false);setAS(null);notify(`Hold to ${label.toLowerCase()} · release to stop`);animateTo(target);};
  const endJog=()=>stopMovement();
  const commitTarget=()=>{
    const committed=Math.max(0,Math.min(ROOF_MAX_ANGLE,dialRef.current));
    targetRef.current=committed;
    setTargetAngle(committed);
    setDialAngle(committed);
    setDialPending(false);
    setShowSelection(true);
    notify(`Target set to ${Math.round(committed / ROOF_MAX_ANGLE * 100)}%`);
  };
  const playPause=()=>{
    if(moving){stopMovement();return;}
    if(dialPending){notify("Tap the blade or percentage to set your target first");return;}
    const target=targetRef.current;
    if(Math.abs(target-angle)<.5){notify("Already at the selected position");return;}
    setShowSelection(false);setAS(null);animateTo(target);
  };
  const selectedZone=deviceState.zones?.find(item=>item.index===(locked?(zoneOptions[0]?.index??0)+1:zone+1));
  const positionLabel=Number.isFinite(selectedZone?.feedback)?"Roof position":Number.isFinite(selectedZone?.position)||Number.isFinite(selectedZone?.angle)?"Estimated roof position":"Waiting for roof position";
  const weatherReports=[
    {icon:IconMapPin,text:weather.location||"Auckland"},
    {icon:IconSunHigh,text:`${weather.condition} · ${weather.temp.toFixed(1)}°C`},
    {icon:IconWind,text:`Wind ${weather.wind.toFixed(0)} km/h${weather.rain?" · Rain":" · Dry"}`},
  ];
  const weatherReport=weatherReports[weatherView];
  const WeatherIcon=weatherReport.icon;
  return (
    <div style={{minHeight:"100dvh",paddingBottom:104}}>
      {/* Full-width partner banner */}
      <a href="https://www.alluminix.nz/" target="_blank" rel="noopener noreferrer" aria-label="Open the Alluminix website" style={{display:"block",width:"100%",padding:"22px 34px",background:"#000",borderBottom:`1px solid ${C.border}`,boxShadow:"0 14px 34px rgba(0,0,0,.7)"}}>
        <img src="/brand/alluminix-wordmark.png" alt="Alluminix" style={{display:"block",width:"100%",height:"auto",objectFit:"contain"}}/>
      </a>

      {/* Rotating local weather + simple connection status */}
      <div style={{padding:"9px 24px 0",display:"flex",alignItems:"center",justifyContent:"space-between",gap:14,minHeight:34}}>
        <div key={weatherView} style={{display:"flex",alignItems:"center",gap:8,color:C.textMid,animation:"weatherSwap .38s ease",minWidth:0}}>
          <WeatherIcon size={18} stroke={1.7} color={C.bronze}/>
          <span style={{fontSize:12,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{weatherReport.text}</span>
        </div>
        <button type="button" onClick={retryDevice} title={deviceState.connectionError||"Tap to check the ESP32"} style={{display:"flex",alignItems:"center",gap:6,flexShrink:0,border:0,background:"transparent",fontFamily:"inherit",cursor:"pointer",padding:"6px 0"}}>
          <span style={{width:9,height:9,borderRadius:"50%",background:deviceState.connection==="online"?"#22c55e":"#ef4444",boxShadow:`0 0 10px ${deviceState.connection==="online"?"#22c55e66":"#ef444466"}`}}/>
          <span style={{fontSize:12,color:C.textMid}}>{deviceState.connection==="online"?"Online":"Offline"}</span>
        </button>
      </div>

      {/* Dial */}
      <div style={{padding:"8px 24px 5px",display:"flex",justifyContent:"center"}}>
        <BladeDial theme={C} size={300} angle={moving?angle:dialAngle} moving={moving} targetAngle={targetAngle} setAngle={chooseDialAngle} lastARef={dialRef} onCommit={commitTarget} onCancel={()=>{setDialPending(false);setShowSelection(false);}}/>
      </div>
      <div style={{padding:"0 24px 8px",textAlign:"center",fontSize:11,color:dialPending?C.bronze:C.textMid}}>{dialPending?"Tap the blade or percentage to set target":`Target ${Math.round(targetAngle / ROOF_MAX_ANGLE * 100)}%`}</div>
      <div style={{padding:"0 24px 10px",textAlign:"center",fontSize:11,color:C.textMid}}>{positionLabel}{selectedZone?` · ${Math.round(angle/160*100)}%`:""}</div>

      {/* Action buttons */}
      {zoneOptions.length>0&&<div style={{padding:"0 24px",display:"flex",gap:9,marginBottom:10}}>
        <ActionBtn label="Close" understated onPressStart={()=>beginJog(0,"Close")} onPressEnd={endJog}/>
        <button type="button" className="atea-play-control" aria-label={moving?"Stop":"Play"} onClick={playPause} style={{"--play-accent":C.bronze,"--play-border":moving?"#dc7777":"#9bc9a5","--play-surface":C.surface,"--play-text":C.textMid}}>
          <span key={moving?"stop":"play"} className="atea-play-control__face">
            {moving?<IconPlayerStopFilled size={24}/>:<IconPlayerPlayFilled size={24}/>}
            <span>{moving?"STOP":"PLAY"}</span>
          </span>
        </button>
        <ActionBtn label="Open" understated onPressStart={()=>beginJog(ROOF_MAX_ANGLE,"Open")} onPressEnd={endJog}/>
      </div>}


      {/* Zone selector at the bottom of the roof controls */}
      <div style={{padding:"0 24px"}}>
        {zoneOptions.length===0&&<div style={{color:C.textMid,fontSize:12,paddingBottom:10}}>Enable a roof zone in Installer Mode.</div>}
        <div style={{display:"flex",background:C.surface,borderRadius:14,padding:4,border:`1px solid ${C.border2}`,gap:2}}>
          {[...(zoneOptions.length>1?[{index:-1,name:"All"}]:[]),...zoneOptions].map(({name:z,index:i})=>{
            const active=(locked&&i===-1)||((!locked||zoneOptions.length===1)&&zone===i);
            return <button key={i} aria-pressed={active} onClick={()=>{if(i===-1)setLocked(true);else{setLocked(false);setZone(i);}}} style={{flex:1,minWidth:0,minHeight:44,padding:"12px 2px",border:`1px solid ${active?C.bronzeDim:"transparent"}`,borderRadius:10,cursor:"pointer",fontFamily:"inherit",fontSize:12,overflowWrap:"anywhere",letterSpacing:0.1,transition:"all .2s ease",background:active?"#2e2b27":"transparent",color:active?C.bronze:C.textMid,fontWeight:active?500:400,boxShadow:active?"0 1px 7px rgba(0,0,0,.55)":"none"}}>{z}</button>;
          })}
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  ACCESSORIES SCREEN
// ═══════════════════════════════════════════════════════════
function AccessoriesScreen({ledOn,setLedOn,brightness,setBri,ledColor,previewLedColor,setLedColor,heaterOn,setHOn,heaterTemp,setHTemp,weather,playing,track,onOpenMusic,svc}) {
  const [colourOpen,setColourOpen]=useState(false);
  return (
    <div style={{paddingBottom:112}}>
      <ScrHeader title="Accessories"/>

      {/* LED card */}
      <div style={{padding:"0 24px",marginBottom:10}}>
        <Card>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:ledOn?16:0}}>
            <div>
              <div style={{fontSize:15,color:C.text,letterSpacing:0.15}}>Lighting</div>
              <div style={{fontSize:12,color:C.textDim,marginTop:3}}>RGB + warm white · {ledOn?brightness+"%":"Off"}</div>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:12}}>
              <button type="button" aria-label="Choose lighting colour" onClick={()=>setColourOpen(true)} style={{width:32,height:32,borderRadius:"50%",background:`rgb(${ledColor.r},${ledColor.g},${ledColor.b})`,border:"2px solid rgba(255,255,255,0.82)",boxShadow:`0 0 16px rgba(${ledColor.r},${ledColor.g},${ledColor.b},0.45)`,cursor:"pointer"}}/>
              <LuxTog label="LED lighting" on={ledOn} onToggle={()=>setLedOn(!ledOn)}/>
            </div>
          </div>
          {ledOn&&(
            <>
              <div style={{display:"flex",justifyContent:"space-between",fontSize:12,color:C.textDim,marginBottom:8}}><span>Brightness</span><span style={{color:C.bronze}}>{brightness}%</span></div>
              <input className="atea-range" aria-label="Lighting brightness" type="range" min={0} max={100} value={brightness} onChange={event=>setBri(+event.target.value)} onPointerUp={event=>setBri(+event.currentTarget.value,true)} onPointerCancel={event=>setBri(+event.currentTarget.value,true)} onKeyUp={event=>setBri(+event.currentTarget.value,true)} onBlur={event=>setBri(+event.currentTarget.value,true)} style={{width:"100%",marginBottom:14,"--range-progress":`${brightness}%`}}/>
              <div style={{display:"flex",gap:6}}>
                {[20,40,60,80,100].map(b=>(
                  <button key={b} onClick={()=>setBri(b,true)} style={{flex:1,padding:"9px 2px",background:brightness===b?C.surface2:"transparent",border:`1px solid ${brightness===b?C.bronzeDim:C.border}`,borderRadius:10,color:brightness===b?C.bronze:C.textDim,fontSize:12,cursor:"pointer",fontFamily:"inherit",transition:"all 0.15s"}}>{b}%</button>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>
      {colourOpen&&<ColourWheelSheet color={ledColor} brightness={brightness} onBrightness={setBri} onPreview={previewLedColor} onCommit={setLedColor} onClose={()=>setColourOpen(false)}/>} 

      {/* Heater card */}
      <div style={{padding:"0 24px",marginBottom:10}}>
        <Card>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:heaterOn?14:0}}>
            <div>
              <div style={{fontSize:13,color:C.text,letterSpacing:0.15}}>Heating</div>
              <div style={{fontSize:10,color:C.textDim,marginTop:2}}>Bromac 230V · {heaterOn?heaterTemp+"°C":"Off"}</div>
            </div>
            <LuxTog label="Bromac heater" on={heaterOn} onToggle={()=>setHOn(!heaterOn)}/>
          </div>
          {heaterOn&&(
            <>
              <div style={{position:"relative",height:3,borderRadius:2,background:C.border2,marginBottom:12}}>
                <div style={{position:"absolute",left:0,top:0,height:"100%",width:`${((heaterTemp-15)/20)*100}%`,background:`linear-gradient(90deg,${C.bronzeDim},${C.bronze})`,borderRadius:2,transition:"width 0.1s"}}/>
                <input type="range" min={15} max={35} value={heaterTemp} onChange={e=>setHTemp(+e.target.value)} style={{position:"absolute",inset:0,width:"100%",opacity:0,cursor:"pointer",height:"100%"}}/>
              </div>
              <div style={{display:"flex",gap:5}}>
                {[{n:"Low",t:18},{n:"Cosy",t:22},{n:"Warm",t:26},{n:"Hot",t:30}].map(p=>(
                  <button key={p.n} onClick={()=>setHTemp(p.t)} style={{flex:1,padding:"7px 2px",background:heaterTemp===p.t?C.surface2:"transparent",border:`1px solid ${heaterTemp===p.t?C.border2:C.border}`,borderRadius:9,color:heaterTemp===p.t?C.bronze:C.textDim,fontSize:10,cursor:"pointer",fontFamily:"inherit",transition:"all 0.15s"}}>{p.n}</button>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Rain sensor */}
      <div style={{padding:"0 24px",marginBottom:10}}>
        <Card><div style={{display:"flex",alignItems:"center",gap:14}}>
          <div style={{width:42,height:42,borderRadius:14,display:"grid",placeItems:"center",background:weather.rain?"rgba(56,189,248,.13)":C.surface2,border:`1px solid ${weather.rain?"#38bdf855":C.border2}`}}><IconCloudRain size={25} stroke={1.7} color={weather.rain?"#38bdf8":C.textDim}/></div>
          <div style={{flex:1}}><div style={{fontSize:15,color:C.text}}>Rain sensor</div><div style={{fontSize:12,color:C.textDim,marginTop:3}}>{weather.rain?"Rain detected · protection active":"Dry · no rain detected"}</div></div>
          <span style={{width:10,height:10,borderRadius:"50%",background:weather.rain?"#38bdf8":"#22c55e",boxShadow:`0 0 12px ${weather.rain?"#38bdf877":"#22c55e66"}`}}/>
        </div></Card>
      </div>

      {/* Wind sensor */}
      <div style={{padding:"0 24px",marginBottom:10}}>
        <Card><div style={{display:"flex",alignItems:"center",gap:14}}>
          <div style={{width:42,height:42,borderRadius:14,display:"grid",placeItems:"center",background:weather.wind>40?"rgba(245,158,11,.13)":C.surface2,border:`1px solid ${weather.wind>40?"#f59e0b55":C.border2}`}}><IconWind size={25} stroke={1.7} color={weather.wind>40?"#f59e0b":C.textDim}/></div>
          <div style={{flex:1}}><div style={{fontSize:15,color:C.text}}>Wind sensor</div><div style={{fontSize:12,color:C.textDim,marginTop:3}}>{weather.wind.toFixed(0)} km/h · {weather.wind>40?"Protection active":"Normal conditions"}</div></div>
          <span style={{width:10,height:10,borderRadius:"50%",background:weather.wind>40?"#f59e0b":"#22c55e",boxShadow:`0 0 12px ${weather.wind>40?"#f59e0b77":"#22c55e66"}`}}/>
        </div></Card>
      </div>

      {/* Music mini */}
      <div style={{padding:"0 24px"}}>
        <button onClick={onOpenMusic} style={{width:"100%",background:C.surface,border:`1px solid ${C.border}`,borderRadius:20,padding:"16px 18px",cursor:"pointer",fontFamily:"inherit",textAlign:"left",display:"flex",alignItems:"center",gap:14,transition:"border-color 0.2s"}}>
          <div style={{width:42,height:42,borderRadius:12,background:playing?`${svc?.color}18`:C.surface2,border:`1px solid ${playing?svc?.color+"44":C.border2}`,display:"flex",alignItems:"center",justifyContent:"center",color:playing?svc?.color:C.textDim,flexShrink:0,transition:"all 0.3s"}}><IconMusic size={23} stroke={1.7}/></div>
          <div style={{flex:1,overflow:"hidden"}}>
            {playing?(<>
              <div style={{fontSize:12,color:C.text,fontWeight:400,letterSpacing:0.2,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{track.title}</div>
              <div style={{fontSize:10,color:C.textDim,marginTop:2,letterSpacing:0.2}}>{track.artist}</div>
            </>):(<>
              <div style={{fontSize:12,color:C.textMid,letterSpacing:0.2}}>Music</div>
              <div style={{fontSize:10,color:C.textDim,marginTop:2}}>Tap to connect a service</div>
            </>)}
          </div>
          <span style={{fontSize:14,color:C.textDim}}>↑</span>
        </button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  TOUCH COLOUR WHEEL
// ═══════════════════════════════════════════════════════════
function hsvToRgb(h,s,v){
  const c=v*s,x=c*(1-Math.abs((h/60)%2-1)),m=v-c;
  let rp=0,gp=0,bp=0;
  if(h<60){rp=c;gp=x;}else if(h<120){rp=x;gp=c;}else if(h<180){gp=c;bp=x;}else if(h<240){gp=x;bp=c;}else if(h<300){rp=x;bp=c;}else{rp=c;bp=x;}
  return{r:Math.round((rp+m)*255),g:Math.round((gp+m)*255),b:Math.round((bp+m)*255)};
}
function rgbToHsv({r,g,b}){
  const rp=r/255,gp=g/255,bp=b/255,max=Math.max(rp,gp,bp),min=Math.min(rp,gp,bp),d=max-min;
  let h=0;if(d){if(max===rp)h=60*(((gp-bp)/d)%6);else if(max===gp)h=60*((bp-rp)/d+2);else h=60*((rp-gp)/d+4);}if(h<0)h+=360;
  return{h,s:max===0?0:d/max,v:max};
}
function ColourWheelSheet({color,brightness,onBrightness,onPreview,onCommit,onClose}){
  const canvasRef=useRef(null),dragging=useRef(false),draftRef=useRef(color);
  const [draft,setDraft]=useState(color);
  const SIZE=286,R=137;
  useEffect(()=>{
    const canvas=canvasRef.current;if(!canvas)return;
    const dpr=window.devicePixelRatio||1;canvas.width=SIZE*dpr;canvas.height=SIZE*dpr;canvas.style.width=SIZE+"px";canvas.style.height=SIZE+"px";
    const ctx=canvas.getContext("2d");const image=ctx.createImageData(canvas.width,canvas.height),cx=canvas.width/2,cy=canvas.height/2,rr=R*dpr;
    for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
      const dx=x-cx,dy=y-cy,dist=Math.sqrt(dx*dx+dy*dy);if(dist>rr)continue;
      const hue=(Math.atan2(dy,dx)*180/Math.PI+360)%360,sat=Math.min(1,dist/rr),rgb=hsvToRgb(hue,sat,1),i=(y*canvas.width+x)*4;
      image.data[i]=rgb.r;image.data[i+1]=rgb.g;image.data[i+2]=rgb.b;image.data[i+3]=255;
    }
    ctx.putImageData(image,0,0);
  },[]);
  const pick=event=>{
    const canvas=canvasRef.current;if(!canvas)return;
    const rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left-SIZE/2,y=event.clientY-rect.top-SIZE/2,dist=Math.sqrt(x*x+y*y),sat=Math.min(1,dist/R),hue=(Math.atan2(y,x)*180/Math.PI+360)%360;
    const next=hsvToRgb(hue,sat,1);draftRef.current=next;setDraft(next);onPreview(next);
  };
  const start=event=>{dragging.current=true;event.currentTarget.setPointerCapture?.(event.pointerId);pick(event);};
  const move=event=>{if(dragging.current)pick(event);};
  const end=event=>{if(!dragging.current)return;pick(event);dragging.current=false;event.currentTarget.releasePointerCapture?.(event.pointerId);onCommit(draftRef.current);vibrate(12);};
  const hsv=rgbToHsv(draft),markerR=hsv.s*R,markerX=SIZE/2+Math.cos(hsv.h*Math.PI/180)*markerR,markerY=SIZE/2+Math.sin(hsv.h*Math.PI/180)*markerR;
  const presets=[{name:"Warm",rgb:{r:255,g:224,b:178}},{name:"Red",rgb:{r:255,g:55,b:55}},{name:"Green",rgb:{r:68,g:232,b:50}},{name:"Blue",rgb:{r:37,g:167,b:232}},{name:"Bronze",rgb:{r:196,g:168,b:122}}];
  const choose=rgb=>{draftRef.current=rgb;setDraft(rgb);onPreview(rgb);onCommit(rgb);vibrate(10);};
  return <div style={{position:"fixed",inset:0,zIndex:240,display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
    <button aria-label="Close colour picker" onClick={onClose} style={{position:"absolute",inset:0,border:0,background:"rgba(0,0,0,.82)",backdropFilter:"blur(9px)"}}/>
    <section aria-label="Lighting colour picker" style={{position:"relative",width:"100%",maxWidth:430,maxHeight:"92dvh",overflowY:"auto",padding:"16px 22px 34px",borderRadius:"30px 30px 0 0",background:"linear-gradient(180deg,#171614 0%,#060606 100%)",border:`1px solid ${C.border2}`,boxShadow:"0 -24px 70px rgba(0,0,0,.72)",animation:"slideUp .35s cubic-bezier(.4,0,.2,1)"}}>
      <div style={{width:42,height:4,borderRadius:3,background:C.border2,margin:"0 auto 14px"}}/>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
        <div style={{display:"flex",alignItems:"center",gap:10}}><IconPalette size={25} color={C.bronze} stroke={1.6}/><div><div style={{fontSize:18,color:C.text}}>Lighting colour</div><div style={{fontSize:12,color:C.textDim,marginTop:2}}>Press and drag—the last colour stays selected</div></div></div>
        <button onClick={onClose} style={{border:`1px solid ${C.border2}`,borderRadius:14,background:C.surface,color:C.textMid,padding:"8px 13px",fontSize:13,fontFamily:"inherit"}}>Done</button>
      </div>
      <div style={{position:"relative",width:SIZE,height:SIZE,margin:"8px auto 20px",borderRadius:"50%",boxShadow:`0 0 48px rgba(${draft.r},${draft.g},${draft.b},.18),0 20px 50px rgba(0,0,0,.5)`}}>
        <canvas ref={canvasRef} onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} style={{display:"block",borderRadius:"50%",touchAction:"none",cursor:"crosshair"}}/>
        <span aria-hidden="true" style={{position:"absolute",left:markerX,top:markerY,width:25,height:25,borderRadius:"50%",transform:"translate(-50%,-50%)",border:"3px solid white",background:`rgb(${draft.r},${draft.g},${draft.b})`,boxShadow:"0 3px 12px rgba(0,0,0,.65)",pointerEvents:"none"}}/>
      </div>
      <div style={{display:"flex",justifyContent:"space-between",fontSize:12,color:C.textDim,marginBottom:8}}><span>Brightness</span><span style={{color:C.bronze}}>{brightness}%</span></div>
      <input className="atea-range" aria-label="Colour brightness" type="range" min={0} max={100} value={brightness} onChange={event=>onBrightness(+event.target.value)} onPointerUp={event=>onBrightness(+event.currentTarget.value,true)} onPointerCancel={event=>onBrightness(+event.currentTarget.value,true)} onKeyUp={event=>onBrightness(+event.currentTarget.value,true)} onBlur={event=>onBrightness(+event.currentTarget.value,true)} style={{width:"100%",marginBottom:18,"--range-progress":`${brightness}%`}}/>
      <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:9}}>{presets.map(p=><button key={p.name} aria-label={`${p.name} light`} onClick={()=>choose(p.rgb)} style={{height:54,borderRadius:14,border:"2px solid rgba(255,255,255,.16)",background:`rgb(${p.rgb.r},${p.rgb.g},${p.rgb.b})`,boxShadow:"inset 0 0 0 1px rgba(0,0,0,.12)",cursor:"pointer"}}/>)}</div>
    </section>
  </div>;
}

// ═══════════════════════════════════════════════════════════
//  HAPTIC DIAL
// ═══════════════════════════════════════════════════════════
function MusicSheet({onClose,playing,setPlaying,track,svcId,setSvcId,volume,setVol,btConn,skipNext,skipPrev,progress,setProgress,notify,svc,audioSrc,audioDuration,loadAudioFile,openProvider,openBluetoothSettings}) {
  const [tab,setTab]=useState("player");
  const [btScan,setBtScan]=useState(false);
  const connectBt=async()=>{setBtScan(true);await openBluetoothSettings();setBtScan(false);};
  return(
    <div style={{position:"fixed",inset:0,zIndex:200,display:"flex",flexDirection:"column",justifyContent:"flex-end"}}>
      <div onClick={onClose} style={{position:"absolute",inset:0,background:"rgba(0,0,0,0.75)",backdropFilter:"blur(8px)"}}/>
      <div style={{position:"relative",zIndex:1,background:C.bg,borderRadius:"28px 28px 0 0",border:`1px solid ${C.border}`,borderBottom:"none",maxHeight:"90vh",display:"flex",flexDirection:"column",animation:"slideUp 0.4s cubic-bezier(.4,0,.2,1)"}}>
        <div style={{display:"flex",justifyContent:"center",padding:"12px 0 0"}}>
          <div style={{width:36,height:3,borderRadius:2,background:C.border2}}/>
        </div>
        <div style={{padding:"12px 24px 0",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontSize:10,letterSpacing:1.5,color:C.textDim}}>MUSIC</div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",color:C.textDim,fontSize:18,fontFamily:"inherit"}}>↓</button>
        </div>
        <div style={{padding:"12px 24px 0",display:"flex",gap:0}}>
          {["player","library","services"].map(t=>(
            <button key={t} onClick={()=>setTab(t)} style={{flex:1,padding:"9px 4px",background:"none",border:"none",borderBottom:`1.5px solid ${tab===t?C.bronze:C.border}`,cursor:"pointer",fontFamily:"inherit",fontSize:11,letterSpacing:0.5,color:tab===t?C.bronze:C.textDim,transition:"all 0.2s",textTransform:"capitalize"}}>{t}</button>
          ))}
        </div>
        <div style={{overflowY:"auto",flex:1,padding:"20px 24px 40px"}}>
          {tab==="player"&&(
            <div>
              <div style={{display:"flex",gap:8,marginBottom:20}}>
                <div style={{background:C.surface2,border:`1px solid ${C.border2}`,borderRadius:20,padding:"4px 14px",display:"flex",gap:6,alignItems:"center"}}>
                  <span style={{color:svc?.color}}>{svc?.icon}</span>
                  <span style={{fontSize:11,color:C.textMid}}>{svc?.name}</span>
                </div>
                {btConn&&<div style={{background:C.surface2,border:`1px solid ${C.border2}`,borderRadius:20,padding:"4px 12px",display:"flex",gap:5,alignItems:"center"}}><div style={{width:5,height:5,borderRadius:"50%",background:"#4A90D9"}}/><span style={{fontSize:10,color:C.textMid}}>Speaker</span></div>}
              </div>
              <div style={{borderRadius:20,overflow:"hidden",marginBottom:20,aspectRatio:"1",background:`linear-gradient(135deg,${C.surface2},${C.bg})`,border:`1px solid ${C.border}`,display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",gap:8,position:"relative"}}>
                <div style={{fontSize:44,color:C.border2,opacity:0.5}}>{svc?.icon}</div>
                <div style={{fontSize:10,color:C.textDim,letterSpacing:0.5}}>NOW PLAYING</div>
                {playing&&<div style={{position:"absolute",inset:0,borderRadius:20,border:`1px solid ${svc?.color}22`,animation:"ringPulse 3s ease-in-out infinite"}}/>}
              </div>
              <div style={{marginBottom:18}}>
                <div style={{fontSize:22,fontWeight:400,color:C.text,letterSpacing:0.15,marginBottom:3,lineHeight:1.2}}>{track.title}</div>
                <div style={{fontSize:13,color:C.textDim,fontWeight:400}}>{track.artist}</div>
              </div>
              <div style={{marginBottom:18}}>
                <div style={{position:"relative",height:3,borderRadius:2,background:C.border2,marginBottom:6,cursor:"pointer"}} onClick={e=>{const r=e.currentTarget.getBoundingClientRect();setProgress(Math.max(0,Math.min(100,((e.clientX-r.left)/r.width)*100)));}}>
                  <div style={{position:"absolute",left:0,top:0,height:"100%",width:`${progress}%`,background:`linear-gradient(90deg,${C.bronzeDim},${svc?.color})`,borderRadius:2,transition:"width 0.3s linear"}}/>
                  <div style={{position:"absolute",top:"50%",left:`${progress}%`,transform:"translate(-50%,-50%)",width:12,height:12,borderRadius:"50%",background:"white",boxShadow:"0 1px 6px rgba(0,0,0,0.5)",transition:"left 0.3s linear"}}/>
                </div>
                <div style={{display:"flex",justifyContent:"space-between"}}>
                  <span style={{fontSize:10,color:C.textDim}}>{formatTime((progress/100)*audioDuration)}</span>
                  <span style={{fontSize:10,color:C.textDim}}>{formatTime(audioDuration)}</span>
                </div>
              </div>
              <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:24,marginBottom:20}}>
                <button onClick={skipPrev} style={{background:"none",border:"none",cursor:"pointer",color:C.textDim,fontSize:22,fontFamily:"inherit"}}>⏮</button>
                <button onClick={()=>audioSrc?setPlaying(v=>!v):setTab("library")} style={{width:64,height:64,borderRadius:"50%",background:playing?C.bronze:C.surface2,border:`1px solid ${playing?C.bronze:C.border2}`,cursor:"pointer",fontSize:22,color:playing?C.bg:C.text,boxShadow:playing?`0 0 30px ${C.bronze}44`:"none",transition:"all 0.25s cubic-bezier(.4,0,.2,1)"}}>{playing?"⏸":"▶"}</button>
                <button onClick={skipNext} style={{background:"none",border:"none",cursor:"pointer",color:C.textDim,fontSize:22,fontFamily:"inherit"}}>⏭</button>
              </div>
              <div style={{marginBottom:18}}>
                <div style={{display:"flex",justifyContent:"space-between",marginBottom:8}}><span style={{fontSize:10,color:C.textDim,letterSpacing:0.5}}>VOLUME</span><span style={{fontSize:10,color:C.bronze}}>{volume}%</span></div>
                <div style={{position:"relative",height:3,borderRadius:2,background:C.border2}}>
                  <div style={{position:"absolute",left:0,top:0,height:"100%",width:`${volume}%`,background:`linear-gradient(90deg,${C.bronzeDim},${C.bronze})`,borderRadius:2}}/>
                  <input type="range" min={0} max={100} value={volume} onChange={e=>setVol(+e.target.value)} style={{position:"absolute",inset:0,width:"100%",opacity:0,cursor:"pointer",height:"100%"}}/>
                </div>
              </div>
              <div style={{background:C.surface,border:`1px solid ${btConn?"#4A90D944":C.border}`,borderRadius:16,padding:"14px 16px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <div style={{display:"flex",gap:10,alignItems:"center"}}>
                  <div style={{width:36,height:36,borderRadius:10,background:btConn?"#4A90D922":C.surface2,border:`1px solid ${btConn?"#4A90D944":C.border2}`,display:"flex",alignItems:"center",justifyContent:"center",color:btConn?"#4A90D9":C.textDim}}><IconBluetooth size={21} stroke={1.7}/></div>
                  <div><div style={{fontSize:12,color:btConn?C.text:C.textMid}}>Bluetooth speaker system</div><div style={{fontSize:10,color:C.textDim,marginTop:1}}>{btConn?"Use selected Android audio output":"Pair or select a speaker"}</div></div>
                </div>
                <button onClick={connectBt} style={{background:btConn?"#4A90D922":C.surface2,border:`1px solid ${btConn?"#4A90D944":C.border2}`,borderRadius:20,padding:"6px 14px",cursor:"pointer",color:btConn?"#4A90D9":C.textDim,fontSize:10,fontFamily:"inherit",transition:"all 0.2s"}}>{btScan?"Opening…":btConn?"Change":"Connect"}</button>
              </div>
            </div>
          )}
          {tab==="library"&&(
            <div>
              <div style={{fontSize:11,color:C.textDim,marginBottom:16,lineHeight:1.7,fontWeight:400}}>Play an audio file stored on this device. It will use the Bluetooth speaker selected in Android.</div>
              <label style={{width:"100%",background:C.surface,border:`1px solid ${C.border2}`,borderRadius:18,padding:"18px",cursor:"pointer",display:"flex",alignItems:"center",gap:14}}>
                <span style={{width:44,height:44,borderRadius:12,background:C.surface2,border:`1px solid ${C.border2}`,display:"flex",alignItems:"center",justifyContent:"center",color:C.bronze}}><IconMusic size={24} stroke={1.7}/></span>
                <span style={{flex:1}}><strong style={{display:"block",fontSize:13,color:C.text}}>Choose audio file</strong><span style={{display:"block",fontSize:10,color:C.textDim,marginTop:4}}>MP3, AAC, WAV or another Android-supported format</span></span>
                <input type="file" accept="audio/*" style={{display:"none"}} onChange={event=>{loadAudioFile(event.target.files?.[0]);setTab("player");event.target.value="";}}/>
              </label>
            </div>
          )}
          {tab==="services"&&(
            <div>
              <div style={{fontSize:11,color:C.textDim,marginBottom:18,lineHeight:1.7,fontWeight:400}}>Open a streaming account, then use Android's selected Bluetooth speaker as the audio output.</div>
              {SERVICES.map(sv=>(
                <button key={sv.id} onClick={()=>openProvider(sv)} style={{width:"100%",background:svcId===sv.id?C.surface2:C.surface,border:`1px solid ${svcId===sv.id?sv.color+"44":C.border}`,borderRadius:18,padding:"16px 18px",cursor:"pointer",fontFamily:"inherit",display:"flex",alignItems:"center",gap:14,marginBottom:8,transition:"all 0.2s"}}>
                  <div style={{width:42,height:42,borderRadius:12,background:svcId===sv.id?`${sv.color}18`:C.surface2,border:`1px solid ${svcId===sv.id?sv.color+"33":C.border2}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:20,color:svcId===sv.id?sv.color:C.textDim,flexShrink:0,transition:"all 0.2s"}}>{sv.icon}</div>
                  <div style={{flex:1,textAlign:"left"}}>
                    <div style={{fontSize:14,color:svcId===sv.id?C.text:C.textMid,fontWeight:svcId===sv.id?400:300}}>{sv.name}</div>
                    <div style={{fontSize:10,color:C.textDim,marginTop:3}}>Open account or web player</div>
                  </div>
                  {svcId===sv.id&&<div style={{width:7,height:7,borderRadius:"50%",background:sv.color,flexShrink:0}}/>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  SCENES
// ═══════════════════════════════════════════════════════════
function ScenesScreen({scenes,activeScene,applyScene,onSaveScene,weatherAuto,setWA,sunriseMode,setSunrise,notify}){
  const [editingSceneId,setEditingSceneId]=useState(null);
  const editingScene=scenes.find(scene=>scene.id===editingSceneId);
  const edit=patch=>onSaveScene(current=>({...current,[editingScene.id]:{...current[editingScene.id],...patch}}));
  return(
    <div style={{paddingBottom:100}}>
      <ScrHeader title="Scenes"/>
      <div style={{padding:"6px 24px 0"}}>
        <p style={{fontSize:12,color:C.textDim,fontWeight:400,letterSpacing:0.15,lineHeight:1.7,marginBottom:22}}>Choose a scene to apply it, or edit its settings.</p>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
          {scenes.map(sc=>{
            const active=activeScene===sc.id;
            return(
              <article key={sc.id} style={{background:active?C.surface2:C.surface,border:`1px solid ${active?C.bronzeDim:C.border}`,borderRadius:12,padding:12,boxShadow:active?"0 4px 24px rgba(0,0,0,0.4)":"none",position:"relative",overflow:"hidden"}}>
                {active&&<div style={{position:"absolute",top:0,left:0,right:0,height:1.5,background:`linear-gradient(90deg,${C.bronzeDim},${C.bronze})`}}/>}
                <div style={{marginBottom:14}}><SceneIcon scene={sc} size={27} color={active?C.bronze:C.stone}/></div>
                <div style={{fontSize:13,fontWeight:400,color:active?C.text:"#8a8078",marginBottom:4,letterSpacing:0.15}}>{sc.name}</div>
                <div style={{fontSize:10,color:C.textDim,lineHeight:1.5,fontWeight:400}}>{sc.desc}</div>
                {active&&<div style={{position:"absolute",top:14,right:14,width:5,height:5,borderRadius:"50%",background:C.bronze}}/>}
                <div style={{display:"flex",gap:7,marginTop:12}}>
                  <button type="button" onClick={()=>applyScene(sc)} style={{flex:1,minHeight:38,background:active?"#c4a87a":"#222120",border:`1px solid ${active?"#c4a87a":C.border2}`,borderRadius:8,color:active?"#111":C.textMid,fontSize:10,fontFamily:"inherit",cursor:"pointer"}}>{active?"Active":"Apply"}</button>
                  <button type="button" onClick={()=>setEditingSceneId(sc.id)} aria-label={`Edit ${sc.name}`} style={{minWidth:44,minHeight:38,background:"transparent",border:`1px solid ${C.border2}`,borderRadius:8,color:C.textMid,fontSize:10,fontFamily:"inherit",cursor:"pointer"}}>Edit</button>
                </div>
              </article>
            );
          })}
        </div>
        {editingScene&&<section aria-label={`${editingScene.name} scene settings`} style={{marginTop:18,background:C.surface,border:`1px solid ${C.bronzeDim}`,borderRadius:10,padding:16}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,marginBottom:12}}><strong style={{fontSize:14,color:C.text}}>Edit scene</strong><button type="button" onClick={()=>setEditingSceneId(null)} aria-label="Close scene editor" style={{minWidth:40,minHeight:36,border:`1px solid ${C.border2}`,borderRadius:8,background:"transparent",color:C.textMid}}>Close</button></div>
          <label style={{display:"block",fontSize:10,color:C.textDim,marginBottom:12}}>Scene name<input value={editingScene.name} onChange={event=>edit({name:event.target.value})} style={{...iSty,marginTop:6}}/></label>
          <ISli label="Roof position" value={editingScene.angle} min={0} max={85} onChange={value=>edit({angle:value})} color={C.bronze} unit="°"/>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"10px 0",borderTop:`1px solid ${C.border}`}}><span style={{fontSize:12,color:C.text}}>Lights</span><LuxTog label="Scene lights" on={editingScene.lightsOn} onToggle={()=>edit({lightsOn:!editingScene.lightsOn})}/></div>
          {editingScene.lightsOn&&<ISli label="Brightness" value={editingScene.brightness} min={0} max={100} onChange={value=>edit({brightness:value})} color={C.bronze} unit="%"/>}
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"10px 0",borderTop:`1px solid ${C.border}`}}><span style={{fontSize:12,color:C.text}}>Heater</span><LuxTog label="Scene heater" on={editingScene.heaterOn} onToggle={()=>edit({heaterOn:!editingScene.heaterOn})}/></div>
          {editingScene.heaterOn&&<ISli label="Heater temperature" value={editingScene.heaterTemp} min={5} max={35} onChange={value=>edit({heaterTemp:value})} color="#f97316" unit="°C"/>}
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"10px 0",borderTop:`1px solid ${C.border}`}}><span style={{fontSize:12,color:C.text}}>Weather protection</span><LuxTog label="Scene weather protection" on={editingScene.weather} onToggle={()=>edit({weather:!editingScene.weather})}/></div>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"10px 0",borderTop:`1px solid ${C.border}`}}><span style={{fontSize:12,color:C.text}}>Music</span><LuxTog label="Scene music" on={editingScene.musicOn} onToggle={()=>edit({musicOn:!editingScene.musicOn})}/></div>
          {editingScene.musicOn&&<ISli label="Music volume" value={editingScene.volume} min={0} max={100} onChange={value=>edit({volume:value})} color="#38bdf8" unit="%"/>}
          <div style={{fontSize:10,color:"#4ade80",marginTop:8}}>Scene changes save automatically.</div>
        </section>}
        <div style={{marginTop:28,paddingTop:22,borderTop:`1px solid ${C.border}`}}>
          <div style={{fontSize:9,letterSpacing:0.5,color:C.textDim,marginBottom:14}}>AUTOMATION</div>
          <SR label="Weather response" desc="Auto-close rain · Wind relief"><LuxTog on={weatherAuto} onToggle={()=>setWA(!weatherAuto)}/></SR>
          <SR label="Sunrise mode" desc="Open gradually at dawn"><LuxTog on={sunriseMode} onToggle={()=>{setSunrise(v=>!v);notify(sunriseMode?"Sunrise off":"Sunrise on");}}/></SR>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  SCHEDULE
// ═══════════════════════════════════════════════════════════
function ScheduleScreen({schedules,setSched,notify,scenes,deviceOnline}){
  const [draft,setDraft]=useState(null);
  const updateSchedules=updater=>{
    const next=typeof updater==="function"?updater(schedules):updater;
    setSched(next);
    try{localStorage.setItem("atea.schedules",JSON.stringify(next));}catch{}
    notify(deviceOnline?"Schedule saved; syncing to controller":"Schedule saved here; it will sync when the controller is online");
  };
  const beginNew=()=>{
    if(schedules.length>=8){notify("The controller supports up to 8 routines");return;}
    setDraft({id:Date.now(),name:`Routine ${schedules.length+1}`,time:"07:00",days:[1,2,3,4,5],sceneId:scenes[0]?.id||"sunrise",on:true,isNew:true});
  };
  const saveDraft=()=>{
    if(!draft.name.trim()){notify("Enter a routine name");return;}
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.time)){notify("Choose a valid time");return;}
    if(draft.on&&!draft.days.length){notify("Choose at least one day for an enabled routine");return;}
    if(!scenes.some(scene=>scene.id===draft.sceneId)){notify("Choose a valid scene");return;}
    const saved={...draft,name:draft.name.trim(),days:[...draft.days].sort((a,b)=>a-b)};
    delete saved.isNew;
    updateSchedules(current=>draft.isNew?[...current,saved]:current.map(item=>item.id===draft.id?saved:item));
    setDraft(null);
  };
  const removeDraft=()=>{
    updateSchedules(current=>current.filter(item=>item.id!==draft.id));
    setDraft(null);
  };
  const toggleDraftDay=index=>setDraft(current=>({...current,days:current.days.includes(index)?current.days.filter(day=>day!==index):[...current.days,index]}));
  return(
    <div style={{paddingBottom:100}}>
      <ScrHeader title="Schedule"/>
      <div style={{padding:"6px 24px 0"}}>
        <p style={{fontSize:12,color:C.textDim,fontWeight:400,letterSpacing:0.15,lineHeight:1.7,marginBottom:12}}>Choose the time, repeat days, and scene for each controller routine.</p>
        <div role="status" style={{fontSize:10,color:deviceOnline?"#4ade80":"#fbbf24",marginBottom:18}}>{deviceOnline?"Controller online · saved routines sync automatically":"Controller offline · changes are saved on this phone and will sync when it reconnects"}</div>
        {schedules.map(sc=>{
          const scene=scenes.find(item=>item.id===sc.sceneId);
          return(
            <div key={sc.id} style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:10,padding:16,marginBottom:10,opacity:sc.on?1:0.62}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:12}}>
                <div style={{minWidth:0}}>
                  <div style={{fontSize:28,fontWeight:400,color:C.text,lineHeight:1}}>{sc.time}</div>
                  <div style={{fontSize:12,color:C.textDim,marginTop:5}}>{sc.name}</div>
                  <div style={{fontSize:10,color:C.bronze,marginTop:7}}>{scene?.name||"Unknown scene"} · {sc.days.map(day=>DAYS[day]).join(" ")||"No repeat days"}</div>
                </div>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <LuxTog label={`Enable ${sc.name}`} on={sc.on} onToggle={()=>updateSchedules(current=>current.map(item=>item.id===sc.id?{...item,on:!item.on}:item))}/>
                  <button type="button" onClick={()=>setDraft({...sc,days:[...sc.days],isNew:false})} aria-label={`Edit ${sc.name}`} style={{minWidth:48,minHeight:38,background:"transparent",border:`1px solid ${C.border2}`,borderRadius:8,color:C.textMid,fontSize:10,fontFamily:"inherit"}}>Edit</button>
                </div>
              </div>
            </div>
          );
        })}
        {draft&&<section aria-label="Routine editor" style={{marginTop:14,background:C.surface,border:`1px solid ${C.bronzeDim}`,borderRadius:10,padding:16}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}><strong style={{fontSize:14,color:C.text}}>{draft.isNew?"New routine":"Edit routine"}</strong><LuxTog label="Routine enabled" on={draft.on} onToggle={()=>setDraft(current=>({...current,on:!current.on}))}/></div>
          <label style={{display:"block",fontSize:10,color:C.textDim,marginBottom:12}}>Routine name<input value={draft.name} onChange={event=>setDraft(current=>({...current,name:event.target.value}))} style={{...iSty,marginTop:6}}/></label>
          <label style={{display:"block",fontSize:10,color:C.textDim,marginBottom:12}}>Time<input type="time" value={draft.time} onChange={event=>setDraft(current=>({...current,time:event.target.value}))} style={{...iSty,marginTop:6}}/></label>
          <label style={{display:"block",fontSize:10,color:C.textDim,marginBottom:7}}>Scene<select value={draft.sceneId} onChange={event=>setDraft(current=>({...current,sceneId:event.target.value}))} style={iSty}>{scenes.map(scene=><option key={scene.id} value={scene.id}>{scene.name}</option>)}</select></label>
          <div style={{fontSize:10,color:C.textDim,margin:"12px 0 8px"}}>Repeat days</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:5,marginBottom:16}}>{DAYS.map((day,index)=><button key={index} type="button" aria-pressed={draft.days.includes(index)} onClick={()=>toggleDraftDay(index)} style={{minHeight:36,border:`1px solid ${draft.days.includes(index)?C.bronzeDim:C.border2}`,borderRadius:8,background:draft.days.includes(index)?"#c4a87a22":C.surface2,color:draft.days.includes(index)?C.bronze:C.textDim,fontSize:10,fontFamily:"inherit"}}>{day}</button>)}</div>
          <div style={{display:"flex",gap:8}}><button type="button" onClick={saveDraft} style={{flex:1,minHeight:42,background:C.bronze,color:C.bg,border:0,borderRadius:8,fontSize:11,fontFamily:"inherit"}}>Save routine</button><button type="button" onClick={()=>setDraft(null)} style={{minWidth:76,minHeight:42,background:"transparent",color:C.textMid,border:`1px solid ${C.border2}`,borderRadius:8,fontSize:10,fontFamily:"inherit"}}>Cancel</button>{!draft.isNew&&<button type="button" onClick={removeDraft} style={{minWidth:76,minHeight:42,background:"#5b1717",color:"#fff1f2",border:"1px solid #f87171",borderRadius:8,fontSize:10,fontFamily:"inherit"}}>Delete</button>}</div>
        </section>}
        {!draft&&<button type="button" disabled={schedules.length>=8} onClick={beginNew} style={{padding:16,background:"transparent",border:`1px dashed ${C.border2}`,borderRadius:8,color:schedules.length>=8?C.textDim:C.textMid,fontSize:11,cursor:schedules.length>=8?"not-allowed":"pointer",fontFamily:"inherit",width:"100%",marginTop:4,opacity:schedules.length>=8?.5:1}}>Add routine · {schedules.length}/8</button>}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  SETTINGS
// ═══════════════════════════════════════════════════════════
function SettingsScreen({zones,angle,locked,setLocked,weatherAuto,setWA,sunriseMode,setSunrise,tenant,onLogout,onInstaller,deviceState,scenes,onSaveScene}){
  const [sceneId,setSceneId]=useState(scenes[0]?.id||"");
  const scene=scenes.find(item=>item.id===sceneId)||scenes[0];
  const edit=patch=>onSaveScene(current=>({...current,[scene.id]:{...current[scene.id],...patch}}));
  return(
    <div style={{paddingBottom:100}}>
      <ScrHeader title="Settings"/>
      <div style={{padding:"6px 24px 0"}}>
        <a href="https://www.alluminix.nz/" target="_blank" rel="noopener noreferrer" aria-label="Open the Alluminix website" style={{display:"block",margin:"2px auto 24px",width:"100%",maxWidth:350}}>
          <img src="/brand/alluminix-powered-by-atea.png" alt="Alluminix powered by Atea Automation" style={{display:"block",width:"100%",height:"auto",objectFit:"contain"}}/>
        </a>
        <div style={{fontSize:9,letterSpacing:0.5,color:C.textDim,marginBottom:12}}>ZONES</div>
        {zones.map(({name:z,index:i})=><SR key={i} label={z} desc={`Zone ${i+1} · LINAK LA25 · Active`}><div style={{fontSize:11,color:C.bronze,background:C.surface2,border:`1px solid ${C.border2}`,padding:"4px 12px",borderRadius:20}}>{locked?angle:"—"}°</div></SR>)}
        <div style={{marginTop:22,paddingTop:20,borderTop:`1px solid ${C.border}`}}>
          <div style={{fontSize:9,letterSpacing:0.5,color:C.textDim,marginBottom:12}}>DEVICE</div>
          {[["Device",deviceState.deviceId||"Not reported"],["Firmware",deviceState.firmware||"Not reported"],["Signal",typeof deviceState.rssi==="number"?`${deviceState.rssi} dBm`:"Not reported"],["LED","Warm White"],["Heater","Bromac 230V"],["Cloud",deviceState.connection==="online"?"● Connected":"○ Offline"]].map(([l,v])=><SR key={l} label={l} desc={v}/>)}
          {onInstaller&&<button onClick={onInstaller} type="button" style={{width:"100%",marginTop:12,padding:"13px 14px",display:"flex",alignItems:"center",justifyContent:"center",gap:8,background:"#f59e0b18",border:"1px solid #f59e0b55",borderRadius:10,color:"#fbbf24",fontSize:12,cursor:"pointer",fontFamily:"inherit"}}><IconTool size={17} stroke={1.8}/>Installer Mode</button>}
        </div>
        <div style={{marginTop:22,paddingTop:20,borderTop:`1px solid ${C.border}`}}>
          <div style={{fontSize:9,letterSpacing:0.5,color:C.textDim,marginBottom:12}}>PREFERENCES</div>
          <SR label="Zone sync" desc="All zones move together"><LuxTog on={locked} onToggle={()=>setLocked(!locked)}/></SR>
          <SR label="Weather response" desc="Auto rain & wind control"><LuxTog on={weatherAuto} onToggle={()=>setWA(!weatherAuto)}/></SR>
          <SR label="Sunrise mode" desc="Open at dawn gradually"><LuxTog on={sunriseMode} onToggle={()=>setSunrise(v=>!v)}/></SR>
        </div>
        {scene&&<div style={{marginTop:22,paddingTop:20,borderTop:`1px solid ${C.border}`}}>
          <div style={{fontSize:9,letterSpacing:.5,color:C.textDim,marginBottom:12}}>SCENE CUSTOMIZATION</div>
          <select value={scene.id} onChange={event=>setSceneId(event.target.value)} style={{...iSty,marginBottom:12}}>{scenes.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
          <div style={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:14,padding:"14px 16px"}}>
            <ISli label="Roof angle" value={scene.angle} min={0} max={85} onChange={value=>edit({angle:value})} color={C.bronze} unit="°"/>
            <SR label="Heater" desc="Use heater in this scene"><LuxTog on={scene.heaterOn} onToggle={()=>edit({heaterOn:!scene.heaterOn})}/></SR>
            {scene.heaterOn&&<ISli label="Heater temperature" value={scene.heaterTemp} min={15} max={35} onChange={value=>edit({heaterTemp:value})} color="#f97316" unit="°C"/>}
            <SR label="Normal lights" desc="Warm-white brightness"><LuxTog on={scene.lightsOn} onToggle={()=>edit({lightsOn:!scene.lightsOn})}/></SR>
            {scene.lightsOn&&<ISli label="Light level" value={scene.brightness} min={0} max={100} onChange={value=>edit({brightness:value})} color={C.bronze} unit="%"/>}
            <SR label="RGB lights" desc="Colour lighting"><LuxTog on={scene.rgbOn} onToggle={()=>edit({rgbOn:!scene.rgbOn})}/></SR>
            {scene.rgbOn&&<ISli label="RGB level" value={scene.rgbLevel} min={0} max={100} onChange={value=>edit({rgbLevel:value})} color="#38bdf8" unit="%"/>}
            <SR label="Weather control" desc="Rain close and wind relief"><LuxTog on={scene.weather} onToggle={()=>edit({weather:!scene.weather})}/></SR>
            <SR label="Music" desc="Use music with this scene"><LuxTog on={scene.musicOn} onToggle={()=>edit({musicOn:!scene.musicOn})}/></SR>
            {scene.musicOn&&<ISli label="Music level" value={scene.volume} min={0} max={100} onChange={value=>edit({volume:value})} color="#a78bfa" unit="%"/>}
            <div style={{fontSize:10,color:"#4ade80",marginTop:10}}>Changes save automatically for this scene.</div>
          </div>
        </div>}
        <button aria-label="Log out of Atea Automation" onClick={onLogout} style={{width:"100%",marginTop:28,padding:"15px",background:"rgba(239,68,68,0.06)",border:"1px solid rgba(239,68,68,0.22)",borderRadius:14,color:"#efaaa2",fontSize:12,cursor:"pointer",fontFamily:"inherit",letterSpacing:0.5,fontWeight:500}}>Log Out</button>
        <div style={{textAlign:"center",marginTop:16,fontSize:9,color:"#2a2826",letterSpacing:0.5}}>ATEA AUTOMATION · v1.0</div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
//  INSTALLER APP
// ═══════════════════════════════════════════════════════════
function InstallerApp({onBack}) {
  const [step,setStep]=useState(0);
  const [zones,setZones]=useState(loadZoneConfiguration);
  useEffect(()=>{try{saveZoneConfiguration(zones);}catch{ /* Keep editing available if storage is full. */ }},[zones]);
  const [windOn,setWindOn]=useState(false);
  const [windThr,setWindThr]=useState(40);
  const [windCalSpeed,setWindCalSpeed]=useState(40);
  const [relief,setRelief]=useState(70);
  const [heaterOn,setHOn]=useState(true);
  const [warmWhiteOn,setWarmWhiteOn]=useState(true);
  const [rgbOn,setRgbOn]=useState(false);
  const [wifiName,setWifiName]=useState("");
  const [wifiPassword,setWifiPassword]=useState("");
  const [localSetup,setLocalSetup]=useState(false);
  const [showWifiPassword,setShowWifiPassword]=useState(false);
  const [provisioningBusy,setProvisioningBusy]=useState(false);
  const [calibration,setCalibration]=useState({});
  const [lightTestOn,setLightTestOn]=useState(false);
  const [lightPwmCalibration,setLightPwmCalibration]=useState([
    {offDuty:255,fullDuty:0},
    {offDuty:255,fullDuty:0},
  ]);
  const [toast,setToast]=useState(null);
  const [deviceState,setDeviceState]=useState({connection:"unconfigured"});
  const [bleState,setBleState]=useState({status:"idle"});
  const [rememberedDevice,setRememberedDevice]=useState(()=>bleProvisioningService.getRememberedDevice());
  const notify=useCallback((m)=>{setToast(m);setTimeout(()=>setToast(null),2800);},[]);
  useEffect(()=>{
    const unsubscribe=mqttDeviceService.subscribe(setDeviceState);
    void mqttDeviceService.connect().catch(()=>{});
    return unsubscribe;
  },[]);
  useEffect(()=>bleProvisioningService.subscribe(setBleState),[]);
  useEffect(()=>{
    const stored=bleState.lastMessage?.lightPwmCalibration||deviceState.lightPwmCalibration;
    if(Array.isArray(stored)&&stored.length>=2){
      setLightPwmCalibration(stored.slice(0,2).map(item=>({
        offDuty:Math.max(0,Math.min(255,Math.round(item.offDuty))),
        fullDuty:Math.max(0,Math.min(255,Math.round(item.fullDuty))),
      })));
    }
  },[bleState.lastMessage?.lightPwmCalibration,deviceState.lightPwmCalibration]);
  const connectInstaller=async(deviceId)=>{
    setProvisioningBusy(true);
    try {
      await bleProvisioningService.connect(deviceId);
      setRememberedDevice(bleProvisioningService.getRememberedDevice());
      notify("✓ Control box connected");
    }
    catch(error){ notify(error instanceof Error?error.message:"Bluetooth connection failed"); }
    finally { setProvisioningBusy(false); }
  };
  const startInstallerScan=async()=>{
    try{await bleProvisioningService.scanForDevices();}
    catch(error){notify(error instanceof Error?error.message:"Bluetooth scan failed");}
  };
  const sendInstallerCommand=(command)=>void (
    bleConnected
      ? bleProvisioningService.sendInstallerTest(command)
      : mqttDeviceService.send(command)
  ).catch((error)=>notify(error instanceof Error?error.message:"Installer test command failed"));
  const bleStageOrder=["scanning","selected","connecting","verifying"];
  const visibleBleStage=bleState.status==="error"?bleState.failedStage:bleState.status;
  const bleStageIndex=bleStageOrder.indexOf(visibleBleStage);
  const bleBusy=bleStageIndex>=0&&bleState.status!=="error";
  const bleConnected=bleState.status==="connected";
  const bleStageCopy={
    idle:{title:"Ready to connect",detail:"Find the nearby ATEA control box to begin."},
    scanning:{title:"Scanning for ATEA device",detail:"Choose the nearby control box in the Bluetooth window."},
    selected:{title:"Device selected",detail:bleState.device?.name||"ATEA control box selected."},
    connecting:{title:"Connecting to control box",detail:"Opening the Bluetooth service and notifications."},
    verifying:{title:"Verifying control box",detail:"Confirming the commissioning service is ready."},
    connected:{title:"Bluetooth connected",detail:bleState.device?.name||"Installer session is ready."},
    restarting:{title:"Control box restarting",detail:"Wi-Fi settings were saved."},
    error:{title:"Bluetooth connection failed",detail:bleState.error||"Try again or select another device."},
  };
  const bleCopy=bleStageCopy[bleState.status]||bleStageCopy.idle;
  const canConnect=!provisioningBusy&&!bleBusy;
  const wifiOk=deviceState.connection==="online";
  const hardwareMode=bleState.lastMessage?.hardwareMode||deviceState.hardwareMode;
  const c6HBridge=hardwareMode==="prototype-hbridge";
  const uptimeLabel=typeof deviceState.uptime==="number"
    ? `${Math.floor(deviceState.uptime/3600)}h ${Math.floor((deviceState.uptime%3600)/60)}m`
    : "Not reported";
  const diagnosticRows=[
    {l:"Connection",v:deviceState.connectionError||deviceState.connection,c:wifiOk?"#22c55e":deviceState.connection==="error"?"#f87171":C.textMid},
    {l:"Device",v:deviceState.deviceId||bleState.lastMessage?.deviceId||"Not reported"},
    {l:"Firmware",v:bleState.lastMessage?.firmware||deviceState.firmware||"Not reported"},
    {l:"Hardware",v:hardwareMode||"Not reported"},
    {l:"Wi-Fi signal",v:typeof deviceState.rssi==="number"?`${deviceState.rssi} dBm`:"Not reported"},
    {l:"Uptime",v:uptimeLabel},
    ...(deviceState.zones||[]).map(zone=>{
      const position=roofPosition(zone);
      const motion=zone.moving?zone.direction>0?"Opening":zone.direction<0?"Closing":"Moving":"Stopped";
      const positionText=position?`${Math.round(position.angle/160*100)}%${position.estimated?" estimated":""}`:"Position unavailable";
      return {l:`Zone ${zone.index}`,v:zone.enabled?`${motion} · ${positionText} · travel ${Math.round((zone.travelMs||0)/1000)}s`:"Disabled"};
    }),
  ];
  useEffect(()=>{
    if(c6HBridge)setZones(current=>current.map((zone,index)=>index===0?zone:{...zone,on:false}));
  },[c6HBridge]);
  const updateZoneName=(index,name)=>{
    setZones(current=>{
      const next=current.map((item,i)=>i===index?{...item,name}:item);
      return next;
    });
  };

  const STEPS=["Connect","Zones","Safety","Travel Test","WiFi","Signoff"];
  const canNext=()=>{if(step===0)return bleConnected;if(step===4)return wifiOk||localSetup;return true;};
  const enabled=zones.filter(z=>z.on);
  const stopCommissioningMotion=()=>{
    const zoneNumbers=zones.flatMap((zone,index)=>zone.on?[index+1]:[]);
    if(!zoneNumbers.length){notify("No enabled roof zones");return;}
    zoneNumbers.forEach(zone=>sendInstallerCommand({cmd:"stop",zone}));
    notify("STOP sent to all enabled zones");
  };
  const updateLightPwmCalibration=(index,field,value)=>setLightPwmCalibration(current=>current.map((item,i)=>i===index?{...item,[field]:value}:item));
  const setLightPwmPolarity=(index,activeLow)=>setLightPwmCalibration(current=>current.map((item,i)=>{
    if(i!==index)return item;
    const high=Math.max(item.offDuty,item.fullDuty);
    const low=Math.min(item.offDuty,item.fullDuty);
    return activeLow?{offDuty:high,fullDuty:low}:{offDuty:low,fullDuty:high};
  }));
  const saveLightPwmCalibration=index=>{
    const calibration=lightPwmCalibration[index];
    if(!bleConnected){notify("Connect to the control box over Bluetooth to save lighting calibration");return;}
    if(Math.abs(calibration.offDuty-calibration.fullDuty)<8){notify("Off and full brightness need at least 8 PWM steps apart");return;}
    sendInstallerCommand({cmd:"lightCalibration",output:index+1,...calibration});
    notify(`LED output ${index+1} calibration saved`);
  };
  const setCalibrationPoint=async(index,point)=>{
    try{
      await bleProvisioningService.sendInstallerTest({cmd:"calibrate",zone:index+1,point});
      setCalibration(current=>({...current,[index]:{...current[index],[point]:true}}));
      notify(`${zoneLabel(zones[index],index)} ${point==="open"?"100":"0"}% endpoint saved`);
    }catch(error){notify(error instanceof Error?error.message:"Could not save calibration point");}
  };
  const approveCalibration=async(index)=>{
    const item=calibration[index];
    if(!item?.open||!item?.close){notify("Set both 100% and 0% before approving");return;}
    setCalibration(current=>({...current,[index]:{...current[index],approved:true}}));
    notify(`${zoneLabel(zones[index],index)} calibration approved`);
  };
  const leaveInstaller=()=>onBack();
  const changeInstallerDevice=async()=>{
    setProvisioningBusy(true);
    try{
      await bleProvisioningService.disconnect();
      bleProvisioningService.forgetRememberedDevice();
      setRememberedDevice(undefined);
      notify("Choose another ATEA control box");
    }finally{setProvisioningBusy(false);}
  };
  const nextStep=async()=>{
    if(step===2){
      setProvisioningBusy(true);
      try{
        const zonesMask=zones.reduce((mask,zone,index)=>zone.on?mask|(1<<index):mask,0);
        const result=await bleProvisioningService.configureBlocks({zonesMask,wind:windOn,rain:true,heater:heaterOn,warmWhite:warmWhiteOn,rgb:rgbOn,windThreshold:windThr,windReliefAngle:relief});
        notify(result.message);
      }catch(error){notify(error instanceof Error?error.message:"Could not save hardware blocks");return;}
      finally{setProvisioningBusy(false);}
    }
    setStep(s=>s+1);
  };
  const provisionWifi=async()=>{
    setProvisioningBusy(true);
    try{
      const result=await bleProvisioningService.provisionWiFi({ssid:wifiName.trim(),password:wifiPassword,tenantId:import.meta.env.VITE_MQTT_TENANT_ID?.trim()||"t1",userId:import.meta.env.VITE_MQTT_USER_ID?.trim()||"u1",deviceId:import.meta.env.VITE_MQTT_DEVICE_ID?.trim()||"HVN-00001"});
      setWifiPassword("");
      notify(result.message);
      window.setTimeout(()=>void mqttDeviceService.connect().catch(()=>{}),9000);
    }catch(error){notify(error instanceof Error?error.message:"Wi-Fi provisioning failed");}
    finally{setProvisioningBusy(false);}
  };
  const checkControllerWifi=async()=>{
    setProvisioningBusy(true);
    try{
      if(!bleProvisioningService.isConnected()) await bleProvisioningService.connect(rememberedDevice?.deviceId);
      const result=await bleProvisioningService.requestStatus();
      notify(result.wifiConnected===true?"Controller Wi-Fi connected":result.wifiConnected===false?"Controller Wi-Fi offline":result.message);
    }catch(error){notify(error instanceof Error?error.message:"Could not check controller Wi-Fi");}
    finally{setProvisioningBusy(false);}
  };
  const completeHandoff=async()=>{
    if(!(wifiOk||localSetup)){notify("Verify cloud access or choose local setup first");return;}
    setProvisioningBusy(true);
    try{
      if(bleState.status!=="connected") await bleProvisioningService.connect(rememberedDevice?.deviceId);
      const result=await bleProvisioningService.handoff(localSetup);
      notify(result.message);
      window.setTimeout(leaveInstaller,900);
    }catch(error){notify(error instanceof Error?error.message:"Handoff failed");}
    finally{setProvisioningBusy(false);}
  };

  return(
    <div className="atea-installer-shell" style={{minHeight:"100vh",background:"radial-gradient(circle at 50% -10%,#211d18 0%,#090807 34%,#020202 100%)",fontFamily:"var(--font-ui)",color:C.text,maxWidth:430,margin:"0 auto"}}>
      <GS/>
      {toast&&<Toast msg={toast}/>}
      {/* Header */}
      <div className="atea-installer-header" style={{padding:"16px 20px",background:"#0a0908",borderBottom:`1px solid ${C.border}`,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <div className="atea-installer-header__identity" style={{display:"flex",alignItems:"center",gap:12}}>
          <button onClick={leaveInstaller} style={{background:"none",border:`1px solid ${C.border}`,borderRadius:9,padding:"6px 12px",color:C.textDim,cursor:"pointer",fontFamily:"inherit",fontSize:12}}>← Back</button>
          <div>
            <div style={{fontSize:10,letterSpacing:1.5,color:"#c4a87a88"}}>ATEA AUTOMATION</div>
            <div style={{fontSize:14,fontWeight:400,letterSpacing:0.5,color:"#f59e0b"}}>Installer Mode</div>
          </div>
        </div>
        <div className="atea-installer-badge" style={{fontSize:9,color:"#f59e0b",background:"#f59e0b18",border:"1px solid #f59e0b33",padding:"6px 10px",borderRadius:20,display:"flex",alignItems:"center",gap:6}}><IconTool size={16} stroke={1.7}/><span>Technician</span></div>
      </div>

      {/* Steps */}
      <div className="atea-installer-steps" style={{padding:"12px 20px 0",display:"flex",gap:3,alignItems:"center",overflowX:"auto",scrollbarWidth:"none"}}>
        {STEPS.map((s,i)=>(
          <div key={i} style={{display:"flex",alignItems:"center",gap:3,flexShrink:0}}>
            <div style={{width:26,height:26,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,fontWeight:400,background:i<step?"#22c55e":i===step?"#c4a87a":"#1a1917",color:i<=step?"#000":"#475569",border:`1px solid ${i<step?"#22c55e":i===step?"#c4a87a":"#2a2826"}`,boxShadow:i===step?"0 0 12px #c4a87a44":"none"}}>{i<step?"✓":i+1}</div>
            {i<STEPS.length-1&&<div style={{width:14,height:1,background:i<step?"#22c55e33":"#1e293b"}}/>}
          </div>
        ))}
        <div style={{marginLeft:8,color:"#c4a87a",fontSize:11,flexShrink:0,fontWeight:400}}>{STEPS[step]}</div>
      </div>

      <div className="atea-installer-content" style={{padding:"16px 20px 100px"}}>
        {/* Step 0 - Connect */}
        {step===0&&(
          <div style={{animation:"fadeUp 0.3s ease"}}>
            <IH title="Connect to Device" sub="Unlock commissioning, then select the nearby ATEA control box"/>
            <div style={{display:"flex",flexDirection:"column",alignItems:"center",padding:"24px 0"}}>
              <div style={{width:90,height:90,borderRadius:"50%",background:bleConnected?"#22c55e14":bleState.status==="error"?"#ef444414":bleBusy?"#0ea5e914":"#1a1917",border:`2px solid ${bleConnected?"#22c55e":bleState.status==="error"?"#ef4444":bleBusy?"#0ea5e9":"#2a2826"}`,display:"flex",alignItems:"center",justifyContent:"center",boxShadow:bleConnected?"0 0 30px #22c55e33":bleBusy?"0 0 30px #0ea5e933":"none",animation:bleBusy?"pulse 1s infinite":"none",transition:"all 0.5s"}}><IconBluetooth size={42} stroke={1.5} color={bleConnected?"#22c55e":bleState.status==="error"?"#f87171":bleBusy?"#0ea5e9":C.textDim}/></div>
              <div style={{color:bleConnected?"#22c55e":bleState.status==="error"?"#f87171":bleBusy?"#0ea5e9":C.textDim,fontSize:12,marginTop:14,fontWeight:400,textAlign:"center"}}>{bleCopy.title}</div>
              <div style={{color:C.textDim,fontSize:10,marginTop:5,lineHeight:1.5,textAlign:"center",maxWidth:300}}>{bleCopy.detail}</div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:6,marginBottom:14}}>{bleStageOrder.map((stage,index)=>{const done=bleConnected||bleStageIndex>index;const active=bleStageIndex===index&&bleState.status!=="error";const failed=bleState.status==="error"&&bleState.failedStage===stage;return <div key={stage} style={{padding:"8px 5px",borderRadius:8,textAlign:"center",background:failed?"#ef444414":active?"#0ea5e914":"#111110",border:`1px solid ${failed?"#ef444455":active?"#0ea5e955":done?"#22c55e55":"#2a2826"}`,color:failed?"#f87171":active?"#38bdf8":done?"#4ade80":C.textDim,fontSize:9}}>{done?"Done":failed?"Failed":index+1}<br/><span style={{fontSize:8}}>{stage}</span></div>;})}</div>
            {!bleConnected&&<div style={{background:"#1a1917",border:"1px solid #2a2826",borderRadius:14,padding:16}}>
              <div className="atea-installer-remembered">
                <div><span>Reconnect to device</span><strong>{rememberedDevice?.name||"No saved control box yet"}</strong></div>
                <button onClick={()=>rememberedDevice&&connectInstaller(rememberedDevice.deviceId)} disabled={!rememberedDevice||!canConnect} style={{...iBtn("#22c55e"),opacity:rememberedDevice&&canConnect?1:.45}}>Reconnect</button>
              </div>
              <button onClick={startInstallerScan} disabled={provisioningBusy||bleBusy} style={{...iBtn("#0ea5e9"),opacity:!provisioningBusy&&!bleBusy?1:.45,marginTop:9}}>{bleState.status==="scanning"?"Scanning nearby devices...":rememberedDevice?"Find another device":"Bluetooth: Find ATEA Device"}</button>
              {bleState.status==="scanning"&&<div style={{marginTop:10,display:"grid",gap:7}}>{bleState.nearbyDevices?.length?bleState.nearbyDevices.map(device=><button key={device.deviceId} onClick={()=>connectInstaller(device.deviceId)} disabled={provisioningBusy} style={{display:"flex",alignItems:"center",justifyContent:"space-between",width:"100%",padding:"12px",background:"#111110",border:"1px solid #0ea5e955",borderRadius:10,color:C.text,fontFamily:"inherit",textAlign:"left",cursor:"pointer"}}><span>{device.name||"ATEA control box"}</span><span style={{color:"#38bdf8",fontSize:11}}>Connect</span></button>):<div style={{fontSize:10,color:C.textDim,textAlign:"center",padding:"8px 0"}}>Searching for nearby ATEA control boxes...</div>}</div>}
            </div>}
            {bleState.error&&<div style={{color:"#f87171",fontSize:10,lineHeight:1.5,marginTop:10}}>{bleState.error}</div>}
            {bleConnected&&<>
              <InfoCard rows={[{l:"Device",v:bleState.lastMessage?.deviceId||bleState.device?.name||"ATEA ESP32",c:"#c4a87a"},{l:"Transport",v:"Encrypted Bluetooth LE",c:"#0ea5e9"},{l:"Hardware",v:hardwareMode==="prototype-hbridge"?"HC-160A controller":hardwareMode==="full"?"Full roof I/O":"Network-only safe mode",c:hardwareMode==="network-only"?"#f59e0b":"#22c55e"}]}/>
              <button onClick={changeInstallerDevice} disabled={provisioningBusy} className="atea-installer-secondary-action">Change control box</button>
            </>}
            <div style={{marginTop:16}}>
              <InfoCard title="Live controller diagnostics" color={wifiOk?"#22c55e":"#c4a87a"} rows={diagnosticRows}/>
              <FirmwareUpdatePanel connected={bleConnected}/>
            </div>
          </div>
        )}
        {/* Step 1 - Zones */}
        {step===1&&(
          <div style={{animation:"fadeUp 0.3s ease"}}>
            <IH title="Zone Configuration" sub="Enable zones with LINAK actuators wired"/>
            {zones.map((z,i)=>(
              <div key={i} style={{background:"#1a1917",border:`1px solid ${z.on?"#c4a87a33":"#2a2826"}`,borderRadius:14,padding:"14px 16px",marginBottom:8,opacity:z.on?1:0.5}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:z.on?12:0}}>
                  <div style={{display:"flex",gap:10,alignItems:"center"}}>
                    <div style={{width:30,height:30,borderRadius:8,background:z.on?"#c4a87a18":"#1e293b",border:`1px solid ${z.on?"#c4a87a33":"#334155"}`,display:"flex",alignItems:"center",justifyContent:"center",color:z.on?"#c4a87a":C.textDim,fontSize:11,fontWeight:400}}>Z{i+1}</div>
                    <span style={{color:C.text,fontSize:13,fontWeight:400}}>{zoneLabel(z,i)}</span>
                  </div>
                  <LuxTog on={z.on} onToggle={()=>setZones(zz=>zz.map((x,j)=>j===i?{...x,on:!x.on}:x))}/>
                </div>
                {z.on&&<input aria-label={`Zone ${i+1} name`} placeholder={`Zone ${i+1}`} value={z.name} onChange={e=>updateZoneName(i,e.target.value)} style={{...iSty,background:"#111110",border:`1px solid #2a2826`,color:C.text}}/>}
              </div>
            ))}
          </div>
        )}
        {/* Step 2 - Safety */}
        {step===2&&(
          <div style={{animation:"fadeUp 0.3s ease"}}>
            <IH title="Safety Configuration" sub="Wind & rain logic — set per installation spec"/>
            <div style={{background:"#1a1917",border:"1px solid #3b82f622",borderRadius:14,padding:"14px 16px",marginBottom:10}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
                <div style={{display:"flex",gap:10,alignItems:"center"}}><IconCloudRain size={23} stroke={1.6} color="#60a5fa"/><div><div style={{color:"#60a5fa",fontSize:13,fontWeight:400}}>Rain Sensor</div><div style={{color:C.textDim,fontSize:10,marginTop:2}}>Always active · cannot be disabled</div></div></div>
                <span style={{fontSize:9,padding:"3px 10px",background:"#22c55e14",color:"#22c55e",borderRadius:20}}>Always ON</span>
              </div>
              <div style={{background:"#0a0908",borderRadius:8,padding:"9px 12px",fontSize:11,color:C.textDim}}>Rain → <span style={{color:"#60a5fa"}}>all zones close</span></div>
            </div>
            <div style={{background:"#1a1917",border:`1px solid ${windOn?"#c4a87a33":"#2a2826"}`,borderRadius:14,padding:"14px 16px",marginBottom:10}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:windOn?14:0}}>
                <div style={{display:"flex",gap:10,alignItems:"center"}}><IconWind size={23} stroke={1.6} color={windOn?C.bronze:C.textDim}/><div><div style={{color:windOn?"#c4a87a":C.textDim,fontSize:13,fontWeight:400}}>Wind Sensor</div><div style={{color:C.textDim,fontSize:10,marginTop:2}}>Engineer specification only</div></div></div>
                <LuxTog on={windOn} onToggle={()=>setWindOn(v=>!v)}/>
              </div>
              {windOn&&(
                <>
                  <div style={{background:"#111110",border:"1px solid #2a2826",borderRadius:12,padding:"12px",marginBottom:10}}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,marginBottom:8}}><div><div style={{color:C.text,fontSize:12}}>Wind protection speed</div><div style={{color:C.textDim,fontSize:10,marginTop:3}}>Enter the approved trip speed</div></div><span style={{color:C.bronze,fontSize:12}}>{windThr} km/h</span></div>
                    <div style={{display:"flex",gap:8}}>
                      <input type="number" min="20" max="80" step="1" value={windCalSpeed} onChange={event=>setWindCalSpeed(Math.max(20,Math.min(80,Number(event.target.value)||20)))} style={{...iSty,flex:1,padding:"10px 12px"}}/>
                      <button onClick={()=>{setWindThr(windCalSpeed);notify(`Wind protection set to ${windCalSpeed} km/h`);}} style={{background:"#c4a87a18",border:"1px solid #c4a87a55",borderRadius:10,padding:"0 13px",color:C.bronze,fontSize:10,fontFamily:"inherit"}}>Set speed</button>
                    </div>
                  </div>
                  <ISli label="Relief Angle" value={relief} min={50} max={85} onChange={setRelief} color="#c4a87a" unit="°"/>
                  <div style={{background:"#2a1717",border:"1px solid #ef444455",borderRadius:10,padding:"11px 12px",marginBottom:10,fontSize:10,color:"#fca5a5",lineHeight:1.55}}>Wind sensor calibration and protection settings must be reviewed by a suitably approved engineer. Seek professional advice before commissioning or changing this value.</div>
                  <div style={{background:"#1c1008",border:"1px solid #c4a87a22",borderRadius:10,padding:"12px",marginTop:4}}>
                    <div style={{color:"#c4a87a",fontSize:10,marginBottom:8,letterSpacing:0.5}}>CONFLICT RESOLUTION</div>
                    {[{c:"Rain only",r:"→ Close all zones",col:"#60a5fa"},{c:"Wind only",r:`→ Open ${relief}°`,col:"#c4a87a"},{c:"Wind + Rain",r:`→ WIND WINS · ${relief}°`,col:"#f87171"},{c:"Neither",r:"→ Manual control",col:"#22c55e"}].map(r=>(
                      <div key={r.c} style={{display:"flex",justifyContent:"space-between",padding:"5px 0",borderBottom:"1px solid #1e293b"}}>
                        <span style={{color:C.textDim,fontSize:10}}>{r.c}</span>
                        <span style={{color:r.col,fontSize:10,fontWeight:400}}>{r.r}</span>
                      </div>
                    ))}
                    <div style={{color:"#1e3a5f",fontSize:9,marginTop:8}}>Wind always overrides rain. Hardcoded in firmware.</div>
                  </div>
                </>
              )}
            </div>
            <div style={{background:"#1a1917",border:"1px solid #f9731633",borderRadius:14,padding:"14px 16px"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <div style={{display:"flex",gap:10,alignItems:"center"}}><IconTemperature size={23} stroke={1.6} color="#f97316"/><div><div style={{color:"#f97316",fontSize:13,fontWeight:400}}>Bromac Heater</div><div style={{color:C.textDim,fontSize:10,marginTop:2}}>230V relay switched · confirm wired</div></div></div>
                <LuxTog on={heaterOn} onToggle={()=>setHOn(v=>!v)}/>
              </div>
            </div>
            <div style={{background:"linear-gradient(145deg,#181715,#090909)",border:"1px solid #c4a87a33",borderRadius:14,padding:"14px 16px",marginTop:10,boxShadow:"0 16px 35px rgba(0,0,0,.35)"}}>
              <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:12}}><IconBulb size={24} stroke={1.6} color={C.bronze}/><div><div style={{color:C.bronze,fontSize:14,fontWeight:400}}>Lighting outputs</div><div style={{color:C.textDim,fontSize:10,marginTop:2}}>Enable either system or both together</div></div></div>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"12px 0",borderTop:`1px solid ${C.border}`}}><div><div style={{color:C.text,fontSize:13}}>Warm white</div><div style={{color:C.textDim,fontSize:10,marginTop:2}}>Single-channel dimmable PWM</div></div><LuxTog label="Warm white lighting" on={warmWhiteOn} onToggle={()=>setWarmWhiteOn(value=>!value)}/></div>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"12px 0 0",borderTop:`1px solid ${C.border}`}}><div><div style={{color:C.text,fontSize:13}}>RGB colour</div><div style={{color:C.textDim,fontSize:10,marginTop:2}}>Three-channel colour lighting</div></div><LuxTog label="RGB lighting" on={rgbOn} onToggle={()=>setRgbOn(value=>!value)}/></div>
            </div>
            {c6HBridge&&<div style={{background:"#1a1917",border:"1px solid #c4a87a33",borderRadius:14,padding:"14px 16px",marginTop:10}}>
              <IH title="LED PWM Calibration" sub="Set polarity and PWM endpoints independently for each output"/>
              {lightPwmCalibration.map((item,index)=><div key={index} style={{padding:"12px 0",borderTop:index?`1px solid ${C.border}`:"none"}}>
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
                  <strong style={{fontSize:12,color:C.text}}>LED output {index+1} · GPIO{index+6}</strong>
                  <LuxTog label={`Invert LED output ${index+1}`} on={item.offDuty>item.fullDuty} onToggle={()=>setLightPwmPolarity(index,item.offDuty<=item.fullDuty)}/>
                </div>
                <ISli label="Off duty" value={item.offDuty} min={0} max={255} onChange={value=>updateLightPwmCalibration(index,"offDuty",value)} color={C.bronze} unit=" PWM"/>
                <ISli label="Full brightness duty" value={item.fullDuty} min={0} max={255} onChange={value=>updateLightPwmCalibration(index,"fullDuty",value)} color={C.bronze} unit=" PWM"/>
                <button type="button" onClick={()=>saveLightPwmCalibration(index)} disabled={!bleConnected||Math.abs(item.offDuty-item.fullDuty)<8} style={{width:"100%",minHeight:40,background:bleConnected?"#c4a87a18":"#111110",border:`1px solid ${bleConnected?"#c4a87a55":"#2a2826"}`,borderRadius:9,color:bleConnected?C.bronze:C.textDim,fontSize:10,fontFamily:"inherit",opacity:bleConnected&&Math.abs(item.offDuty-item.fullDuty)>=8?1:.5}}>Save output {index+1} calibration to controller</button>
              </div>)}
              <div style={{fontSize:9,color:C.textDim,lineHeight:1.5,marginTop:8}}>Saved in controller flash. Keep actuator power disconnected while testing LED outputs.</div>
            </div>}
          </div>
        )}
        {/* Step 3 - Timed travel calibration */}
        {step===3&&(
          <div style={{animation:"fadeUp 0.3s ease"}}>
            <IH title="Timed Travel Calibration" sub="Hold each direction to its physical endpoint, then save that endpoint"/>
            <div style={{background:"#1c1008",border:"1px solid #f59e0b44",borderRadius:12,padding:"12px",marginBottom:12,fontSize:10,color:"#fbbf24",lineHeight:1.6}}>Keep the actuator unloaded for this test. Hold only until it reaches the mechanical endpoint, release immediately, then save the endpoint. The full open run records the travel time.</div>
            <button type="button" aria-label="Stop all roof movement" onClick={stopCommissioningMotion} style={{width:"100%",minHeight:50,display:"flex",alignItems:"center",justifyContent:"center",gap:8,background:"#5b1717",border:"1px solid #f87171",borderRadius:10,color:"#fff1f2",font:"600 12px var(--font-ui)",cursor:"pointer",marginBottom:12}}><IconPlayerStopFilled size={19}/>STOP ALL MOTION</button>
            <div style={{background:"#1a1917",border:"1px solid #2a2826",borderRadius:14,padding:"14px 16px",marginBottom:10,display:"flex",alignItems:"center",justifyContent:"space-between",gap:12}}>
              <div><div style={{color:C.text,fontSize:13}}>Lighting test</div><div style={{color:C.textDim,fontSize:10,marginTop:3}}>Verify both 24 V PWM dimmers before Wi-Fi setup</div></div>
              <button onClick={()=>{const next=!lightTestOn;setLightTestOn(next);sendInstallerCommand({cmd:"led",on:next,brightness:153,r:255,g:190,b:120});notify(next?"Lights on":"Lights off");}} style={{background:lightTestOn?"#c4a87a22":"#111110",border:`1px solid ${lightTestOn?"#c4a87a66":"#2a2826"}`,borderRadius:20,padding:"9px 14px",color:lightTestOn?C.bronze:C.textDim,fontSize:10,fontFamily:"inherit"}}>{lightTestOn?"ON":"OFF"}</button>
            </div>
            {enabled.map((z,i)=>{
              const result=calibration[i];
              return(
                <div key={i} style={{background:"#1a1917",border:`1px solid ${result?.approved?"#22c55e33":"#2a2826"}`,borderRadius:14,padding:"14px 16px",marginBottom:8}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                    <span style={{color:C.text,fontSize:13,fontWeight:400}}>{zoneLabel(z,i)}</span>
                    <span style={{color:result?.approved?"#22c55e":C.textDim,fontSize:11}}>{result?.approved?"Calibrated":"Pending"}</span>
                  </div>
                  <div style={{fontSize:10,color:C.textDim,marginBottom:7}}>1. CLOSE TO ENDPOINT</div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                    <ActionBtn label="Hold Close" icon={IconArrowDown} onPressStart={()=>{sendInstallerCommand({cmd:"louver",zone:i+1,open:false,angle:0});notify(`${zoneLabel(z,i)} closing`);}} onPressEnd={()=>sendInstallerCommand({cmd:"stop",zone:i+1})}/>
                    <button onClick={()=>setCalibrationPoint(i,"close")} style={{background:"#111110",border:"1px solid #f8717155",borderRadius:9,padding:"9px 4px",color:"#f87171",fontSize:10,fontFamily:"inherit"}}>{result?.close?"0% saved":"Set 0%"}</button>
                  </div>
                  <div style={{fontSize:10,color:C.textDim,margin:"14px 0 7px"}}>2. OPEN TO ENDPOINT</div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                    <ActionBtn label="Hold Open" icon={IconArrowUp} onPressStart={()=>{sendInstallerCommand({cmd:"louver",zone:i+1,open:true,angle:85});notify(`${zoneLabel(z,i)} opening`);}} onPressEnd={()=>sendInstallerCommand({cmd:"stop",zone:i+1})}/>
                    <button onClick={()=>setCalibrationPoint(i,"open")} style={{background:"#111110",border:"1px solid #22d3ee55",borderRadius:9,padding:"9px 4px",color:"#22d3ee",fontSize:10,fontFamily:"inherit"}}>{result?.open?"100% saved":"Set 100%"}</button>
                  </div>
                  <button onClick={()=>approveCalibration(i)} disabled={!result?.open||!result?.close||result?.approved} style={{width:"100%",marginTop:12,background:result?.approved?"#14532d22":"#c4a87a18",border:`1px solid ${result?.approved?"#22c55e55":"#c4a87a55"}`,borderRadius:9,padding:"12px",color:result?.approved?"#4ade80":C.bronze,fontSize:11,fontFamily:"inherit",opacity:(!result?.open||!result?.close)?0.45:1}}>{result?.approved?"Travel time saved":"Save timed travel"}</button>
                </div>
              );
            })}
          </div>
        )}
        {/* Step 4 - WiFi */}
        {step===4&&(
          <div style={{animation:"fadeUp 0.3s ease"}}>
            <IH title="Homeowner WiFi" sub="Optional: send Wi-Fi settings over Bluetooth, or finish local setup"/>
            <div style={{background:"#1a1917",border:"1px solid #2a2826",borderRadius:14,padding:"16px",marginBottom:12}}>
              <label style={{fontSize:10,color:C.textDim,display:"block",marginBottom:7}}>WI-FI NETWORK NAME</label>
              <input value={wifiName} onChange={event=>setWifiName(event.target.value)} autoCapitalize="none" autoCorrect="off" placeholder="Home WiFi" style={{...iSty,marginBottom:10}}/>
              <label style={{fontSize:10,color:C.textDim,display:"block",marginBottom:7}}>WI-FI PASSWORD</label>
              <div style={{display:"flex",gap:8,marginBottom:12}}>
                <input value={wifiPassword} onChange={event=>setWifiPassword(event.target.value)} type={showWifiPassword?"text":"password"} autoCapitalize="none" autoCorrect="off" placeholder="Password" style={{...iSty,flex:1}}/>
                <button type="button" onClick={()=>setShowWifiPassword(value=>!value)} style={{background:"#111110",border:"1px solid #2a2826",borderRadius:10,color:C.textDim,padding:"0 13px"}}>{showWifiPassword?"Hide":"Show"}</button>
              </div>
              <div style={{fontSize:10,color:C.textDim,lineHeight:1.6,marginBottom:12}}>The password is sent to this ESP32 only, cleared from the form immediately, and is never stored by the app.</div>
              <button onClick={provisionWifi} disabled={provisioningBusy||!wifiName.trim()} style={{...iBtn("#0ea5e9"),opacity:wifiName.trim()?1:.45}}>Send WiFi to Control Box</button>
              <button onClick={checkControllerWifi} disabled={provisioningBusy} style={{...iBtn("#22c55e"),marginTop:9}}>Check Controller Wi-Fi</button>
              {import.meta.env.VITE_MQTT_URL?.trim()&&<button onClick={()=>void mqttDeviceService.connect().catch(error=>notify(error.message))} style={{...iBtn("#22c55e"),marginTop:9}}>Verify Cloud Connection</button>}
              <button onClick={()=>{setLocalSetup(true);setStep(5);}} disabled={provisioningBusy} style={{...iBtn("#c4a87a"),marginTop:9}}>Continue with Local Setup</button>
              <p style={{fontSize:11,color:C.textMid,lineHeight:1.6}}>Local setup uses Bluetooth and wall switches. Cloud access is optional and remains unverified until connected.</p>
            </div>
            {wifiOk&&<InfoCard rows={[{l:"Device",v:"● Online",c:"#22c55e"},{l:"MQTT",v:"● Connected",c:"#22c55e"},{l:"Signal",v:typeof deviceState.rssi==="number"?`${deviceState.rssi} dBm`:"Unknown",c:C.textMid},{l:"Presence",v:"Retained + last will",c:"#a855f7"}]}/>} 
            {import.meta.env.VITE_MQTT_URL?.trim()&&deviceState.connectionError&&<div style={{color:"#f87171",fontSize:10,lineHeight:1.5,marginTop:10}}>{deviceState.connectionError}</div>}
          </div>
        )}
        {/* Step 5 - Signoff */}
        {step===5&&(
          <div style={{animation:"fadeUp 0.3s ease"}}>
            <IH title="Installation Complete" sub="Review · lock installer settings · hand off"/>
            <InfoCard title="✓ Summary" color="#22c55e" rows={[{l:"Device",v:deviceState.deviceId||bleState.lastMessage?.deviceId||"Not connected"},{l:"Active Zones",v:enabledZoneOptions(zones).map(z=>z.name).join(", ")||"None"},{l:"Wind Sensor",v:windOn?`On · ${windThr}km/h`:"Not installed"},{l:"Rain Sensor",v:"Active · auto-close"},{l:"Heater",v:heaterOn?"Bromac 230V":"Disabled"},{l:"Warm white",v:warmWhiteOn?"Installed":"Disabled"},{l:"RGB colour",v:rgbOn?"Installed":"Disabled"},{l:"WiFi",v:bleState.lastMessage?.wifiConnected||wifiOk?"Connected":"Not verified"},{l:"Cloud",v:wifiOk?"Atea · Live":"Offline"}]}/>
            <div style={{background:"#0b2114",border:"1px solid #22c55e66",borderRadius:12,padding:"13px 14px",marginTop:12,fontSize:11,color:"#86efac",lineHeight:1.6,display:"flex",gap:9,alignItems:"flex-start",fontWeight:600}}><IconShieldCheck size={22} stroke={1.8} color="#4ade80"/><span>INSTALLER SETTINGS LOCKED<br/><span style={{fontSize:10,fontWeight:400,color:"#86efac"}}>Homeowner can only rename zones and control devices.</span></span></div>
            <button onClick={completeHandoff} disabled={!(wifiOk||localSetup)||provisioningBusy} style={{...iBtn("#22c55e"),color:"#86efac",fontWeight:500,marginTop:14,opacity:(wifiOk||localSetup)?1:.45}}>Lock Setup & Hand Off</button>
            <button onClick={leaveInstaller} style={{width:"100%",marginTop:10,padding:"13px",background:"transparent",border:`1px solid ${C.border}`,borderRadius:12,color:C.textDim,fontSize:12,cursor:"pointer",fontFamily:"inherit"}}>Back to Login</button>
          </div>
        )}
      </div>

      {/* Bottom nav */}
      <div className="atea-installer-nav" style={{position:"fixed",bottom:0,left:"50%",transform:"translateX(-50%)",width:"100%",maxWidth:430,background:"rgba(10,9,8,0.97)",backdropFilter:"blur(24px)",borderTop:`1px solid ${C.border}`,padding:"12px 20px",display:"flex",gap:8,zIndex:100}}>
        {step>0&&<button onClick={()=>setStep(s=>s-1)} style={{flex:1,background:"#1a1917",border:`1px solid ${C.border}`,borderRadius:11,padding:"12px",color:C.textDim,fontSize:12,cursor:"pointer",fontFamily:"inherit"}}>← Back</button>}
        {step<STEPS.length-1&&<button onClick={nextStep} disabled={!canNext()||provisioningBusy} style={{flex:2,background:canNext()?"linear-gradient(135deg,#92702a,#c4a87a)":"#1a1917",border:"none",borderRadius:11,padding:"12px",color:canNext()?"#000":C.textDim,fontSize:12,fontWeight:canNext()?400:300,cursor:canNext()?"pointer":"not-allowed",fontFamily:"inherit",letterSpacing:0.5}}>{step===STEPS.length-2?"Review →":"Next →"}</button>}
      </div>
    </div>
  );
}

// ─── Shared UI ────────────────────────────────────────────
function ScrHeader({title}){return<div style={{padding:"32px 24px 20px",borderBottom:`1px solid ${C.border}`,background:"linear-gradient(180deg,rgba(15,14,12,.76),rgba(4,4,4,.18))"}}><div style={{fontSize:30,fontWeight:400,letterSpacing:0.2,color:C.text,textShadow:"0 10px 30px rgba(0,0,0,.8)"}}>{title}</div></div>;}
function IH({title,sub}){return<div className="atea-installer-heading" style={{marginBottom:16}}><div style={{fontSize:17,fontWeight:400,color:C.text,letterSpacing:0.15}}>{title}</div>{sub&&<div style={{fontSize:11,color:C.textDim,marginTop:3,fontWeight:400}}>{sub}</div>}</div>;}
function Card({children}){return<div style={{background:"linear-gradient(145deg,#181715 0%,#090909 100%)",border:`1px solid ${C.border}`,borderRadius:20,padding:"18px",boxShadow:"0 18px 42px rgba(0,0,0,0.48),inset 0 1px 0 rgba(255,255,255,0.02)"}}>{children}</div>;}
function LuxTog({on,onToggle,label="Toggle setting"}){return<button type="button" aria-label={label} aria-pressed={on} onClick={onToggle} style={{width:46,height:26,border:"none",padding:0,borderRadius:13,background:on?C.bronzeDim:"#2a2826",position:"relative",cursor:"pointer",transition:"background 0.3s cubic-bezier(.4,0,.2,1)",flexShrink:0}}><span aria-hidden="true" style={{display:"block",width:20,height:20,borderRadius:"50%",background:on?"white":"#5a5450",position:"absolute",top:3,left:on?23:3,transition:"left 0.3s cubic-bezier(.4,0,.2,1)",boxShadow:on?"0 1px 6px rgba(0,0,0,0.35)":"none"}}/></button>;}
function SR({label,desc,children}){return<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"14px 0",borderBottom:`1px solid ${C.border}`}}><div><div style={{fontSize:13,color:C.text,fontWeight:400,letterSpacing:0.2}}>{label}</div>{desc&&<div style={{fontSize:10,color:C.textDim,marginTop:3,fontWeight:400}}>{desc}</div>}</div>{children}</div>;}
function StatPill({label,value,alert,active,onClick}){const Tag=onClick?"button":"div";return <Tag type={onClick?"button":undefined} onClick={onClick} aria-label={onClick?`${label}: ${value}`:undefined} style={{flex:1,background:active?"linear-gradient(145deg,rgba(196,168,122,.18),rgba(92,67,42,.12))":alert?"rgba(196,168,122,0.07)":C.surface,border:`1px solid ${active?C.bronze:alert?C.bronzeDim+"44":C.border}`,borderRadius:14,padding:"10px 8px",textAlign:"center",fontFamily:"inherit",cursor:onClick?"pointer":"default",boxShadow:active?"0 8px 24px rgba(196,168,122,.12)":"none",transition:"all .18s ease"}}><div style={{fontSize:8,color:active?C.bronze:C.textDim,letterSpacing:0.2,marginBottom:4}}>{label.toUpperCase()}</div><div style={{fontSize:12,color:active||alert?C.bronze:C.textMid,fontWeight:400}}>{value}</div></Tag>;}
export function ActionBtn({label,icon:Icon,onClick,onPressStart,onPressEnd,tone,fullWidth=false,understated=false}){
  const stop=tone==="stop",hold=Boolean(onPressStart),[pressed,setPressed]=useState(false),pressedRef=useRef(false);
  const [beat,setBeat]=useState(false);
  useEffect(()=>{
    if(!pressed||!understated)return;
    let flash;
    const tick=()=>{if(!pressedRef.current)return;controlTick();setBeat(true);clearTimeout(flash);flash=setTimeout(()=>setBeat(false),110);};
    tick();const timer=setInterval(tick,360);
    return()=>{clearInterval(timer);clearTimeout(flash);setBeat(false);cancelControlTick();};
  },[pressed,understated]);
  const releaseRef=useRef(onPressEnd);releaseRef.current=onPressEnd;
  useEffect(()=>{
    const release=()=>{if(pressedRef.current){pressedRef.current=false;setPressed(false);releaseRef.current?.();}};
    const hidden=()=>{if(document.hidden)release();};
    window.addEventListener("blur",release);document.addEventListener("visibilitychange",hidden);
    return()=>{window.removeEventListener("blur",release);document.removeEventListener("visibilitychange",hidden);if(pressedRef.current){pressedRef.current=false;releaseRef.current?.();}};
  },[]);
  const start=event=>{if(!hold||pressedRef.current||!event.isPrimary||event.button!==0)return;event.preventDefault();event.currentTarget.setPointerCapture?.(event.pointerId);pressedRef.current=true;setPressed(true);vibrate(12);onPressStart();};
  const end=event=>{if(!hold||!pressedRef.current)return;pressedRef.current=false;setPressed(false);onPressEnd?.();try{event.currentTarget.releasePointerCapture?.(event.pointerId);}catch{}}
  const keyDown=event=>{if(hold&&(event.key===" "||event.key==="Enter")){event.preventDefault();if(!pressedRef.current){pressedRef.current=true;setPressed(true);vibrate(12);onPressStart();}}};
  const keyUp=event=>{if(hold&&(event.key===" "||event.key==="Enter")&&pressedRef.current){event.preventDefault();pressedRef.current=false;setPressed(false);onPressEnd?.();}};
  if(understated)return <button type="button" className={`atea-hold-control${pressed?" is-held":""}${pressed&&beat?" is-beat":""}`} aria-label={`Hold to ${label.toLowerCase()}, release to stop`} onPointerDown={start} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onBlur={end} onKeyDown={keyDown} onKeyUp={keyUp} style={{"--hold-accent":C.bronze,"--hold-muted":C.textMid,"--hold-border":C.border2,"--hold-surface":C.surface,"--hold-text":C.text}}>
    <span className="atea-hold-control__label">{label.toUpperCase()}</span>
  </button>;
  return <button aria-label={hold?`Hold to ${label.toLowerCase()}, release to stop`:label} onClick={hold?undefined:onClick} onPointerDown={start} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onBlur={end} onKeyDown={keyDown} onKeyUp={keyUp} style={{flex:1,width:fullWidth?"100%":undefined,background:pressed?"linear-gradient(145deg,#4a3a29,#21170f)":stop?"linear-gradient(145deg,#5b1717,#250909)":"linear-gradient(145deg,#191816,#0b0b0a)",border:`1px solid ${pressed?"#c4a87a":stop?"#8f2626":C.border}`,borderRadius:16,padding:"14px 8px",cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",gap:7,transition:"all 0.12s cubic-bezier(.4,0,.2,1)",fontFamily:"inherit",boxShadow:pressed?"inset 0 4px 12px rgba(0,0,0,.6),0 0 0 2px rgba(196,168,122,.12)":stop?"0 10px 28px rgba(120,20,20,0.35)":"0 10px 25px rgba(0,0,0,.32)",transform:pressed?"translateY(2px) scale(.98)":"none",touchAction:"none"}}>{Icon&&<Icon size={24} stroke={1.8} color={stop?"#ff8a8a":pressed?C.bronze:C.textMid}/>}<span style={{fontSize:stop?14:12,letterSpacing:0.45,color:stop?"#ff8a8a":pressed?C.bronze:C.textMid,fontWeight:600}}>{hold?(pressed?"RELEASE TO STOP":`HOLD TO ${label.toUpperCase()}`):label.toUpperCase()}</span></button>;
}
function Toast({msg}){return<div className="atea-toast" style={{position:"fixed",bottom:110,left:"50%",transform:"translateX(-50%)",background:"rgba(26,25,23,0.97)",backdropFilter:"blur(20px)",border:`1px solid ${C.border2}`,color:C.textMid,fontSize:11,padding:"10px 22px",borderRadius:24,letterSpacing:0.5,zIndex:999,whiteSpace:"nowrap",animation:"fadeUp 0.3s ease",fontFamily:"var(--font-ui)"}}>{msg}</div>;}
function InfoCard({rows,title,color}){return<div className="atea-installer-info" style={{background:"#0a0908",border:`1px solid ${color?color+"33":C.border}`,borderRadius:14,overflow:"hidden",marginTop:12}}>{title&&<div style={{background:`${color}14`,borderBottom:`1px solid ${color}22`,padding:"8px 14px",color,fontSize:11,fontWeight:400,letterSpacing:0.5}}>{title}</div>}{rows.map((r,i)=><div className="atea-installer-info__row" key={i} style={{display:"flex",justifyContent:"space-between",padding:"10px 14px",borderBottom:i<rows.length-1?"1px solid #111110":"none"}}><span className="atea-installer-info__label" style={{color:C.textDim,fontSize:12,fontWeight:400}}>{r.l}</span><span className="atea-installer-info__value" style={{color:r.c||C.textMid,fontSize:12,fontWeight:400}}>{r.v}</span></div>)}</div>;}
function ISli({label,value,min,max,onChange,color,unit}){return<div style={{marginBottom:12}}><div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:C.textDim,marginBottom:5,fontWeight:400}}><span>{label}</span><span style={{color}}>{value}{unit}</span></div><input type="range" min={min} max={max} value={value} onChange={e=>onChange(+e.target.value)} style={{width:"100%",accentColor:color}}/></div>;}
function iBtn(color){return{width:"100%",background:`${color}14`,border:`1px solid ${color}44`,borderRadius:12,padding:"13px",color,fontSize:12,cursor:"pointer",fontFamily:"var(--font-ui)",letterSpacing:0.5,fontWeight:500};}

const iSty={width:"100%",background:C.surface,border:`1px solid ${C.border}`,borderRadius:11,color:C.text,fontSize:13,padding:"12px 14px",fontFamily:"var(--font-ui)",outline:"none",fontWeight:400};
const css={pinRow:{display:"flex",gap:14,justifyContent:"center",marginBottom:20},numKey:{background:"#1a1917",border:`1px solid ${C.border}`,borderRadius:12,padding:"13px",fontSize:18,color:C.textMid,fontFamily:"var(--font-ui)",fontWeight:500}};

function GS(){return<style>{`
  *{box-sizing:border-box;margin:0;padding:0;}
  input[type=range]{-webkit-appearance:none;outline:none;background:transparent;width:100%;}
  input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:0;height:0;}
  input.atea-range{-webkit-appearance:none;height:7px;border-radius:999px;background:linear-gradient(90deg,#8a6e50 0%,#c4a87a var(--range-progress),#292724 var(--range-progress),#292724 100%);box-shadow:inset 0 1px 3px rgba(0,0,0,.75);}
  input.atea-range::-webkit-slider-thumb{-webkit-appearance:none;width:24px;height:24px;border-radius:50%;background:#f4f0e8;border:3px solid #8a6e50;box-shadow:0 4px 14px rgba(0,0,0,.55);}
  .atea-app-shell [style*="font-size: 9px"],.atea-installer-shell [style*="font-size: 9px"]{font-size:10.5px!important;}
  .atea-app-shell [style*="font-size: 10px"],.atea-installer-shell [style*="font-size: 10px"]{font-size:11.5px!important;}
  .atea-app-shell [style*="font-size: 11px"],.atea-installer-shell [style*="font-size: 11px"]{font-size:12.5px!important;}
  .atea-app-shell [style*="font-size: 12px"],.atea-installer-shell [style*="font-size: 12px"]{font-size:13.5px!important;}
  .atea-app-shell [style*="font-size: 13px"],.atea-installer-shell [style*="font-size: 13px"]{font-size:15px!important;}
  .atea-app-shell [style*="font-size: 14px"],.atea-installer-shell [style*="font-size: 14px"]{font-size:16px!important;}
  ::-webkit-scrollbar{display:none;}
  @keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
  @keyframes blink{0%,100%{opacity:0.5}50%{opacity:1}}
  @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.3}}
  @keyframes ticker{0%{transform:translateX(0)}100%{transform:translateX(-50%)}}
  @keyframes slideUp{from{transform:translateY(100%)}to{transform:translateY(0)}}
  @keyframes ringPulse{0%,100%{opacity:0.3}50%{opacity:0.7}}
  @keyframes weatherSwap{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}
  @keyframes shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-8px)}75%{transform:translateX(8px)}}
  .target-center-hit{-webkit-tap-highlight-color:transparent;appearance:none;outline:none;transform:translate(-50%,-50%);transition:background .16s ease,box-shadow .16s ease,transform .16s ease;}
  .target-center-hit:focus{outline:none;}
  .target-center-hit:active{background:rgba(196,168,122,.12);box-shadow:inset 0 0 0 2px rgba(196,168,122,.72),0 0 18px rgba(196,168,122,.22);transform:translate(-50%,-50%) scale(.94);}
`}</style>;}

