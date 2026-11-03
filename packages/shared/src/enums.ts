/**
 * Status enumerations and allowed transitions. These mirror the PostgreSQL enums
 * created in supabase/migrations; keep both in sync (tests in supabase/tests
 * compare them).
 */

export const BUSINESS_DIVISIONS = ["RENTAL", "EVENT_PRODUCTION"] as const;
export type BusinessDivision = (typeof BUSINESS_DIVISIONS)[number];

export const CUSTOMER_TYPES = ["INDIVIDUAL", "COMPANY", "AGENCY", "VENUE", "GOVERNMENT", "OTHER"] as const;
export type CustomerType = (typeof CUSTOMER_TYPES)[number];

export const LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "PROPOSAL", "NEGOTIATION", "WON", "LOST"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_SOURCES = ["WEBSITE", "REFERRAL", "SOCIAL", "PHONE", "EMAIL", "EVENT", "PARTNER", "OTHER"] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const TRACKING_TYPES = ["SERIALIZED", "BULK"] as const;
export type TrackingType = (typeof TRACKING_TYPES)[number];

export const ASSET_STATUSES = ["IN_STOCK", "CHECKED_OUT", "IN_MAINTENANCE", "DAMAGED", "LOST", "RETIRED"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const ASSET_CONDITIONS = ["NEW", "GOOD", "FAIR", "POOR", "DAMAGED"] as const;
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];

export const MOVEMENT_TYPES = [
  "RECEIPT", "CHECKOUT", "RETURN", "TRANSFER_OUT", "TRANSFER_IN", "ADJUSTMENT", "WRITE_OFF", "MAINTENANCE_OUT", "MAINTENANCE_IN",
] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export const RESERVATION_STATUSES = ["HELD", "CONFIRMED", "FULFILLED", "RELEASED", "EXPIRED"] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];
export const ACTIVE_RESERVATION_STATUSES: readonly ReservationStatus[] = ["HELD", "CONFIRMED", "FULFILLED"];

export const RESERVATION_SOURCES = ["RENTAL_ORDER", "EVENT_PROJECT", "MAINTENANCE", "INTERNAL"] as const;
export type ReservationSource = (typeof RESERVATION_SOURCES)[number];

export const RENTAL_REQUEST_KINDS = ["BOOKING", "QUOTATION"] as const;
export type RentalRequestKind = (typeof RENTAL_REQUEST_KINDS)[number];

export const RENTAL_REQUEST_STATUSES = ["NEW", "REVIEWING", "QUOTED", "CONVERTED", "DECLINED", "CANCELLED"] as const;
export type RentalRequestStatus = (typeof RENTAL_REQUEST_STATUSES)[number];

export const QUOTATION_STATUSES = ["DRAFT", "SENT", "ACCEPTED", "REJECTED", "EXPIRED", "CANCELLED", "SUPERSEDED"] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export const RENTAL_ORDER_STATUSES = [
  "DRAFT", "PENDING_APPROVAL", "PENDING_PAYMENT", "CONFIRMED", "PREPARING", "DISPATCHED", "ACTIVE", "RETURN_PENDING", "COMPLETED", "CANCELLED",
] as const;
export type RentalOrderStatus = (typeof RENTAL_ORDER_STATUSES)[number];

export const EVENT_PROJECT_STATUSES = [
  "LEAD", "BRIEFING", "CONCEPT_DEVELOPMENT", "PROPOSAL_PREPARATION", "NEGOTIATION", "APPROVED", "PRE_PRODUCTION", "PRODUCTION",
  "EVENT_LIVE", "DISMANTLING", "FINANCIAL_CLOSURE", "COMPLETED", "CANCELLED", "LOST",
] as const;
export type EventProjectStatus = (typeof EVENT_PROJECT_STATUSES)[number];

export const EVENT_BRIEF_STATUSES = ["NEW", "REVIEWING", "CONVERTED", "DECLINED"] as const;
export type EventBriefStatus = (typeof EVENT_BRIEF_STATUSES)[number];

