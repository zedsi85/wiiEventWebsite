import { z } from "zod";
import { crm, idParam, uuid } from "@wiievent/validation";
import { defineRoute } from "@/server/http/route";
import * as svc from "./service";

const tags = ["customers"];
const leadTags = ["leads"];
const customerChild = z.object({ id: uuid, childId: uuid });

export const listCustomers = defineRoute({
  method: "GET", path: "/api/v1/customers", summary: "List customers", tags, permission: "crm.customers.read", query: crm.listCustomersQuery,
  handler: ({ db, query }) => svc.listCustomers(db, query),
});
export const createCustomer = defineRoute({
  method: "POST", path: "/api/v1/customers", summary: "Create a customer (optionally with a primary contact and address)", tags, permission: "crm.customers.write", body: crm.createCustomer, idempotent: true,
  audit: { action: "customer.create", entityType: "customer" },
  handler: ({ db, body, actor }) => svc.createCustomer(db, body, actor!.userId),
});
export const searchCustomers = defineRoute({
  method: "GET", path: "/api/v1/customers/search", summary: "Quick customer search for pickers", tags, permission: "crm.customers.read",
  query: z.object({ q: z.string().trim().max(120).default(""), limit: z.coerce.number().int().min(1).max(50).default(10) }),
  handler: ({ db, query }) => svc.searchCustomers(db, query.q, query.limit),
});
export const getCustomer = defineRoute({
  method: "GET", path: "/api/v1/customers/{id}", summary: "Customer with contacts, addresses, notes and documents", tags, permission: "crm.customers.read", params: idParam,
  handler: ({ db, params }) => svc.getCustomer(db, params.id),
});
export const updateCustomer = defineRoute({
  method: "PATCH", path: "/api/v1/customers/{id}", summary: "Update a customer", tags, permission: "crm.customers.write", params: idParam, body: crm.updateCustomer,
  audit: { action: "customer.update", entityType: "customer" },
  handler: ({ db, params, body }) => svc.updateCustomer(db, params.id, body),
});
export const customerStats = defineRoute({
  method: "GET", path: "/api/v1/customers/{id}/stats", summary: "Customer activity summary (orders, projects, invoices)", tags, permission: "crm.customers.read", params: idParam,
  handler: ({ db, params }) => svc.customerStats(db, params.id),
});

export const addContact = defineRoute({
  method: "POST", path: "/api/v1/customers/{id}/contacts", summary: "Add a contact", tags, permission: "crm.customers.write", params: idParam, body: crm.createContact,
  audit: { action: "customer.contact.create", entityType: "customer" },
  handler: ({ db, params, body }) => svc.addContact(db, params.id, body),
});
export const updateContact = defineRoute({
  method: "PATCH", path: "/api/v1/customers/{id}/contacts/{childId}", summary: "Update a contact", tags, permission: "crm.customers.write", params: customerChild, body: crm.updateContact,
  audit: { action: "customer.contact.update", entityType: "customer" },
  handler: ({ db, params, body }) => svc.updateContact(db, params.id, params.childId, body),
});
export const deleteContact = defineRoute({
  method: "DELETE", path: "/api/v1/customers/{id}/contacts/{childId}", summary: "Delete a contact", tags, permission: "crm.customers.write", params: customerChild,
  audit: { action: "customer.contact.delete", entityType: "customer" },
  handler: async ({ db, params }) => { await svc.deleteContact(db, params.id, params.childId); return { deleted: true }; },
});

export const addAddress = defineRoute({
  method: "POST", path: "/api/v1/customers/{id}/addresses", summary: "Add an address", tags, permission: "crm.customers.write", params: idParam, body: crm.createAddress.extend({ isBilling: z.boolean().default(false) }),
  audit: { action: "customer.address.create", entityType: "customer" },
  handler: ({ db, params, body }) => svc.addAddress(db, params.id, body),
});
export const updateAddress = defineRoute({
  method: "PATCH", path: "/api/v1/customers/{id}/addresses/{childId}", summary: "Update an address", tags, permission: "crm.customers.write", params: customerChild, body: crm.updateAddress.extend({ isBilling: z.boolean().optional() }),
  audit: { action: "customer.address.update", entityType: "customer" },
  handler: ({ db, params, body }) => svc.updateAddress(db, params.id, params.childId, body),
});
export const deleteAddress = defineRoute({
  method: "DELETE", path: "/api/v1/customers/{id}/addresses/{childId}", summary: "Delete an address", tags, permission: "crm.customers.write", params: customerChild,
  audit: { action: "customer.address.delete", entityType: "customer" },
  handler: async ({ db, params }) => { await svc.deleteAddress(db, params.id, params.childId); return { deleted: true }; },
});

export const addNote = defineRoute({
  method: "POST", path: "/api/v1/customers/{id}/notes", summary: "Add a note", tags, permission: "crm.customers.write", params: idParam, body: crm.createNote,
  handler: ({ db, params, body, actor }) => svc.addNote(db, params.id, body, actor!.userId),
});
export const deleteNote = defineRoute({
  method: "DELETE", path: "/api/v1/customers/{id}/notes/{childId}", summary: "Delete a note", tags, permission: "crm.customers.write", params: customerChild,
  handler: async ({ db, params }) => { await svc.deleteNote(db, params.id, params.childId); return { deleted: true }; },
});

export const listLeads = defineRoute({
  method: "GET", path: "/api/v1/leads", summary: "List leads", tags: leadTags, permission: "crm.leads.read", query: crm.listLeadsQuery,
  handler: ({ db, query }) => svc.listLeads(db, query),
});
export const leadPipeline = defineRoute({
  method: "GET", path: "/api/v1/leads/pipeline", summary: "Leads for the pipeline board", tags: leadTags, permission: "crm.leads.read",
  query: z.object({ division: crm.division.optional() }),
  handler: ({ db, query }) => svc.leadPipeline(db, query.division),
});
export const createLead = defineRoute({
  method: "POST", path: "/api/v1/leads", summary: "Create a lead", tags: leadTags, permission: "crm.leads.write", body: crm.createLead, idempotent: true,
  audit: { action: "lead.create", entityType: "lead" },
  handler: ({ db, body, actor }) => svc.createLead(db, body, actor!.userId),
});
export const getLead = defineRoute({
  method: "GET", path: "/api/v1/leads/{id}", summary: "Lead with activities", tags: leadTags, permission: "crm.leads.read", params: idParam,
  handler: ({ db, params }) => svc.getLead(db, params.id),
});
export const updateLead = defineRoute({
  method: "PATCH", path: "/api/v1/leads/{id}", summary: "Update a lead", tags: leadTags, permission: "crm.leads.write", params: idParam, body: crm.updateLead,
  audit: { action: "lead.update", entityType: "lead" },
  handler: ({ db, params, body }) => svc.updateLead(db, params.id, body),
});
export const transitionLead = defineRoute({
  method: "POST", path: "/api/v1/leads/{id}/transition", summary: "Move a lead to another stage", tags: leadTags, permission: "crm.leads.write", params: idParam, body: crm.transitionLead,
  audit: { action: "lead.transition", entityType: "lead" },
  handler: ({ db, params, body }) => svc.transitionLead(db, params.id, body),
});
export const addLeadActivity = defineRoute({
  method: "POST", path: "/api/v1/leads/{id}/activities", summary: "Log a call, e-mail, meeting, note or task on a lead", tags: leadTags, permission: "crm.leads.write", params: idParam, body: crm.createLeadActivity,
  handler: ({ db, params, body, actor }) => svc.addLeadActivity(db, params.id, body, actor!.userId),
});
