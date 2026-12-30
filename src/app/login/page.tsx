"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Truck,
} from "lucide-react";
import { apiFetch, setStoredAccessToken } from "@/adapters/liveApiClient";
import { AuthBackgroundVideo } from "@/components/auth/AuthBackgroundVideo";
import { OrbitalCore3D } from "@/components/ui/orbital-core-3d";
import { BRAND_CONFIG } from "@/config/brand";
import { useLogisticsStore } from "@/stores/logisticsStore";

interface MembershipSummary {
  membership_id: string;
  organization_id: string;
  organization_name: string;
  role: string;
}

export default function LoginPage() {
  const router = useRouter();
  const loginStore = useLogisticsStore((s) => s.login);
  const integrationMode = useLogisticsStore((s) => s.integrationMode);

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  // MFA + Multi-company verification step when backend API responds
  const [mfaToken, setMfaToken] = React.useState<string | null>(null);
  const [mfaCode, setMfaCode] = React.useState("");
  const [memberships, setMemberships] = React.useState<MembershipSummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = React.useState<string>("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (integrationMode === "simulation") {
      const displayName = email.split("@")[0]?.replace(/[._]/g, " ") || "Operator";
      loginStore({ email, name: displayName, role: "OPERATIONS_MANAGER" });
      router.push("/verify-otp");
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch<{
        mfa_required: boolean;
        mfa_token?: string;
        access_token?: string;
        is_platform_super_admin?: boolean;
        active_organization_id?: string | null;
        memberships?: MembershipSummary[];
        user?: { full_name: string; email: string; is_platform_super_admin: boolean };
      }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      if (res.mfa_required && res.mfa_token) {
        setMfaToken(res.mfa_token);
        const list = res.memberships || [];
        setMemberships(list);
        if (list[0]) setSelectedOrgId(list[0].organization_id);
        return;
      }

      if (res.access_token && res.user) {
        setStoredAccessToken(res.access_token);
        if (res.user.is_platform_super_admin && (!res.memberships || res.memberships.length === 0)) {
          router.push("/platform");
        } else {
          router.push("/admin/dashboard");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaToken) return;
    setError("");
    setBusy(true);
    try {
      const res = await apiFetch<{
        access_token: string;
        user: { is_platform_super_admin: boolean };
        memberships: MembershipSummary[];
      }>("/api/auth/mfa/verify", {
        method: "POST",
        body: JSON.stringify({
          mfa_token: mfaToken,
          code: mfaCode,
          organization_id: selectedOrgId || null,
        }),
      });
      setStoredAccessToken(res.access_token);
      if (res.user.is_platform_super_admin && res.memberships.length === 0) {
        router.push("/platform");
      } else {
        router.push("/admin/dashboard");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "MFA verification failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden text-white lg:flex-row">
      <AuthBackgroundVideo variant="team" />

      <section className="relative z-10 flex flex-1 flex-col justify-between p-6 sm:p-10 lg:p-12">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/25 bg-white/10 backdrop-blur-md">
              <Truck className="h-4.5 w-4.5 text-sky-300" />
            </div>
            <span className="font-display text-base font-bold tracking-tight text-white">
              {BRAND_CONFIG.productName}
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-white/20 lg:hidden"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Customer Portal
          </Link>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="my-8 flex flex-col items-center justify-center text-center lg:my-0"
        >
          <OrbitalCore3D />
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Operations &amp; Dispatch
          </h1>
          <p className="mt-1.5 max-w-xs text-xs text-slate-300 sm:text-sm">
            {BRAND_CONFIG.shortTagline}
          </p>
        </motion.div>

        <div className="hidden items-center justify-between text-xs text-slate-300/80 lg:flex">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 font-medium text-white backdrop-blur-md transition hover:border-white/35 hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Customer Tracking Portal
          </Link>
          <span>v{BRAND_CONFIG.version}</span>
        </div>
      </section>

      <motion.aside
        initial={{ opacity: 0, x: 28 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.4 }}
        className="relative z-10 flex w-full flex-col justify-center border-t border-white/15 bg-[#080C15]/82 p-6 backdrop-blur-3xl sm:p-10 lg:w-[460px] lg:shrink-0 lg:border-t-0 lg:border-l xl:w-[500px]"
      >
        <div className="mx-auto w-full max-w-sm">
          <div>
            <span className="text-[11px] font-semibold tracking-widest text-sky-400 uppercase">
              {mfaToken ? "Multi-Factor Verification" : "Authorized Employee Access"}
            </span>
            <h2 className="mt-1 font-display text-2xl font-bold text-white">
              {mfaToken ? "Verify Authenticator Code" : "Sign in"}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {mfaToken
                ? "Select your verified company membership and enter your TOTP code."
                : "Your active company memberships and warehouse permissions are resolved server-side after login."}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {error}
            </div>
          )}

          {!mfaToken ? (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4 text-sm">
              <div>
                <label htmlFor="login-email" className="mb-1.5 block text-xs font-medium text-slate-300">
                  Work Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="h-10 w-full rounded-xl border border-white/15 bg-white/[0.06] pr-3 pl-9 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:bg-white/[0.1] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="login-password" className="text-xs font-medium text-slate-300">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-xs text-sky-300 hover:text-sky-200 hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="h-10 w-full rounded-xl border border-white/15 bg-white/[0.06] pr-10 pl-9 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:bg-white/[0.1] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="relative flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-[#0071E3] via-[#0EA5E9] to-[#38BDF8] font-semibold text-white shadow-[0_12px_30px_-8px_rgba(14,165,233,0.75)] transition-transform duration-200 hover:-translate-y-0.5 disabled:opacity-60"
              >
                <span>{busy ? "Authenticating..." : "Sign In"}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              {integrationMode === "simulation" && (
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-[11px] text-amber-200">
                  <div className="font-semibold">Simulation Mode Active</div>
                  <p className="mt-1 text-amber-100/80">
                    For real server-backed RBAC, switch <code>NEXT_PUBLIC_INTEGRATION_MODE=&quot;api&quot;</code> and sign in with an invited account.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail("nithish@logicore.example");
                      setPassword("DemoPass!2026");
                    }}
                    className="mt-2 inline-flex rounded-lg border border-amber-300/35 bg-amber-500/20 px-2.5 py-1 font-medium text-amber-100 hover:bg-amber-500/30"
                  >
                    Fill Dev Simulation Credentials
                  </button>
                </div>
              )}
            </form>
          ) : (
            <form onSubmit={handleMfaSubmit} className="mt-6 space-y-4 text-sm">
              {memberships.length > 1 && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Select Verified Company
                  </label>
                  <div className="space-y-1.5">
                    {memberships.map((m) => (
                      <button
                        key={m.membership_id}
                        type="button"
                        onClick={() => setSelectedOrgId(m.organization_id)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs ${
                          selectedOrgId === m.organization_id
                            ? "border-sky-400 bg-sky-500/20 text-white"
                            : "border-white/10 bg-white/[0.04] text-slate-300"
                        }`}
                      >
                        <span className="flex items-center gap-2 font-medium">
                          <Building2 className="h-3.5 w-3.5 text-sky-300" />
                          {m.organization_name}
                        </span>
                        <span className="text-[10px] text-sky-300">{m.role}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="mfa-code" className="mb-1.5 block text-xs font-medium text-slate-300">
                  6-Digit MFA Code
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    id="mfa-code"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="123456"
                    maxLength={6}
                    required
                    className="h-11 w-full rounded-xl border border-white/15 bg-white/[0.06] pr-3 pl-9 font-mono text-base tracking-widest text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0071E3] via-[#0EA5E9] to-[#38BDF8] font-semibold text-white"
              >
                {busy ? "Verifying..." : "Verify & Enter Workspace"}
              </button>
            </form>
          )}
        </div>
      </motion.aside>
    </div>
  );
}
