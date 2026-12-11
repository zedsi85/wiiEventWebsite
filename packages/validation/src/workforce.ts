import { z } from "zod";
import { ASSIGNMENT_STATUSES, STAFF_TYPES, TIMESHEET_STATUSES } from "@wiievent/shared/enums";
import { email, isoDate, isoDateTime, longText, moneyNonNegative, nonEmpty, pageQuery, phone, uuid, patchOf } from "./common";

export const staffType = z.enum(STAFF_TYPES);
/** URL segment used by `/staff/{type}/{id}` paths. */
export const staffTypeSlug = z.enum(["employee", "freelancer"]);
export const assignmentStatus = z.enum(ASSIGNMENT_STATUSES);
export const timesheetStatus = z.enum(TIMESHEET_STATUSES);
export const RATE_KINDS = ["HOURLY", "DAILY", "EVENT"] as const;
export const rateKind = z.enum(RATE_KINDS);
export const AVAILABILITY_KINDS = ["AVAILABLE", "UNAVAILABLE", "LEAVE", "SICK", "TRAINING"] as const;
export const availabilityKind = z.enum(AVAILABILITY_KINDS);
export const EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "INTERN", "SEASONAL"] as const;
export const employmentType = z.enum(EMPLOYMENT_TYPES);

const optText = (max: number) => z.string().trim().max(max).nullish();
const bool = z.enum(["true", "false"]);
const endsAfterStart = (v: { startsAt?: string | null; endsAt?: string | null }) => !v.startsAt || !v.endsAt || new Date(v.endsAt) > new Date(v.startsAt);
const periodIssue = { message: "End must be after start", path: ["endsAt"] };

/* ───────── Employees / freelancers ───────── */

export const emergencyContact = z.object({ name: z.string().trim().max(120).optional(), phone: z.string().trim().max(32).optional(), relation: z.string().trim().max(60).optional() });

export const listEmployeesQuery = pageQuery.extend({ department: z.string().trim().max(60).optional(), employmentType: employmentType.optional(), active: bool.optional() });

export const createEmployee = z.object({
  firstName: nonEmpty.max(80),
  lastName: nonEmpty.max(80),
  email: email.nullish(),
  phone: phone.nullish(),
  jobTitle: optText(120),
  department: optText(60),
  employmentType: employmentType.default("FULL_TIME"),
  hireDate: isoDate.nullish(),
  endDate: isoDate.nullish(),
  hourlyCost: moneyNonNegative.nullish(),
  dailyCost: moneyNonNegative.nullish(),
  emergencyContact: emergencyContact.nullish(),
  profileId: uuid.nullish(),
  notes: longText.nullish(),
});
export const updateEmployee = patchOf(createEmployee).extend({ isActive: z.boolean().optional() });

export const listFreelancersQuery = pageQuery.extend({ specialty: z.string().trim().max(80).optional(), city: z.string().trim().max(80).optional(), active: bool.optional() });

export const createFreelancer = z.object({
  firstName: nonEmpty.max(80),
  lastName: nonEmpty.max(80),
  email: email.nullish(),
  phone: phone.nullish(),
  specialty: optText(120),
  companyName: optText(160),
  taxId: optText(40),
  dailyRate: moneyNonNegative.nullish(),
  hourlyRate: moneyNonNegative.nullish(),
  city: optText(80),
  rating: z.coerce.number().min(0).max(5).nullish(),
  profileId: uuid.nullish(),
  notes: longText.nullish(),
});
export const updateFreelancer = patchOf(createFreelancer).extend({ isActive: z.boolean().optional() });

/* ───────── Skills / rates / availability ───────── */

export const createSkill = z.object({
  code: z.string().trim().min(2).max(40).regex(/^[a-z0-9_]+$/, "Use lowercase letters, digits and underscores"),
  name: nonEmpty.max(80),
  category: optText(40),
});
export const updateSkill = patchOf(createSkill.omit({ code: true }));

export const staffParams = z.object({ type: staffTypeSlug, id: uuid });
export const staffChildParams = staffParams.extend({ childId: uuid });
export const staffSkillParams = staffParams.extend({ code: z.string().trim().min(1).max(40) });
export const skillCodeParam = z.object({ code: z.string().trim().min(1).max(40) });

