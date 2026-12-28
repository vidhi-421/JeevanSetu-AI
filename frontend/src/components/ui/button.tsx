import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const variants = {
  primary: "bg-ocean-900 text-white hover:bg-ocean-800 active:bg-ocean-900 shadow-sm",
  secondary: "bg-white text-ink border border-line hover:bg-canvas hover:border-[#c9d6d9] shadow-[0_1px_1px_rgb(20_45_56/0.04)]",
  ghost: "text-ink hover:bg-accent-50",
  subtle: "bg-accent-50 text-ocean-800 hover:bg-accent-100",
  danger: "bg-critical text-white hover:bg-red-700 shadow-sm",
  outlineDanger: "border border-red-200 text-critical bg-white hover:bg-red-50",
  link: "text-ocean-700 hover:text-ocean-900 underline-offset-4 hover:underline px-0 h-auto",
} as const;
const sizes = { xs: "h-7 px-2.5 text-xs gap-1", sm: "h-8 px-3 text-[13px] gap-1.5", md: "h-10 px-4 text-sm gap-2", lg: "h-12 px-5 text-base gap-2.5", icon: "h-9 w-9 justify-center" } as const;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", loading, disabled, children, ...props }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center rounded-[10px] font-medium whitespace-nowrap transition-colors duration-150 select-none",
        "disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  ),
);
Button.displayName = "Button";
