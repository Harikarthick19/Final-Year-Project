"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import type { LogisticsMapProps } from "@/components/maps/LogisticsMap";

export const DynamicLogisticsMap = dynamic<LogisticsMapProps>(
  () => import("@/components/maps/LogisticsMap"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[480px] w-full flex-col items-center justify-center rounded-2xl border border-[#E5E5EA] bg-[#EAECEF] p-6 dark:border-[#2A2D34] dark:bg-[#1A1C20]">
        <Skeleton className="h-full w-full rounded-xl" />
      </div>
    ),
  }
);