export const setStaffSkill = z.object({
  skillCode: z.string().trim().min(1).max(40),
  level: z.coerce.number().int().min(1).max(5).default(3),
  certified: z.boolean().default(false),
  notes: optText(500),
});

export const createStaffRate = z.object({
  rateKind: rateKind.default("DAILY"),
  amount: moneyNonNegative,
  roleTitle: optText(120),
  validFrom: isoDate.optional(),
  validTo: isoDate.nullish(),
  isActive: z.boolean().default(true),
});
export const updateStaffRate = patchOf(createStaffRate);

export const createAvailability = z
  .object({ kind: availabilityKind.default("UNAVAILABLE"), startsAt: isoDateTime, endsAt: isoDateTime, notes: optText(500) })
  .refine(endsAfterStart, periodIssue);
export const updateAvailability = z
  .object({ kind: availabilityKind.optional(), startsAt: isoDateTime.optional(), endsAt: isoDateTime.optional(), notes: optText(500) })
  .refine(endsAfterStart, periodIssue);

/* ───────── Assignments ───────── */

export const listAssignmentsQuery = pageQuery.extend({
  staffId: uuid.optional(),
  staffType: staffType.optional(),
  status: assignmentStatus.optional(),
  projectId: uuid.optional(),
  orderId: uuid.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const assignStaff = z
  .object({
    staffType,
    staffId: uuid,
    roleTitle: nonEmpty.max(120),
    startsAt: isoDateTime,
    endsAt: isoDateTime,
    eventProjectId: uuid.nullish(),
    rentalOrderId: uuid.nullish(),
    staffRequirementId: uuid.nullish(),
    rateKind: rateKind.default("DAILY"),
    rateAmount: moneyNonNegative.nullish(),
    status: z.enum(["PLANNED", "CONFIRMED"]).default("PLANNED"),
    notes: optText(2000),
  })
  .refine(endsAfterStart, periodIssue)
  .refine((v) => Boolean(v.eventProjectId || v.rentalOrderId), { message: "Choose an event project or a rental order", path: ["eventProjectId"] });

export const updateAssignment = z
  .object({
    status: assignmentStatus.optional(),
    roleTitle: nonEmpty.max(120).optional(),
    startsAt: isoDateTime.optional(),
    endsAt: isoDateTime.optional(),
    rateKind: rateKind.optional(),
    rateAmount: moneyNonNegative.nullish(),
    notes: optText(2000),
  })
  .refine(endsAfterStart, periodIssue);

/* ───────── Timesheets ───────── */

export const listTimesheetsQuery = pageQuery.extend({
  staffId: uuid.optional(),
  status: timesheetStatus.optional(),
  projectId: uuid.optional(),
  assignmentId: uuid.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

const hours = z.coerce.number().gt(0, "Hours must be positive").max(24, "At most 24 hours per day");

export const createTimesheet = z.object({
  staffType,
  staffId: uuid,
  assignmentId: uuid.nullish(),
  eventProjectId: uuid.nullish(),
  rentalOrderId: uuid.nullish(),
  workDate: isoDate,
  hours,
  rateAmount: moneyNonNegative.nullish(),
  description: optText(2000),
  submit: z.boolean().default(false),
});

export const updateTimesheet = z
  .object({
    workDate: isoDate.optional(),
    hours: hours.optional(),
    rateAmount: moneyNonNegative.nullish(),
    description: optText(2000),
    status: z.enum(["DRAFT", "SUBMITTED", "REJECTED"]).optional(),
    rejectionReason: optText(1000),
  })
  .refine((v) => v.status !== "REJECTED" || Boolean(v.rejectionReason), { message: "A rejection reason is required", path: ["rejectionReason"] });

export const approveTimesheets = z.object({ ids: z.array(uuid).min(1).max(200) });

/* ───────── Directory / schedule ───────── */

export const directoryQuery = z.object({
  q: z.string().trim().max(120).optional(),
  type: staffType.optional(),
  active: bool.default("true"),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

export const scheduleQuery = z
  .object({ from: isoDate, to: isoDate, staffId: uuid.optional() })
  .refine((v) => v.to >= v.from, { message: "`to` must not be before `from`", path: ["to"] });

export type AssignStaffInput = z.input<typeof assignStaff>;
export type CreateTimesheetInput = z.input<typeof createTimesheet>;
