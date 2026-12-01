// A tiny WebAudio synth. Every sound is generated here from oscillators and a noise buffer; the
// game loads no audio file. The context is created on the first user gesture (browsers require one)
// and every call is guarded, so a silent or blocked context never breaks play.

let ctx = null;
let master = null;
let noiseBuffer = null;

function ensure() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
    const len = Math.floor(ctx.sampleRate * 0.5);
    noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  } catch {
    ctx = null;
  }
  return ctx;
}

function tone(freq, endFreq, dur, type, gain) {
  const ac = ensure();
  if (!ac || !master) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), now + dur);
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.exponentialRampToValueAtTime(gain, now + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(amp).connect(master);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function noise(dur, gain, freq) {
  const ac = ensure();
  if (!ac || !master || !noiseBuffer) return;
  const now = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 0.8;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  src.connect(filter).connect(amp).connect(master);
  src.start(now);
  src.stop(now + dur);
}

export function createAudio() {
  return {
    unlock: ensure,
    pickup() { tone(520, 880, 0.09, 'triangle', 0.18); tone(1040, 1320, 0.06, 'sine', 0.1); },
    pulse() { noise(0.12, 0.22, 1400); tone(300, 130, 0.12, 'sawtooth', 0.1); },
    mine() { noise(0.32, 0.34, 320); tone(150, 40, 0.32, 'square', 0.16); },
    hit() { tone(240, 60, 0.42, 'sawtooth', 0.28); noise(0.3, 0.2, 600); },
    wave() { tone(392, 523, 0.12, 'sine', 0.16); setTimeout(() => tone(523, 784, 0.16, 'sine', 0.16), 110); },
    over() { tone(300, 70, 0.7, 'triangle', 0.24); setTimeout(() => tone(160, 40, 0.9, 'sawtooth', 0.18), 180); },
    start() { tone(440, 660, 0.14, 'square', 0.14); },
    droneDeath() { noise(0.2, 0.26, 900); tone(220, 110, 0.18, 'sawtooth', 0.12); },
  };
}
