import { z } from "zod";
import {
  EVENT_BRIEF_STATUSES, EVENT_PROJECT_STATUSES, EVENT_TYPES, CUSTOMER_TYPES, PROPOSAL_ITEM_CATEGORIES, QUOTATION_STATUSES,
  TASK_PRIORITIES, TASK_STATUSES, MILESTONE_STATUSES, INCIDENT_SEVERITIES, STAFF_TYPES, ASSIGNMENT_STATUSES,
} from "@wiievent/shared/enums";
import { email, isoDate, isoDateTime, longText, moneyNonNegative, nonEmpty, pageQuery, percent, phone, shortText, uuid } from "./common";

/* ───────────────────────── Enums ───────────────────────── */

export const eventType = z.enum(EVENT_TYPES);
export const briefStatus = z.enum(EVENT_BRIEF_STATUSES);
export const projectStatus = z.enum(EVENT_PROJECT_STATUSES);
export const proposalStatus = z.enum(QUOTATION_STATUSES);
export const proposalItemCategory = z.enum(PROPOSAL_ITEM_CATEGORIES);
export const taskStatus = z.enum(TASK_STATUSES);
export const taskPriority = z.enum(TASK_PRIORITIES);
export const milestoneStatus = z.enum(MILESTONE_STATUSES);
export const incidentSeverity = z.enum(INCIDENT_SEVERITIES);
export const staffType = z.enum(STAFF_TYPES);
export const assignmentStatus = z.enum(ASSIGNMENT_STATUSES);

export const TASK_CATEGORIES = ["PRODUCTION", "LOGISTICS", "PROCUREMENT", "TECHNICAL", "CREATIVE", "ADMIN", "FINANCE", "EXECUTION"] as const;
export const taskCategory = z.enum(TASK_CATEGORIES);
export const BUDGET_STATUSES = ["DRAFT", "APPROVED", "LOCKED"] as const;
export const budgetStatus = z.enum(BUDGET_STATUSES);
export const REQUIREMENT_STATUSES = ["REQUIRED", "RESERVED", "ORDERED", "ALLOCATED", "FULFILLED", "CANCELLED"] as const;
export const TIMELINE_KINDS = ["LOAD_IN", "SETUP", "REHEARSAL", "SOUNDCHECK", "DOORS", "SHOW", "BREAK", "SPEECH", "DISMANTLE", "LOAD_OUT", "OTHER"] as const;
export const timelineKind = z.enum(TIMELINE_KINDS);
export const TIMELINE_STATUSES = ["PLANNED", "IN_PROGRESS", "DONE", "SKIPPED"] as const;
export const timelineStatus = z.enum(TIMELINE_STATUSES);
export const CHECKLIST_KINDS = ["INSTALLATION", "TECHNICAL", "SAFETY", "DISMANTLING", "CUSTOM"] as const;
export const checklistKind = z.enum(CHECKLIST_KINDS);
export const INCIDENT_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED"] as const;
export const incidentStatus = z.enum(INCIDENT_STATUSES);
export const ACCEPTANCE_METHODS = ["EMAIL", "SIGNED_DOCUMENT", "VERBAL", "PORTAL", "PURCHASE_ORDER", "OTHER"] as const;
export const acceptanceMethod = z.enum(ACCEPTANCE_METHODS);
export const CONTACT_ROLES = ["CLIENT", "VENUE", "SUPPLIER", "ARTIST", "EMERGENCY", "SECURITY", "INTERNAL", "OTHER"] as const;
export const contactRole = z.enum(CONTACT_ROLES);
export const REQUEST_SOURCES = ["WEBSITE", "PHONE", "EMAIL", "WALK_IN", "ADMIN", "PARTNER"] as const;
export const requestSource = z.enum(REQUEST_SOURCES);
export const RATE_KINDS = ["HOURLY", "DAILY", "EVENT"] as const;
export const rateKind = z.enum(RATE_KINDS);
export const DOCUMENT_KINDS = ["MOODBOARD", "CONTRACT", "TECHNICAL_PLAN", "FLOOR_PLAN", "RUN_OF_SHOW", "PERMIT", "PHOTO", "OTHER"] as const;
export const projectDocumentKind = z.enum(DOCUMENT_KINDS);

/** Statuses in which a project shows on the execution screen. */
export const EXECUTION_STATUSES = ["PRE_PRODUCTION", "PRODUCTION", "EVENT_LIVE", "DISMANTLING"] as const;

const optText = z.string().trim().max(5000).optional();
const nullableText = z.string().trim().max(5000).nullable().optional();
/** Positive decimal quantity (proposal lines allow 1.5 days, 0.5 units…). */
export const quantity = z.coerce.number().positive().max(1_000_000);

/* ───────────────────────── Briefs ───────────────────────── */

