export const PARTY_BPM = 123;
const ASSETS = {
  morning: [{ file: 'morning', bus: 'effects', level: .8 }],
  day: [{ file: 'cicadas', bus: 'effects', level: .55 }],
  sunset: [{ file: 'crickets', bus: 'effects', level: .65 }],
  dinner: [{ file: 'lounge', bus: 'music', level: .72, offset: 8 }],
  party: [{ file: 'funky-house', bus: 'music', level: .75 }],
  rain: [{ file: 'rain', bus: 'effects', level: .68 }, { file: 'thunder', bus: 'effects', level: .55, delay: 1.5, once: true }],
};

// One context, two independently adjustable buses, and cancellable scene loads.
export function createShowcaseAudio({ context, loadBuffer, onStatus = () => {} } = {}) {
  const AudioCtor = globalThis.AudioContext || globalThis.webkitAudioContext;
  const ctx = context || (AudioCtor ? new AudioCtor() : null);
  if (!ctx) return null;
  const master = ctx.createGain();
  const music = ctx.createGain();
  const effects = ctx.createGain();
  master.gain.value = .7; music.gain.value = .65; effects.gain.value = .8;
  music.connect(master); effects.connect(master); master.connect(ctx.destination);
  const buses = { music, effects };
  const buffers = new Map();
  const groups = new Set();
  let generation = 0, closed = false;
  const loader = loadBuffer || (async url => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Audio unavailable: ${response.status}`);
    return ctx.decodeAudioData(await response.arrayBuffer());
  });
  const load = file => {
    if (!buffers.has(file)) {
      const pending = loader(`/audio/showcase/${file}.mp3`).catch(error => { buffers.delete(file); throw error; });
      buffers.set(file, pending);
    }
    return buffers.get(file);
  };
  const dispose = group => {
    if (!groups.delete(group)) return;
    clearTimeout(group.timer);
    for (const { source, gain } of group.nodes) {
      try { source.stop(); } catch { /* Already ended. */ }
      source.disconnect(); gain.disconnect();
    }
  };
  const stop = () => {
    generation++;
    for (const group of [...groups]) dispose(group);
    if (!closed) onStatus('idle');
  };
  const unlock = () => {
    if (closed) return Promise.resolve();
    // Called directly by touch/click handlers, before any fetch or React effect.
    return ctx.resume().catch(() => { if (!closed) onStatus('error'); });
  };
  const start = async kind => {
    const ticket = ++generation;
    if (closed || !ASSETS[kind]) return;
    onStatus('loading');
    try {
      const tracks = ASSETS[kind];
      const loaded = await Promise.all(tracks.map(track => load(track.file)));
      if (ticket !== generation || closed) return;
      await ctx.resume();
      if (ticket !== generation || closed) return;
      const now = ctx.currentTime;
      // Only retain the immediately outgoing group, even during rapid tapping.
      for (const outgoing of [...groups]) {
        if (outgoing.timer) { dispose(outgoing); continue; }
        for (const { gain } of outgoing.nodes) {
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(gain.gain.value, now);
          gain.gain.linearRampToValueAtTime(0, now + .65);
        }
        outgoing.timer = setTimeout(() => dispose(outgoing), 700);
      }
      const group = { nodes: [], timer: null };
      groups.add(group);
      tracks.forEach((track, index) => {
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = loaded[index]; source.loop = !track.once;
        const at = now + (track.delay || 0);
        gain.gain.setValueAtTime(0, now);
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(track.level, at + .65);
        source.connect(gain); gain.connect(buses[track.bus]);
        group.nodes.push({ source, gain });
        source.start(at, (track.offset || 0) % loaded[index].duration);
      });
      onStatus('playing');
      // Warm the next scenes without blocking the first user gesture.
      if (!loadBuffer) for (const file of ['morning', 'cicadas', 'crickets', 'lounge', 'funky-house', 'rain', 'thunder']) void load(file).catch(() => {});
    } catch {
      if (ticket === generation && !closed) { stop(); onStatus('error'); }
    }
  };
  const setMix = ({ volume, music: musicLevel, effects: effectsLevel }) => {
    if (closed) return;
    const level = value => Math.min(100, Math.max(0, Number(value) || 0)) / 100;
    for (const [node, value] of [[master, volume], [music, musicLevel], [effects, effectsLevel]]) {
      if (value !== undefined) node.gain.setTargetAtTime(level(value), ctx.currentTime, .04);
    }
  };
  return { start, stop, unlock, setMix, close() { closed = true; stop(); buffers.clear(); master.disconnect(); music.disconnect(); effects.disconnect(); void ctx.close().catch(() => {}); } };
}
