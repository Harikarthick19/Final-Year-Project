"use client";

import * as React from "react";
import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  Delete,
  HelpCircle,
  LocateFixed,
  Lock,
  PackageCheck,
  Phone,
  PhoneCall,
  PhoneOff,
  Radio,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Truck,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { SpatialBackdrop } from "@/components/layout/SpatialBackdrop";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, SelectNative } from "@/components/ui/input";
import { BRAND_CONFIG } from "@/config/brand";
import { SUPPORTED_LANGUAGES } from "@/config/constants";
import {
  driverVoiceFetch,
  getStoredDriverSession,
  getVoiceWsUrl,
  setStoredDriverSession,
  type StoredDriverSession,
  urlBase64ToUint8Array,
} from "@/lib/voiceConnectClient";
import {
  playPhrasesSequentially,
  primeVoiceAudio,
  stopVoicePlayback,
} from "@/lib/voiceAudioPlayer";
import {
  playKeypadTone,
  playTestRingtoneChime,
  startIncomingRingtone,
  stopIncomingRingtone,
  unlockMobileAudio,
} from "@/lib/voiceRingtone";
import {
  buildCallDeclinedPhrases,
  buildPickupPromptPhrases,
  buildPickupPromptScript,
  buildPickupVerifiedScript,
  buildPickupWrongCodeScript,
  buildTestCallAcceptedPhrases,
  buildVoiceConnectMainScript,
  inspectAvailableSpeechVoices,
  type DetectedSpeechVoice,
} from "@/services/voiceConnectScripts";
import type { DriverLanguage } from "@/types/logistics";

interface PairingPreview {
  pairing_id: string;
  driver_id: string;
  driver_name: string;
  masked_mobile: string;
  vehicle_reg: string;
  preferred_language: string;
  available_languages: string[];
  expires_at: string;
  vapid_public_key: string;
}

export interface ActiveCallPayload {
  call_id: string;
  shipment_id: string;
  shipment_tracking_id: string;
  driver_id: string;
  driver_name: string;
  vehicle_reg: string;
  pickup_city: string;
  pickup_warehouse: string;
  delivery_city: string;
  language: string;
  is_test_call: boolean;
  status: string;
  attempts_remaining?: number;
  pickup_confirmed?: boolean;
  answered_at?: string | null;
  expires_at: string;
}

interface DriverVoiceConnectClientProps {
  pairingToken?: string;
}