export const listBriefsQuery = pageQuery.extend({
  status: briefStatus.optional(),
  eventType: eventType.optional(),
  assignedTo: uuid.optional(),
});

export const createBrief = z.object({
  source: requestSource.default("ADMIN"),
  customerId: uuid.optional(),
  contactName: nonEmpty.max(160),
  contactEmail: email.optional(),
  contactPhone: phone.optional(),
  companyName: shortText.optional(),
  customerType: z.enum(CUSTOMER_TYPES).optional(),
  title: nonEmpty.max(200),
  eventType: eventType.default("OTHER"),
  eventDate: isoDate.optional(),
  eventEndDate: isoDate.optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Use HH:MM").optional(),
  durationHours: z.coerce.number().min(0).max(1000).optional(),
  locationName: shortText.optional(),
  city: z.string().trim().max(100).optional(),
  venueNeeded: z.boolean().default(false),
  expectedAttendees: z.coerce.number().int().min(0).max(1_000_000).optional(),
  objectives: optText,
  creativeDirection: optText,
  technicalRequirements: optText,
  soundRequirements: optText,
  lightingRequirements: optText,
  ledRequirements: optText,
  stageRequirements: optText,
  furnitureRequirements: optText,
  cateringRequirements: optText,
  entertainmentRequirements: optText,
  estimatedBudget: moneyNonNegative.optional(),
  referenceFiles: z.array(z.object({ name: z.string().trim().max(200).optional(), url: z.string().trim().url().max(1000) })).max(20).default([]),
  notes: optText,
  idempotencyKey: z.string().trim().max(120).optional(),
}).refine((b) => b.contactEmail || b.contactPhone, { message: "An e-mail or phone number is required", path: ["contactEmail"] })
  .refine((b) => !b.eventEndDate || !b.eventDate || b.eventEndDate >= b.eventDate, { message: "End date must be on or after the event date", path: ["eventEndDate"] });

export const updateBrief = z.object({
  title: nonEmpty.max(200).optional(),
  eventType: eventType.optional(),
  eventDate: isoDate.nullable().optional(),
  eventEndDate: isoDate.nullable().optional(),
  locationName: shortText.nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  expectedAttendees: z.coerce.number().int().min(0).nullable().optional(),
  estimatedBudget: moneyNonNegative.nullable().optional(),
  notes: nullableText,
  internalNotes: nullableText,
});

export const assignBrief = z.object({ userId: uuid.nullable() });
export const convertBrief = z.object({ customerId: uuid.optional(), projectManagerId: uuid.optional(), salesOwnerId: uuid.optional() });
export const declineBrief = z.object({ reason: nonEmpty.max(1000) });

/* ───────────────────────── Projects ───────────────────────── */

