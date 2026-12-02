// audio.js — small synthesized sounds, all generated with WebAudio: an
// engine hum that follows speed, a skid hiss while drifting, countdown
// beeps and a finish jingle. No audio files, nothing borrowed.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let skidGain = null;
let muted = false;

export function initAudio() {
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    ctx = null;
    return;
  }
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 700;
  engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();

  const skidBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const data = skidBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const skid = ctx.createBufferSource();
  skid.buffer = skidBuffer;
  skid.loop = true;
  const skidFilter = ctx.createBiquadFilter();
  skidFilter.type = 'bandpass';
  skidFilter.frequency.value = 1800;
  skidGain = ctx.createGain();
  skidGain.gain.value = 0;
  skid.connect(skidFilter).connect(skidGain).connect(ctx.destination);
  skid.start();
}

export function setMuted(m) {
  muted = m;
  if (engineGain) engineGain.gain.value = 0;
  if (skidGain) skidGain.gain.value = 0;
}

export function isMuted() {
  return muted;
}

// Called every frame with the player's speed and slide state.
export function updateEngine(speed, sliding, racing) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const f = 55 + Math.abs(speed) * 0.55;
  engineOsc.frequency.setTargetAtTime(f, t, 0.05);
  engineGain.gain.setTargetAtTime(racing ? 0.035 + Math.abs(speed) / 9000 : 0, t, 0.08);
  skidGain.gain.setTargetAtTime(sliding ? 0.05 : 0, t, 0.05);
}

export function beep(freq, dur = 0.14, when = 0, gain = 0.08) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur);
}

export function countdownBeep(final) {
  beep(final ? 880 : 440, final ? 0.34 : 0.14);
}

export function finishJingle() {
  beep(523, 0.14, 0);
  beep(659, 0.14, 0.13);
  beep(784, 0.14, 0.26);
  beep(1047, 0.3, 0.39);
}
