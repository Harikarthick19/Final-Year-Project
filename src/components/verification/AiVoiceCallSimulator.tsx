"use client";

import * as React from "react";
import {
  CheckCircle2,
  LocateFixed,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Volume2,
} from "lucide-react";
import { requestBrowserGpsFix } from "@/adapters/gpsSourceAdapter";
import { Button } from "@/components/ui/button";
import { SelectNative } from "@/components/ui/input";
import { SUPPORTED_LANGUAGES } from "@/config/constants";
import {
  playPhrasesSequentially,
  primeVoiceAudio,
  stopVoicePlayback,
} from "@/lib/voiceAudioPlayer";
import {
  buildVoiceConfirmedPhrases,
  buildVoiceVerificationPhrases,
  buildVoiceWrongOtpPhrases,
  parseSpokenOtpDigits,
} from "@/services/voiceTemplates";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { DriverLanguage } from "@/types/logistics";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface AiVoiceCallSimulatorProps {
  challengeId: string;
  trackingId: string;
  driverName: string;
  language: DriverLanguage;
  warehouseName?: string;
  mode?: "preview" | "driver";
  isVerified?: boolean;
  demoOtpHint?: string;
  onLanguageChange?: (lang: DriverLanguage) => void;
  onVerifiedComplete?: () => void;
}

