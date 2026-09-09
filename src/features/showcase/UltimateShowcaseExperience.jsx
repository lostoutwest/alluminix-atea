import React, { useEffect, useMemo, useRef, useState } from "react";
import "./UltimateShowcaseExperience.css";

const MOMENTS = [
  { id: "morning", title: "Morning Garden", kicker: "OPEN THE DAY", desc: "Fresh air, open sky and soft warm light.", roof: 85, brightness: 24, ambience: "BIRDS + BREEZE" },
  { id: "sunset", title: "Sunset Drinks", kicker: "GOLDEN HOUR", desc: "Bring the roof down as the evening settles in.", roof: 45, brightness: 62, ambience: "EVENING AIR" },
  { id: "dinner", title: "Dinner Party", kicker: "SET THE MOOD", desc: "A sheltered room with a gentle breathing glow.", roof: 50, brightness: 38, ambience: "LOUNGE" },
  { id: "party", title: "Party Mode", kicker: "TURN IT UP", desc: "Lighting pulse, music and a roof built for the night.", roof: 65, brightness: 64, ambience: "DANCE BEAT" },
  { id: "rain", title: "Rain Safe", kicker: "PROTECTED", desc: "Close the roof and keep the gathering going.", roof: 0, brightness: 80, ambience: "RAINFALL" },
];

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export default function UltimateShowcaseExperience({
  connected = false,
  hardwareMode = "",
  onClose,
  onScene,
  onBrightness,
  onRoof,
  onStop,
}) {
  const [active, setActive] = useState(0);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [volume, setVolume] = useState(55);
  const timerRef = useRef(null);

  const moment = MOMENTS[active];
  const progress = clamp((elapsed / 80) * 100, 0, 100);
  const status = connected ? "LIVE CONTROL" : "VISUAL DEMO";

  const applyMoment = (index) => {
    const next = MOMENTS[index];
    setActive(index);
    onScene?.(next);
    onBrightness?.(next.brightness);
  };

  const start = () => {
    setRunning(true);
    setPaused(false);
    if (elapsed >= 80) setElapsed(0);
  };

  useEffect(() => {
    if (!running || paused) return undefined;
    timerRef.current = window.setInterval(() => {
      setElapsed((current) => {
        const next = current + 1;
        if (next >= 80) {
          setRunning(false);
          return 80;
        }
        const sceneIndex = Math.min(4, Math.floor(next / 16));
        if (sceneIndex !== active) applyMoment(sceneIndex);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timerRef.current);
  }, [running, paused, active]);

  useEffect(() => () => window.clearInterval(timerRef.current), []);

  const hardwareLabel = useMemo(() => {
    if (hardwareMode === "prototype-hbridge") return "PROTOTYPE · OPEN/CLOSE SAFETY";
    return connected ? "ESP32 CONTROL READY" : "NO HARDWARE REQUIRED";
  }, [connected, hardwareMode]);

  const holdRoof = (direction) => {
    onRoof?.(direction);
  };

  return (
    <div className="ultimate-showcase" role="dialog" aria-modal="true" aria-label="Atea cinematic showcase">
      <div className="ultimate-showcase__backdrop" />
      <div className="ultimate-showcase__grain" />

      <header className="ultimate-showcase__header">
        <div className="ultimate-showcase__brand">
          <span className="ultimate-showcase__brand-mark">A</span>
          <span>ATEA <small>AUTOMATION</small></span>
        </div>
        <div className="ultimate-showcase__status"><i /> {status}</div>
        <button className="ultimate-showcase__close" onClick={onClose} aria-label="Close showcase">×</button>
      </header>

      <main className="ultimate-showcase__content">
        <section className="ultimate-showcase__hero">
          <div className="ultimate-showcase__eyebrow">SMART OUTDOOR LIVING · {hardwareLabel}</div>
          <h1>SELL THE<br /><em>FEELING.</em></h1>
          <p className="ultimate-showcase__lead">Five moments. One outdoor room.</p>
          <p className="ultimate-showcase__desc">Show what the roof feels like in real life — then hand the controls to your customer.</p>

          <div className="ultimate-showcase__actions">
            {!running || paused ? (
              <button className="ultimate-showcase__primary" onClick={start}>{paused ? "RESUME EXPERIENCE" : "START EXPERIENCE"}<span>→</span></button>
            ) : (
              <button className="ultimate-showcase__primary" onClick={() => setPaused(true)}>PAUSE EXPERIENCE<span>Ⅱ</span></button>
            )}
            <button className="ultimate-showcase__secondary" onClick={() => { setElapsed(0); setRunning(false); setPaused(false); applyMoment(0); }}>RESET</button>
          </div>
        </section>

        <section className="ultimate-showcase__moment">
          <div className="ultimate-showcase__moment-meta"><span>{String(active + 1).padStart(2, "0")} / 05</span><span>{moment.kicker}</span></div>
          <div className="ultimate-showcase__moment-card">
            <div>
              <span className="ultimate-showcase__moment-label">{moment.ambience}</span>
              <h2>{moment.title}</h2>
              <p>{moment.desc}</p>
            </div>
            <div className="ultimate-showcase__moment-readout">
              <span>ROOF</span><strong>{moment.roof === 0 ? "CLOSED" : `${moment.roof}%`}</strong>
            </div>
          </div>
        </section>

        <nav className="ultimate-showcase__timeline" aria-label="Showcase moments">
          {MOMENTS.map((item, index) => (
            <button key={item.id} className={index === active ? "is-active" : ""} onClick={() => applyMoment(index)}>
              <span className="ultimate-showcase__timeline-line" />
              <small>0{index + 1}</small>
              <b>{item.title}</b>
            </button>
          ))}
        </nav>

        <section className="ultimate-showcase__transport">
          <button onPointerDown={() => holdRoof("close")} onPointerUp={onStop} onPointerCancel={onStop}>CLOSE ROOF</button>
          <button className="ultimate-showcase__stop" onClick={onStop}>STOP</button>
          <button onPointerDown={() => holdRoof("open")} onPointerUp={onStop} onPointerCancel={onStop}>OPEN ROOF</button>
        </section>

        <section className="ultimate-showcase__footer-control">
          <label>LIGHTING <strong>{moment.brightness}%</strong></label>
          <input type="range" min="0" max="100" value={moment.brightness} onChange={(event) => onBrightness?.(Number(event.target.value))} />
          <label>AMBIENCE <strong>{volume}%</strong></label>
          <input type="range" min="0" max="100" value={volume} onChange={(event) => setVolume(Number(event.target.value))} />
          <p>Long-press OPEN/CLOSE for live roof control. STOP always wins.</p>
        </section>
      </main>

      <footer className="ultimate-showcase__progress">
        <span>{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}</span>
        <div><i style={{ width: `${progress}%` }} /></div>
        <span>1:20</span>
      </footer>
    </div>
  );
}
