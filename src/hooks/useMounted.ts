"use client";

import * as React from "react";

const emptySubscribe = () => () => {};

/**
 * Hydration-safe mount hook using React's useSyncExternalStore.
 */
export function useMounted(): boolean {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}
