// Tiny synthesized sound effects via WebAudio. No audio files needed.
let ac = null, master = null, noiseBuf = null;
const lastPlayed = {};

export const audio = { on: true };
try { audio.on = localStorage.getItem('twinfire.sound') !== '0'; } catch { /* private mode */ }

export function unlockAudio() {
  if (!ac) {
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.gain.value = 0.3;
      master.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch {
      ac = null;
      return;
    }
  }
  if (ac.state === 'suspended') ac.resume();
}

export function setSound(on) {
  audio.on = on;
  try { localStorage.setItem('twinfire.sound', on ? '1' : '0'); } catch { /* ignore */ }
}

function tone(f, dur, type, vol, f2) {
  const t = ac.currentTime;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, vol, cutoff) {
  const t = ac.currentTime;
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noiseBuf;
  f.type = 'lowpass';
  f.frequency.setValueAtTime(cutoff, t);
  f.frequency.exponentialRampToValueAtTime(60, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

const SFX = {
  boom: () => { noise(0.25, 0.35, 1200); tone(170, 0.18, 'triangle', 0.12, 60); },
  bigboom: () => { noise(1.0, 0.7, 700); tone(110, 0.9, 'sawtooth', 0.18, 30); },
  hurt: () => { tone(320, 0.32, 'sawtooth', 0.22, 70); noise(0.3, 0.3, 1800); },
  shield: () => tone(520, 0.3, 'sine', 0.25, 1300),
  pickup: () => { tone(660, 0.08, 'square', 0.1); setTimeout(() => ac && tone(990, 0.12, 'square', 0.1), 70); },
  dash: () => tone(200, 0.18, 'triangle', 0.2, 700),
  nova: () => { tone(90, 0.6, 'sine', 0.4, 40); noise(0.5, 0.3, 500); },
  wave: () => [440, 554, 660].forEach((f, i) => setTimeout(() => ac && tone(f, 0.2, 'triangle', 0.14), i * 110)),
  laser: () => tone(1500, 0.35, 'sawtooth', 0.06, 220),
  pop: () => tone(900, 0.08, 'square', 0.07, 300),
};

export function sfx(name) {
  if (!audio.on || !ac || ac.state !== 'running') return;
  const now = performance.now();
  if (now - (lastPlayed[name] || 0) < 45) return;
  lastPlayed[name] = now;
  try { SFX[name]?.(); } catch { /* ignore audio glitches */ }
}

export function buzz(pattern) {
  try { navigator.vibrate?.(pattern); } catch { /* unsupported */ }
}
