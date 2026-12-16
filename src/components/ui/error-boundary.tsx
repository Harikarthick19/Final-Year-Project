"use client";

import * as React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  children: React.ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || "Unexpected rendering error" };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/60 p-8 text-center dark:border-red-900 dark:bg-red-950/30">
          <AlertTriangle className="mb-2 h-8 w-8 text-[#DC2626]" />
          <h3 className="font-display text-base font-semibold text-[#101828] dark:text-white">
            {this.props.fallbackTitle ?? "Module failed to render"}
          </h3>
          <p className="mt-1 max-w-md text-xs text-[#64748B] dark:text-slate-400">
            {this.state.message}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => this.setState({ hasError: false, message: "" })}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Module
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
