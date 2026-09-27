import test from 'node:test';
import assert from 'node:assert/strict';
import { createShowcaseAudio } from './showcaseAudio.js';

function setup(loadBuffer = async () => ({ duration: 24 })) {
  const sources = [];
  const gains = [];
  const context = {
    currentTime: 0, state: 'running', destination: {},
    resume: async () => {}, close: async () => {},
    createGain() {
      const gain = { value: 0, cancelScheduledValues() {}, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime(v) { this.value = v; }, setTargetAtTime(v) { this.value = v; } };
      const node = { gain, connect() {}, disconnect() {} }; gains.push(node); return node;
    },
    createBufferSource() {
      const node = { connect() {}, disconnect() {}, start() { this.started = true; }, stop() { this.stopped = true; } }; sources.push(node); return node;
    },
  };
  const states = [];
  const audio = createShowcaseAudio({ context, loadBuffer, onStatus: s => states.push(s) });
  return { audio, sources, gains, states };
}

test('stop cancels audio that is still loading', async () => {
  let resolve;
  const { audio, sources } = setup(() => new Promise(r => { resolve = r; }));
  const pending = audio.start('morning');
  await Promise.resolve();
  audio.stop();
  resolve({ duration: 24 });
  await pending;
  assert.equal(sources.length, 0);
});

test('a late previous scene cannot replace the selected scene', async () => {
  let resolve;
  const { audio, sources, states } = setup(url => url.includes('morning') ? new Promise(r => { resolve = r; }) : Promise.resolve({ duration: 24 }));
  const pending = audio.start('morning');
  await Promise.resolve();
  await audio.start('party');
  resolve({ duration: 24 });
  await pending;
  assert.equal(sources.length, 1);
  assert.equal(states.at(-1), 'playing');
  audio.close();
});

test('rain includes a separate thunder source and stop ends both', async () => {
  const { audio, sources } = setup();
  await audio.start('rain');
  assert.equal(sources.length, 2);
  assert.equal(sources[0].loop, true);
  assert.equal(sources[1].loop, false);
  audio.stop();
  assert.ok(sources.every(s => s.stopped));
});

test('mute applies to music and effects, and mix levels remain independent', () => {
  const { audio, gains } = setup();
  audio.setMix({ volume: 0, music: 30, effects: 85 });
  assert.equal(gains[0].gain.value, 0);
  assert.equal(gains[1].gain.value, .3);
  assert.equal(gains[2].gain.value, .85);
  audio.close();
});

test('failed assets report an error without an unhandled rejection', async () => {
  const { audio, states } = setup(async () => { throw new Error('missing asset'); });
  await audio.start('morning');
  assert.equal(states.at(-1), 'error');
  audio.close();
});

test('nature scenes use separate recordings in morning, hot-day, evening order', async () => {
  const files = [];
  const { audio } = setup(async url => { files.push(url); return { duration: 24 }; });
  for (const scene of ['morning', 'day', 'sunset']) { await audio.start(scene); audio.stop(); }
  assert.deepEqual(files, ['/audio/showcase/morning.mp3', '/audio/showcase/cicadas.mp3', '/audio/showcase/crickets.mp3']);
  audio.close();
});
