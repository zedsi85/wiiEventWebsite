import { z } from "zod";
import { CUSTOMER_TYPES, LEAD_SOURCES, LEAD_STATUSES, BUSINESS_DIVISIONS } from "@wiievent/shared/enums";
import { address, email, isoDate, isoDateTime, longText, moneyNonNegative, nonEmpty, pageQuery, phone, shortText, uuid, patchOf } from "./common";

export const customerType = z.enum(CUSTOMER_TYPES);
export const leadStatus = z.enum(LEAD_STATUSES);
export const leadSource = z.enum(LEAD_SOURCES);
export const division = z.enum(BUSINESS_DIVISIONS);

export const listCustomersQuery = pageQuery.extend({
  type: customerType.optional(),
  active: z.enum(["true", "false"]).optional(),
  ownerId: uuid.optional(),
  tag: z.string().trim().max(40).optional(),
});

export const createCustomer = z.object({
  type: customerType.default("COMPANY"),
  displayName: nonEmpty.max(160),
  legalName: shortText.optional(),
  taxId: z.string().trim().max(40).optional(),
  registrationNumber: z.string().trim().max(40).optional(),
  email: email.optional(),
  phone: phone.optional(),
  website: z.string().trim().url().max(200).optional(),
  industry: shortText.optional(),
  preferredLanguage: z.enum(["fr", "en", "ar"]).default("fr"),
  paymentTermsDays: z.coerce.number().int().min(0).max(180).default(30),
  creditLimit: moneyNonNegative.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  notes: longText.optional(),
  ownerId: uuid.optional(),
  source: leadSource.optional(),
  address: address.optional(),
  primaryContact: z.object({ firstName: nonEmpty.max(80), lastName: z.string().trim().max(80).default(""), email: email.optional(), phone: phone.optional(), jobTitle: shortText.optional() }).optional(),
});

export const updateCustomer = patchOf(createCustomer.omit({ address: true, primaryContact: true })).extend({ isActive: z.boolean().optional() });

export const createContact = z.object({
  firstName: nonEmpty.max(80),
  lastName: z.string().trim().max(80).default(""),
  jobTitle: shortText.optional(),
  email: email.optional(),
  phone: phone.optional(),
  mobile: phone.optional(),
  isPrimary: z.boolean().default(false),
  receivesInvoices: z.boolean().default(false),
  notes: longText.optional(),
});
export const updateContact = patchOf(createContact);

export const createAddress = address;
export const updateAddress = patchOf(address);

export const createNote = z.object({ body: nonEmpty.max(5000), isPinned: z.boolean().default(false) });

export const listLeadsQuery = pageQuery.extend({
  status: leadStatus.optional(),
  division: division.optional(),
  ownerId: uuid.optional(),
  source: leadSource.optional(),
  customerId: uuid.optional(),
});

export const createLead = z.object({
  division,
  title: nonEmpty.max(200),
  source: leadSource.default("OTHER"),
  customerId: uuid.optional(),
  contactName: shortText.optional(),
  contactEmail: email.optional(),
  contactPhone: phone.optional(),
  companyName: shortText.optional(),
  eventDate: isoDate.optional(),
  estimatedValue: moneyNonNegative.optional(),
  probability: z.coerce.number().int().min(0).max(100).optional(),
  description: longText.optional(),
  ownerId: uuid.optional(),
  nextActionAt: isoDateTime.optional(),
});
export const updateLead = patchOf(createLead).extend({ lostReason: z.string().trim().max(500).optional() });

export const transitionLead = z.object({ status: leadStatus, reason: z.string().trim().max(500).optional() });

export const createLeadActivity = z.object({
  type: z.enum(["NOTE", "CALL", "EMAIL", "MEETING", "TASK"]).default("NOTE"),
  body: nonEmpty.max(5000),
  occurredAt: isoDateTime.optional(),
  dueAt: isoDateTime.optional(),
});

export const customerSummary = z.object({
  id: uuid, customerNumber: z.string(), type: customerType, displayName: z.string(), email: z.string().nullable(), phone: z.string().nullable(), isActive: z.boolean(),
});
