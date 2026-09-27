import React, { useRef } from 'react';
import './BladeDial.css';
import { controlTick } from './controlHaptics.js';

// Existing controller travel coordinates remain 0–160; the drawing is 0–145°.
const TRAVEL_MAX = 160;
const SWEEP = 145;
const clamp = value => Math.max(0, Math.min(100, value));
const point = (percent, radius) => {
  const radians = (180 - percent * SWEEP / 100) * Math.PI / 180;
  return [150 + radius * Math.cos(radians), 174 - radius * Math.sin(radians)];
};
const arc = percent => `M ${point(0, 108)} A 108 108 0 0 1 ${point(percent, 108)}`;
const section = 'M -85 -3 L -80 -3 L -77 -9 Q 0 -14 76 -9 L 80 -4 L 85 -4 L 85 3 L 81 3 L 81 0 L 78 0 L 75 9 Q 0 12 -76 9 L -80 3 L -85 3 Z';

export default function BladeDial({ angle, setAngle, lastARef, onCommit, onCancel, moving = false, targetAngle, theme, size = 300 }) {
  const gesture = useRef(null);
  const percent = clamp(angle / TRAVEL_MAX * 100);
  const rotation = percent * SWEEP / 100;
  const marker = point(percent, 108);
  const select = value => {
    const next = Math.round(clamp(value) * TRAVEL_MAX / 100);
    if (Math.round(next / TRAVEL_MAX * 100) !== Math.round(lastARef.current / TRAVEL_MAX * 100)) controlTick();
    lastARef.current = next;
    setAngle(next);
  };
  const update = event => {
    if (!gesture.current || event.pointerId !== gesture.current.id) return;
    if (Math.hypot(event.clientX-gesture.current.x,event.clientY-gesture.current.y)<5 && !gesture.current.dragged) return;
    gesture.current.dragged = true;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * 300 - 150;
    const y = (event.clientY - rect.top) / rect.height * 300 - 174;
    // The pivot itself has no unambiguous angle; retain the current selection.
    if (Math.hypot(x, y) < 24) return;
    let degrees = Math.atan2(y, x) * 180 / Math.PI + 180;
    if (degrees > 270) degrees = 0;
    select(degrees / SWEEP * 100);
  };
  const start = event => {
    if (moving || !event.isPrimary || event.button !== 0) return;
    gesture.current = { id: event.pointerId, initial: lastARef.current, x:event.clientX, y:event.clientY, dragged:false };
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const finish = (event, cancelled = false) => {
    if (!gesture.current || event.pointerId !== gesture.current.id) return;
    const { initial, dragged } = gesture.current;
    gesture.current = null;
    if (cancelled) { lastARef.current = initial; setAngle(initial); onCancel?.(); }
    else if (!dragged) onCommit();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const keyboard = event => {
    if (moving) return;
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onCommit(); return; }
    const changes = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 };
    if (!(event.key in changes) && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    select(event.key === 'Home' ? 0 : event.key === 'End' ? 100 : Math.round(percent) + changes[event.key]);
  };
  return <div className="atea-blade-dial" role="slider" tabIndex={0} aria-label="Roof opening target"
    aria-disabled={moving} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} aria-valuetext={`${Math.round(percent)} percent open${moving ? ', moving' : ', tap to set target'}`}
    onPointerDown={start} onPointerMove={update} onPointerUp={event => finish(event)}
    onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)} onKeyDown={keyboard}
    style={{ width: size, '--dial-bg': theme.bg, '--dial-surface': theme.surface, '--dial-line': theme.border2, '--dial-accent': theme.bronze, '--dial-dim': theme.bronzeDim, '--dial-text': theme.text, '--dial-muted': theme.textMid }}>
    <svg viewBox="0 0 300 300" aria-hidden="true">
      <g className="atea-blade-dial__grid">
        {Array.from({ length: 13 }, (_, i) => <React.Fragment key={i}><path d={`M ${18 + i * 22} 44 V 269`}/><path d={`M 12 ${44 + i * 18} H 288`}/></React.Fragment>)}
      </g>
      <path d={arc(100)} className="atea-blade-dial__guide"/>
      {Array.from({ length: 21 }, (_, i) => {
        const p = point(i * 5, 104), q = point(i * 5, i % 5 === 0 ? 115 : 111);
        return <path key={i} d={`M ${p} L ${q}`} className="atea-blade-dial__tick"/>;
      })}
      {[0, 25, 50, 75, 100].map(value => {
        const p = point(value, 128);
        return <text key={value} x={p[0]} y={p[1] + 4} textAnchor="middle" className="atea-blade-dial__label">{value}%</text>;
      })}
      {percent > 0 && <path d={arc(percent)} className="atea-blade-dial__progress"/>}
      {moving && Number.isFinite(targetAngle) && <circle cx={point(clamp(targetAngle / TRAVEL_MAX * 100),108)[0]} cy={point(clamp(targetAngle / TRAVEL_MAX * 100),108)[1]} r="7" className="atea-blade-dial__target"/>}
      <path d="M 26 174 H 274 M 150 55 V 269" className="atea-blade-dial__axis"/>
      <path d={section} transform="translate(150 174)" className="atea-blade-dial__ghost"/>
      <g className={moving ? 'atea-blade-dial__moving' : undefined} style={{transform:`translate(150px, 174px) rotate(${rotation}deg)`}}>
        <path d={section} className="atea-blade-dial__section"/>
        <path d="M -72 -6 Q 0 -10 72 -6 L 70 6 Q 0 9 -71 6 Z" className="atea-blade-dial__cavity"/>
        <path d="M -37 -7 V 7 M -34 -7 V 7 M 34 -7 V 7 M 37 -7 V 7" className="atea-blade-dial__rib"/>
        <circle r="6" className="atea-blade-dial__section"/>
      </g>
      <path d="M 139 174 H 161 M 150 163 V 185" className="atea-blade-dial__tick"/>
      <circle cx="150" cy="174" r="2" className="atea-blade-dial__dot"/>
      <circle cx={marker[0]} cy={marker[1]} r="5" className="atea-blade-dial__dot"/>
      <text x="150" y="284" textAnchor="middle" className="atea-blade-dial__value">{Math.round(percent)}% <tspan className="atea-blade-dial__caption">OPEN</tspan></text>
    </svg>
  </div>;
}
