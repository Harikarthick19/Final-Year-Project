"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { AuthBackgroundVideo } from "@/components/auth/AuthBackgroundVideo";

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState("");
  const [sent, setSent] = React.useState(false);

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-8 text-white">
      <AuthBackgroundVideo variant="team" />

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative z-10 w-full max-w-md rounded-3xl border border-white/15 bg-[#080C15]/82 p-7 shadow-2xl backdrop-blur-3xl sm:p-8"
      >
        <span className="text-[11px] font-semibold tracking-widest text-sky-400 uppercase">
          Password Recovery
        </span>
        <h1 className="mt-1 font-display text-xl font-bold text-white">
          Reset password
        </h1>
        <p className="mt-2 text-xs text-slate-300">
          Enter your corporate email to receive a reset link.
        </p>

        <div className="mt-6 space-y-4">
          {sent ? (
            <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/15 p-4 text-xs text-emerald-200">
              <div className="flex items-center gap-2 font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" /> Reset Link Dispatched (Demo)
              </div>
              <p className="mt-1.5 text-emerald-100/90">
                If <span className="font-mono">{email}</span> is registered, a reset link has been logged.
              </p>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSent(true);
              }}
              className="space-y-4"
            >
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@logicore.example"
                  className="h-11 w-full rounded-xl border border-white/15 bg-white/[0.07] pr-4 pl-10 text-sm text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0071E3] via-[#0EA5E9] to-[#38BDF8] text-sm font-semibold text-white shadow-lg transition hover:-translate-y-0.5"
              >
                <Mail className="h-4 w-4" /> Send Reset Link
              </button>
            </form>
          )}

          <Link
            href="/login"
            className="flex items-center justify-center gap-1.5 pt-1 text-xs text-sky-300 hover:text-sky-200 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
