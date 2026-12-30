"use client";

/**
 * Dual-Engine Mobile Phone Ringtone & DTMF Keypad Synthesizer:
 * 1) Hardware <audio loop> playing an original PCM WAV Blob generated locally in memory
 *    (plays cleanly through mobile media speakers at loud clear volume once unlocked).
 * 2) Web Audio API oscillator backup + vibration pattern.
 */

let audioCtx: AudioContext | null = null;
let ringInterval: number | null = null;
let ringActive = false;
let ringAudioEl: HTMLAudioElement | null = null;
let cachedRingWavUrl: string | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx || audioCtx.state === "closed") {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

/**
 * Generates an original 2.6-second stereo-ready 16-bit PCM WAV ringtone in memory
 * combining warm dual-tone phone ring harmonics (440Hz + 480Hz & chime triad)
 * followed by a realistic brief pause so looping sounds like an actual phone.
 */
function buildPhoneRingtoneWavUrl(): string | null {
  if (cachedRingWavUrl) return cachedRingWavUrl;
  if (typeof window === "undefined") return null;

  const sampleRate = 22050;
  const durationSec = 2.6;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;

    // Two distinct phone ring bursts per 2.6s cycle: [0.0..0.55] and [0.75..1.45]
    const inBurst1 = t >= 0.0 && t <= 0.55;
    const inBurst2 = t >= 0.75 && t <= 1.45;

    if (inBurst1 || inBurst2) {
      const bt = inBurst1 ? t : t - 0.75;
      const bLen = inBurst1 ? 0.55 : 0.7;
      const fadeIn = Math.min(1, bt / 0.025);
      const fadeOut = Math.min(1, (bLen - bt) / 0.05);
      const env = fadeIn * fadeOut;

      // Crisp classic mobile ringtone blend: warm dual ring + gentle 20Hz tremolo + bright chime
      const tremolo = 0.75 + 0.25 * Math.sin(2 * Math.PI * 22 * bt);
      const f1 = Math.sin(2 * Math.PI * 523.25 * t); // C5
      const f2 = Math.sin(2 * Math.PI * 659.25 * t); // E5
      const f3 = Math.sin(2 * Math.PI * 783.99 * t); // G5
      const f4 = Math.sin(2 * Math.PI * 1046.5 * t) * 0.45; // C6 sparkle
      sample = ((f1 + f2 + f3 + f4) / 3.45) * 0.9 * env * tremolo;
    }

    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, clamped * 32767, true);
  }

  const blob = new Blob([buffer], { type: "audio/wav" });
  cachedRingWavUrl = URL.createObjectURL(blob);
  return cachedRingWavUrl;
}

function getRingAudioElement(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!ringAudioEl) {
    const url = buildPhoneRingtoneWavUrl();
    if (!url) return null;
    ringAudioEl = new Audio(url);
    ringAudioEl.loop = true;
    ringAudioEl.preload = "auto";
    ringAudioEl.volume = 1.0;
  }
  return ringAudioEl;
}

export async function unlockMobileAudio(): Promise<{
  ok: boolean;
  state: AudioContextState | "unsupported";
}> {
  let mediaOk = false;
  const audio = getRingAudioElement();
  if (audio) {
    try {
      audio.muted = true;
      await audio.play();
      audio.pause();
      audio.currentTime = 0;
      audio.muted = false;
      audio.volume = 1.0;
      mediaOk = true;
    } catch {
      audio.muted = false;
    }
  }

  const ctx = getAudioContext();
  if (ctx) {
    try {
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.02);
    } catch {
      // ignore WebAudio resume error if mediaOk succeeded
    }
  }

  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.resume();
    } catch {
      // ignore
    }
  }

  const ok = mediaOk || ctx?.state === "running";
  return { ok, state: ctx?.state ?? "unsupported" };
}

function playWebAudioFallbackBurst(ctx: AudioContext): void {
  const freqs = [523.25, 659.25, 783.99];
  const base = ctx.currentTime;
  freqs.forEach((f, idx) => {
    const start = base + idx * 0.11;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(f, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(0.55, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.52);
  });
}

function pulseVibrate(): void {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate([450, 200, 550, 200, 450]);
    } catch {
      // ignore if unsupported (e.g. iOS Safari)
    }
  }
}

export async function playTestRingtoneChime(): Promise<{ ok: boolean; blocked: boolean }> {
  pulseVibrate();
  const audio = getRingAudioElement();
  if (audio) {
    try {
      audio.loop = false;
      audio.muted = false;
      audio.volume = 1.0;
      audio.currentTime = 0;
      await audio.play();
      window.setTimeout(() => {
        if (!ringActive && audio) {
          audio.pause();
          audio.currentTime = 0;
          audio.loop = true;
        }
      }, 1800);
      return { ok: true, blocked: false };
    } catch {
      // fallback to WebAudio
    }
  }

  const ctx = getAudioContext();
  if (!ctx) return { ok: false, blocked: true };
  try {
    if (ctx.state === "suspended") await ctx.resume();
    if (ctx.state !== "running") return { ok: false, blocked: true };
    playWebAudioFallbackBurst(ctx);
    return { ok: true, blocked: false };
  } catch {
    return { ok: false, blocked: true };
  }
}

export async function startIncomingRingtone(): Promise<{ blocked: boolean }> {
  stopIncomingRingtone();
  ringActive = true;
  pulseVibrate();

  let htmlAudioPlaying = false;
  const audio = getRingAudioElement();
  if (audio) {
    try {
      audio.loop = true;
      audio.muted = false;
      audio.volume = 1.0;
      audio.currentTime = 0;
      await audio.play();
      htmlAudioPlaying = true;
    } catch {
      htmlAudioPlaying = false;
    }
  }

  const ctx = getAudioContext();
  let webAudioRunning = false;
  if (ctx) {
    try {
      if (ctx.state === "suspended") await ctx.resume();
      webAudioRunning = ctx.state === "running";
      if (!htmlAudioPlaying && webAudioRunning) {
        playWebAudioFallbackBurst(ctx);
      }
    } catch {
      webAudioRunning = false;
    }
  }

  ringInterval = window.setInterval(() => {
    if (!ringActive) return;
    pulseVibrate();
    if (!htmlAudioPlaying && audioCtx && audioCtx.state === "running") {
      playWebAudioFallbackBurst(audioCtx);
    }
  }, 2400);

  return { blocked: !htmlAudioPlaying && !webAudioRunning };
}

export function stopIncomingRingtone(): void {
  ringActive = false;
  if (ringInterval !== null && typeof window !== "undefined") {
    window.clearInterval(ringInterval);
    ringInterval = null;
  }
  if (ringAudioEl) {
    try {
      ringAudioEl.pause();
      ringAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
  }
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate(0);
    } catch {
      // ignore
    }
  }
}

const DTMF_FREQS: Record<string, [number, number]> = {
  "1": [697, 1209],
  "2": [697, 1336],
  "3": [697, 1477],
  "4": [770, 1209],
  "5": [770, 1336],
  "6": [770, 1477],
  "7": [852, 1209],
  "8": [852, 1336],
  "9": [852, 1477],
  "*": [941, 1209],
  "0": [941, 1336],
  "#": [941, 1477],
};

export function playKeypadTone(digit: string): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;
  const pair = DTMF_FREQS[digit] || [800, 1200];
  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  gain.connect(ctx.destination);

  for (const freq of pair) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.13);
  }
}
