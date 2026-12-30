"use client";

import * as React from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { Package, Radio } from "lucide-react";

/**
 * Interactive 3D Isometric Glass Parcel Cube with orbiting GPS radar ring.
 * Responds smoothly to cursor movement while gently rotating in 3D space.
 */
export function ParcelCube3D() {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const springX = useSpring(pointerX, { stiffness: 120, damping: 18 });
  const springY = useSpring(pointerY, { stiffness: 120, damping: 18 });

  const tiltX = useTransform(springY, [-1, 1], [18, -18]);
  const tiltY = useTransform(springX, [-1, 1], [-22, 22]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerX.set(nx);
    pointerY.set(ny);
  };

  const handleMouseLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const half = 48; // 96px cube

  const faceBase =
    "absolute inset-0 flex items-center justify-center rounded-2xl border border-sky-300/45 bg-gradient-to-br from-white/25 via-sky-400/15 to-cyan-500/10 backdrop-blur-md shadow-[inset_0_0_24px_rgba(125,211,252,0.22)]";

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative flex h-44 w-44 items-center justify-center select-none"
      style={{ perspective: 900 }}
    >
      {/* Volumetric ambient glow */}
      <div
        aria-hidden="true"
        className="absolute h-32 w-32 rounded-full bg-sky-400/30 blur-2xl"
      />

      {/* Orbiting 3D GPS Signal Ring */}
      <motion.div
        aria-hidden="true"
        animate={{ rotateZ: 360 }}
        transition={{ duration: 14, repeat: Infinity, ease: "linear" }}
        style={{ transform: "rotateX(70deg) rotateY(-12deg)" }}
        className="pointer-events-none absolute h-40 w-40 rounded-full border border-dashed border-sky-300/50"
      >
        <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-cyan-300 shadow-[0_0_14px_#67E8F9]" />
      </motion.div>

      {/* Interactive 3D Cube */}
      <motion.div
        style={{
          rotateX: tiltX,
          rotateY: tiltY,
          transformStyle: "preserve-3d",
        }}
        className="relative h-24 w-24"
      >
        <motion.div
          animate={{
            rotateY: [0, 360],
            rotateX: [-18, -10, -18],
            y: [0, -7, 0],
          }}
          transition={{
            rotateY: { duration: 18, repeat: Infinity, ease: "linear" },
            rotateX: { duration: 5, repeat: Infinity, ease: "easeInOut" },
            y: { duration: 4, repeat: Infinity, ease: "easeInOut" },
          }}
          style={{ transformStyle: "preserve-3d" }}
          className="relative h-full w-full"
        >
          {/* Front */}
          <div className={faceBase} style={{ transform: `translateZ(${half}px)` }}>
            <Package className="h-9 w-9 text-white drop-shadow-[0_4px_12px_rgba(56,189,248,0.8)]" />
          </div>
          {/* Back */}
          <div
            className={faceBase}
            style={{ transform: `rotateY(180deg) translateZ(${half}px)` }}
          >
            <Radio className="h-8 w-8 text-sky-200" />
          </div>
          {/* Right */}
          <div
            className={faceBase}
            style={{ transform: `rotateY(90deg) translateZ(${half}px)` }}
          >
            <div className="h-2.5 w-10 rounded-full bg-sky-300/60" />
          </div>
          {/* Left */}
          <div
            className={faceBase}
            style={{ transform: `rotateY(-90deg) translateZ(${half}px)` }}
          >
            <div className="h-2.5 w-10 rounded-full bg-cyan-300/60" />
          </div>
          {/* Top */}
          <div
            className={faceBase}
            style={{ transform: `rotateX(90deg) translateZ(${half}px)` }}
          >
            <div className="h-4 w-4 rounded-md border border-white/60 bg-sky-300/40" />
          </div>
          {/* Bottom */}
          <div
            className={faceBase}
            style={{ transform: `rotateX(-90deg) translateZ(${half}px)` }}
          />
        </motion.div>
      </motion.div>
    </div>
  );
}
