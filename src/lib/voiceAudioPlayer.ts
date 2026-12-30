"use client";

/**
 * Persistent client-side phrase-by-phrase voice audio player.
 * Kept at module scope so React re-renders or card transitions after OTP
 * confirmation never cut off the confirmation voice reply mid-sentence.
 */
let sharedAudioEl: HTMLAudioElement | null = null;
let activePlayId = 0;
let activeTimer: number | null = null;
let activeBlobUrl: string | null = null;

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof Audio === "undefined") return null;
  if (!sharedAudioEl) {
    sharedAudioEl = new Audio();
  }
  return sharedAudioEl;
}

export function primeVoiceAudio(): void {
  const audio = getSharedAudio();
  if (audio) {
    audio.muted = false;
    audio.volume = 1.0;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.resume();
  }
}

export function stopVoicePlayback(): void {
  activePlayId += 1;
  if (activeTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(activeTimer);
    activeTimer = null;
  }
  if (sharedAudioEl) {
    sharedAudioEl.onended = null;
    sharedAudioEl.onerror = null;
    sharedAudioEl.pause();
    sharedAudioEl.removeAttribute("src");
    sharedAudioEl.load();
  }
  if (activeBlobUrl) {
    URL.revokeObjectURL(activeBlobUrl);
    activeBlobUrl = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

function speakWithBrowserFallback(
  phrase: string,
  locale: string,
  rate: number,
  playId: number,
  onFinish: () => void
): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onFinish();
    return;
  }
  if (playId !== activePlayId) return;

  const synth = window.speechSynthesis;
  synth.cancel();
  synth.resume();

  const voices = synth.getVoices();
  const lower = locale.toLowerCase();
  const prefix = lower.split("-")[0] ?? lower;
  const matchingVoice =
    voices.find((v) => v.lang.toLowerCase() === lower) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ??
    null;

  const utter = new SpeechSynthesisUtterance(phrase);
  utter.lang = matchingVoice?.lang ?? locale;
  if (matchingVoice) utter.voice = matchingVoice;
  utter.rate = rate;
  utter.pitch = 1.0;
  utter.volume = 1.0;

  let settled = false;
  const done = () => {
    if (settled) return;
    settled = true;
    onFinish();
  };

  utter.onend = done;
  utter.onerror = done;
  window.setTimeout(done, Math.max(3800, phrase.length * 140));
  synth.speak(utter);
}

export function playPhrasesSequentially(params: {
  phrases: string[];
  locale: string;
  pace: "clear" | "natural";
  onPhraseStart?: (idx: number) => void;
  onComplete?: () => void;
}): void {
  stopVoicePlayback();
  const playId = activePlayId;
  const { phrases, locale, pace, onPhraseStart, onComplete } = params;
  const shortLang = locale.split("-")[0] ?? "en";

  // Slightly faster yet crystal clear pacing
  const audioRate = pace === "clear" ? 1.04 : 1.12;
  const synthRate = pace === "clear" ? 0.96 : 1.06;
  const pauseMs = pace === "clear" ? 200 : 130;

  const prefetched = new Map<number, Promise<Response | null>>();
  const fetchPhrase = (i: number): Promise<Response | null> => {
    if (i >= phrases.length) return Promise.resolve(null);
    const hit = prefetched.get(i);
    if (hit) return hit;
    const url = `/api/tts?lang=${encodeURIComponent(shortLang)}&text=${encodeURIComponent(phrases[i]!)}`;
    const req = fetch(url).catch(() => null);
    prefetched.set(i, req);
    return req;
  };

  const playIndex = async (idx: number) => {
    if (playId !== activePlayId) return;
    if (idx >= phrases.length) {
      onPhraseStart?.(-1);
      onComplete?.();
      return;
    }

    const phrase = phrases[idx]!;
    onPhraseStart?.(idx);
    // Warm up next phrase immediately so transitions stay smooth and brisk
    if (idx + 1 < phrases.length) {
      void fetchPhrase(idx + 1);
    }

    const advance = () => {
      if (playId !== activePlayId) return;
      activeTimer = window.setTimeout(() => {
        void playIndex(idx + 1);
      }, pauseMs);
    };

    const audio = getSharedAudio();
    if (audio) {
      try {
        const resp = await fetchPhrase(idx);
        if (!resp || !resp.ok || playId !== activePlayId) {
          if (playId === activePlayId) {
            speakWithBrowserFallback(phrase, locale, synthRate, playId, advance);
          }
          return;
        }
        const blob = await resp.blob();
        if (playId !== activePlayId) return;

        if (activeBlobUrl) {
          URL.revokeObjectURL(activeBlobUrl);
        }
        const blobUrl = URL.createObjectURL(blob);
        activeBlobUrl = blobUrl;

        audio.src = blobUrl;
        audio.playbackRate = audioRate;
        audio.volume = 1.0;

        let handled = false;
        audio.onended = () => {
          if (handled || playId !== activePlayId) return;
          handled = true;
          advance();
        };
        audio.onerror = () => {
          if (handled || playId !== activePlayId) return;
          handled = true;
          speakWithBrowserFallback(phrase, locale, synthRate, playId, advance);
        };

        await audio.play();
        return;
      } catch {
        if (playId === activePlayId) {
          speakWithBrowserFallback(phrase, locale, synthRate, playId, advance);
        }
        return;
      }
    }

    speakWithBrowserFallback(phrase, locale, synthRate, playId, advance);
  };

  void playIndex(0);
}
