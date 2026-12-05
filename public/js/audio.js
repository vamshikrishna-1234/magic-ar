// Small Web Audio helpers: temple bell + "Om" drone (136.1 Hz), no audio files needed.
let ctx;

export function audioCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function bell(delay = 0, freq = 620, volume = 0.45) {
  const c = audioCtx();
  const t = c.currentTime + delay;
  const master = c.createGain();
  master.gain.setValueAtTime(0.0001, t);
  master.gain.exponentialRampToValueAtTime(volume, t + 0.008);
  master.gain.exponentialRampToValueAtTime(0.0001, t + 4);
  master.connect(c.destination);
  // inharmonic partials give a metallic bell timbre
  [[1, 0.6], [2.0, 0.28], [2.76, 0.2], [5.4, 0.08], [8.9, 0.04]].forEach(([m, g]) => {
    const o = c.createOscillator();
    const gain = c.createGain();
    o.frequency.value = freq * m;
    gain.gain.value = g;
    o.connect(gain).connect(master);
    o.start(t);
    o.stop(t + 4.1);
  });
}

export function omDrone(duration = 7, volume = 0.22) {
  const c = audioCtx();
  const t = c.currentTime;
  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(volume, t + 1.2);
  out.gain.setValueAtTime(volume, t + duration - 1.6);
  out.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 6;
  // "Aaa-uuu-mmm": open the filter, then close it
  filter.frequency.setValueAtTime(350, t);
  filter.frequency.linearRampToValueAtTime(1100, t + duration * 0.3);
  filter.frequency.linearRampToValueAtTime(500, t + duration * 0.6);
  filter.frequency.linearRampToValueAtTime(180, t + duration);
  filter.connect(out).connect(c.destination);
  const oscs = [[136.1, 'sawtooth', 0.3, 0], [272.2, 'sine', 0.2, 4], [204.15, 'sine', 0.12, -4]].map(([f, type, g, det]) => {
    const o = c.createOscillator();
    const gain = c.createGain();
    o.type = type; o.frequency.value = f; o.detune.value = det;
    gain.gain.value = g;
    o.connect(gain).connect(filter);
    o.start(t);
    o.stop(t + duration + 0.1);
    return o;
  });
  return {
    stop() {
      const now = c.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.setValueAtTime(out.gain.value, now);
      out.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
      oscs.forEach((o) => { try { o.stop(now + 0.45); } catch { /* already stopped */ } });
    },
  };
}

/** Conch (shankha) blow. */
export function conch(delay = 0, dur = 2.8, volume = 0.22) {
  const c = audioCtx();
  const t = c.currentTime + delay;
  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(volume, t + 0.45);
  out.gain.setValueAtTime(volume, t + dur - 0.6);
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 1.5;
  lp.connect(out).connect(c.destination);
  const lfo = c.createOscillator(), lfoGain = c.createGain();
  lfo.frequency.value = 5.2; lfoGain.gain.value = 2.5;
  lfo.connect(lfoGain);
  [[233, 'sawtooth', 0.5], [466, 'triangle', 0.25], [699, 'sine', 0.1]].forEach(([f, type, g]) => {
    const o = c.createOscillator(), gain = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f * 0.96, t);
    o.frequency.linearRampToValueAtTime(f, t + 0.35);
    lfoGain.connect(o.frequency);
    gain.gain.value = g;
    o.connect(gain).connect(lp);
    o.start(t); o.stop(t + dur + 0.05);
  });
  lfo.start(t); lfo.stop(t + dur + 0.05);
}

/** Continuous pouring-liquid sound. Returns {level(0..1), stop()}. */
export function pourSound() {
  const c = audioCtx();
  const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf; src.loop = true;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
  const lfo = c.createOscillator(), lfoGain = c.createGain();
  lfo.frequency.value = 6.5; lfoGain.gain.value = 350;
  lfo.connect(lfoGain).connect(bp.frequency);
  const out = c.createGain();
  out.gain.value = 0;
  src.connect(bp).connect(out).connect(c.destination);
  src.start(); lfo.start();
  return {
    level(v) { out.gain.setTargetAtTime(v * 0.12, c.currentTime, 0.15); },
    stop() { out.gain.setTargetAtTime(0, c.currentTime, 0.1); setTimeout(() => { try { src.stop(); lfo.stop(); } catch { /* done */ } }, 400); },
  };
}
