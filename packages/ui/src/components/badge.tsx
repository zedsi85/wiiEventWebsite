import { cn } from "../cn";

export type BadgeTone = "neutral" | "voltage" | "pulse" | "gold" | "success" | "warning" | "danger" | "ink";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-neutral-150 text-neutral-700",
  voltage: "bg-voltage-050 text-voltage-700",
  pulse: "bg-pulse-050 text-pulse-600",
  gold: "bg-champagne-050 text-champagne-700",
  success: "bg-success-050 text-[#1E8A5B]",
  warning: "bg-warning-050 text-[#9A6412]",
  danger: "bg-danger-050 text-danger-500",
  ink: "bg-ink-900 text-neutral-100",
};

export function Badge({ tone = "neutral", dot, className, children }: { tone?: BadgeTone; dot?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.04em] uppercase whitespace-nowrap", tones[tone], className)}>
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden /> : null}
      {children}
    </span>
  );
}

/** Maps workflow statuses to tones so every screen colours states the same way. */
export function statusTone(status: string | null | undefined): BadgeTone {
  switch (status) {
    case "NEW": case "LEAD": case "DRAFT": case "TODO": case "PLANNED": case "REQUIRED": case "PENDING": return "neutral";
    case "REVIEWING": case "BRIEFING": case "CONCEPT_DEVELOPMENT": case "PROPOSAL_PREPARATION": case "QUOTED": case "SENT": case "IN_PROGRESS": case "PENDING_APPROVAL": case "SUBMITTED": case "HELD": case "RESERVED": case "ORDERED": case "LOADING": case "IN_TRANSIT": case "PRE_PRODUCTION": case "PRODUCTION": case "PREPARING": return "voltage";
    case "NEGOTIATION": case "PENDING_PAYMENT": case "RETURN_PENDING": case "RETURNING": case "BLOCKED": case "PARTIALLY_PAID": case "PARTIALLY_RECEIVED": case "PARTIALLY_RETAINED": case "DISMANTLING": case "FINANCIAL_CLOSURE": return "warning";
    case "EVENT_LIVE": case "ACTIVE": case "DISPATCHED": return "pulse";
    case "APPROVED": case "ACCEPTED": case "CONFIRMED": case "COMPLETED": case "DONE": case "PAID": case "WON": case "RECEIVED": case "DELIVERED": case "RETURNED": case "FULFILLED": case "ISSUED": case "IN_STOCK": case "AVAILABLE": case "OK": return "success";
    case "CANCELLED": case "LOST": case "REJECTED": case "DECLINED": case "EXPIRED": case "FAILED": case "DAMAGED": case "MISSING": case "RETIRED": case "SUPERSEDED": case "RELEASED": return "danger";
    case "CHECKED_OUT": case "IN_MAINTENANCE": case "ALLOCATED": return "gold";
    default: return "neutral";
  }
}
