"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { ShieldCheck } from "lucide-react";

/**
 * 3D Multi-Axis Orbital Logistics Gyroscope for Team Command Sign In.
 */
export function OrbitalCore3D() {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-56 w-56 items-center justify-center select-none sm:h-64 sm:w-64"
      style={{ perspective: 1000 }}
    >
      {/* Ambient core glow */}
      <div className="absolute h-40 w-40 rounded-full bg-[#0071E3]/30 blur-3xl" />

      {/* Outer Ring 1 */}
      <motion.div
        animate={{ rotateX: [62, 62], rotateY: [0, 360], rotateZ: [15, 15] }}
        transition={{ rotateY: { duration: 16, repeat: Infinity, ease: "linear" } }}
        style={{ transformStyle: "preserve-3d" }}
        className="absolute h-52 w-52 rounded-full border border-sky-400/40 shadow-[0_0_25px_rgba(56,189,248,0.2)] sm:h-60 sm:w-60"
      >
        <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-sky-300 shadow-[0_0_16px_#38BDF8]" />
      </motion.div>

      {/* Mid Ring 2 */}
      <motion.div
        animate={{ rotateX: [-48, -48], rotateY: [360, 0], rotateZ: [-25, -25] }}
        transition={{ rotateY: { duration: 12, repeat: Infinity, ease: "linear" } }}
        style={{ transformStyle: "preserve-3d" }}
        className="absolute h-40 w-40 rounded-full border border-emerald-400/45 shadow-[0_0_25px_rgba(52,211,153,0.2)] sm:h-48 sm:w-48"
      >
        <span className="absolute right-0 top-1/2 h-2.5 w-2.5 -translate-y-1/2 translate-x-1/2 rounded-full bg-emerald-300 shadow-[0_0_14px_#34D399]" />
      </motion.div>

      {/* Inner Ring 3 */}
      <motion.div
        animate={{ rotateX: [24, 24], rotateZ: [0, 360] }}
        transition={{ rotateZ: { duration: 9, repeat: Infinity, ease: "linear" } }}
        style={{ transformStyle: "preserve-3d" }}
        className="absolute h-28 w-28 rounded-full border border-dashed border-white/35 sm:h-32 sm:w-32"
      />

      {/* Glowing 3D Core Sphere */}
      <motion.div
        animate={{ scale: [1, 1.07, 1] }}
        transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
        className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-white/30 bg-gradient-to-br from-[#0071E3]/80 via-sky-500/50 to-emerald-400/60 shadow-[0_0_40px_rgba(14,165,233,0.65)] backdrop-blur-xl"
      >
        <ShieldCheck className="h-7 w-7 text-white" />
      </motion.div>
    </div>
  );
}
