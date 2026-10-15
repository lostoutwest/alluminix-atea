import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { bleProvisioningService } from '../features/device/bleProvisioningService';

export default function FirmwareUpdatePanel({ connected }) {
  const [pin, setPin] = useState('');
  const [session, setSession] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function start() {
    setBusy(true); setError('');
    try {
      const result = await bleProvisioningService.startFirmwareUpdate(pin);
      if (!result.ssid || !result.password || !/^[a-f0-9]{32}$/.test(result.token || '')) {
        throw new Error('Controller returned incomplete update details. Reconnect to Bluetooth and cancel update mode.');
      }
      setSession(result);
    } catch (e) { setError(e.message || 'Unable to start update mode.'); }
    finally { setBusy(false); }
  }
  async function open() {
    const token = session.token;
    try {
      if (Capacitor.isNativePlatform()) await Browser.open({ url: 'http://192.168.4.1/#' + token });
      else window.open('http://192.168.4.1/#' + token, '_blank', 'noopener,noreferrer');
    } catch (e) { setError(e.message || 'Open http://192.168.4.1/ in your browser and enter the session code below.'); }
  }
  async function cancel() {
    setBusy(true);
    try { await bleProvisioningService.cancelFirmwareUpdate(pin); setSession(null); setPin(''); }
    catch (e) { setError(e.message || 'Reconnect Bluetooth to close update mode, or wait ten minutes.'); }
    finally { setBusy(false); }
  }
  const button = { padding: '12px 14px', marginTop: 12, borderRadius: 10, border: '1px solid #c4a87a66', background: '#c4a87a18', color: 'inherit', font: 'inherit', cursor: 'pointer' };
  return <section aria-label="Controller firmware update" style={{ marginTop: 18, padding: 16, border: '1px solid #36322d', borderRadius: 14 }}>
    <h3 style={{ marginTop: 0, fontWeight: 400 }}>Controller firmware</h3>
    {!session ? <>
      <p style={{ fontSize: 13, lineHeight: 1.5 }}>Update over the controller’s own Wi-Fi. The roof stops and controls pause until you finish or cancel.</p>
      <label style={{ display: 'block', fontSize: 13 }}>Installer PIN
        <input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} style={{ display: 'block', width: '100%', boxSizing: 'border-box', padding: 12, marginTop: 7 }} />
      </label>
      <button type="button" disabled={!connected || busy || pin.length !== 6} onClick={start} style={button}>{busy ? 'Preparing…' : 'Update controller'}</button>
      <button type="button" disabled={!connected || busy || pin.length !== 6} onClick={cancel} style={button}>Close an existing update session</button>
      {!connected && <p style={{ fontSize: 12 }}>Connect to the control box over Bluetooth first.</p>}
    </> : <>
      <ol style={{ paddingLeft: 20, lineHeight: 1.7, fontSize: 13 }}>
        <li>Open phone Wi-Fi settings and connect to <strong>{session.ssid}</strong>.</li>
        <li>Password: <strong style={{ overflowWrap: 'anywhere' }}>{session.password}</strong>. Stay connected when the phone says there is no internet.</li>
        <li>Open the updater and choose the supplied <strong>.atea</strong> firmware package.</li>
      </ol>
      <button type="button" onClick={open} style={button}>Open firmware updater</button>
      <p style={{ fontSize: 12, overflowWrap: 'anywhere' }}>If needed: http://192.168.4.1/ · Session code: {session.token}</p>
      <p style={{ fontSize: 12 }}>Keep power on. After restarting, reconnect to Bluetooth and confirm the new firmware version.</p>
      {!session.rollbackEnabled && <p style={{ fontSize: 12 }}>Automatic rollback is not enabled in this controller build. A faulty firmware build may need USB recovery.</p>}
      <button type="button" disabled={busy} onClick={cancel} style={button}>Finish / cancel update mode</button>
      <button type="button" onClick={() => { setSession(null); setPin(''); setError(''); }} style={{ ...button, marginLeft: 8 }}>Clear details after restart</button>
    </>}
    {error && <p role="alert" style={{ color: '#fca5a5', fontSize: 13 }}>{error}</p>}
  </section>;
}