export function DriverVoiceConnectClient({
  pairingToken,
}: DriverVoiceConnectClientProps) {
  const [session, setSession] = React.useState<StoredDriverSession | null>(null);
  const [pairingInfo, setPairingInfo] = React.useState<PairingPreview | null>(null);
  const [pairingError, setPairingError] = React.useState("");
  const [manualCode, setManualCode] = React.useState("");
  const [pairingBusy, setPairingBusy] = React.useState(false);

  // Device capabilities & permissions
  const [selectedLang, setSelectedLang] = React.useState<DriverLanguage>("English");
  const [soundEnabled, setSoundEnabled] = React.useState(false);
  const [ringtoneBlocked, setRingtoneBlocked] = React.useState(false);
  const [pushEnabled, setPushEnabled] = React.useState(false);
  const [pushNote, setPushNote] = React.useState("");
  const [wsState, setWsState] = React.useState<"DISCONNECTED" | "CONNECTING" | "CONNECTED" | "RECONNECTING">("DISCONNECTED");
  const [isSecureCtx, setIsSecureCtx] = React.useState(false);

  // Speech voices inspection
  const [voicesList, setVoicesList] = React.useState<DetectedSpeechVoice[]>([]);
  const [voiceAvailableForLang, setVoiceAvailableForLang] = React.useState(false);
  const [matchedVoiceName, setMatchedVoiceName] = React.useState<string | null>(null);
  const [voiceMuted, setVoiceMuted] = React.useState(false);
  const keypadToneOn = true;

  // Live Call & Verification State
  const [activeCall, setActiveCall] = React.useState<ActiveCallPayload | null>(null);
  const [silentMode, setSilentMode] = React.useState(false);
  const [callSecondsLeft, setCallSecondsLeft] = React.useState<number>(45);
  const [callElapsedSec, setCallElapsedSec] = React.useState<number>(0);
  const [otpEntry, setOtpEntry] = React.useState("");
  const [revealOtp, setRevealOtp] = React.useState(false);
  const [callFeedback, setCallFeedback] = React.useState<{
    type: "info" | "success" | "error";
    text: string;
  } | null>(null);
  const [actionBusy, setActionBusy] = React.useState(false);
  const [trackingToken, setTrackingToken] = React.useState<string | null>(null);

  // GPS State
  const [gpsStatus, setGpsStatus] = React.useState<"IDLE" | "REQUESTING" | "ACTIVE" | "DENIED" | "UNAVAILABLE" | "STOPPED">("IDLE");
  const [gpsFix, setGpsFix] = React.useState<{
    lat: number;
    lng: number;
    accuracy: number;
    speedKmh: number | null;
    updatedAt: string;
  } | null>(null);
  const [gpsError, setGpsError] = React.useState("");
  const [tabHiddenWarning, setTabHiddenWarning] = React.useState(false);

  const wsRef = React.useRef<WebSocket | null>(null);
  const gpsWatchRef = React.useRef<number | null>(null);
  const sessionRef = React.useRef<StoredDriverSession | null>(null);

  React.useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const refreshSpeechVoices = React.useCallback((lang: DriverLanguage) => {
    const info = inspectAvailableSpeechVoices(lang);
    setVoicesList(info.allVoices);
    setVoiceAvailableForLang(info.voiceAvailable);
    setMatchedVoiceName(info.preferredVoice?.name ?? null);
    return info;
  }, []);

  // Load initial browser security context & persisted device session asynchronously on mount
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsSecureCtx(window.isSecureContext);
      const saved = getStoredDriverSession();
      if (saved && !pairingToken) {
        setSession(saved);
        if (saved.preferredLanguage) {
          setSelectedLang(saved.preferredLanguage as DriverLanguage);
        }
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [pairingToken]);

  // Keep detected browser SpeechSynthesis voices synchronized across voiceschanged events
  React.useEffect(() => {
    const syncVoices = () => {
      refreshSpeechVoices(selectedLang);
    };
    const timer = window.setTimeout(syncVoices, 0);
    if ("speechSynthesis" in window) {
      window.speechSynthesis.addEventListener("voiceschanged", syncVoices);
    }
    return () => {
      window.clearTimeout(timer);
      if ("speechSynthesis" in window) {
        window.speechSynthesis.removeEventListener("voiceschanged", syncVoices);
      }
    };
  }, [refreshSpeechVoices, selectedLang]);

  // Load QR pairing preview when pairingToken prop is provided
  React.useEffect(() => {
    if (!pairingToken || pairingToken === "active") return;
    let cancelled = false;
    fetch(`/api/voice-connect/connect/${encodeURIComponent(pairingToken)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) {
          const err = await res.json().catch(() => ({ detail: "Pairing link invalid" }));
          throw new Error(err.detail || "Pairing link invalid");
        }
        return res.json() as Promise<PairingPreview>;
      })
      .then((data) => {
        if (cancelled) return;
        setPairingInfo(data);
        setSelectedLang((data.preferred_language as DriverLanguage) || "English");
      })
      .catch((err) => {
        if (!cancelled) {
          setPairingError(err instanceof Error ? err.message : "Pairing link unavailable");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [pairingToken]);

  const syncCapabilities = React.useCallback(
    async (
      devSession: StoredDriverSession,
      patch: {
        sound_enabled?: boolean;
        notifications_enabled?: boolean;
        gps_permission?: string;
        preferred_language?: string;
      } = {}
    ) => {
      const voiceInfo = inspectAvailableSpeechVoices(
        (patch.preferred_language as DriverLanguage) || selectedLang
      );
      try {
        await driverVoiceFetch("/api/voice-connect/device/capabilities", devSession.deviceSessionToken, {
          method: "POST",
          body: JSON.stringify({
            preferred_language: patch.preferred_language ?? selectedLang,
            sound_enabled: patch.sound_enabled ?? soundEnabled,
            notifications_enabled: patch.notifications_enabled ?? pushEnabled,
            gps_permission: patch.gps_permission,
            speech_voices_count: voiceInfo.totalVoices,
            available_languages: Array.from(new Set(voiceInfo.allVoices.map((v) => v.lang))),
          }),
        });
      } catch {
        // Non-fatal capability telemetry sync
      }
    },
    [pushEnabled, selectedLang, soundEnabled]
  );

  // Trigger incoming ringtone & backend ringing acknowledgement
  const handleIncomingCallArrived = React.useCallback(
    async (call: ActiveCallPayload, currentSession: StoredDriverSession) => {
      setActiveCall(call);
      setOtpEntry("");
      setCallFeedback(null);
      setSilentMode(false);
      if (call.language) {
        setSelectedLang(call.language as DriverLanguage);
      }

      if (call.status === "CONNECTING" || call.status === "INITIALISING" || call.status === "RINGING") {
        const ringRes = await startIncomingRingtone();
        setRingtoneBlocked(ringRes.blocked);
        try {
          const ack = await driverVoiceFetch<{ call: ActiveCallPayload }>(
            `/api/voice-connect/device/calls/${call.call_id}/ringing`,
            currentSession.deviceSessionToken,
            { method: "POST" }
          );
          setActiveCall(ack.call);
        } catch {
          // keep local ringing state
        }
      }
    },
    []
  );

  // Connect & maintain authenticated WebSocket + heartbeat + auto-reconnect + SW messages
  React.useEffect(() => {
    if (!session) {
      const t = window.setTimeout(() => setWsState("DISCONNECTED"), 0);
      return () => window.clearTimeout(t);
    }

    let closed = false;
    let reconnectTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let attempt = 0;

    // Fetch current state immediately so browser refresh restores any active call
    driverVoiceFetch<{
      active_call: ActiveCallPayload | null;
      active_tracking_token: string | null;
      sound_enabled: boolean;
      notifications_enabled: boolean;
    }>("/api/voice-connect/device/state", session.deviceSessionToken)
      .then((st) => {
        if (closed) return;
        if (st.active_tracking_token) setTrackingToken(st.active_tracking_token);
        if (st.notifications_enabled) setPushEnabled(true);
        if (st.active_call) {
          void handleIncomingCallArrived(st.active_call, session);
        }
      })
      .catch(() => {
        // Re-check if revoked
      });

    const connectWs = () => {
      if (closed) return;
      setWsState(attempt === 0 ? "CONNECTING" : "RECONNECTING");
      const url = getVoiceWsUrl(
        `/ws/voice-connect/driver?token=${encodeURIComponent(session.deviceSessionToken)}`
      );
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setWsState("CONNECTED");
        heartbeatTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "driver:heartbeat" }));
          }
        }, 8000);
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as {
            type: string;
            call?: ActiveCallPayload;
            call_id?: string;
            status?: string;
            reason?: string;
          };

          if (msg.type === "driver:connected" && msg.call) {
            void handleIncomingCallArrived(msg.call, session);
          } else if (msg.type === "call:incoming" && msg.call) {
            void handleIncomingCallArrived(msg.call, session);
          } else if (msg.type === "call:cancelled") {
            stopIncomingRingtone();
            stopVoicePlayback();
            setActiveCall((prev) =>
              prev && prev.call_id === msg.call_id
                ? { ...prev, status: "CANCELLED" }
                : prev
            );
            setCallFeedback({
              type: "info",
              text: msg.reason || "Call cancelled by dispatch administrator.",
            });
          } else if (msg.type === "call:missed") {
            stopIncomingRingtone();
            stopVoicePlayback();
            setActiveCall((prev) =>
              prev && prev.call_id === msg.call_id
                ? { ...prev, status: msg.status || "MISSED" }
                : prev
            );
            setCallFeedback({
              type: "error",
              text: "Unanswered incoming call expired after 45 seconds.",
            });
          } else if (msg.type === "device:revoked") {
            stopIncomingRingtone();
            stopVoicePlayback();
            setStoredDriverSession(null);
            setSession(null);
            setPairingError(
              msg.reason || "Device session revoked by dispatch (driver reassigned or disconnected)."
            );
          }
        } catch {
          // ignore malformed WS frame
        }
      };

      ws.onclose = (ev) => {
        if (heartbeatTimer !== null) {
          window.clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        if (ev.code === 4003 || ev.code === 4001) {
          // Wait unless replaced by newer tab (4001)
          if (ev.code === 4003) {
            stopIncomingRingtone();
            setStoredDriverSession(null);
            setSession(null);
            setPairingError("Driver session revoked or expired. Scan a fresh QR code.");
            return;
          }
        }
        if (!closed) {
          setWsState("RECONNECTING");
          const delay = Math.min(8000, 1200 + attempt * 1000);
          attempt += 1;
          reconnectTimer = window.setTimeout(connectWs, delay);
        }
      };
    };

    connectWs();

    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "logicore:push-call-open" && sessionRef.current) {
        void driverVoiceFetch<{ active_call: ActiveCallPayload | null }>(
          "/api/voice-connect/device/state",
          sessionRef.current.deviceSessionToken
        ).then((st) => {
          if (st.active_call) {
            void handleIncomingCallArrived(st.active_call, sessionRef.current!);
          }
        });
      }
    };
    navigator.serviceWorker?.addEventListener("message", onSwMessage);

    return () => {
      closed = true;
      stopIncomingRingtone();
      stopVoicePlayback();
      if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
      navigator.serviceWorker?.removeEventListener("message", onSwMessage);
    };
  }, [handleIncomingCallArrived, session]);

  // Countdown while call is ringing
  React.useEffect(() => {
    if (!activeCall || !["INITIALISING", "CONNECTING", "RINGING"].includes(activeCall.status)) {
      return;
    }
    const updateTick = () => {
      const diff = Math.max(
        0,
        Math.ceil((new Date(activeCall.expires_at).getTime() - Date.now()) / 1000)
      );
      setCallSecondsLeft(diff);
    };
    updateTick();
    const t = window.setInterval(updateTick, 1000);
    return () => window.clearInterval(t);
  }, [activeCall]);

  // Live elapsed timer (mm:ss) during an active connected call
  React.useEffect(() => {
    if (
      !activeCall ||
      !["ANSWERED", "AWAITING_DRIVER_RESPONSE", "AWAITING_PICKUP_CODE", "VERIFYING"].includes(
        activeCall.status
      )
    ) {
      return;
    }
    const anchor = activeCall.answered_at
      ? new Date(activeCall.answered_at).getTime()
      : Date.now();
    const tick = () => {
      setCallElapsedSec(Math.max(0, Math.floor((Date.now() - anchor) / 1000)));
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [activeCall]);

  // Track browser background visibility warning during live GPS
  React.useEffect(() => {
    const onVis = () => {
      if (document.hidden && gpsStatus === "ACTIVE") {
        setTabHiddenWarning(true);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [gpsStatus]);

  const speakForCall = React.useCallback(
    (phrases: string[] | string, lang: DriverLanguage, forceMuted?: boolean) => {
      const muted = forceMuted ?? (voiceMuted || silentMode);
      if (muted) return;
      primeVoiceAudio();
      const locale =
        SUPPORTED_LANGUAGES.find((l) => l.code === lang)?.voiceLocale ?? "en-IN";
      const list = Array.isArray(phrases) ? phrases : [phrases];
      playPhrasesSequentially({
        phrases: list,
        locale,
        pace: "natural",
      });
    },
    [silentMode, voiceMuted]
  );

  const safeUnlockAudio = React.useCallback(async () => {
    primeVoiceAudio();
    try {
      return await Promise.race([
        unlockMobileAudio(),
        new Promise<{ ok: boolean; state: AudioContextState | "unsupported" }>(
          (resolve) =>
            window.setTimeout(() => resolve({ ok: false, state: "suspended" }), 220)
        ),
      ]);
    } catch {
      return { ok: false, state: "unsupported" as const };
    }
  }, []);

  // Actions — Pairing & Device Setup
  const handlePairByToken = async () => {
    if (!pairingToken) return;
    setPairingBusy(true);
    setPairingError("");
    try {
      const audioRes = await safeUnlockAudio();
      setSoundEnabled(audioRes.ok);
      const deviceLabel =
        typeof navigator !== "undefined"
          ? navigator.userAgent.includes("iPhone")
            ? "iPhone Safari / PWA"
            : navigator.userAgent.includes("Android")
            ? "Android Mobile Browser"
            : "Mobile / Desktop Browser"
          : "Mobile Browser";

      const res = await fetch(
        `/api/voice-connect/connect/${encodeURIComponent(pairingToken)}/pair`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            device_label: deviceLabel,
            preferred_language: selectedLang,
          }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Pairing failed" }));
        throw new Error(err.detail || "Pairing failed");
      }
      const data = await res.json();
      const nextSession: StoredDriverSession = {
        deviceId: data.device_id,
        deviceSessionToken: data.device_session_token,
        driverId: data.driver_id,
        driverName: data.driver_name,
        maskedMobile: data.masked_mobile,
        vehicleReg: data.vehicle_reg,
        preferredLanguage: data.preferred_language,
        vapidPublicKey: data.vapid_public_key,
        sessionExpiresAt: data.session_expires_at,
      };
      setStoredDriverSession(nextSession);
      setSession(nextSession);
      await syncCapabilities(nextSession, {
        sound_enabled: audioRes.ok,
        preferred_language: selectedLang,
      });
    } catch (err) {
      setPairingError(err instanceof Error ? err.message : "Pairing failed");
    } finally {
      setPairingBusy(false);
    }
  };

  const handlePairByCode = async (e?: React.SyntheticEvent) => {
    e?.preventDefault();
    const cleanedCode = manualCode.replace(/\D/g, "").slice(0, 6);
    if (cleanedCode.length < 6) {
      setPairingError("Please enter all 6 digits of the pairing code shown on MacBook.");
      return;
    }
    setPairingBusy(true);
    setPairingError("");
    try {
      const audioRes = await safeUnlockAudio();
      setSoundEnabled(audioRes.ok);
      const res = await fetch("/api/voice-connect/connect/pair-by-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pairing_code: cleanedCode,
          device_label: navigator.userAgent.includes("iPhone")
            ? "iPhone Mobile Browser"
            : navigator.userAgent.includes("Android")
            ? "Android Mobile Browser"
            : "Paired Browser",
          preferred_language: selectedLang,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Invalid pairing code" }));
        throw new Error(err.detail || "Invalid pairing code");
      }
      const data = await res.json();
      const nextSession: StoredDriverSession = {
        deviceId: data.device_id,
        deviceSessionToken: data.device_session_token,
        driverId: data.driver_id,
        driverName: data.driver_name,
        maskedMobile: data.masked_mobile,
        vehicleReg: data.vehicle_reg,
        preferredLanguage: data.preferred_language,
        vapidPublicKey: data.vapid_public_key,
        sessionExpiresAt: data.session_expires_at,
      };
      setStoredDriverSession(nextSession);
      setSession(nextSession);
      await syncCapabilities(nextSession, { sound_enabled: audioRes.ok });
    } catch (err) {
      setPairingError(err instanceof Error ? err.message : "Pairing code failed");
    } finally {
      setPairingBusy(false);
    }
  };

  const handleEnableSound = async () => {
    const res = await unlockMobileAudio();
    setSoundEnabled(res.ok);
    if (
      activeCall &&
      ["INITIALISING", "CONNECTING", "RINGING"].includes(activeCall.status)
    ) {
      const ring = await startIncomingRingtone();
      setRingtoneBlocked(ring.blocked);
    } else {
      setRingtoneBlocked(!res.ok);
    }
    if (session) {
      await syncCapabilities(session, { sound_enabled: res.ok });
    }
  };

  const handleTestRingtone = async () => {
    const unlocked = await unlockMobileAudio();
    setSoundEnabled(unlocked.ok);
    const played = await playTestRingtoneChime();
    setRingtoneBlocked(played.blocked);
    if (session) {
      await syncCapabilities(session, { sound_enabled: played.ok });
    }
  };

  const handleEnableNotifications = async () => {
    setPushNote("");
    if (!window.isSecureContext) {
      setPushNote(
        "Web Push requires HTTPS on mobile browsers. Open the https:// LAN link or install to Home Screen."
      );
      return;
    }
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPushNote(
        "Push API is unavailable in this browser. On iPhone Safari, tap Share -> Add to Home Screen first."
      );
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPushEnabled(false);
        setPushNote("Notification permission denied. Keep this screen open for live incoming calls.");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      let vapidPub = session?.vapidPublicKey;
      if (!vapidPub) {
        const res = await fetch("/api/voice-connect/vapid-public-key");
        const j = (await res.json()) as { public_key: string };
        vapidPub = j.public_key;
      }

      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPub),
        }));
      const jsonSub = sub.toJSON();
      if (session && jsonSub.endpoint && jsonSub.keys?.p256dh && jsonSub.keys?.auth) {
        await driverVoiceFetch("/api/voice-connect/device/push-subscribe", session.deviceSessionToken, {
          method: "POST",
          body: JSON.stringify({
            endpoint: jsonSub.endpoint,
            p256dh: jsonSub.keys.p256dh,
            auth: jsonSub.keys.auth,
            user_agent: navigator.userAgent,
          }),
        });
      }
      setPushEnabled(true);
      setPushNote("Background push alerts active for incoming verification calls.");
    } catch (err) {
      setPushNote(
        err instanceof Error
          ? err.message
          : "Could not register Web Push subscription on this device."
      );
    }
  };

  // Call Answer / Decline Actions
  const handleAnswerCall = async (silent: boolean) => {
    if (!session || !activeCall) return;
    stopIncomingRingtone();
    if (!silent) primeVoiceAudio();
    setRingtoneBlocked(false);
    setSilentMode(silent);
    setVoiceMuted(silent);
    setActionBusy(true);
    try {
      if (!silent) {
        const audioRes = await safeUnlockAudio();
        setSoundEnabled(audioRes.ok);
      }
      const res = await driverVoiceFetch<{ call: ActiveCallPayload }>(
        `/api/voice-connect/device/calls/${activeCall.call_id}/answer`,
        session.deviceSessionToken,
        { method: "POST" }
      );
      setActiveCall(res.call);
      const script = buildVoiceConnectMainScript(selectedLang, {
        driverName: res.call.driver_name,
        pickupWarehouse: res.call.pickup_warehouse,
        deliveryCity: res.call.delivery_city,
        vehicleReg: res.call.vehicle_reg,
        shipmentTrackingId: res.call.shipment_tracking_id,
      });
      if (!silent) {
        speakForCall(script.phrases, selectedLang, false);
      }
    } catch (err) {
      setCallFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not answer call",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeclineCall = async () => {
    if (!session || !activeCall) return;
    stopIncomingRingtone();
    stopVoicePlayback();
    setActionBusy(true);
    try {
      const res = await driverVoiceFetch<{ call: ActiveCallPayload }>(
        `/api/voice-connect/device/calls/${activeCall.call_id}/decline`,
        session.deviceSessionToken,
        { method: "POST" }
      );
      setActiveCall(res.call);
      setCallFeedback({ type: "info", text: "Call declined. Dispatch notified." });
    } finally {
      setActionBusy(false);
    }
  };

  const handleVerifyPickupCode = async (codeOverride?: string) => {
    if (!session || !activeCall) return;
    const finalCode = (codeOverride ?? otpEntry).replace(/\D/g, "");
    if (finalCode.length !== 6) {
      setCallFeedback({
        type: "error",
        text: "Enter all 6 digits of your shipment pickup verification code.",
      });
      return;
    }
    setActionBusy(true);
    try {
      const res = await driverVoiceFetch<{
        verified: boolean;
        pickup_confirmed: boolean;
        call: ActiveCallPayload;
      }>(
        `/api/voice-connect/device/calls/${activeCall.call_id}/verify-code`,
        session.deviceSessionToken,
        {
          method: "POST",
          body: JSON.stringify({ code: finalCode }),
        }
      );
      setActiveCall(res.call);
      setOtpEntry("");
      setCallFeedback({
        type: "success",
        text: "Shipment verification completed! Please confirm physical consignment pickup below.",
      });
      speakForCall(buildPickupVerifiedScript(selectedLang), selectedLang);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Incorrect pickup code";
      setCallFeedback({ type: "error", text: msg });
      setOtpEntry("");
      const matchRem = msg.match(/(\d+)\s+attempt/);
      const rem = matchRem ? Number(matchRem[1]) : 0;
      speakForCall(buildPickupWrongCodeScript(selectedLang, rem), selectedLang);
    } finally {
      setActionBusy(false);
    }
  };

  const handleKeypadDigit = async (digit: string) => {
    if (keypadToneOn && !silentMode) {
      playKeypadTone(digit);
    }
    if (!session || !activeCall) return;

    // Entering 6-digit pickup code phase
    if (activeCall.status === "AWAITING_PICKUP_CODE" || activeCall.status === "VERIFYING") {
      if (digit === "*") {
        setOtpEntry((prev) => prev.slice(0, -1));
        return;
      }
      if (digit === "#") {
        void handleVerifyPickupCode();
        return;
      }
      if (/^\d$/.test(digit) && otpEntry.length < 6) {
        const next = otpEntry + digit;
        setOtpEntry(next);
      }
      return;
    }

    // Barge-in: stop remaining prompt sentences immediately on keypad tap (e.g. pressing 1)
    stopVoicePlayback();

    // Response choice phase (1=Accept, 2=Decline, 3=Repeat, 4=Language, 5=Assistance)
    setActionBusy(true);
    try {
      const res = await driverVoiceFetch<{
        action: string;
        language: string;
        call: ActiveCallPayload;
      }>(
        `/api/voice-connect/device/calls/${activeCall.call_id}/keypad`,
        session.deviceSessionToken,
        {
          method: "POST",
          body: JSON.stringify({ digit }),
        }
      );
      setActiveCall(res.call);
      const nextLang = (res.language as DriverLanguage) || selectedLang;
      setSelectedLang(nextLang);

      if (res.action === "ASSIGNMENT_ACCEPTED_AWAITING_CODE") {
        setOtpEntry("");
        setCallFeedback({
          type: "info",
          text: "Assignment accepted. Enter the 6-digit pickup verification code shown at dispatch.",
        });
        speakForCall(buildPickupPromptPhrases(nextLang), nextLang);
      } else if (res.action === "TEST_CALL_ACCEPTED") {
        setCallFeedback({
          type: "success",
          text: "Test call accepted! Allow Location Sharing below to test live map tracking.",
        });
        speakForCall(buildTestCallAcceptedPhrases(nextLang), nextLang);
      } else if (res.action === "ASSIGNMENT_REJECTED") {
        setCallFeedback({
          type: "info",
          text: "Shipment assignment rejected. Dispatch notified.",
        });
        speakForCall(buildCallDeclinedPhrases(nextLang), nextLang);
      } else if (res.action === "REPEAT_INSTRUCTIONS" || res.action === "LANGUAGE_CHANGED") {
        const script = buildVoiceConnectMainScript(nextLang, {
          driverName: res.call.driver_name,
          pickupWarehouse: res.call.pickup_warehouse,
          deliveryCity: res.call.delivery_city,
          vehicleReg: res.call.vehicle_reg,
          shipmentTrackingId: res.call.shipment_tracking_id,
        });
        setCallFeedback({
          type: "info",
          text:
            res.action === "LANGUAGE_CHANGED"
              ? `Language switched to ${nextLang}.`
              : `Repeating instructions in ${nextLang}.`,
        });
        speakForCall(script.phrases, nextLang);
      } else if (res.action === "ASSISTANCE_REQUESTED") {
        setCallFeedback({
          type: "info",
          text: "Assistance requested. Dispatch supervisor has been alerted on the console.",
        });
      }
    } catch (err) {
      setCallFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Keypad action failed",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmPickup = async () => {
    if (!session || !activeCall) return;
    setActionBusy(true);
    try {
      const res = await driverVoiceFetch<{
        pickup_confirmed: boolean;
        tracking_token: string | null;
        call: ActiveCallPayload;
      }>(
        `/api/voice-connect/device/calls/${activeCall.call_id}/confirm-pickup`,
        session.deviceSessionToken,
        { method: "POST" }
      );
      setActiveCall(res.call);
      if (res.tracking_token) {
        setTrackingToken(res.tracking_token);
      }
      setCallFeedback({
        type: "success",
        text: "Physical pickup confirmed! Allow GPS sharing below to start live route tracking.",
      });
    } catch (err) {
      setCallFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not confirm pickup",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleEndCall = async () => {
    stopIncomingRingtone();
    stopVoicePlayback();
    if (!session || !activeCall) return;
    try {
      const res = await driverVoiceFetch<{ call: ActiveCallPayload }>(
        `/api/voice-connect/device/calls/${activeCall.call_id}/end`,
        session.deviceSessionToken,
        { method: "POST" }
      );
      setActiveCall(res.call);
    } catch {
      // ignore
    }
  };

  // Explicit Consent GPS Sharing
  const handleStartGpsSharing = () => {
    if (!session) return;
    if (!navigator.geolocation) {
      setGpsStatus("UNAVAILABLE");
      setGpsError("Geolocation is not supported in this browser.");
      return;
    }
    if (!window.isSecureContext) {
      setGpsStatus("UNAVAILABLE");
      setGpsError(
        "Browser GPS requires HTTPS on mobile LAN access. Open via the https:// URL."
      );
      return;
    }

    setGpsStatus("REQUESTING");
    setGpsError("");

    const sendFix = async (pos: GeolocationPosition) => {
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      const accuracy = Math.round(pos.coords.accuracy || 15);
      const speedKmh =
        pos.coords.speed !== null && !Number.isNaN(pos.coords.speed)
          ? Math.round(pos.coords.speed * 3.6)
          : null;
      const heading =
        pos.coords.heading !== null && !Number.isNaN(pos.coords.heading)
          ? Math.round(pos.coords.heading)
          : null;

      setGpsFix({
        lat,
        lng,
        accuracy,
        speedKmh,
        updatedAt: new Date().toLocaleTimeString(),
      });
      setGpsStatus("ACTIVE");

      try {
        await driverVoiceFetch("/api/voice-connect/device/gps", session.deviceSessionToken, {
          method: "POST",
          body: JSON.stringify({
            tracking_token: trackingToken,
            lat,
            lng,
            accuracy_meters: accuracy,
            speed_kmh: speedKmh,
            heading_deg: heading,
            event_timestamp: new Date(pos.timestamp).toISOString(),
          }),
        });
      } catch (err) {
        setGpsError(err instanceof Error ? err.message : "Telemetry upload interrupted");
      }
    };

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await driverVoiceFetch(
          `/api/voice-connect/device/gps/consent?action=GRANTED${trackingToken ? `&tracking_token=${encodeURIComponent(trackingToken)}` : ""}`,
          session.deviceSessionToken,
          { method: "POST" }
        );
        void sendFix(pos);
        if (gpsWatchRef.current !== null) {
          navigator.geolocation.clearWatch(gpsWatchRef.current);
        }
        gpsWatchRef.current = navigator.geolocation.watchPosition(
          (watchPos) => {
            void sendFix(watchPos);
          },
          (watchErr) => {
            setGpsError(`GPS watch warning: ${watchErr.message}`);
          },
          { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
        );
      },
      async (err) => {
        const denied = err.code === err.PERMISSION_DENIED;
        setGpsStatus(denied ? "DENIED" : "UNAVAILABLE");
        setGpsError(
          denied
            ? "Location permission denied. Dispatch notified without fake GPS."
            : err.message
        );
        await driverVoiceFetch(
          `/api/voice-connect/device/gps/consent?action=DENIED&reason=${encodeURIComponent(err.message)}`,
          session.deviceSessionToken,
          { method: "POST" }
        ).catch(() => {});
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleStopGpsSharing = async () => {
    if (gpsWatchRef.current !== null && typeof navigator !== "undefined") {
      navigator.geolocation.clearWatch(gpsWatchRef.current);
      gpsWatchRef.current = null;
    }
    setGpsStatus("STOPPED");
    if (session) {
      await driverVoiceFetch(
        `/api/voice-connect/device/gps/consent?action=WITHDRAWN&reason=Driver+stopped+sharing`,
        session.deviceSessionToken,
        { method: "POST" }
      ).catch(() => {});
    }
  };

  const mainScript = activeCall
    ? buildVoiceConnectMainScript(selectedLang, {
        driverName: activeCall.driver_name,
        pickupWarehouse: activeCall.pickup_warehouse,
        deliveryCity: activeCall.delivery_city,
        vehicleReg: activeCall.vehicle_reg,
        shipmentTrackingId: activeCall.shipment_tracking_id,
      })
    : null;

  // -------------------------------------------------------------------------
  // FULL-SCREEN iPHONE / MODERN MOBILE PHONE CALLER UI (INCOMING CALL)
  // -------------------------------------------------------------------------
  if (
    activeCall &&
    ["INITIALISING", "CONNECTING", "RINGING"].includes(activeCall.status)
  ) {
    return (
      <div
        onClick={() => {
          if (ringtoneBlocked) void handleEnableSound();
        }}
        className="fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-[radial-gradient(ellipse_at_top,_#162B4E_0%,_#090F1E_58%,_#03050B_100%)] px-6 pt-12 pb-12 text-white select-none"
      >
        {/* Subtle Phone Wallpaper Halo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
        >
          <div className="h-[360px] w-[360px] -translate-y-24 rounded-full bg-sky-500/12 blur-3xl" />
        </div>

        {/* Top Phone Caller Identity (Apple / iPhone Incoming Call Layout) */}
        <div className="relative z-10 flex flex-col items-center text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium tracking-wide text-slate-200 backdrop-blur-md">
            <Radio className="h-3 w-3 animate-pulse text-emerald-400" />
            LogiCore Voice • {callSecondsLeft}s
          </span>

          <div className="mt-6 flex h-20 w-20 items-center justify-center rounded-full border border-white/20 bg-gradient-to-br from-[#0071E3] via-[#0EA5E9] to-[#38BDF8] shadow-[0_0_40px_rgba(14,165,233,0.45)]">
            <Truck className="h-9 w-9 text-white" />
          </div>

          <h1 className="mt-5 font-display text-[32px] font-semibold leading-tight tracking-tight text-white">
            Warehouse Dispatch
          </h1>
          <p className="mt-1 text-base font-normal text-slate-300">
            {activeCall.is_test_call
              ? "LogiCore Audio & Ringtone Test"
              : `${activeCall.pickup_warehouse}`}
          </p>

          <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-white/12 bg-white/[0.06] px-4 py-1.5 text-xs text-slate-200 backdrop-blur-md">
            <span className="font-mono font-semibold text-sky-300">
              {activeCall.shipment_tracking_id}
            </span>
            <span>•</span>
            <span>
              {activeCall.pickup_city} → {activeCall.delivery_city}
            </span>
            <span>•</span>
            <span className="font-mono">{activeCall.vehicle_reg}</span>
          </div>

          {ringtoneBlocked && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleEnableSound();
              }}
              className="mt-5 inline-flex animate-pulse items-center gap-2 rounded-full border border-amber-400/50 bg-amber-500/25 px-4 py-2 text-xs font-semibold text-amber-100 backdrop-blur-md"
            >
              <Volume2 className="h-4 w-4" /> Tap screen to unmute ringtone
            </button>
          )}
        </div>

        {/* Bottom Phone Thumb Controls (Classic iPhone Circular Accept / Decline) */}
        <div className="relative z-10 mx-auto w-full max-w-xs space-y-8">
          <div className="flex justify-center">
            <button
              type="button"
              disabled={actionBusy}
              onClick={(e) => {
                e.stopPropagation();
                void handleAnswerCall(true);
              }}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-medium text-slate-200 backdrop-blur-md transition active:scale-95"
            >
              <VolumeX className="h-3.5 w-3.5 text-sky-300" />
              Silent Keypad Mode
            </button>
          </div>

          <div className="flex items-center justify-between px-4">
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleDeclineCall();
                }}
                aria-label="Decline call"
                className="flex h-[74px] w-[74px] items-center justify-center rounded-full bg-[#FF3B30] text-white shadow-[0_12px_30px_rgba(255,59,48,0.5)] transition active:scale-90"
              >
                <PhoneOff className="h-8 w-8" />
              </button>
              <span className="text-xs font-medium text-slate-200">Decline</span>
            </div>

            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleAnswerCall(false);
                }}
                aria-label="Accept call"
                className="relative flex h-[74px] w-[74px] items-center justify-center rounded-full bg-[#34C759] text-white shadow-[0_12px_34px_rgba(52,199,89,0.55)] transition active:scale-90"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-0 animate-ping rounded-full bg-[#34C759]/45 [animation-duration:1.8s]"
                />
                <Phone className="relative h-8 w-8" />
              </button>
              <span className="text-xs font-medium text-slate-200">Accept</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // ACTIVE CONNECTED PHONE CALLER DIALPAD + 6-DIGIT PASSCODE + GPS HANDOFF
  // -------------------------------------------------------------------------
  if (
    session &&
    activeCall &&
    [
      "ANSWERED",
      "AWAITING_DRIVER_RESPONSE",
      "AWAITING_PICKUP_CODE",
      "VERIFYING",
      "VERIFIED",
    ].includes(activeCall.status)
  ) {
    const isCodeStage =
      activeCall.status === "AWAITING_PICKUP_CODE" ||
      activeCall.status === "VERIFYING";
    const isVerified = activeCall.status === "VERIFIED";
    const mins = String(Math.floor(callElapsedSec / 60)).padStart(2, "0");
    const secs = String(callElapsedSec % 60).padStart(2, "0");

    const KEYPAD_KEYS = [
      { d: "1", sub: isCodeStage ? " " : "ACCEPT" },
      { d: "2", sub: isCodeStage ? "ABC" : "REJECT" },
      { d: "3", sub: isCodeStage ? "DEF" : "REPEAT" },
      { d: "4", sub: isCodeStage ? "GHI" : "LANG" },
      { d: "5", sub: isCodeStage ? "JKL" : "HELP" },
      { d: "6", sub: isCodeStage ? "MNO" : "" },
      { d: "7", sub: isCodeStage ? "PQRS" : "" },
      { d: "8", sub: isCodeStage ? "TUV" : "" },
      { d: "9", sub: isCodeStage ? "WXYZ" : "" },
      { d: "*", sub: isCodeStage ? "DEL" : "" },
      { d: "0", sub: "+" },
      { d: "#", sub: isCodeStage ? "OK" : "" },
    ];

    if (!isVerified) {
      return (
        <div className="fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-[radial-gradient(ellipse_at_top,_#12233E_0%,_#080D18_60%,_#03050A_100%)] px-5 pt-8 pb-8 text-white select-none">
          {/* Top Phone Call Header */}
          <div className="mx-auto flex w-full max-w-sm flex-col items-center text-center">
            <div className="flex items-center gap-2 text-xs text-emerald-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              <span className="font-mono tracking-wider tabular-nums">
                {mins}:{secs}
              </span>
              <span className="text-slate-400">•</span>
              <button
                type="button"
                onClick={() => void handleKeypadDigit("4")}
                className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-sky-300 transition active:bg-white/20"
              >
                {selectedLang} ↻
              </button>
            </div>

            <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-white">
              Warehouse Dispatch
            </h1>
            <p className="mt-0.5 font-mono text-xs text-slate-300">
              {activeCall.shipment_tracking_id} • {activeCall.pickup_city} → {activeCall.delivery_city}
            </p>

            {/* Concise Live Voice Subtitle Pill */}
            <div className="mt-3 w-full rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 text-left backdrop-blur-md">
              <p className="line-clamp-3 text-xs leading-relaxed text-slate-100">
                {isCodeStage
                  ? buildPickupPromptScript(selectedLang)
                  : mainScript?.fullText}
              </p>
            </div>

            {callFeedback && (
              <div
                className={`mt-2.5 w-full rounded-xl px-3 py-2 text-xs font-medium ${
                  callFeedback.type === "success"
                    ? "bg-emerald-500/20 text-emerald-200"
                    : callFeedback.type === "error"
                    ? "bg-rose-500/25 text-rose-200"
                    : "bg-sky-500/20 text-sky-100"
                }`}
              >
                {callFeedback.text}
              </div>
            )}

            {/* 6-Digit Pickup Code Dots when AWAITING_PICKUP_CODE */}
            {isCodeStage && (
              <div className="mt-3 w-full space-y-2">
                <div className="flex items-center justify-center gap-2.5">
                  {[0, 1, 2, 3, 4, 5].map((i) => {
                    const ch = otpEntry[i];
                    return (
                      <div
                        key={i}
                        className={`flex h-10 w-9 items-center justify-center rounded-xl border font-mono text-lg font-bold transition ${
                          ch
                            ? "border-sky-400 bg-sky-500/25 text-white"
                            : "border-white/20 bg-white/[0.06] text-slate-500"
                        }`}
                      >
                        {ch ? (revealOtp ? ch : "•") : ""}
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-center gap-4 text-[11px] text-slate-300">
                  <span>{activeCall.attempts_remaining ?? 5} attempts left</span>
                  <button
                    type="button"
                    onClick={() => setRevealOtp((v) => !v)}
                    className="text-sky-300 underline"
                  >
                    {revealOtp ? "Hide" : "Show"}
                  </button>
                  {otpEntry.length === 6 && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleVerifyPickupCode()}
                      className="rounded-full bg-[#34C759] px-3 py-0.5 font-semibold text-white"
                    >
                      Verify
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Center Authentic Circular iOS Phone Dialpad */}
          <div className="mx-auto my-3 grid w-full max-w-[290px] grid-cols-3 place-items-center gap-y-3">
            {KEYPAD_KEYS.map(({ d, sub }) => (
              <button
                key={d}
                type="button"
                disabled={actionBusy}
                onClick={() => void handleKeypadDigit(d)}
                className="flex h-[68px] w-[68px] flex-col items-center justify-center rounded-full bg-white/[0.14] text-white backdrop-blur-md transition duration-75 hover:bg-white/[0.22] active:scale-95 active:bg-white/[0.42] sm:h-[74px] sm:w-[74px]"
              >
                <span className="font-display text-[26px] font-normal leading-none">
                  {d}
                </span>
                {sub && (
                  <span className="mt-0.5 text-[9px] font-semibold tracking-wider text-slate-300">
                    {sub}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Bottom Phone Call Dock: Mute | Red End Call | Repeat/Delete */}
          <div className="mx-auto flex w-full max-w-[280px] items-center justify-between">
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const nextMuted = !voiceMuted;
                  setVoiceMuted(nextMuted);
                  if (nextMuted) {
                    stopVoicePlayback();
                  } else {
                    speakForCall(
                      isCodeStage
                        ? buildPickupPromptScript(selectedLang)
                        : mainScript?.phrases || [],
                      selectedLang,
                      false
                    );
                  }
                }}
                aria-label={voiceMuted ? "Unmute audio" : "Mute audio"}
                className={`flex h-14 w-14 items-center justify-center rounded-full transition active:scale-95 ${
                  voiceMuted
                    ? "bg-white text-slate-900"
                    : "bg-white/[0.16] text-white"
                }`}
              >
                {voiceMuted ? (
                  <VolumeX className="h-6 w-6" />
                ) : (
                  <Volume2 className="h-6 w-6" />
                )}
              </button>
              <span className="text-[11px] text-slate-300">
                {voiceMuted ? "Muted" : "Audio"}
              </span>
            </div>

            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={handleEndCall}
                aria-label="End call"
                className="flex h-[68px] w-[68px] items-center justify-center rounded-full bg-[#FF3B30] text-white shadow-[0_10px_28px_rgba(255,59,48,0.5)] transition active:scale-90"
              >
                <PhoneOff className="h-7 w-7" />
              </button>
              <span className="text-[11px] text-slate-300">End</span>
            </div>

            <div className="flex flex-col items-center gap-1">
              {isCodeStage && otpEntry.length > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => setOtpEntry((prev) => prev.slice(0, -1))}
                    aria-label="Delete digit"
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-white/[0.16] text-white transition active:scale-95"
                  >
                    <Delete className="h-6 w-6" />
                  </button>
                  <span className="text-[11px] text-slate-300">Delete</span>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      speakForCall(
                        isCodeStage
                          ? buildPickupPromptScript(selectedLang)
                          : mainScript?.phrases || [],
                        selectedLang
                      )
                    }
                    aria-label="Repeat prompt"
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-white/[0.16] text-white transition active:scale-95"
                  >
                    <RotateCcw className="h-5 w-5" />
                  </button>
                  <span className="text-[11px] text-slate-300">Repeat</span>
                </>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative min-h-screen bg-[#070B13] px-4 py-6 text-white">
        <SpatialBackdrop />
        <div className="mx-auto max-w-md space-y-4">
          {/* Verified -> Separate Physical Pickup Confirmation & Live GPS (Step 7) */}
          {isVerified && (
            <Card className="border-emerald-400/35 bg-[#0F1626]/95 text-white">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-bold">
                      {activeCall.is_test_call
                        ? "Test Call Completed"
                        : "Shipment Verified Successfully"}
                    </h2>
                    <p className="text-xs text-slate-300">
                      {activeCall.pickup_confirmed
                        ? "Physical pickup confirmed — share live GPS when starting trip."
                        : "Verify the cargo load matches the manifest, then confirm physical pickup."}
                    </p>
                  </div>
                </div>

                {!activeCall.is_test_call && !activeCall.pickup_confirmed && (
                  <Button
                    variant="success"
                    size="lg"
                    className="w-full"
                    disabled={actionBusy}
                    onClick={handleConfirmPickup}
                  >
                    <PackageCheck className="h-5 w-5" /> Confirm Pickup
                  </Button>
                )}

                {(activeCall.pickup_confirmed || activeCall.is_test_call) && (
                  <div className="space-y-3 rounded-2xl border border-white/12 bg-white/[0.04] p-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-sky-300">
                        Live Trip Location Sharing
                      </span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">
                        GPS: {gpsStatus}
                      </span>
                    </div>

                    {gpsError && (
                      <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 p-2.5 text-xs text-amber-200">
                        {gpsError}
                      </div>
                    )}

                    {tabHiddenWarning && (
                      <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 p-2.5 text-xs text-amber-200">
                        Screen locked or tab backgrounded — mobile browsers pause GPS updates in background. Keep this view active while driving.
                      </div>
                    )}

                    {gpsFix && (
                      <div className="space-y-1 rounded-xl bg-emerald-500/10 p-3 font-mono text-xs text-emerald-200">
                        <div>
                          Lat/Lng: {gpsFix.lat}, {gpsFix.lng}
                        </div>
                        <div>
                          Accuracy: ±{gpsFix.accuracy}m • Updated {gpsFix.updatedAt}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col gap-2">
                      <Button
                        variant="primary"
                        size="lg"
                        className="w-full"
                        onClick={handleStartGpsSharing}
                      >
                        <LocateFixed className="h-5 w-5" />
                        {gpsStatus === "ACTIVE"
                          ? "GPS Tracking Active (Refresh Fix)"
                          : "Allow Location Sharing & Start Trip"}
                      </Button>

                      {gpsStatus === "ACTIVE" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleStopGpsSharing}
                          className="border-white/20 bg-white/5 text-white"
                        >
                          Stop Tracking
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                <Button
                  variant="outline"
                  size="sm"
                  className="w-full border-white/15 bg-white/5 text-slate-200"
                  onClick={() => setActiveCall(null)}
                >
                  Return to Driver Standby
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // STANDBY / DEVICE PAIRING SCREEN
  // -------------------------------------------------------------------------
  return (
    <div className="relative min-h-screen px-4 py-6 text-white">
      <SpatialBackdrop />

      <div className="mx-auto max-w-md space-y-5">
        {/* Top Brand Bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0071E3] via-[#0EA5E9] to-[#38BDF8] text-white shadow-lg">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-base font-bold">{BRAND_CONFIG.productName}</p>
              <p className="text-[11px] text-sky-300">LogiCore Voice Connect</p>
            </div>
          </div>

          {session && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                wsState === "CONNECTED"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : wsState === "RECONNECTING"
                  ? "bg-amber-500/20 text-amber-300"
                  : "bg-rose-500/20 text-rose-300"
              }`}
            >
              {wsState === "CONNECTED" ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              {wsState === "CONNECTED"
                ? "Connected"
                : wsState === "RECONNECTING"
                ? "Reconnecting"
                : "Offline"}
            </span>
          )}
        </div>

        {pairingError && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-rose-400/40 bg-rose-500/15 p-4 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{pairingError}</span>
          </div>
        )}

        {/* Pair via QR Token OR Short Code */}
        {!session && (
          <Card className="border-white/12 bg-[#0F1626]/90 text-white">
            <CardContent className="space-y-5 p-6">
              {pairingInfo ? (
                <>
                  <div>
                    <span className="text-[11px] font-semibold tracking-wider text-sky-400 uppercase">
                      Secure Single-Use Pairing Link
                    </span>
                    <h1 className="mt-1 font-display text-2xl font-bold">
                      {pairingInfo.driver_name}
                    </h1>
                    <p className="mt-1 text-xs text-slate-300">
                      {pairingInfo.masked_mobile} • Vehicle{" "}
                      <span className="font-mono font-semibold text-sky-300">
                        {pairingInfo.vehicle_reg}
                      </span>
                    </p>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Preferred Voice Language
                    </label>
                    <SelectNative
                      value={selectedLang}
                      onChange={(e) =>
                        setSelectedLang(e.target.value as DriverLanguage)
                      }
                      className="border-white/15 bg-white/10 text-white"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code} className="bg-slate-900">
                          {l.label} ({l.nativeLabel})
                        </option>
                      ))}
                    </SelectNative>
                  </div>

                  <div className="space-y-2.5">
                    <Button
                      variant="primary"
                      size="lg"
                      className="w-full"
                      disabled={pairingBusy}
                      onClick={handlePairByToken}
                    >
                      <Smartphone className="h-5 w-5" />
                      {pairingBusy
                        ? "Connecting Device..."
                        : "Connect Device & Enable Incoming Calls"}
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full border-white/15 bg-white/5 text-white"
                      onClick={handleTestRingtone}
                    >
                      <Volume2 className="h-4 w-4" /> Test Ringtone Sound
                    </Button>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <div>
                    <span className="text-[11px] font-semibold tracking-wider text-sky-400 uppercase">
                      Driver Mobile Pairing
                    </span>
                    <h1 className="mt-1 font-display text-xl font-bold">
                      Connect Your Phone to LogiCore
                    </h1>
                    <p className="mt-1 text-xs text-slate-300">
                      Scan the QR code from the MacBook dispatch console or enter your 6-digit single-use pairing code below.
                    </p>
                  </div>

                  <Input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value.replace(/[^\d\s]/g, ""))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handlePairByCode();
                      }
                    }}
                    placeholder="Enter 6-digit pairing code (e.g. 482910)"
                    maxLength={8}
                    className="border-white/20 bg-[#171E30] text-center font-mono text-lg tracking-widest text-white placeholder:text-slate-400 focus-visible:bg-[#1E293B] focus-visible:text-white"
                  />

                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    disabled={pairingBusy}
                    onClick={() => void handlePairByCode()}
                  >
                    <Smartphone className="h-5 w-5" />
                    {pairingBusy ? "Connecting Device..." : "Connect Device"}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Connected Driver Standby & Controls */}
        {session && (
          <>
            <Card className="border-white/12 bg-[#0F1626]/90 text-white">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold tracking-wider text-emerald-400 uppercase">
                      Device Paired &amp; Ready
                    </span>
                    <h1 className="mt-0.5 font-display text-xl font-bold">
                      {session.driverName}
                    </h1>
                    <p className="text-xs text-slate-300">
                      {session.maskedMobile} • Vehicle{" "}
                      <span className="font-mono font-semibold text-sky-300">
                        {session.vehicleReg}
                      </span>
                    </p>
                  </div>
                  <PhoneCall className="h-6 w-6 text-sky-400" />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Preferred Automated Voice Language
                  </label>
                  <SelectNative
                    value={selectedLang}
                    onChange={(e) => {
                      const next = e.target.value as DriverLanguage;
                      setSelectedLang(next);
                      void syncCapabilities(session, { preferred_language: next });
                    }}
                    className="border-white/15 bg-white/10 text-white"
                  >
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code} className="bg-slate-900">
                        {l.label} ({l.nativeLabel})
                      </option>
                    ))}
                  </SelectNative>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    variant={soundEnabled ? "success" : "primary"}
                    size="sm"
                    onClick={handleEnableSound}
                  >
                    <Volume2 className="h-4 w-4" />
                    {soundEnabled ? "Sound Enabled" : "Enable Sound"}
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleTestRingtone}
                    className="border-white/15 bg-white/5 text-white"
                  >
                    <PhoneCall className="h-4 w-4" /> Test Ringtone
                  </Button>

                  <Button
                    variant={pushEnabled ? "success" : "outline"}
                    size="sm"
                    onClick={handleEnableNotifications}
                    className={
                      pushEnabled
                        ? ""
                        : "col-span-2 border-white/15 bg-white/5 text-white"
                    }
                  >
                    {pushEnabled ? (
                      <>
                        <Bell className="h-4 w-4" /> Push Alerts Active
                      </>
                    ) : (
                      <>
                        <BellOff className="h-4 w-4" /> Enable Notifications
                      </>
                    )}
                  </Button>

                  {pushEnabled && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleEnableNotifications}
                      className="border-white/15 bg-white/5 text-white"
                    >
                      Refresh Push
                    </Button>
                  )}
                </div>

                {pushNote && (
                  <p className="rounded-xl bg-white/[0.06] p-3 text-xs text-slate-300">
                    {pushNote}
                  </p>
                )}

                <div className="rounded-2xl border border-sky-400/25 bg-sky-500/10 p-3.5 text-xs text-sky-100">
                  <p className="font-semibold">Waiting for Incoming Calls</p>
                  <p className="mt-1 text-sky-200/80">
                    Keep this screen foregrounded for instant audible ringing when dispatch clicks{" "}
                    <strong>Initiate Driver Call</strong>. Background push alerts require HTTPS &amp; Add to Home Screen on iOS.
                  </p>
                </div>

                {/* Explicit Consent Live Phone GPS Stream -> Dashboard Map */}
                <div className="space-y-2.5 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-emerald-200">
                      Live Phone GPS Location
                    </span>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white">
                      {gpsStatus}
                    </span>
                  </div>

                  {gpsError && (
                    <p className="text-[11px] text-amber-200">{gpsError}</p>
                  )}

                  {gpsFix && (
                    <div className="rounded-xl bg-black/25 p-2.5 font-mono text-[11px] text-emerald-200">
                      <div>
                        Live Pin: {gpsFix.lat}, {gpsFix.lng} (±{gpsFix.accuracy}m)
                      </div>
                      <div>Synced to Dashboard Map at {gpsFix.updatedAt}</div>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Button
                      variant="success"
                      size="sm"
                      className="flex-1"
                      onClick={handleStartGpsSharing}
                    >
                      <LocateFixed className="h-4 w-4" />
                      {gpsStatus === "ACTIVE"
                        ? "Refresh & Stream GPS"
                        : "Share Live Location"}
                    </Button>
                    {gpsStatus === "ACTIVE" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleStopGpsSharing}
                        className="border-white/20 bg-white/5 text-white"
                      >
                        Stop
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Diagnostics & Platform Honesty Panel */}
            <Card className="border-white/10 bg-[#0B101D]/85 text-white">
              <CardContent className="space-y-2.5 p-4 text-xs">
                <div className="flex items-center justify-between font-semibold text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    Mobile Device Diagnostics
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setStoredDriverSession(null);
                      setSession(null);
                    }}
                    className="text-[11px] text-rose-300 hover:underline"
                  >
                    Unpair Device
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg bg-white/[0.05] px-3 py-2">
                    WebSocket: <strong>{wsState}</strong>
                  </div>
                  <div className="rounded-lg bg-white/[0.05] px-3 py-2">
                    HTTPS Context:{" "}
                    <strong>{isSecureCtx ? "Yes (Secure)" : "HTTP Only"}</strong>
                  </div>
                  <div className="rounded-lg bg-white/[0.05] px-3 py-2">
                    TTS Voices: <strong>{voicesList.length} detected</strong>
                  </div>
                  <div className="rounded-lg bg-white/[0.05] px-3 py-2">
                    {selectedLang} Voice:{" "}
                    <strong>
                      {voiceAvailableForLang
                        ? matchedVoiceName?.slice(0, 18) || "Available"
                        : "Text Fallback"}
                    </strong>
                  </div>
                </div>

                {!isSecureCtx && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                    <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      On plain HTTP LAN links, mobile browsers block GPS and Push notifications. Use the HTTPS link shown on MacBook for full GPS + Push.
                    </span>
                  </div>
                )}

                <div className="flex items-start gap-2 rounded-xl bg-white/[0.04] p-2.5 text-[11px] text-slate-400">
                  <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <span>
                    iPhone setup: open the HTTPS link in Safari, tap Share →{" "}
                    <strong className="text-slate-200">Add to Home Screen</strong>, launch from the Home Screen icon, then tap Enable Sound &amp; Enable Notifications.
                  </span>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
