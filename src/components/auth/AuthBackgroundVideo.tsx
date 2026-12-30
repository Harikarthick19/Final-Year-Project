"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface AuthBackgroundVideoProps {
  variant?: "team" | "customer";
}

export function AuthBackgroundVideo({
  variant = "team",
}: AuthBackgroundVideoProps) {
  const isCustomer = variant === "customer";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#060911] select-none"
    >
      <video
        key={isCustomer ? "customer-video" : "team-video"}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        className={cn(
          "h-full w-full scale-[1.03] object-cover transition-opacity duration-700",
          isCustomer
            ? "blur-[3px] brightness-[0.62] saturate-[1.08]"
            : "blur-[2px] brightness-[0.68] saturate-[1.1] contrast-[1.06]"
        )}
      >
        <source
          src={
            isCustomer
              ? "/videos/customer-delivery-bg.mp4"
              : "/videos/team-logistics-bg.mp4"
          }
          type="video/mp4"
        />
      </video>

      {isCustomer ? (
        <>
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/60 via-[#081326]/45 to-slate-950/75" />
          <div className="absolute left-1/2 top-1/3 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-400/20 blur-[120px]" />
        </>
      ) : (
        <>
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/55 via-slate-950/40 to-[#060A13]/85" />
          <div className="absolute left-1/4 top-1/2 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#0071E3]/20 blur-[120px]" />
        </>
      )}
    </div>
  );
}
