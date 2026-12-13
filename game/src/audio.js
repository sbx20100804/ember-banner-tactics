// Ember Banner — all sound is synthesised with WebAudio: UI blips, steel,
// bowstrings, spell chimes, fanfares and a quiet lute-like battle loop.
// No audio files, no network. Starts on first user gesture.

let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;
let step = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startMusic();
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.5;
}
export function isMuted() { return muted; }

function tone(freq, dur, { type = 'sine', vol = 0.2, slide = 0, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, { vol = 0.2, freq = 1200, q = 0.8, delay = 0, type = 'bandpass' } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

// A slow D-dorian pluck pattern under the battle; two voices, very quiet.
const BASS = [146.83, 0, 174.61, 0, 196.0, 0, 174.61, 0, 130.81, 0, 146.83, 0, 220.0, 0, 196.0, 0];
const PLUCK = [587.33, 0, 698.46, 880.0, 0, 698.46, 587.33, 0, 523.25, 0, 587.33, 698.46, 0, 587.33, 440.0, 0];

function startMusic() {
  if (musicTimer) return;
  musicTimer = setInterval(() => {
    if (!ctx || muted) return;
    const i = step % 16;
    if (BASS[i]) tone(BASS[i], 0.9, { type: 'triangle', vol: 0.07 });
    if (PLUCK[i]) tone(PLUCK[i], 0.5, { type: 'triangle', vol: 0.035 });
    step++;
  }, 340);
}

export const sfx = {
  select() { tone(880, 0.07, { type: 'triangle', vol: 0.1 }); },
  cursor() { tone(660, 0.04, { type: 'triangle', vol: 0.05 }); },
  cancel() { tone(392, 0.09, { type: 'triangle', vol: 0.09, slide: -120 }); },
  confirm() { tone(784, 0.09, { type: 'triangle', vol: 0.12 }); tone(1175, 0.12, { type: 'triangle', vol: 0.1, delay: 0.06 }); },
  step() { noise(0.05, { vol: 0.05, freq: 500, type: 'lowpass' }); },
  slash() { noise(0.16, { vol: 0.22, freq: 2600, q: 1.4 }); tone(190, 0.12, { type: 'square', vol: 0.05, slide: -90 }); },
  pierce() { noise(0.12, { vol: 0.18, freq: 3400, q: 2 }); },
  bow() { tone(240, 0.14, { type: 'sawtooth', vol: 0.05, slide: 500 }); noise(0.1, { vol: 0.1, freq: 2000 }); },
  magic() { tone(1175, 0.3, { type: 'sine', vol: 0.12, slide: 700 }); tone(1568, 0.34, { type: 'sine', vol: 0.08, slide: 500, delay: 0.05 }); noise(0.3, { vol: 0.08, freq: 900 }); },
  heal() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { type: 'sine', vol: 0.1, delay: i * 0.09 })); },
  hurt() { tone(140, 0.16, { type: 'square', vol: 0.12, slide: -60 }); noise(0.12, { vol: 0.14, freq: 700, type: 'lowpass' }); },
  miss() { noise(0.14, { vol: 0.1, freq: 1800, q: 2.5 }); },
  crit() { noise(0.25, { vol: 0.3, freq: 3000, q: 1 }); tone(1568, 0.3, { type: 'square', vol: 0.08, slide: -900 }); },
  death() { tone(330, 0.5, { type: 'triangle', vol: 0.14, slide: -220 }); noise(0.4, { vol: 0.1, freq: 400, type: 'lowpass' }); },
  tonic() { tone(494, 0.15, { type: 'sine', vol: 0.1 }); tone(740, 0.2, { type: 'sine', vol: 0.1, delay: 0.1 }); },
  levelUp() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.4, { type: 'triangle', vol: 0.13, delay: i * 0.1 })); },
  phase() { tone(392, 0.25, { type: 'triangle', vol: 0.12 }); tone(587, 0.35, { type: 'triangle', vol: 0.12, delay: 0.14 }); },
  enemyPhase() { tone(311, 0.25, { type: 'triangle', vol: 0.12 }); tone(233, 0.4, { type: 'triangle', vol: 0.12, delay: 0.14 }); },
  victory() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.55, { type: 'triangle', vol: 0.14, delay: i * 0.16 })); },
  defeat() { [440, 415, 392, 330].forEach((f, i) => tone(f, 0.7, { type: 'triangle', vol: 0.13, delay: i * 0.28 })); },
  seize() { [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.5, { type: 'triangle', vol: 0.13, delay: i * 0.12 })); },
};
