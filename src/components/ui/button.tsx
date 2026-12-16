import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer dark:focus-visible:ring-[#409CFF]",
  {
    variants: {
      variant: {
        default:
          "bg-[#1D1D1F] text-white hover:bg-[#2c2c2e] dark:bg-[#F5F5F7] dark:text-[#101114] dark:hover:bg-white",
        primary:
          "bg-[#0071E3] text-white hover:bg-[#0062c4] shadow-xs dark:bg-[#409CFF] dark:text-[#101114] dark:hover:bg-[#5caeff]",
        secondary:
          "bg-[#E5E5EA]/70 text-[#1D1D1F] hover:bg-[#E5E5EA] dark:bg-[#23262B] dark:text-[#F5F5F7] dark:hover:bg-[#2c3037]",
        outline:
          "border border-[#E5E5EA] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7] dark:border-[#2A2D34] dark:bg-[#1A1C20] dark:text-[#F5F5F7] dark:hover:bg-[#23262B]",
        ghost:
          "text-[#6E6E73] hover:bg-[#E5E5EA]/60 hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:bg-[#23262B] dark:hover:text-[#F5F5F7]",
        destructive:
          "bg-[#DC2626] text-white hover:bg-[#b91c1c] dark:bg-[#F87171] dark:text-[#101114]",
        success:
          "bg-[#16865C] text-white hover:bg-[#12704d] dark:bg-[#34D399] dark:text-[#101114]",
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