export const listProjectsQuery = pageQuery.extend({
  status: projectStatus.optional(),
  projectManagerId: uuid.optional(),
  customerId: uuid.optional(),
  eventType: eventType.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

const projectFields = {
  title: nonEmpty.max(200),
  eventType: eventType.default("OTHER"),
  description: optText,
  startsAt: isoDateTime.optional(),
  endsAt: isoDateTime.optional(),
  setupStartsAt: isoDateTime.optional(),
  dismantleEndsAt: isoDateTime.optional(),
  venueName: shortText.optional(),
  city: z.string().trim().max(100).optional(),
  expectedAttendees: z.coerce.number().int().min(0).max(1_000_000).optional(),
  projectManagerId: uuid.optional(),
  salesOwnerId: uuid.optional(),
  contactId: uuid.optional(),
  internalNotes: optText,
  riskNotes: optText,
};

const datesOrdered = (p: { startsAt?: string | null; endsAt?: string | null }) => !p.startsAt || !p.endsAt || new Date(p.endsAt) > new Date(p.startsAt);

export const createProject = z.object({ customerId: uuid, ...projectFields }).refine(datesOrdered, { message: "End must be after start", path: ["endsAt"] });

export const updateProject = z.object({
  customerId: uuid.optional(),
  title: nonEmpty.max(200).optional(),
  eventType: eventType.optional(),
  description: nullableText,
  startsAt: isoDateTime.nullable().optional(),
  endsAt: isoDateTime.nullable().optional(),
  setupStartsAt: isoDateTime.nullable().optional(),
  dismantleEndsAt: isoDateTime.nullable().optional(),
  venueName: shortText.nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  expectedAttendees: z.coerce.number().int().min(0).nullable().optional(),
  projectManagerId: uuid.nullable().optional(),
  salesOwnerId: uuid.nullable().optional(),
  contactId: uuid.nullable().optional(),
  internalNotes: nullableText,
  riskNotes: nullableText,
}).refine(datesOrdered, { message: "End must be after start", path: ["endsAt"] });

export const transitionProject = z.object({ status: projectStatus, reason: z.string().trim().max(1000).optional() })
  .refine((t) => !(t.status === "CANCELLED" || t.status === "LOST") || (t.reason && t.reason.length > 0), { message: "A reason is required", path: ["reason"] });

export const createProjectContact = z.object({
  name: nonEmpty.max(160),
  role: contactRole.default("CLIENT"),
  phone: phone.optional(),
  email: email.optional(),
  isEmergency: z.boolean().default(false),
  notes: optText,
});
export const updateProjectContact = z.object({
  name: nonEmpty.max(160).optional(),
  role: contactRole.optional(),
  phone: phone.nullable().optional(),
  email: email.nullable().optional(),
  isEmergency: z.boolean().optional(),
  notes: nullableText,
});

export const createActivityNote = z.object({ message: nonEmpty.max(5000) });

export const createProjectInvoice = z.object({
  kind: z.enum(["DEPOSIT", "FINAL"]),
  percent: z.coerce.number().gt(0).max(100).default(30),
});

export const reserveEquipment = z.object({ requirementIds: z.array(uuid).max(200).optional() });

export const assignStaff = z.object({
  staffType,
  staffId: uuid,
  startsAt: isoDateTime,
  endsAt: isoDateTime,
  roleTitle: shortText.optional(),
  rateKind: rateKind.default("DAILY"),
  rateAmount: moneyNonNegative.optional(),
  status: assignmentStatus.default("PLANNED"),
  notes: optText,
}).refine((a) => new Date(a.endsAt) > new Date(a.startsAt), { message: "End must be after start", path: ["endsAt"] });

export const createPurchaseOrder = z.object({ supplierId: uuid.optional() });

export const calendarQuery = z.object({ from: isoDate, to: isoDate });

/* ───────────────────────── Proposals ───────────────────────── */

export const listProposalsQuery = pageQuery.extend({
  status: proposalStatus.optional(),
  projectId: uuid.optional(),
  customerId: uuid.optional(),
});

export const createProposal = z.object({ projectId: uuid, title: shortText.optional() });

export const updateProposal = z.object({
  title: nonEmpty.max(200).optional(),
  validUntil: isoDate.nullable().optional(),
  paymentTerms: nullableText,
  termsAndConditions: z.string().trim().max(20_000).nullable().optional(),
  notes: nullableText,
  internalNotes: nullableText,
  /** Summary of the current (draft) version. */
  summary: nullableText,
});

export const createSection = z.object({ title: nonEmpty.max(200), description: optText, sortOrder: z.coerce.number().int().min(0).max(10_000).optional() });
export const updateSection = z.object({ title: nonEmpty.max(200).optional(), description: nullableText, sortOrder: z.coerce.number().int().min(0).max(10_000).optional() });

const itemFields = {
  sectionId: uuid.nullable().optional(),
  category: proposalItemCategory.default("OTHER"),
  description: nonEmpty.max(500),
  equipmentId: uuid.nullable().optional(),
  supplierId: uuid.nullable().optional(),
  staffRole: shortText.nullable().optional(),
  quantity: quantity.default(1),
  duration: quantity.default(1),
  unit: z.string().trim().min(1).max(30).default("unit"),
  unitCost: moneyNonNegative.default("0"),
  unitPrice: moneyNonNegative.default("0"),
  discountPercent: percent.default(0),
  discountAmount: moneyNonNegative.default("0"),
  taxRateId: uuid.nullable().optional(),
  isOptional: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
  notes: nullableText,
};
export const createItem = z.object(itemFields);
export const updateItem = z.object({
  sectionId: uuid.nullable().optional(),
  category: proposalItemCategory.optional(),
  description: nonEmpty.max(500).optional(),
  equipmentId: uuid.nullable().optional(),
  supplierId: uuid.nullable().optional(),
  staffRole: shortText.nullable().optional(),
  quantity: quantity.optional(),
  duration: quantity.optional(),
  unit: z.string().trim().min(1).max(30).optional(),
  unitCost: moneyNonNegative.optional(),
  unitPrice: moneyNonNegative.optional(),
  discountPercent: percent.optional(),
  discountAmount: moneyNonNegative.optional(),
  taxRateId: uuid.nullable().optional(),
  isOptional: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
  notes: nullableText,
});

export const sendProposal = z.object({ toEmail: email.optional(), contactName: shortText.optional() });
export const approveProposal = z.object({
  acceptedByName: nonEmpty.max(160),
  method: acceptanceMethod.default("SIGNED_DOCUMENT"),
  notes: optText,
  projectManagerId: uuid.optional(),
});
export const rejectProposal = z.object({ reason: nonEmpty.max(1000) });
export const proposalVersionQuery = z.object({ versionId: uuid.optional() });

export const equipmentSearchQuery = z.object({ q: z.string().trim().max(120).default(""), limit: z.coerce.number().int().min(1).max(50).default(15) });

/* ───────────────────────── Budgets ───────────────────────── */

export const listBudgetsQuery = pageQuery.extend({ status: budgetStatus.optional(), projectId: uuid.optional() });
export const updateBudget = z.object({ notes: nullableText });
export const updateBudgetItem = z.object({
  category: proposalItemCategory.optional(),
  description: nonEmpty.max(500).optional(),
  quantity: z.coerce.number().min(0).max(1_000_000).optional(),
  estimatedUnitCost: moneyNonNegative.optional(),
  revenue: moneyNonNegative.optional(),
  notes: nullableText,
});

/* ───────────────────────── Planning (milestones, tasks) ───────────────────────── */

export const listTasksQuery = pageQuery.extend({
  projectId: uuid.optional(),
  assigneeId: uuid.optional(),
  status: taskStatus.optional(),
  category: taskCategory.optional(),
  priority: taskPriority.optional(),
  dueBefore: isoDate.optional(),
  mine: z.enum(["true", "false"]).optional(),
  eventDay: z.enum(["true", "false"]).optional(),
});

export const createTask = z.object({
  projectId: uuid,
  milestoneId: uuid.optional(),
  title: nonEmpty.max(300),
  description: optText,
  status: taskStatus.default("TODO"),
  priority: taskPriority.default("MEDIUM"),
  category: taskCategory.default("PRODUCTION"),
  assigneeId: uuid.optional(),
  dueAt: isoDateTime.optional(),
  estimatedHours: z.coerce.number().min(0).max(10_000).optional(),
  isEventDay: z.boolean().default(false),
});
export const updateTask = z.object({
  milestoneId: uuid.nullable().optional(),
  title: nonEmpty.max(300).optional(),
  description: nullableText,
  status: taskStatus.optional(),
  priority: taskPriority.optional(),
  category: taskCategory.optional(),
  assigneeId: uuid.nullable().optional(),
  dueAt: isoDateTime.nullable().optional(),
  estimatedHours: z.coerce.number().min(0).max(10_000).nullable().optional(),
  isEventDay: z.boolean().optional(),
});
export const createTaskComment = z.object({ body: nonEmpty.max(5000) });

export const projectScopedQuery = z.object({ projectId: uuid });

export const createMilestone = z.object({
  projectId: uuid,
  title: nonEmpty.max(200),
  kind: z.string().trim().max(40).default("CUSTOM"),
  description: optText,
  dueAt: isoDateTime.optional(),
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
});
export const updateMilestone = z.object({
  title: nonEmpty.max(200).optional(),
  description: nullableText,
  dueAt: isoDateTime.nullable().optional(),
  status: milestoneStatus.optional(),
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
});

/* ───────────────────────── Execution ───────────────────────── */

export const createTimelineEntry = z.object({
  projectId: uuid,
  kind: timelineKind.default("OTHER"),
  title: nonEmpty.max(200),
  startsAt: isoDateTime,
  endsAt: isoDateTime.optional(),
  responsibleId: uuid.optional(),
  notes: optText,
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
});
export const updateTimelineEntry = z.object({
  kind: timelineKind.optional(),
  title: nonEmpty.max(200).optional(),
  startsAt: isoDateTime.optional(),
  endsAt: isoDateTime.nullable().optional(),
  responsibleId: uuid.nullable().optional(),
  status: timelineStatus.optional(),
  notes: nullableText,
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
});

export const createChecklist = z.object({
  projectId: uuid,
  kind: checklistKind.default("CUSTOM"),
  title: nonEmpty.max(200),
  items: z.array(nonEmpty.max(300)).max(100).default([]),
});
export const updateChecklist = z.object({ title: nonEmpty.max(200).optional(), kind: checklistKind.optional(), sortOrder: z.coerce.number().int().min(0).optional() });
export const createChecklistItem = z.object({ label: nonEmpty.max(300), notes: optText });
export const updateChecklistItem = z.object({ label: nonEmpty.max(300).optional(), isDone: z.boolean().optional(), notes: nullableText });

export const createIncident = z.object({
  projectId: uuid,
  severity: incidentSeverity.default("MEDIUM"),
  title: nonEmpty.max(200),
  description: optText,
  occurredAt: isoDateTime.optional(),
});
export const updateIncident = z.object({
  severity: incidentSeverity.optional(),
  status: incidentStatus.optional(),
  title: nonEmpty.max(200).optional(),
  description: nullableText,
  resolution: nullableText,
});

export const childParam = z.object({ id: uuid, childId: uuid });
export const itemParam = z.object({ id: uuid, itemId: uuid });
export const reqParam = z.object({ id: uuid, reqId: uuid });
