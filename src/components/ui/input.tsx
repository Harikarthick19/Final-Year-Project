import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => (
  <input
    type={type}
    className={cn(
      "flex h-10 w-full rounded-xl border border-[#E5E5EA] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] transition-colors placeholder:text-[#6E6E73]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#2A2D34] dark:bg-[#23262B] dark:text-[#F5F5F7] dark:placeholder:text-[#A1A1AA]/70 dark:focus-visible:ring-[#409CFF]",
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
      "flex min-h-[88px] w-full rounded-xl border border-[#E5E5EA] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] transition-colors placeholder:text-[#6E6E73]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#2A2D34] dark:bg-[#23262B] dark:text-[#F5F5F7] dark:focus-visible:ring-[#409CFF]",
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
      "flex h-10 w-full rounded-xl border border-[#E5E5EA] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#2A2D34] dark:bg-[#23262B] dark:text-[#F5F5F7] dark:focus-visible:ring-[#409CFF]",
      className
    )}
    ref={ref}
    {...props}
  >
    {children}
  </select>
));
SelectNative.displayName = "SelectNative";
