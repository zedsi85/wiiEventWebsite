"use client";

import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../cn";

export type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "danger" | "gold" | "link";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-ink-900 text-neutral-100 hover:bg-[#25252C] disabled:bg-neutral-300",
  accent: "bg-voltage-500 text-white hover:bg-voltage-600 shadow-[0_8px_30px_rgba(84,102,255,0.25)] disabled:shadow-none disabled:bg-voltage-200",
  secondary: "bg-card text-strong border border-line hover:bg-neutral-050 disabled:text-neutral-400",
  ghost: "bg-transparent text-body hover:bg-neutral-150 disabled:text-neutral-400",
  danger: "bg-danger-500 text-white hover:brightness-95 disabled:opacity-50",
  gold: "bg-champagne-500 text-ink-900 hover:bg-champagne-700 hover:text-white",
  link: "bg-transparent text-voltage-600 underline-offset-4 hover:underline px-0 h-auto",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-[13px] gap-1.5",
  md: "h-11 px-5 text-sm gap-2",
  lg: "h-12 px-6 text-[15px] gap-2",
  icon: "h-10 w-10 p-0 gap-0",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "primary", size = "md", loading, leftIcon, rightIcon, children, disabled, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center rounded-full font-semibold tracking-[0.01em] whitespace-nowrap select-none",
        "transition-[transform,background-color,box-shadow,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
        "hover:-translate-y-px active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:hover:translate-y-0",
        variants[variant], sizes[size], className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </button>
  );
});
