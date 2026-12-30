import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => (
  <input
    type={type}
    className={cn(
      "flex h-10 w-full rounded-xl border border-slate-200/90 bg-white/85 px-3.5 py-2 text-sm text-[#0F172A] shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-md transition-all placeholder:text-slate-400 focus-visible:border-[#0071E3] focus-visible:bg-white focus-visible:text-[#0F172A] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071E3]/15 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-[#171E30]/92 dark:text-[#F8FAFC] dark:placeholder:text-slate-400/75 dark:focus-visible:border-[#38BDF8] dark:focus-visible:bg-[#1B2438] dark:focus-visible:text-white dark:focus-visible:ring-[#38BDF8]/20",
      className
    )}
    ref={ref}
    {...props}
  />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    className={cn(
      "flex min-h-[88px] w-full rounded-xl border border-slate-200/90 bg-white/85 px-3.5 py-2.5 text-sm text-[#0F172A] shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-md transition-all placeholder:text-slate-400 focus-visible:border-[#0071E3] focus-visible:bg-white focus-visible:text-[#0F172A] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071E3]/15 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-[#171E30]/92 dark:text-[#F8FAFC] dark:placeholder:text-slate-400/75 dark:focus-visible:border-[#38BDF8] dark:focus-visible:bg-[#1B2438] dark:focus-visible:text-white dark:focus-visible:ring-[#38BDF8]/20",
      className
    )}
    ref={ref}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const SelectNative = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    className={cn(
      "flex h-10 w-full rounded-xl border border-slate-200/90 bg-white/85 px-3.5 py-2 text-sm text-[#0F172A] shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-md transition-all focus-visible:border-[#0071E3] focus-visible:bg-white focus-visible:text-[#0F172A] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071E3]/15 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-[#171E30]/92 dark:text-[#F8FAFC] dark:focus-visible:border-[#38BDF8] dark:focus-visible:bg-[#1B2438] dark:focus-visible:text-white dark:focus-visible:ring-[#38BDF8]/20",
      className
    )}
    ref={ref}
    {...props}
  >
    {children}
  </select>
));
SelectNative.displayName = "SelectNative";
