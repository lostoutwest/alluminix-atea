import { useEffect, useState } from 'react';
export const ZONE_CONFIG_KEY = 'atea.zoneConfiguration';
const EVENT = 'atea-zone-configuration-changed';
export const zoneLabel = (zone, index) => zone?.name?.trim() || `Zone ${index + 1}`;
export function normalizeZones(value, legacyNames = []) {
  return Array.from({length:4},(_,index)=>({
    name: typeof value?.[index]?.name === 'string' ? value[index].name : typeof legacyNames?.[index] === 'string' ? legacyNames[index] : `Zone ${index+1}`,
    on: typeof value?.[index]?.on === 'boolean' ? value[index].on : index===0,
  }));
}
export function enabledZoneOptions(zones) {
  return zones.flatMap((zone,index)=>zone.on?[{index,name:zoneLabel(zone,index)}]:[]);
}
export function loadZoneConfiguration() {
  try { return normalizeZones(JSON.parse(localStorage.getItem(ZONE_CONFIG_KEY)||'null'),JSON.parse(localStorage.getItem('atea.zoneNames')||'[]')); }
  catch { return normalizeZones(); }
}
export function saveZoneConfiguration(zones) {
  localStorage.setItem(ZONE_CONFIG_KEY,JSON.stringify(normalizeZones(zones)));
  window.dispatchEvent(new Event(EVENT));
}
export function useZoneConfiguration() {
  const [zones,setZones]=useState(loadZoneConfiguration);
  useEffect(()=>{
    const refresh=()=>setZones(loadZoneConfiguration());
    window.addEventListener(EVENT,refresh);window.addEventListener('storage',refresh);
    return()=>{window.removeEventListener(EVENT,refresh);window.removeEventListener('storage',refresh);};
  },[]);
  return zones;
}
