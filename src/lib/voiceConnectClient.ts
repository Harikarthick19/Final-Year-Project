"use client";

import { getStoredAccessToken, setStoredAccessToken } from "@/adapters/liveApiClient";

const DRIVER_SESSION_KEY = "logicore_voice_driver_session_v1";

export interface StoredDriverSession {
  deviceId: string;
  deviceSessionToken: string;
  driverId: string;
  driverName: string;
  maskedMobile: string;
  vehicleReg: string;
  preferredLanguage: string;
  vapidPublicKey?: string;
  sessionExpiresAt: string;
}

export function getApiBase(): string {
  // Always use relative /api/... on the current Next/Proxy origin so both HTTP (:3000)
  // and HTTPS (:3443) work seamlessly without CORS or mixed-content errors.
  return "";
}

export function getVoiceWsUrl(path: string): string {
  if (typeof window === "undefined") return "";
  const isHttps = window.location.protocol === "https:";
  const wsProto = isHttps ? "wss:" : "ws:";
  // If using HTTPS dev proxy (:3443) or tunnel, upgrade WS over the same origin host.
  if (isHttps || (window.location.port && window.location.port !== "3000")) {
    return `${wsProto}//${window.location.host}${path}`;
  }
  const backendPort = process.env.NEXT_PUBLIC_BACKEND_PORT || "8000";
  return `${wsProto}//${window.location.hostname}:${backendPort}${path}`;
}

export async function ensureAdminVoiceToken(): Promise<string> {
  const existing = getStoredAccessToken();
  if (existing) return existing;

  const res = await fetch("/api/voice-connect/operator-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Operator bridge unavailable" }));
    throw new Error(err.detail || "Unable to acquire admin Voice Connect session");
  }
  const data = (await res.json()) as { access_token: string };
  setStoredAccessToken(data.access_token);
  return data.access_token;
}

export async function adminVoiceFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  let token = await ensureAdminVoiceToken();
  const makeRequest = (authToken: string) =>
    fetch(`${getApiBase()}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
        ...(options.headers as Record<string, string> | undefined),
      },
      cache: "no-store",
    });

  let res = await makeRequest(token);
  if (res.status === 401) {
    setStoredAccessToken(null);
    token = await ensureAdminVoiceToken();
    res = await makeRequest(token);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || `Voice Connect error ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function getStoredDriverSession(): StoredDriverSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DRIVER_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDriverSession;
    if (!parsed?.deviceSessionToken || !parsed?.driverId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setStoredDriverSession(session: StoredDriverSession | null): void {
  if (typeof window === "undefined") return;
  if (!session) {
    window.localStorage.removeItem(DRIVER_SESSION_KEY);
    return;
  }
  window.localStorage.setItem(DRIVER_SESSION_KEY, JSON.stringify(session));
}

export async function driverVoiceFetch<T>(
  path: string,
  sessionToken: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${getApiBase()}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${sessionToken}`,
      ...(options.headers as Record<string, string> | undefined),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || `Device API error ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}
