/** Classroom wheel sounds — original spin SFX + soft melodic bed while spinning. */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

type SpinMelodyHandle = {
  gain: GainNode;
  timer: ReturnType<typeof setTimeout> | null;
  step: number;
  active: boolean;
};

let spinMelody: SpinMelodyHandle | null = null;

async function audio(): Promise<AudioContext | null> {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.52;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") await ctx.resume();
  return ctx;
}

function out(ac: AudioContext): AudioNode {
  return master ?? ac.destination;
}

function tone(
  ac: AudioContext,
  freq: number,
  start: number,
  dur: number,
  type: OscillatorType,
  gain: number,
) {
  melodicNote(ac, freq, start, dur, type, gain);
}

/** Phrase note — soft attack, optional lowpass for warm classroom tone. */
function melodicNote(
  ac: AudioContext,
  freq: number,
  start: number,
  dur: number,
  type: OscillatorType,
  gain: number,
  warm = false,
) {
  const peak = Math.min(gain, 0.12);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(peak, start + 0.028);
  g.gain.setValueAtTime(peak * 0.88, start + dur * 0.45);
  g.gain.linearRampToValueAtTime(0, start + dur);
  osc.connect(g);
  if (warm) {
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2400;
    lp.Q.value = 0.4;
    g.connect(lp);
    lp.connect(out(ac));
  } else {
    g.connect(out(ac));
  }
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

/** Happy pentatonic bed — quiet arpeggio under the original wheel SFX. */
function startSpinMelodyAt(ac: AudioContext) {
  stopSpinMelodyAt(ac, 0);
  const t = ac.currentTime;
  const notes = [392, 493.88, 587.33, 659.25, 783.99, 987.77];
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.032, t + 0.45);
  g.connect(out(ac));

  const handle: SpinMelodyHandle = { gain: g, timer: null, step: 0, active: true };
  spinMelody = handle;

  const tick = () => {
    if (!handle.active || spinMelody !== handle) return;
    const freq = notes[handle.step % notes.length]!;
    handle.step += 1;
    const nt = ac.currentTime;
    const osc = ac.createOscillator();
    const ng = ac.createGain();
    const lp = ac.createBiquadFilter();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, nt);
    lp.type = "lowpass";
    lp.frequency.value = 2200;
    lp.Q.value = 0.4;
    ng.gain.setValueAtTime(0, nt);
    ng.gain.linearRampToValueAtTime(0.2, nt + 0.025);
    ng.gain.linearRampToValueAtTime(0, nt + 0.22);
    osc.connect(ng);
    ng.connect(lp);
    lp.connect(g);
    osc.start(nt);
    osc.stop(nt + 0.24);
    handle.timer = setTimeout(tick, 240);
  };

  tick();
}

function stopSpinMelodyAt(ac: AudioContext, fadeSec = 0.3) {
  if (!spinMelody) return;
  const handle = spinMelody;
  spinMelody = null;
  handle.active = false;
  if (handle.timer != null) clearTimeout(handle.timer);
  const t = ac.currentTime;
  handle.gain.gain.cancelScheduledValues(t);
  handle.gain.gain.setValueAtTime(handle.gain.gain.value, t);
  handle.gain.gain.linearRampToValueAtTime(0, t + fadeSec);
}