export function AiVoiceCallSimulator({
  challengeId,
  trackingId,
  driverName,
  language,
  warehouseName,
  mode = "preview",
  isVerified = false,
  demoOtpHint,
  onLanguageChange,
  onVerifiedComplete,
}: AiVoiceCallSimulatorProps) {
  const confirmVoiceCallOtp = useLogisticsStore((s) => s.confirmVoiceCallOtp);
  const submitDriverLocation = useLogisticsStore((s) => s.submitDriverLocation);

  const [callPhase, setCallPhase] = React.useState<
    "idle" | "speaking" | "listening" | "wrong_otp" | "confirmed"
  >(isVerified ? "confirmed" : "idle");
  const [speechPace, setSpeechPace] = React.useState<"clear" | "natural">("clear");
  const [activePhraseIdx, setActivePhraseIdx] = React.useState<number>(-1);
  const [aiReplyPhrases, setAiReplyPhrases] = React.useState<string[] | null>(
    null
  );
  const [micActive, setMicActive] = React.useState(false);
  const [spokenTranscript, setSpokenTranscript] = React.useState("");
  const [otpDigits, setOtpDigits] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState("");
  const [locationBanner, setLocationBanner] = React.useState("");

  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null);
  const mountedRef = React.useRef(true);

  const voiceLocale =
    SUPPORTED_LANGUAGES.find((l) => l.code === language)?.voiceLocale ??
    "en-IN";

  const promptPhrases = React.useMemo(
    () =>
      buildVoiceVerificationPhrases({
        language,
        trackingId,
        warehouseName,
      }),
    [language, trackingId, warehouseName]
  );

  React.useEffect(() => {
    mountedRef.current = true;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
    }
    return () => {
      mountedRef.current = false;
      recognitionRef.current?.stop();
    };
  }, []);

  const submitVoiceOtp = (code: string) => {
    primeVoiceAudio();
    const clean = code.replace(/\D/g, "").slice(0, 4);
    if (clean.length < 4) {
      setErrorMsg("Please provide all 4 digits of your SMS OTP.");
      return;
    }

    setErrorMsg("");

    const res = confirmVoiceCallOtp({
      challengeId,
      spokenOtp: clean,
    });

    if (!res.ok) {
      const wrongPhrases = buildVoiceWrongOtpPhrases(language);
      setAiReplyPhrases(wrongPhrases);
      setCallPhase("wrong_otp");
      setErrorMsg(res.message);
      setOtpDigits("");
      playPhrasesSequentially({
        phrases: wrongPhrases,
        locale: voiceLocale,
        pace: speechPace,
        onPhraseStart: (idx) => {
          if (mountedRef.current) setActivePhraseIdx(idx);
        },
        onComplete: () => {
          if (mountedRef.current) {
            setCallPhase((prev) => (prev === "wrong_otp" ? "listening" : prev));
          }
        },
      });
      return;
    }

    const confirmPhrases = buildVoiceConfirmedPhrases({ language, trackingId });
    setAiReplyPhrases(confirmPhrases);
    setCallPhase("confirmed");
    setLocationBanner("Live route location tracking started automatically.");

    // Played via persistent module-level audio player so state transitions never abort it
    playPhrasesSequentially({
      phrases: confirmPhrases,
      locale: voiceLocale,
      pace: speechPace,
      onPhraseStart: (idx) => {
        if (mountedRef.current) setActivePhraseIdx(idx);
      },
    });

    onVerifiedComplete?.();

    if (res.trackingToken) {
      const tok = res.trackingToken;
      void requestBrowserGpsFix(4500).then((gps) => {
        if (gps.ok) {
          submitDriverLocation({
            token: tok,
            lat: gps.reading.lat,
            lng: gps.reading.lng,
            accuracyMeters: gps.reading.accuracyMeters,
            speedKmh: gps.reading.speedKmh,
            headingDeg: gps.reading.headingDeg,
            source: "BROWSER_GEOLOCATION",
          });
          if (mountedRef.current) {
            setLocationBanner(
              `Live device GPS captured (${gps.reading.lat}, ${gps.reading.lng}). Tracking active.`
            );
          }
        }
      });
    }
  };

  const startMicRecognition = () => {
    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg(
        "Voice microphone recognition is not supported in this browser. Type the 4 digits below."
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = voiceLocale;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setMicActive(true);
      setErrorMsg("");

      rec.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript ?? "";
        setSpokenTranscript(transcript);
        const parsed = parseSpokenOtpDigits(transcript);
        if (parsed.length > 0) {
          setOtpDigits(parsed);
        }
        if (parsed.length === 4) {
          submitVoiceOtp(parsed);
        }
      };

      rec.onerror = () => {
        setMicActive(false);
      };

      rec.onend = () => {
        setMicActive(false);
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setMicActive(false);
    }
  };

  const handleStartCall = () => {
    primeVoiceAudio();
    setErrorMsg("");
    setAiReplyPhrases(null);
    setCallPhase("speaking");
    playPhrasesSequentially({
      phrases: promptPhrases,
      locale: voiceLocale,
      pace: speechPace,
      onPhraseStart: (idx) => {
        if (mountedRef.current) setActivePhraseIdx(idx);
      },
      onComplete: () => {
        if (mountedRef.current) {
          setCallPhase((prev) => (prev === "speaking" ? "listening" : prev));
        }
      },
    });
  };

  const handleEndCall = () => {
    stopVoicePlayback();
    recognitionRef.current?.stop();
    setMicActive(false);
    setActivePhraseIdx(-1);
    setCallPhase("idle");
  };

  const displayedPhrases = aiReplyPhrases ?? promptPhrases;

  return (
    <div className="space-y-4 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7]/70 p-4 dark:border-[#2A2D34] dark:bg-[#23262B]/70">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl ${
              callPhase === "confirmed"
                ? "bg-[#16865C]/15 text-[#16865C] dark:text-[#34D399]"
                : callPhase === "wrong_otp"
                ? "bg-[#DC2626]/15 text-[#DC2626] dark:text-[#F87171]"
                : callPhase !== "idle"
                ? "bg-[#0071E3] text-white animate-pulse dark:bg-[#409CFF] dark:text-[#101114]"
                : "bg-white text-[#1D1D1F] dark:bg-[#1A1C20] dark:text-[#F5F5F7]"
            }`}
          >
            <PhoneCall className="h-4.5 w-4.5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              {mode === "driver"
                ? "AI Voice Call Verification"
                : "AI Voice Preview"}
            </p>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              {callPhase === "idle" &&
                `Calls ${driverName} in ${language} with clear phrase pauses`}
              {callPhase === "speaking" &&
                `Speaking in ${language} (${voiceLocale})...`}
              {callPhase === "listening" &&
                "Listening — please tell your 4-digit SMS OTP"}
              {callPhase === "wrong_otp" &&
                "Wrong OTP — AI asking driver for the correct OTP"}
              {callPhase === "confirmed" &&
                "Verification successful • Location tracking active"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SelectNative
            value={speechPace}
            onChange={(e) => setSpeechPace(e.target.value as "clear" | "natural")}
            aria-label="Voice speaking pace"
            className="h-9 w-32 text-xs"
          >
            <option value="clear">Clear Pace</option>
            <option value="natural">Slightly Faster</option>
          </SelectNative>

          {onLanguageChange && callPhase !== "confirmed" && (
            <SelectNative
              value={language}
              onChange={(e) => {
                stopVoicePlayback();
                setAiReplyPhrases(null);
                setCallPhase("idle");
                onLanguageChange(e.target.value as DriverLanguage);
              }}
              aria-label="AI voice language"
              className="h-9 w-36 text-xs"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label} ({l.nativeLabel})
                </option>
              ))}
            </SelectNative>
          )}
        </div>
      </div>

      {/* Phrase-by-Phrase AI Transcript with Active Highlight */}
      <div className="space-y-1.5 rounded-xl bg-white p-3.5 text-sm leading-relaxed dark:bg-[#1A1C20]">
        <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
          {aiReplyPhrases
            ? `AI Voice Reply (${language}):`
            : `AI Voice Prompt (${language}):`}
        </p>
        <div className="space-y-1">
          {displayedPhrases.map((phrase, idx) => (
            <p
              key={idx}
              className={`rounded-lg px-2 py-1 transition-colors ${
                activePhraseIdx === idx
                  ? "bg-[#0071E3]/10 font-medium text-[#0071E3] dark:bg-[#409CFF]/15 dark:text-[#409CFF]"
                  : "text-[#1D1D1F] dark:text-[#F5F5F7]"
              }`}
            >
              {phrase}
            </p>
          ))}
        </div>
      </div>

      {callPhase === "confirmed" ? (
        <div className="space-y-2 rounded-xl bg-emerald-50 p-3.5 text-sm text-[#16865C] dark:bg-[#34D399]/15 dark:text-[#34D399]">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
            <span>Your verification has been successful.</span>
          </div>
          {locationBanner && (
            <div className="flex items-center gap-2 text-xs">
              <LocateFixed className="h-3.5 w-3.5 shrink-0" />
              <span>{locationBanner}</span>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {callPhase === "idle" ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleStartCall}
              >
                <Volume2 className="h-4 w-4" />
                {mode === "driver"
                  ? `Answer AI Call (${language})`
                  : `Play AI Voice Preview (${language})`}
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleEndCall}
              >
                <PhoneOff className="h-4 w-4" /> Stop Call Audio
              </Button>
            )}

            <Button
              type="button"
              variant={micActive ? "destructive" : "outline"}
              size="sm"
              onClick={
                micActive ? () => recognitionRef.current?.stop() : startMicRecognition
              }
            >
              {micActive ? (
                <>
                  <MicOff className="h-4 w-4" /> Stop Mic
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" /> Speak OTP
                </>
              )}
            </Button>
          </div>

          {spokenTranscript && (
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              Heard: &ldquo;{spokenTranscript}&rdquo;
            </p>
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={otpDigits}
              onChange={(e) =>
                setOtpDigits(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
              placeholder="Tell or enter 4-digit SMS OTP"
              aria-label="Spoken OTP digits"
              className="h-10 flex-1 rounded-xl border border-[#E5E5EA] bg-white px-3.5 font-display text-base font-bold tracking-widest text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none dark:border-[#2A2D34] dark:bg-[#1A1C20] dark:text-[#F5F5F7]"
            />
            <Button
              type="button"
              variant="primary"
              size="default"
              disabled={otpDigits.length < 4}
              onClick={() => submitVoiceOtp(otpDigits)}
            >
              Confirm OTP & Start Tracking
            </Button>
          </div>

          {errorMsg && (
            <p className="text-xs font-medium text-[#DC2626] dark:text-[#F87171]">
              {errorMsg}
            </p>
          )}

          {demoOtpHint && (
            <details className="rounded-xl bg-white/80 p-2.5 text-xs text-[#6E6E73] dark:bg-[#1A1C20] dark:text-[#A1A1AA]">
              <summary className="cursor-pointer font-medium">
                Demo Mode: View OTP sent to driver&apos;s SMS
              </summary>
              <p className="mt-1.5 font-display text-sm font-bold tracking-widest text-[#1D1D1F] dark:text-[#F5F5F7]">
                {demoOtpHint}
              </p>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
