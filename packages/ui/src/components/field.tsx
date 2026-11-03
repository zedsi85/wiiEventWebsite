"use client";

import { forwardRef, type InputHTMLAttributes, type LabelHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../cn";

const control =
  "w-full rounded-[14px] border border-line bg-card px-3.5 text-sm text-strong placeholder:text-neutral-400 " +
  "transition-[box-shadow,border-color] duration-150 focus:border-voltage-500 focus:shadow-[0_0_0_3px_var(--voltage-050)] " +
  "disabled:bg-sunken disabled:text-neutral-500 aria-[invalid=true]:border-danger-500";

export const Label = forwardRef<HTMLLabelElement, LabelHTMLAttributes<HTMLLabelElement> & { required?: boolean }>(function Label({ className, children, required, ...rest }, ref) {
  return (
    <label ref={ref} className={cn("block text-[13px] font-semibold text-strong", className)} {...rest}>
      {children}
      {required ? <span className="ml-0.5 text-danger-500">*</span> : null}
    </label>
  );
});

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cn(control, "h-11", className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cn(control, "min-h-24 py-2.5 leading-relaxed", className)} {...rest} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...rest }, ref) {
  return (
    <div className="relative">
      <select ref={ref} className={cn(control, "h-11 appearance-none pr-10", className)} {...rest}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" aria-hidden />
    </div>
  );
});

export function Checkbox({ className, label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label?: React.ReactNode }) {
  return (
    <label className={cn("inline-flex items-center gap-2.5 text-sm text-body cursor-pointer", className)}>
      <input type="checkbox" className="h-4.5 w-4.5 rounded-[5px] border-line accent-[var(--voltage-500)]" {...rest} />
      {label}
    </label>
  );
}

export function FieldError({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return <p className="mt-1 text-xs text-danger-500">{children}</p>;
}

export function FieldHint({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return <p className="mt-1 text-xs text-muted">{children}</p>;
}

export function Field({ label, required, error, hint, htmlFor, children, className }: { label?: React.ReactNode; required?: boolean; error?: React.ReactNode; hint?: React.ReactNode; htmlFor?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label ? <Label htmlFor={htmlFor} required={required}>{label}</Label> : null}
      {children}
      <FieldError>{error}</FieldError>
      {!error ? <FieldHint>{hint}</FieldHint> : null}
    </div>
  );
}