/** Original spin whoosh + start the melodic bed. */
export async function playWhoosh() {
  const ac = await audio();
  if (!ac) return;
  const t = ac.currentTime;
  const dest = out(ac);
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(400, t);
  filter.frequency.exponentialRampToValueAtTime(2400, t + 0.35);
  const noise = ac.createBufferSource();
  const buffer = ac.createBuffer(1, ac.sampleRate * 0.45, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.35;
  noise.buffer = buffer;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.18, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
  noise.connect(filter);
  filter.connect(g);
  g.connect(dest);
  noise.start(t);
  noise.stop(t + 0.45);
  startSpinMelodyAt(ac);
}

/** Fade the melodic bed when the wheel stops. */
export function stopSpinBed() {
  if (!ctx) return;
  stopSpinMelodyAt(ctx);
}

export async function playTick(speed = 1) {
  const ac = await audio();
  if (!ac) return;
  const t = ac.currentTime;
  const freq = 1400 + Math.random() * 280;
  tone(ac, freq, t, 0.045 * Math.min(1.4, 0.5 + speed), "square", 0.07);
}

/** Original peg “tok” — bandpassed noise, louder/shorter when the rim is faster. */
export async function playPegTick(speedRad = 1, whenOffset = 0) {
  const ac = await audio();
  if (!ac) return;
  const I = Math.min(1, Math.max(0, speedRad) / 18);
  const intensity = 0.4 + 0.6 * I ** 0.6;
  const t0 = ac.currentTime + Math.max(0, whenOffset);
  const dur = 0.061 - 0.048 * intensity;
  const samples = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, samples, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < samples; i++) {
    const x = i / samples;
    data[i] = (Math.random() * 2 - 1) * (1 - x) * (1 - x);
  }
  const src = ac.createBufferSource();
  src.buffer = buf;
  const bp = ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = (1500 + 550 * intensity) * (1 + (Math.random() - 0.5) * 0.16);
  bp.Q.value = 3;
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 3300 + 2200 * intensity;
  lp.Q.value = 0.7;
  const g = ac.createGain();
  const peak = 0.07 + 0.06 * intensity;
  const attack = 0.0024 - 0.0013 * intensity;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  const dest = out(ac);
  src.connect(bp).connect(lp).connect(g).connect(dest);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
  src.onended = () => {
    src.disconnect();
    bp.disconnect();
    lp.disconnect();
    g.disconnect();
  };
}

export async function playWin() {
  const ac = await audio();
  if (!ac) return;
  const t = ac.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    tone(ac, freq, t + i * 0.09, 0.28, "triangle", 0.12);
  });
}

/** Got it — rising bravo fanfare with a crescendo into a bright finish. */
export async function playCorrect() {
  const ac = await audio();
  if (!ac) return;
  const t = ac.currentTime;
  const rise = [
    { f: 392, at: 0, dur: 0.32, gain: 0.055 },
    { f: 523.25, at: 0.12, dur: 0.36, gain: 0.07 },
    { f: 659.25, at: 0.24, dur: 0.4, gain: 0.085 },
    { f: 783.99, at: 0.36, dur: 0.48, gain: 0.098 },
    { f: 1046.5, at: 0.5, dur: 0.62, gain: 0.11 },
  ];
  rise.forEach(({ f, at, dur, gain }) => {
    melodicNote(ac, f, t + at, dur, "triangle", gain, true);
  });
  melodicNote(ac, 523.25, t + 0.58, 0.55, "sine", 0.045, true);
  melodicNote(ac, 659.25, t + 0.62, 0.52, "sine", 0.042, true);
  melodicNote(ac, 783.99, t + 0.66, 0.48, "sine", 0.04, true);
  [1318.5, 1568, 2093].forEach((freq, i) => {
    melodicNote(ac, freq, t + 0.78 + i * 0.07, 0.28, "sine", 0.038 - i * 0.004, true);
  });
}

export async function playHint() {
  const ac = await audio();
  if (!ac) return;
  const t = ac.currentTime;
  tone(ac, 659.25, t, 0.11, "triangle", 0.065);
  tone(ac, 783.99, t + 0.07, 0.15, "sine", 0.07);
}

export async function playAnswerReveal() {
  const ac = await audio();
  if (!ac) return;
  const t = ac.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    tone(ac, freq, t + i * 0.08, i === 3 ? 0.38 : 0.2, "sine", 0.075);
  });
}

/** Miss it — gentle “nice try” descent, warm and encouraging, not harsh. */
export async function playMiss() {
  const ac = await audio();
  if (!ac) return;
  const t = ac.currentTime;
  const phrase = [
    { f: 587.33, at: 0, dur: 0.34, gain: 0.065 },
    { f: 523.25, at: 0.16, dur: 0.38, gain: 0.06 },
    { f: 466.16, at: 0.32, dur: 0.42, gain: 0.055 },
    { f: 392, at: 0.48, dur: 0.55, gain: 0.05 },
  ];
  phrase.forEach(({ f, at, dur, gain }) => {
    melodicNote(ac, f, t + at, dur, "triangle", gain, true);
  });
  melodicNote(ac, 493.88, t + 0.56, 0.45, "sine", 0.038, true);
  melodicNote(ac, 329.63, t + 0.6, 0.5, "sine", 0.035, true);
}

export async function playTimeout() {
  const ac = await audio();
  if (!ac) return;
  const t = ac.currentTime;
  tone(ac, 392, t, 0.12, "square", 0.06);
  tone(ac, 311, t + 0.14, 0.22, "square", 0.07);
}

