// audio.js — every sound in Starlane Survey is synthesised with
// WebAudio at runtime: thrust hum, scan ping, discovery chime,
// dock clunk and the hull alarm. No audio files, nothing to load.

export function createAudio() {
  let context = null;
  let thrustNodes = null;
  let muted = false;

  function ensureContext() {
    if (!context) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      context = new AudioCtor();
    }
    if (context.state === 'suspended') context.resume();
    return context;
  }

  function tone(freqStart, freqEnd, seconds, type, gainPeak, delay = 0) {
    if (muted) return;
    const ctx = ensureContext();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freqStart, start);
    oscillator.frequency.exponentialRampToValueAtTime(
      Math.max(20, freqEnd), start + seconds);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.05);
  }

  return {
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (muted) this.setThrust(false);
      return muted;
    },
    unlock() { ensureContext(); },
    setThrust(on) {
      if (muted) on = false;
      const ctx = on ? ensureContext() : context;
      if (!ctx) return;
      if (on && !thrustNodes) {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = 'sawtooth';
        oscillator.frequency.value = 58;
        gain.gain.value = 0.045;
        oscillator.connect(gain).connect(ctx.destination);
        oscillator.start();
        thrustNodes = { oscillator, gain };
      } else if (!on && thrustNodes) {
        thrustNodes.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
        const nodes = thrustNodes;
        setTimeout(() => { try { nodes.oscillator.stop(); } catch { /* already stopped */ } }, 220);
        thrustNodes = null;
      }
    },
    scanPing() {
      tone(620, 1240, 0.5, 'sine', 0.12);
      tone(1240, 1860, 0.35, 'sine', 0.06, 0.12);
    },
    discoveryChime() {
      tone(523, 523, 0.3, 'triangle', 0.14);
      tone(659, 659, 0.3, 'triangle', 0.14, 0.1);
      tone(784, 1046, 0.55, 'triangle', 0.16, 0.2);
    },
    artifactFanfare() {
      [392, 523, 659, 784, 1046].forEach((freq, i) =>
        tone(freq, freq, 0.4, 'triangle', 0.15, i * 0.11));
    },
    dockClunk() {
      tone(120, 55, 0.22, 'square', 0.16);
      tone(240, 120, 0.12, 'sine', 0.08, 0.05);
    },
    landThud() {
      tone(90, 40, 0.3, 'sine', 0.2);
      tone(300, 150, 0.14, 'triangle', 0.07, 0.04);
    },
    alarm() {
      tone(880, 660, 0.18, 'square', 0.08);
      tone(880, 660, 0.18, 'square', 0.08, 0.22);
    },
    jumpWhoosh() {
      tone(180, 1400, 0.7, 'sine', 0.12);
      tone(90, 700, 0.7, 'triangle', 0.08);
    },
    click() {
      tone(700, 700, 0.06, 'sine', 0.06);
    },
  };
}
