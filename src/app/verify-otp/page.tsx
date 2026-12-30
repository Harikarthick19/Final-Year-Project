"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, KeyRound, ShieldCheck } from "lucide-react";
import { AuthBackgroundVideo } from "@/components/auth/AuthBackgroundVideo";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function VerifyAdminOtpPage() {
  const router = useRouter();
  const verifyAuthMfa = useLogisticsStore((s) => s.verifyAuthMfa);
  const [code, setCode] = React.useState("482910");
  const [error, setError] = React.useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyAuthMfa(code)) {
      router.push("/admin/dashboard");
    } else {
      setError("Enter a 4 to 6 digit MFA code.");
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-8 text-white">
      <AuthBackgroundVideo variant="team" />

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative z-10 w-full max-w-md rounded-3xl border border-white/15 bg-[#080C15]/82 p-7 shadow-2xl backdrop-blur-3xl sm:p-8"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/20 text-sky-300">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold tracking-widest text-sky-400 uppercase">
              MFA Verification
            </span>
            <h1 className="font-display text-xl font-bold text-white">
              Enter security code
            </h1>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-300">
          Enter any 4–6 digit code (e.g. <span className="font-mono text-sky-300">482910</span>).
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            maxLength={6}
            aria-label="MFA code"
            className="h-14 w-full rounded-2xl border border-white/15 bg-white/[0.07] text-center font-mono text-2xl font-bold tracking-[0.45em] text-white focus:border-sky-400 focus:outline-none"
          />
          {error && <p className="text-xs text-rose-400">{error}</p>}
          <button
            type="submit"
            className="relative flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-[#0071E3] via-[#0EA5E9] to-[#38BDF8] text-sm font-semibold text-white shadow-lg transition hover:-translate-y-0.5"
          >
            <ShieldCheck className="h-4 w-4" /> Verify & Open Dashboard
          </button>
          <Link
            href="/login"
            className="flex items-center justify-center gap-1.5 pt-1 text-xs text-slate-300 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Team Sign In
          </Link>
        </form>
      </motion.div>
    </div>
  );
}