function fanfareMelody(ac: AudioContext, t: number, short: boolean) {
  const notes = short
    ? [392, 523.25, 659.25, 783.99, 1046.5]
    : [392, 523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
  const step = short ? 0.09 : 0.11;
  const peak = short ? 0.075 : 0.085;
  notes.forEach((freq, i) => {
    const last = i === notes.length - 1;
    tone(ac, freq, t + i * step, last ? (short ? 0.38 : 0.55) : short ? 0.2 : 0.22, "triangle", peak);
  });
  const sparkles = short ? [1318.5] : [1318.5, 1568, 2093];
  sparkles.forEach((freq, i) => {
    tone(ac, freq, t + (short ? 0.46 : 0.72) + i * 0.08, short ? 0.22 : 0.32, "sine", short ? 0.032 : 0.035);
  });
}

export async function playFanfare() {
  const ac = await audio();
  if (!ac) return;
  fanfareMelody(ac, ac.currentTime, false);
}

export async function playFireworks() {
  const ac = await audio();
  if (!ac) return;
  const t0 = ac.currentTime;
  const dest = out(ac);

  const crackle = (at: number, bright: number) => {
    const dur = 0.1 + Math.random() * 0.06;
    const samples = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, samples, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < samples; i++) {
      const x = i / samples;
      data[i] = (Math.random() * 2 - 1) * (1 - x) ** 2 * 0.2;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1200 + bright * 800;
    bp.Q.value = 0.8;
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2200;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.018 + bright * 0.012, at + 0.02);
    g.gain.linearRampToValueAtTime(0, at + dur);
    src.connect(bp).connect(lp).connect(g).connect(dest);
    src.start(at);
    src.stop(at + dur + 0.01);
  };

  const whistle = (at: number) => {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    const lp = ac.createBiquadFilter();
    osc.type = "sine";
    osc.frequency.setValueAtTime(480, at);
    osc.frequency.linearRampToValueAtTime(900, at + 0.25);
    lp.type = "lowpass";
    lp.frequency.value = 1800;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.022, at + 0.025);
    g.gain.linearRampToValueAtTime(0, at + 0.28);
    osc.connect(g);
    g.connect(lp);
    lp.connect(dest);
    osc.start(at);
    osc.stop(at + 0.3);
  };

  for (let i = 0; i < 5; i++) {
    const at = t0 + 0.15 + i * 0.32 + Math.random() * 0.06;
    whistle(at);
    crackle(at + 0.22, 0.3 + Math.random() * 0.4);
  }
}

export async function playUrgentTick() {
  const ac = await audio();
  if (!ac) return;
  tone(ac, 880, ac.currentTime, 0.05, "square", 0.05);
}

export async function playDrumroll(ms = 2400) {
  const ac = await audio();
  if (!ac) return;
  const t0 = ac.currentTime;
  const end = t0 + ms / 1000;
  let t = t0;
  let gap = 0.1;
  while (t < end) {
    tone(ac, 170 + Math.random() * 50, t, 0.038, "square", 0.055);
    t += gap;
    gap = Math.max(0.038, gap * 0.93);
  }
}

export async function playTossReveal() {
  const ac = await audio();
  if (!ac) return;
  const t = ac.currentTime;
  tone(ac, 196, t, 0.18, "triangle", 0.1);
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    tone(ac, freq, t + 0.08 + i * 0.07, i === 3 ? 0.45 : 0.2, "sine", 0.13);
  });
}

/** Student chosen — short fanfare variant. */
export async function playNameLock() {
  const ac = await audio();
  if (!ac) return;
  stopSpinMelodyAt(ac, 0.12);
  fanfareMelody(ac, ac.currentTime, true);
}

/** Resume the shared audio context after a user gesture. */
export async function primeWheelAudio() {
  await audio();
}

/** Hangman — correct letter (short blip). */
export async function playLetterCorrect() {
  const ac = await audio();
  if (!ac) return;
  const t = ac.currentTime;
  melodicNote(ac, 880, t, 0.1, "sine", 0.085, true);
  melodicNote(ac, 1174.66, t + 0.06, 0.12, "sine", 0.09, true);
}

/** Hangman — wrong letter (soft thud). */
export async function playLetterWrong() {
  const ac = await audio();
  if (!ac) return;
  const t = ac.currentTime;
  melodicNote(ac, 220, t, 0.14, "triangle", 0.07, true);
  melodicNote(ac, 180, t + 0.08, 0.1, "triangle", 0.055, true);
}
