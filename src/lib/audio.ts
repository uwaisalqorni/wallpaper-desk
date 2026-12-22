// Zero-asset Web Audio synthesizer for gentle chimes, cat purr/meow, and ambient focus noise

let audioCtx: AudioContext | null = null;
let ambientSource: AudioNode | null = null;
let ambientGain: GainNode | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function playPomodoroChime() {
  const ctx = getCtx();
  if (!ctx) return;

  const notes = [523.25, 659.25, 783.99, 1046.5];
  const now = ctx.currentTime;

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now + idx * 0.14);

    gain.gain.setValueAtTime(0.001, now + idx * 0.14);
    gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.75);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.14);
    osc.stop(now + idx * 0.14 + 0.8);
  });
}

export function playCatMeow() {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "triangle";
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(760, now + 0.11);
  osc.frequency.exponentialRampToValueAtTime(430, now + 0.34);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.09, now + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.38);
}

export function stopAmbientSound() {
  // Tangkap node saat ini; jangan menyentuh variabel modul di dalam timeout,
  // karena saat itu mungkin sudah berisi suara baru.
  const src = ambientSource;
  const gain = ambientGain;
  ambientSource = null;
  ambientGain = null;
  ambientKind = "none";
  if (!src || !gain) return;
  if (audioCtx) {
    try {
      gain.gain.cancelScheduledValues(audioCtx.currentTime);
      gain.gain.setValueAtTime(gain.gain.value, audioCtx.currentTime);
      gain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.25);
    } catch {
      // ignore
    }
  }
  setTimeout(() => {
    try {
      (src as AudioBufferSourceNode).stop();
    } catch {
      // ignore
    }
    src.disconnect();
    gain.disconnect();
  }, 300);
}

let ambientKind: "none" | "rain" | "cafe" | "brown" = "none";

export function currentAmbient() {
  return ambientKind;
}

export function setAmbientSound(kind: "none" | "rain" | "cafe" | "brown") {
  if (kind === ambientKind && ambientSource) return;
  stopAmbientSound();
  if (kind === "none") return;

  const ctx = getCtx();
  if (!ctx) return;

  const sampleRate = ctx.sampleRate;
  const length = sampleRate * 6;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  let last = 0;
  let b0 = 0,
    b1 = 0,
    b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (kind === "brown") {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    } else if (kind === "rain") {
      // pink noise + rintik acak
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      let v = (b0 + b1 + b2 + white * 0.1848) * 0.16;
      if (Math.random() < 0.0009) v += (Math.random() - 0.5) * 0.9;
      data[i] = v;
    } else {
      // kafe: brown noise lembut dengan "gumaman" yang naik-turun
      last = (last + 0.02 * white) / 1.02;
      const t = i / sampleRate;
      const murmur = 0.65 + 0.25 * Math.sin(t * 1.7) * Math.sin(t * 0.43 + 1.3);
      data[i] = last * 3.0 * murmur;
    }
  }
  // Silang-pudar ujung buffer agar loop tidak "klik"
  const fade = Math.floor(sampleRate * 0.05);
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    data[i] = data[i] * k + data[length - fade + i] * (1 - k);
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.loopEnd = (length - fade) / sampleRate;

  const filter = ctx.createBiquadFilter();
  if (kind === "cafe") {
    filter.type = "bandpass";
    filter.frequency.value = 520;
    filter.Q.value = 0.6;
  } else {
    filter.type = "lowpass";
    filter.frequency.value = kind === "rain" ? 2600 : 420;
  }

  const gain = ctx.createGain();
  const target = kind === "rain" ? 0.09 : kind === "cafe" ? 0.09 : 0.07;
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.8);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();

  ambientSource = source;
  ambientGain = gain;
  ambientKind = kind;
}

/** Nada turun lembut: tanda istirahat selesai, kembali fokus. */
export function playBreakOverChime() {
  const ctx = getCtx();
  if (!ctx) return;
  const notes = [783.99, 659.25, 523.25];
  const now = ctx.currentTime;
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    const t = now + idx * 0.18;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.1, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.65);
  });
}

/** Dua ketukan pendek: pengingat agenda. */
export function playReminderChime() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [0, 0.22].forEach((off) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, now + off);
    gain.gain.setValueAtTime(0.001, now + off);
    gain.gain.exponentialRampToValueAtTime(0.11, now + off + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + off + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + off);
    osc.stop(now + off + 0.32);
  });
}

/** Panggil dari gestur pengguna agar AudioContext boleh berbunyi nanti. */
export function unlockAudio() {
  getCtx();
}