export const EVENT_TYPES = [
  "CORPORATE", "CONCERT", "FESTIVAL", "WEDDING", "CONFERENCE", "PRIVATE_PARTY", "BRAND_ACTIVATION", "PRODUCT_LAUNCH", "EXHIBITION", "OTHER",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "BLOCKED", "DONE", "CANCELLED"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const MILESTONE_STATUSES = ["PENDING", "IN_PROGRESS", "DONE", "SKIPPED"] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

export const PROPOSAL_ITEM_CATEGORIES = [
  "EQUIPMENT", "SERVICE", "STAFF", "SUPPLIER", "LOGISTICS", "VENUE", "CATERING", "ENTERTAINMENT", "DECORATION", "FEE", "OTHER",
] as const;
export type ProposalItemCategory = (typeof PROPOSAL_ITEM_CATEGORIES)[number];

export const PURCHASE_ORDER_STATUSES = ["DRAFT", "SENT", "CONFIRMED", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"] as const;
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];

export const SUPPLIER_BILL_STATUSES = ["DRAFT", "RECEIVED", "APPROVED", "PARTIALLY_PAID", "PAID", "CANCELLED"] as const;
export type SupplierBillStatus = (typeof SUPPLIER_BILL_STATUSES)[number];

export const STAFF_TYPES = ["EMPLOYEE", "FREELANCER"] as const;
export type StaffType = (typeof STAFF_TYPES)[number];

export const ASSIGNMENT_STATUSES = ["PLANNED", "CONFIRMED", "COMPLETED", "CANCELLED"] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const TIMESHEET_STATUSES = ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"] as const;
export type TimesheetStatus = (typeof TIMESHEET_STATUSES)[number];

export const DELIVERY_KINDS = ["DELIVERY", "PICKUP", "TRANSFER"] as const;
export type DeliveryKind = (typeof DELIVERY_KINDS)[number];

export const DELIVERY_STATUSES = ["PLANNED", "LOADING", "IN_TRANSIT", "DELIVERED", "RETURNING", "RETURNED", "CANCELLED"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const INVOICE_KINDS = ["STANDARD", "DEPOSIT", "FINAL", "PROFORMA"] as const;
export type InvoiceKind = (typeof INVOICE_KINDS)[number];

export const INVOICE_STATUSES = ["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "CANCELLED"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const PAYMENT_METHODS = ["CASH", "BANK_TRANSFER", "CHEQUE", "CARD_TERMINAL", "ONLINE"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_DIRECTIONS = ["INBOUND", "OUTBOUND"] as const;
export type PaymentDirection = (typeof PAYMENT_DIRECTIONS)[number];

export const PAYMENT_STATUSES = ["PENDING", "CONFIRMED", "FAILED", "REFUNDED", "CANCELLED"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const EXPENSE_STATUSES = ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED", "PAID"] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];

export const CREDIT_NOTE_STATUSES = ["DRAFT", "ISSUED", "APPLIED", "CANCELLED"] as const;
export type CreditNoteStatus = (typeof CREDIT_NOTE_STATUSES)[number];

export const DEPOSIT_STATUSES = ["PENDING", "HELD", "PARTIALLY_RETAINED", "RETAINED", "REFUNDED"] as const;
export type DepositStatus = (typeof DEPOSIT_STATUSES)[number];

export const INCIDENT_SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];

export const RENTAL_INCIDENT_TYPES = ["DAMAGE", "LOSS", "LATE_RETURN", "MISSING_ITEM", "MALFUNCTION", "OTHER"] as const;
export type RentalIncidentType = (typeof RENTAL_INCIDENT_TYPES)[number];

export const MAINTENANCE_STATUSES = ["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

export const INSPECTION_RESULTS = ["OK", "DAMAGED", "MISSING", "NEEDS_MAINTENANCE"] as const;
export type InspectionResult = (typeof INSPECTION_RESULTS)[number];

export const DOCUMENT_KINDS = [
  "PROPOSAL", "QUOTATION", "INVOICE", "CREDIT_NOTE", "CONTRACT", "PICK_LIST", "DELIVERY_NOTE", "RETURN_NOTE", "PURCHASE_ORDER", "RECEIPT", "OTHER",
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const NOTIFICATION_CHANNELS = ["IN_APP", "EMAIL"] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_TYPES = [
  "RENTAL_REQUEST_NEW", "EVENT_INQUIRY_NEW", "QUOTATION_SENT", "QUOTATION_ACCEPTED", "ORDER_CONFIRMED", "DELIVERY_UPCOMING",
  "EQUIPMENT_RETURN", "EVENT_UPCOMING", "TASK_DEADLINE", "PAYMENT_RECEIVED", "OUTSTANDING_BALANCE", "MAINTENANCE_ALERT", "SYSTEM",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const EMAIL_STATUSES = ["QUEUED", "SENT", "FAILED", "SKIPPED_NO_PROVIDER"] as const;
export type EmailStatus = (typeof EMAIL_STATUSES)[number];

/* ───────────────────────── Transition maps ───────────────────────── */

export type TransitionMap<S extends string> = Readonly<Record<S, readonly S[]>>;

export const RENTAL_ORDER_TRANSITIONS: TransitionMap<RentalOrderStatus> = {
  DRAFT: ["PENDING_APPROVAL", "PENDING_PAYMENT", "CONFIRMED", "CANCELLED"],
  PENDING_APPROVAL: ["PENDING_PAYMENT", "CONFIRMED", "CANCELLED"],
  PENDING_PAYMENT: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PREPARING", "CANCELLED"],
  PREPARING: ["DISPATCHED", "CANCELLED"],
  DISPATCHED: ["ACTIVE"],
  ACTIVE: ["RETURN_PENDING"],
  RETURN_PENDING: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};

export const EVENT_PROJECT_TRANSITIONS: TransitionMap<EventProjectStatus> = {
  LEAD: ["BRIEFING", "LOST", "CANCELLED"],
  BRIEFING: ["CONCEPT_DEVELOPMENT", "LOST", "CANCELLED"],
  CONCEPT_DEVELOPMENT: ["PROPOSAL_PREPARATION", "LOST", "CANCELLED"],
  PROPOSAL_PREPARATION: ["NEGOTIATION", "APPROVED", "LOST", "CANCELLED"],
  NEGOTIATION: ["PROPOSAL_PREPARATION", "APPROVED", "LOST", "CANCELLED"],
  APPROVED: ["PRE_PRODUCTION", "CANCELLED"],
  PRE_PRODUCTION: ["PRODUCTION", "CANCELLED"],
  PRODUCTION: ["EVENT_LIVE", "CANCELLED"],
  EVENT_LIVE: ["DISMANTLING"],
  DISMANTLING: ["FINANCIAL_CLOSURE"],
  FINANCIAL_CLOSURE: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
  LOST: [],
};

export const QUOTATION_TRANSITIONS: TransitionMap<QuotationStatus> = {
  DRAFT: ["SENT", "CANCELLED"],
  SENT: ["ACCEPTED", "REJECTED", "EXPIRED", "CANCELLED", "SUPERSEDED"],
  ACCEPTED: [],
  REJECTED: [],
  EXPIRED: ["SENT"],
  CANCELLED: [],
  SUPERSEDED: [],
};

export const INVOICE_TRANSITIONS: TransitionMap<InvoiceStatus> = {
  DRAFT: ["ISSUED", "CANCELLED"],
  ISSUED: ["PARTIALLY_PAID", "PAID", "CANCELLED"],
  PARTIALLY_PAID: ["PAID"],
  PAID: [],
  CANCELLED: [],
};

export const PURCHASE_ORDER_TRANSITIONS: TransitionMap<PurchaseOrderStatus> = {
  DRAFT: ["SENT", "CANCELLED"],
  SENT: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"],
  PARTIALLY_RECEIVED: ["RECEIVED"],
  RECEIVED: [],
  CANCELLED: [],
};

export const DELIVERY_TRANSITIONS: TransitionMap<DeliveryStatus> = {
  PLANNED: ["LOADING", "CANCELLED"],
  LOADING: ["IN_TRANSIT", "CANCELLED"],
  IN_TRANSIT: ["DELIVERED", "RETURNING"],
  DELIVERED: ["RETURNING", "RETURNED"],
  RETURNING: ["RETURNED"],
  RETURNED: [],
  CANCELLED: [],
};

export const LEAD_TRANSITIONS: TransitionMap<LeadStatus> = {
  NEW: ["CONTACTED", "QUALIFIED", "PROPOSAL", "LOST"],
  CONTACTED: ["QUALIFIED", "PROPOSAL", "LOST"],
  QUALIFIED: ["PROPOSAL", "NEGOTIATION", "WON", "LOST"],
  PROPOSAL: ["NEGOTIATION", "WON", "LOST"],
  NEGOTIATION: ["WON", "LOST"],
  WON: [],
  LOST: ["NEW"],
};

export function canTransition<S extends string>(map: TransitionMap<S>, from: S, to: S): boolean {
  return (map[from] ?? []).includes(to);
}

/** Convert SCREAMING_SNAKE to "Screaming snake" for labels. */
export function humanize(value: string): string {
  const s = value.toLowerCase().replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
