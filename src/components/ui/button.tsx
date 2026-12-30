import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer dark:focus-visible:ring-[#38BDF8]",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-b from-[#1E293B] to-[#0F172A] text-white shadow-[0_8px_20px_-6px_rgba(15,23,42,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] hover:shadow-[0_12px_26px_-6px_rgba(15,23,42,0.6)] dark:from-[#F8FAFC] dark:to-[#E2E8F0] dark:text-[#0F172A]",
        primary:
          "bg-gradient-to-r from-[#0071E3] via-[#0EA5E9] to-[#0284C7] text-white shadow-[0_10px_24px_-6px_rgba(14,165,233,0.6),inset_0_1px_0_rgba(255,255,255,0.3)] hover:shadow-[0_14px_30px_-6px_rgba(14,165,233,0.8)]",
        secondary:
          "border border-white/60 bg-slate-200/75 text-[#0F172A] backdrop-blur-md shadow-xs hover:bg-slate-200 dark:border-white/10 dark:bg-white/10 dark:text-[#F8FAFC] dark:hover:bg-white/15",
        outline:
          "border border-slate-200/90 bg-white/85 text-[#0F172A] backdrop-blur-md shadow-[0_4px_12px_-4px_rgba(15,23,42,0.08)] hover:border-[#0071E3]/35 hover:bg-white dark:border-white/12 dark:bg-[#161D2F]/80 dark:text-[#F8FAFC] dark:hover:border-sky-400/35 dark:hover:bg-[#1D263C]",
        ghost:
          "text-[#526075] hover:bg-slate-200/60 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-white/10 dark:hover:text-white",
        destructive:
          "bg-gradient-to-r from-[#DC2626] to-[#EF4444] text-white shadow-[0_10px_22px_-6px_rgba(220,38,38,0.5)] hover:shadow-[0_14px_28px_-6px_rgba(220,38,38,0.7)]",
        success:
          "bg-gradient-to-r from-[#16865C] to-[#10B981] text-white shadow-[0_10px_22px_-6px_rgba(16,185,129,0.5)] hover:shadow-[0_14px_28px_-6px_rgba(16,185,129,0.7)]",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-lg px-3.5 text-sm",
        lg: "h-12 rounded-xl px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
