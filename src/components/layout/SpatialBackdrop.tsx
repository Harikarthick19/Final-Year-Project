"use client";

import * as React from "react";

/**
 * Lightweight 3D Spatial Backdrop using static GPU-friendly radial gradients
 * and CSS perspective horizon grid to keep navigation & scrolling ultra-responsive.
 */
export function SpatialBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      {/* Subtle architectural grid */}
      <div className="spatial-grid-overlay absolute inset-0 opacity-65" />

      {/* 3D Perspective Horizon Floor Plane */}
      <div
        className="absolute inset-x-0 bottom-0 h-[55vh] overflow-hidden opacity-45 dark:opacity-55"
        style={{ perspective: "650px" }}
      >
        <div
          className="h-[200%] w-full origin-bottom"
          style={{
            transform: "rotateX(68deg) translateZ(0)",
            backgroundImage:
              "linear-gradient(to right, rgba(56,189,248,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.22) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
            maskImage:
              "linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 72%)",
            WebkitMaskImage:
              "linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 72%)",
          }}
        />
      </div>

      {/* Static radial glow gradients (zero per-frame blur repaint cost) */}
      <div
        className="absolute -top-40 -left-24 h-[540px] w-[540px] rounded-full opacity-70 dark:opacity-80"
        style={{
          background:
            "radial-gradient(circle, rgba(14,165,233,0.22) 0%, rgba(14,165,233,0) 70%)",
        }}
      />

      <div
        className="absolute -right-28 -bottom-36 h-[520px] w-[520px] rounded-full opacity-70 dark:opacity-75"
        style={{
          background:
            "radial-gradient(circle, rgba(16,185,129,0.18) 0%, rgba(99,102,241,0.12) 40%, rgba(16,185,129,0) 72%)",
        }}
      />

      <div className="absolute top-16 right-12 hidden h-64 w-64 rounded-full border border-sky-400/15 dark:border-sky-400/10 xl:block" />
    </div>
  );
}
