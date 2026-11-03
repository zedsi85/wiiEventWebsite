import { cn } from "../cn";

export function Table({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("w-full overflow-x-auto", className)}>
      <table className="w-full min-w-[640px] text-sm">{children}</table>
    </div>
  );
}

export function THead({ children }: { children: React.ReactNode }) {
  return <thead className="bg-neutral-050 text-left">{children}</thead>;
}

export function TH({ className, children, align = "left", ...rest }: React.ThHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" | "center" }) {
  return (
    <th
      className={cn("px-4 py-2.5 font-mono text-[10.5px] font-normal uppercase tracking-[0.14em] text-muted border-b border-line whitespace-nowrap", align === "right" && "text-right", align === "center" && "text-center", className)}
      {...rest}
    >
      {children}
    </th>
  );
}

export function TBody({ children }: { children: React.ReactNode }) {
  return <tbody className="divide-y divide-line">{children}</tbody>;
}

export function TR({ className, children, ...rest }: React.HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("transition-colors hover:bg-neutral-050/70", className)} {...rest}>{children}</tr>;
}

export function TD({ className, children, align = "left", ...rest }: React.TdHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" | "center" }) {
  return (
    <td className={cn("px-4 py-3 align-middle text-body", align === "right" && "text-right num", align === "center" && "text-center", className)} {...rest}>
      {children}
    </td>
  );
}
