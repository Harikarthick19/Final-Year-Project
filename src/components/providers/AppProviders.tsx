"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { useLogisticsStore } from "@/stores/logisticsStore";

interface ThemeContextValue {
  theme: "light" | "dark";
  toggleTheme: () => void;
  setTheme: (theme: "light" | "dark") => void;
}

const ThemeContext = React.createContext<ThemeContextValue>({
  theme: "light",
  toggleTheme: () => {},
  setTheme: () => {},
});

export function useTheme() {
  return React.useContext(ThemeContext);
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const [theme, setThemeState] = React.useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "dark";
    const saved = localStorage.getItem("logicore-theme");
    return saved === "light" ? "light" : "dark";
  });
  const simulationRunning = useLogisticsStore((s) => s.simulationRunning);
  const simulationSpeed = useLogisticsStore((s) => s.simulationSpeed);
  const tickGpsSimulation = useLogisticsStore((s) => s.tickGpsSimulation);

  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const setTheme = React.useCallback((next: "light" | "dark") => {
    setThemeState(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("logicore-theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
    }
  }, []);

  const toggleTheme = React.useCallback(() => {
    setTheme(theme === "light" ? "dark" : "light");
  }, [theme, setTheme]);

  // Deterministic GPS movement simulation loop
  React.useEffect(() => {
    if (!simulationRunning) return;
    const intervalMs = Math.max(1200, Math.round(3500 / simulationSpeed));
    const timer = window.setInterval(() => {
      tickGpsSimulation();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [simulationRunning, simulationSpeed, tickGpsSimulation]);

  // Cross-tab synchronization so admin & customer tracking tabs reflect updates in real time
  React.useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === "logicore-state-v3") {
        useLogisticsStore.persist.rehydrate();
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
        <TooltipProvider delayDuration={250}>{children}</TooltipProvider>
      </ThemeContext.Provider>
    </QueryClientProvider>
  );
}
