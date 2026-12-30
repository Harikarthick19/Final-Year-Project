"use client";

import * as React from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import { cn } from "@/lib/utils";

interface Tilt3DProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  spotlightColor?: string;
  onClick?: () => void;
}

export function Tilt3D({
  children,
  className,
  maxTilt = 7,
  spotlightColor = "rgba(56, 189, 248, 0.18)",
  onClick,
}: Tilt3DProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);

  const sx = useSpring(mx, { stiffness: 240, damping: 24 });
  const sy = useSpring(my, { stiffness: 240, damping: 24 });

  const rotateX = useTransform(sy, [0, 1], [maxTilt, -maxTilt]);
  const rotateY = useTransform(sx, [0, 1], [-maxTilt, maxTilt]);
  const spotX = useTransform(sx, (v) => `${v * 100}%`);
  const spotY = useTransform(sy, (v) => `${v * 100}%`);
  const spotlight = useMotionTemplate`radial-gradient(360px circle at ${spotX} ${spotY}, ${spotlightColor}, transparent 70%)`;

  return (
    <div style={{ perspective: 1100 }} className="h-full w-full">
      <motion.div
        ref={ref}
        onClick={onClick}
        onMouseMove={(e) => {
          const rect = ref.current?.getBoundingClientRect();
          if (!rect || !rect.width || !rect.height) return;
          mx.set((e.clientX - rect.left) / rect.width);
          my.set((e.clientY - rect.top) / rect.height);
        }}
        onMouseLeave={() => {
          mx.set(0.5);
          my.set(0.5);
        }}
        whileHover={{ y: -4 }}
        style={{
          rotateX,
          rotateY,
          transformStyle: "preserve-3d",
        }}
        className={cn(
          "group relative h-full transform-gpu will-change-transform",
          onClick && "cursor-pointer",
          className
        )}
      >
        <motion.div
          aria-hidden="true"
          style={{ background: spotlight }}
          className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        />
        {children}
      </motion.div>
    </div>
  );
}
