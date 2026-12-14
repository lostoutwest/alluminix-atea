// Deliberately bounded grammar: never infer a command from arbitrary conversation.
export function parseVoiceCommand(text) {
  const s=text.toLowerCase().replace(/[.!?]/g,'').trim().replace(/\s+/g,' ');
  if (/^(stop|stop the roof|stop the louvers|stop the louvres)$/.test(s)) return {kind:'stop'};
  if (/^(open|close) (the )?(roof|louvers|louvres)$/.test(s)) return {kind:'roof',value:s.startsWith('open')?160:0};
  if (/^open (the )?(roof|louvers|louvres) halfway$/.test(s)) return {kind:'roof',value:80};
  let m=s.match(/^set (the )?(roof|louvers|louvres) to (\d+)\s*(percent|%)$/);
  if(m&&+m[3]<=100) return {kind:'roof',value:+m[3]*1.6};
  m=s.match(/^turn (the )?(roof lights|lights|heater) (on|off)$/);
  if(m) return {kind:m[2]==='heater'?'heater':'lights',value:m[3]==='on'};
  m=s.match(/^set (the )?(roof lights|lights) to (\d+)\s*(percent|%)$/);
  if(m&&+m[3]<=100) return {kind:'brightness',value:+m[3]};
  return null;
}
