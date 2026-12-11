import { z } from "zod";
import { events, idParam } from "@wiievent/validation";
import { defineRoute } from "@/server/http/route";
import * as svc from "./service";

const briefTags = ["event-briefs"];
const projectTags = ["event-projects"];
const proposalTags = ["event-proposals"];
const budgetTags = ["event-budgets"];
const productionTags = ["event-production"];
const taskTags = ["event-tasks"];
const { childParam, reqParam } = events;
const deleted = { deleted: true };

/* ───────────────────────── Lookups (pickers) ───────────────────────── */

const anyEventsRead = ["events.projects.read", "events.proposals.read", "events.briefs.read", "events.tasks.read"];

export const listPeople = defineRoute({
  method: "GET", path: "/api/v1/events/people", summary: "Active staff profiles (names only) for project manager / assignee pickers", tags: projectTags, permission: anyEventsRead,
  handler: ({ db }) => svc.listPeople(db),
});
export const searchEquipment = defineRoute({
  method: "GET", path: "/api/v1/events/equipment", summary: "Equipment search for the proposal builder", tags: proposalTags, permission: ["events.proposals.read", "events.projects.read"], query: events.equipmentSearchQuery,
  handler: ({ db, query }) => svc.searchEquipment(db, query.q, query.limit),
});
export const listSuppliers = defineRoute({
  method: "GET", path: "/api/v1/events/suppliers", summary: "Active suppliers for pickers", tags: proposalTags, permission: ["events.proposals.read", "events.projects.read"],
  handler: ({ db }) => svc.listSuppliers(db),
});
export const listStaff = defineRoute({
  method: "GET", path: "/api/v1/events/staff", summary: "Staff directory (employees + freelancers) for crew assignment", tags: projectTags, permission: "events.projects.read",
  handler: ({ db }) => svc.staffDirectory(db),
});
export const listTaxRates = defineRoute({
  method: "GET", path: "/api/v1/events/tax-rates", summary: "Active tax rates", tags: proposalTags, permission: "events.proposals.read",
  handler: ({ db }) => svc.listTaxRates(db),
});

/* ───────────────────────── Leads & briefs ───────────────────────── */

export const listEventLeads = defineRoute({
  method: "GET", path: "/api/v1/events/leads", summary: "Event-production leads", tags: briefTags, permission: "crm.leads.read",
  query: events.listBriefsQuery.extend({ leadStatus: z.string().trim().max(30).optional() }),
  handler: ({ db, query }) => svc.listEventLeads(db, query),
});

export const listBriefs = defineRoute({
  method: "GET", path: "/api/v1/events/briefs", summary: "List event briefs", tags: briefTags, permission: "events.briefs.read", query: events.listBriefsQuery,
  handler: ({ db, query }) => svc.listBriefs(db, query),
});
export const createBrief = defineRoute({
  method: "POST", path: "/api/v1/events/briefs", summary: "Record an internal event brief (creates the lead)", tags: briefTags, permission: "events.briefs.write", body: events.createBrief, idempotent: true,
  audit: { action: "event_brief.create", entityType: "event_brief" },
  handler: ({ db, body }) => svc.createBrief(db, body),
});
export const getBrief = defineRoute({
  method: "GET", path: "/api/v1/events/briefs/{id}", summary: "Event brief with every field", tags: briefTags, permission: "events.briefs.read", params: idParam,
  handler: ({ db, params }) => svc.getBrief(db, params.id),
});
export const updateBrief = defineRoute({
  method: "PATCH", path: "/api/v1/events/briefs/{id}", summary: "Update brief details or internal notes", tags: briefTags, permission: "events.briefs.write", params: idParam, body: events.updateBrief,
  audit: { action: "event_brief.update", entityType: "event_brief" },
  handler: ({ db, params, body }) => svc.updateBrief(db, params.id, body),
});
export const assignBrief = defineRoute({
  method: "POST", path: "/api/v1/events/briefs/{id}/assign", summary: "Assign a brief (NEW → REVIEWING)", tags: briefTags, permission: "events.briefs.write", params: idParam, body: events.assignBrief,
  audit: { action: "event_brief.assign", entityType: "event_brief" },
  handler: ({ db, params, body }) => svc.assignBrief(db, params.id, body.userId),
});
export const convertBrief = defineRoute({
  method: "POST", path: "/api/v1/events/briefs/{id}/convert", summary: "Convert a brief into an event project (create_project_from_brief)", tags: briefTags, permission: "events.projects.write", params: idParam, body: events.convertBrief,
  audit: { action: "event_brief.convert", entityType: "event_brief" },
  handler: ({ db, params, body }) => svc.convertBrief(db, params.id, body),
});
export const declineBrief = defineRoute({
  method: "POST", path: "/api/v1/events/briefs/{id}/decline", summary: "Decline a brief with a reason", tags: briefTags, permission: "events.briefs.write", params: idParam, body: events.declineBrief,
  audit: { action: "event_brief.decline", entityType: "event_brief" },
  handler: ({ db, params, body }) => svc.declineBrief(db, params.id, body.reason),
});

/* ───────────────────────── Projects ───────────────────────── */

export const listProjects = defineRoute({
  method: "GET", path: "/api/v1/events/projects", summary: "List event projects", tags: projectTags, permission: "events.projects.read", query: events.listProjectsQuery,
  handler: async ({ db, query, actor }) => {
    const page = await svc.listProjects(db, query);
    return svc.canSeeProjectFinancials(actor) ? page : { ...page, data: page.data.map(svc.withoutFinancials) };
  },
});
export const createProject = defineRoute({
  method: "POST", path: "/api/v1/events/projects", summary: "Create an event project without a brief", tags: projectTags, permission: "events.projects.write", body: events.createProject, idempotent: true,
  audit: { action: "event_project.create", entityType: "event_project" },
  handler: ({ db, body, actor }) => svc.createProject(db, body, actor!.userId),
});
export const getProject = defineRoute({
  method: "GET", path: "/api/v1/events/projects/{id}", summary: "Event project with customer and contacts", tags: projectTags, permission: "events.projects.read", params: idParam,
  handler: async ({ db, params, actor }) => {
    const project = await svc.getProject(db, params.id);
    return svc.canSeeProjectFinancials(actor) ? project : svc.withoutFinancials(project);
  },
});
export const updateProject = defineRoute({
  method: "PATCH", path: "/api/v1/events/projects/{id}", summary: "Update project details (not status)", tags: projectTags, permission: "events.projects.write", params: idParam, body: events.updateProject,
  audit: { action: "event_project.update", entityType: "event_project" },
  handler: ({ db, params, body }) => svc.updateProject(db, params.id, body),
});
export const transitionProject = defineRoute({
  method: "POST", path: "/api/v1/events/projects/{id}/transition", summary: "Move the project to another status (transition_event_project)", tags: projectTags, permission: ["events.projects.write", "events.projects.close"], params: idParam, body: events.transitionProject,
  audit: { action: "event_project.transition", entityType: "event_project" },
  handler: ({ db, params, body }) => svc.transitionProject(db, params.id, body),
});
export const listProjectActivity = defineRoute({
  method: "GET", path: "/api/v1/events/projects/{id}/activity", summary: "Project activity log", tags: projectTags, permission: "events.projects.read", params: idParam,
  handler: ({ db, params }) => svc.projectActivity(db, params.id, 200),
});
export const addProjectNote = defineRoute({
  method: "POST", path: "/api/v1/events/projects/{id}/activity", summary: "Add a note to the project activity log", tags: projectTags, permission: "events.projects.read", params: idParam, body: events.createActivityNote,
  handler: ({ db, params, body, actor }) => svc.addActivityNote(db, params.id, body.message, actor!.userId),
});

export const listProjectContacts = defineRoute({
  method: "GET", path: "/api/v1/events/projects/{id}/contacts", summary: "Project contacts", tags: projectTags, permission: "events.projects.read", params: idParam,
  handler: async ({ db, params }) => (await svc.getProject(db, params.id)).event_project_contacts,
});
export const createProjectContact = defineRoute({
  method: "POST", path: "/api/v1/events/projects/{id}/contacts", summary: "Add a project contact", tags: projectTags, permission: "events.projects.write", params: idParam, body: events.createProjectContact,
  audit: { action: "event_project.contact.create", entityType: "event_project" },
  handler: ({ db, params, body }) => svc.createProjectContact(db, params.id, body),
});
export const updateProjectContact = defineRoute({
  method: "PATCH", path: "/api/v1/events/projects/{id}/contacts/{childId}", summary: "Update a project contact", tags: projectTags, permission: "events.projects.write", params: childParam, body: events.updateProjectContact,
  audit: { action: "event_project.contact.update", entityType: "event_project" },
  handler: ({ db, params, body }) => svc.updateProjectContact(db, params.id, params.childId, body),
});
export const deleteProjectContact = defineRoute({
  method: "DELETE", path: "/api/v1/events/projects/{id}/contacts/{childId}", summary: "Delete a project contact", tags: projectTags, permission: "events.projects.write", params: childParam,
  audit: { action: "event_project.contact.delete", entityType: "event_project" },
  handler: async ({ db, params }) => { await svc.deleteProjectContact(db, params.id, params.childId); return deleted; },
});

export const listProjectDocuments = defineRoute({
  method: "GET", path: "/api/v1/events/projects/{id}/documents", summary: "Project documents with short-lived signed URLs", tags: projectTags, permission: "events.projects.read", params: idParam,
  handler: ({ db, params }) => svc.listProjectDocuments(db, params.id),
});
export const uploadProjectDocument = defineRoute({
  method: "POST", path: "/api/v1/events/projects/{id}/documents", summary: "Upload a document (multipart/form-data: file, title, kind)", tags: projectTags, permission: "events.projects.write", params: idParam,
  audit: { action: "event_project.document.upload", entityType: "event_project" },
  handler: async ({ db, params, req, actor }) => svc.uploadProjectDocument(db, params.id, await req.formData(), actor!.userId),
});
export const deleteProjectDocument = defineRoute({
  method: "DELETE", path: "/api/v1/events/projects/{id}/documents/{childId}", summary: "Delete a project document", tags: projectTags, permission: "events.projects.write", params: childParam,
  audit: { action: "event_project.document.delete", entityType: "event_project" },
  handler: async ({ db, params }) => { await svc.deleteProjectDocument(db, params.id, params.childId); return deleted; },
});

export const projectProfitability = defineRoute({
  method: "GET", path: "/api/v1/events/projects/{id}/profitability", summary: "Contract vs invoiced vs collected, estimated vs actual cost, margin", tags: projectTags, permission: svc.PROJECT_FINANCIALS_READ, params: idParam,
  handler: ({ db, params }) => svc.projectProfitability(db, params.id),
});
export const listProjectInvoices = defineRoute({
  method: "GET", path: "/api/v1/events/projects/{id}/invoices", summary: "Invoices of the project", tags: projectTags, permission: ["finance.invoices.read"], params: idParam,
  handler: ({ db, params }) => svc.projectInvoices(db, params.id),
});
export const createProjectInvoice = defineRoute({
  method: "POST", path: "/api/v1/events/projects/{id}/invoices", summary: "Create a deposit (x %) or final draft invoice from the approved proposal", tags: projectTags, permission: "finance.invoices.write", params: idParam, body: events.createProjectInvoice, idempotent: true,
  audit: { action: "event_project.invoice.create", entityType: "event_project" },
  handler: ({ db, params, body }) => svc.createProjectInvoice(db, params.id, body),
});

export const projectRequirements = defineRoute({
  method: "GET", path: "/api/v1/events/projects/{id}/requirements", summary: "Equipment, staff and supplier requirements with assignments", tags: projectTags, permission: "events.projects.read", params: idParam,
  handler: ({ db, params }) => svc.projectRequirements(db, params.id),
});
export const reserveProjectEquipment = defineRoute({
  method: "POST", path: "/api/v1/events/projects/{id}/requirements/equipment/reserve", summary: "Reserve all or selected equipment requirements (INSUFFICIENT_STOCK on conflict)", tags: projectTags, permission: ["events.projects.write", "inventory.reservations.write"], params: idParam, body: events.reserveEquipment,
  audit: { action: "event_project.equipment.reserve", entityType: "event_project" },
  handler: ({ db, params, body }) => svc.reserveEquipment(db, params.id, body.requirementIds),
});
export const assignProjectStaff = defineRoute({
  method: "POST", path: "/api/v1/events/projects/{id}/requirements/staff/{reqId}/assign", summary: "Assign a staff member to a staff requirement (STAFF_DOUBLE_BOOKED on overlap)", tags: projectTags, permission: "workforce.assignments.write", params: reqParam, body: events.assignStaff,
  audit: { action: "event_project.staff.assign", entityType: "event_project" },
  handler: ({ db, params, body }) => svc.assignStaffToRequirement(db, params.id, params.reqId, body),
});
export const createRequirementPurchaseOrder = defineRoute({
  method: "POST", path: "/api/v1/events/projects/{id}/requirements/supplier/{reqId}/purchase-order", summary: "Create a draft purchase order from a supplier requirement", tags: projectTags, permission: "procurement.orders.write", params: reqParam, body: events.createPurchaseOrder,
  audit: { action: "event_project.purchase_order.create", entityType: "event_project" },
  handler: ({ db, params, body }) => svc.createPurchaseOrderFromRequirement(db, params.id, params.reqId, body.supplierId),
});
export const reviseProjectBudget = defineRoute({
  method: "POST", path: "/api/v1/events/projects/{id}/budgets", summary: "Open an editable DRAFT revision of the latest budget", tags: budgetTags, permission: "events.budgets.write", params: idParam,
  audit: { action: "event_budget.revise", entityType: "event_project" },
  handler: ({ db, params }) => svc.reviseBudget(db, params.id),
});

export const eventCalendar = defineRoute({
  method: "GET", path: "/api/v1/events/calendar", summary: "Projects overlapping a date range (setup → dismantling)", tags: projectTags, permission: "events.projects.read", query: events.calendarQuery,
  handler: ({ db, query }) => svc.calendar(db, query.from, query.to),
});

/* ───────────────────────── Proposals ───────────────────────── */

export const listProposals = defineRoute({
  method: "GET", path: "/api/v1/event-proposals", summary: "List event proposals", tags: proposalTags, permission: "events.proposals.read", query: events.listProposalsQuery,
  handler: ({ db, query }) => svc.listProposals(db, query),
});
export const createProposal = defineRoute({
  method: "POST", path: "/api/v1/event-proposals", summary: "Create a proposal (v1 draft) for a project", tags: proposalTags, permission: "events.proposals.write", body: events.createProposal, idempotent: true,
  audit: { action: "event_proposal.create", entityType: "event_proposal" },
  handler: ({ db, body }) => svc.createProposal(db, body),
});
export const getProposal = defineRoute({
  method: "GET", path: "/api/v1/event-proposals/{id}", summary: "Proposal with versions, sections and items of the selected version", tags: proposalTags, permission: "events.proposals.read", params: idParam, query: events.proposalVersionQuery,
  handler: ({ db, params, query }) => svc.getProposal(db, params.id, query.versionId),
});
export const updateProposal = defineRoute({
  method: "PATCH", path: "/api/v1/event-proposals/{id}", summary: "Update title, validity, payment terms, T&Cs, notes, draft summary", tags: proposalTags, permission: "events.proposals.write", params: idParam, body: events.updateProposal,
  audit: { action: "event_proposal.update", entityType: "event_proposal" },
  handler: ({ db, params, body }) => svc.updateProposal(db, params.id, body),
});
export const createSection = defineRoute({
  method: "POST", path: "/api/v1/event-proposals/{id}/sections", summary: "Add a section to the current draft version", tags: proposalTags, permission: "events.proposals.write", params: idParam, body: events.createSection,
  handler: ({ db, params, body }) => svc.createSection(db, params.id, body),
});
export const updateSection = defineRoute({
  method: "PATCH", path: "/api/v1/event-proposals/{id}/sections/{childId}", summary: "Update a section", tags: proposalTags, permission: "events.proposals.write", params: childParam, body: events.updateSection,
  handler: ({ db, params, body }) => svc.updateSection(db, params.id, params.childId, body),
});
export const deleteSection = defineRoute({
  method: "DELETE", path: "/api/v1/event-proposals/{id}/sections/{childId}", summary: "Delete a section and its items", tags: proposalTags, permission: "events.proposals.write", params: childParam,
  handler: async ({ db, params }) => { await svc.deleteSection(db, params.id, params.childId); return deleted; },
});
export const createItem = defineRoute({
  method: "POST", path: "/api/v1/event-proposals/{id}/items", summary: "Add an item (totals and margins are computed by the database)", tags: proposalTags, permission: "events.proposals.write", params: idParam, body: events.createItem,
  handler: ({ db, params, body }) => svc.createItem(db, params.id, body),
});
export const updateItem = defineRoute({
  method: "PATCH", path: "/api/v1/event-proposals/{id}/items/{childId}", summary: "Update an item of the draft version", tags: proposalTags, permission: "events.proposals.write", params: childParam, body: events.updateItem,
  handler: ({ db, params, body }) => svc.updateItem(db, params.id, params.childId, body),
});
export const deleteItem = defineRoute({
  method: "DELETE", path: "/api/v1/event-proposals/{id}/items/{childId}", summary: "Delete an item of the draft version", tags: proposalTags, permission: "events.proposals.write", params: childParam,
  handler: async ({ db, params }) => { await svc.deleteItem(db, params.id, params.childId); return deleted; },
});
export const newProposalVersion = defineRoute({
  method: "POST", path: "/api/v1/event-proposals/{id}/versions", summary: "Copy the issued version into a new editable draft", tags: proposalTags, permission: "events.proposals.write", params: idParam,
  audit: { action: "event_proposal.new_version", entityType: "event_proposal" },
  handler: ({ db, params }) => svc.newProposalVersion(db, params.id),
});
export const sendProposal = defineRoute({
  method: "POST", path: "/api/v1/event-proposals/{id}/send", summary: "Issue the current version, render the PROPOSAL PDF and e-mail it", tags: proposalTags, permission: "events.proposals.send", params: idParam, body: events.sendProposal,
  audit: { action: "event_proposal.send", entityType: "event_proposal" },
  handler: ({ db, params, body, actor }) => svc.sendProposal(db, params.id, body, actor!.userId),
});
export const approveProposal = defineRoute({
  method: "POST", path: "/api/v1/event-proposals/{id}/approve", summary: "Record explicit customer approval (creates budget, milestones, tasks, requirements)", tags: proposalTags, permission: "events.proposals.approve", params: idParam, body: events.approveProposal,
  audit: { action: "event_proposal.approve", entityType: "event_proposal" },
  handler: ({ db, params, body }) => svc.approveProposal(db, params.id, body),
});
export const rejectProposal = defineRoute({
  method: "POST", path: "/api/v1/event-proposals/{id}/reject", summary: "Record the customer's rejection", tags: proposalTags, permission: "events.proposals.write", params: idParam, body: events.rejectProposal,
  audit: { action: "event_proposal.reject", entityType: "event_proposal" },
  handler: ({ db, params, body }) => svc.rejectProposal(db, params.id, body.reason),
});
export const proposalPdf = defineRoute({
  method: "GET", path: "/api/v1/event-proposals/{id}/pdf", summary: "Short-lived signed URL of the PROPOSAL PDF (current or ?versionId)", tags: proposalTags, permission: "events.proposals.read", params: idParam, query: events.proposalVersionQuery,
  handler: ({ db, params, query, actor }) => svc.proposalPdf(db, params.id, query.versionId, actor!.userId),
});

/* ───────────────────────── Budgets ───────────────────────── */

export const listBudgets = defineRoute({
  method: "GET", path: "/api/v1/event-budgets", summary: "All project budgets", tags: budgetTags, permission: "events.budgets.read", query: events.listBudgetsQuery,
  handler: ({ db, query }) => svc.listBudgets(db, query),
});
export const getBudget = defineRoute({
  method: "GET", path: "/api/v1/event-budgets/{id}", summary: "Budget with items", tags: budgetTags, permission: "events.budgets.read", params: idParam,
  handler: ({ db, params }) => svc.getBudget(db, params.id),
});
export const updateBudget = defineRoute({
  method: "PATCH", path: "/api/v1/event-budgets/{id}", summary: "Update budget notes", tags: budgetTags, permission: "events.budgets.write", params: idParam, body: events.updateBudget,
  audit: { action: "event_budget.update", entityType: "event_budget" },
  handler: ({ db, params, body }) => svc.updateBudget(db, params.id, body),
});
export const updateBudgetItem = defineRoute({
  method: "PATCH", path: "/api/v1/event-budgets/{id}/items/{childId}", summary: "Edit a budget line (estimates only while the budget is DRAFT)", tags: budgetTags, permission: "events.budgets.write", params: childParam, body: events.updateBudgetItem,
  audit: { action: "event_budget.item.update", entityType: "event_budget" },
  handler: ({ db, params, body }) => svc.updateBudgetItem(db, params.id, params.childId, body),
});
export const approveBudget = defineRoute({
  method: "POST", path: "/api/v1/event-budgets/{id}/approve", summary: "Approve a DRAFT budget revision (locks the previous one)", tags: budgetTags, permission: "events.budgets.write", params: idParam,
  audit: { action: "event_budget.approve", entityType: "event_budget" },
  handler: ({ db, params }) => svc.approveBudget(db, params.id),
});

/* ───────────────────────── Production (milestones, timeline, checklists, incidents) ───────────────────────── */

export const listMilestones = defineRoute({
  method: "GET", path: "/api/v1/production/milestones", summary: "Milestones of a project", tags: productionTags, permission: "events.tasks.read", query: events.projectScopedQuery,
  handler: ({ db, query }) => svc.listMilestones(db, query.projectId),
});
export const createMilestone = defineRoute({
  method: "POST", path: "/api/v1/production/milestones", summary: "Add a milestone", tags: productionTags, permission: "events.tasks.write", body: events.createMilestone,
  handler: ({ db, body }) => svc.createMilestone(db, body),
});
export const updateMilestone = defineRoute({
  method: "PATCH", path: "/api/v1/production/milestones/{id}", summary: "Update or complete a milestone", tags: productionTags, permission: "events.tasks.write", params: idParam, body: events.updateMilestone,
  handler: ({ db, params, body, actor }) => svc.updateMilestone(db, params.id, body, actor!.userId),
});
export const deleteMilestone = defineRoute({
  method: "DELETE", path: "/api/v1/production/milestones/{id}", summary: "Delete a milestone", tags: productionTags, permission: "events.tasks.write", params: idParam,
  handler: async ({ db, params }) => { await svc.deleteMilestone(db, params.id); return deleted; },
});

export const listTimeline = defineRoute({
  method: "GET", path: "/api/v1/production/timeline", summary: "Event-day timeline of a project", tags: productionTags, permission: "events.projects.read", query: events.projectScopedQuery,
  handler: ({ db, query }) => svc.listTimeline(db, query.projectId),
});
export const createTimelineEntry = defineRoute({
  method: "POST", path: "/api/v1/production/timeline", summary: "Add a timeline entry", tags: productionTags, permission: "events.execution.write", body: events.createTimelineEntry,
  handler: ({ db, body }) => svc.createTimelineEntry(db, body),
});
export const updateTimelineEntry = defineRoute({
  method: "PATCH", path: "/api/v1/production/timeline/{id}", summary: "Update a timeline entry (status buttons)", tags: productionTags, permission: "events.execution.write", params: idParam, body: events.updateTimelineEntry,
  handler: ({ db, params, body }) => svc.updateTimelineEntry(db, params.id, body),
});
export const deleteTimelineEntry = defineRoute({
  method: "DELETE", path: "/api/v1/production/timeline/{id}", summary: "Delete a timeline entry", tags: productionTags, permission: "events.execution.write", params: idParam,
  handler: async ({ db, params }) => { await svc.deleteTimelineEntry(db, params.id); return deleted; },
});

export const listChecklists = defineRoute({
  method: "GET", path: "/api/v1/production/checklists", summary: "Checklists (with items) of a project", tags: productionTags, permission: "events.projects.read", query: events.projectScopedQuery,
  handler: ({ db, query }) => svc.listChecklists(db, query.projectId),
});
export const createChecklist = defineRoute({
  method: "POST", path: "/api/v1/production/checklists", summary: "Create a checklist with optional items", tags: productionTags, permission: "events.execution.write", body: events.createChecklist,
  handler: ({ db, body }) => svc.createChecklist(db, body),
});
export const updateChecklist = defineRoute({
  method: "PATCH", path: "/api/v1/production/checklists/{id}", summary: "Rename / re-kind a checklist", tags: productionTags, permission: "events.execution.write", params: idParam, body: events.updateChecklist,
  handler: ({ db, params, body }) => svc.updateChecklist(db, params.id, body),
});
export const deleteChecklist = defineRoute({
  method: "DELETE", path: "/api/v1/production/checklists/{id}", summary: "Delete a checklist", tags: productionTags, permission: "events.execution.write", params: idParam,
  handler: async ({ db, params }) => { await svc.deleteChecklist(db, params.id); return deleted; },
});
export const createChecklistItem = defineRoute({
  method: "POST", path: "/api/v1/production/checklists/{id}/items", summary: "Add a checklist item", tags: productionTags, permission: "events.execution.write", params: idParam, body: events.createChecklistItem,
  handler: ({ db, params, body }) => svc.createChecklistItem(db, params.id, body),
});
export const updateChecklistItem = defineRoute({
  method: "PATCH", path: "/api/v1/production/checklists/{id}/items/{childId}", summary: "Toggle / edit a checklist item (records who and when)", tags: productionTags, permission: "events.execution.write", params: childParam, body: events.updateChecklistItem,
  handler: ({ db, params, body, actor }) => svc.updateChecklistItem(db, params.id, params.childId, body, actor!.userId),
});
export const deleteChecklistItem = defineRoute({
  method: "DELETE", path: "/api/v1/production/checklists/{id}/items/{childId}", summary: "Delete a checklist item", tags: productionTags, permission: "events.execution.write", params: childParam,
  handler: async ({ db, params }) => { await svc.deleteChecklistItem(db, params.id, params.childId); return deleted; },
});

export const listIncidents = defineRoute({
  method: "GET", path: "/api/v1/production/incidents", summary: "Incidents of a project", tags: productionTags, permission: "events.projects.read", query: events.projectScopedQuery,
  handler: ({ db, query }) => svc.listIncidents(db, query.projectId),
});
export const createIncident = defineRoute({
  method: "POST", path: "/api/v1/production/incidents", summary: "Report an incident", tags: productionTags, permission: "events.execution.write", body: events.createIncident,
  audit: { action: "event_incident.create", entityType: "event_incident" },
  handler: ({ db, body, actor }) => svc.createIncident(db, body, actor!.userId),
});
export const updateIncident = defineRoute({
  method: "PATCH", path: "/api/v1/production/incidents/{id}", summary: "Update / resolve an incident", tags: productionTags, permission: "events.execution.write", params: idParam, body: events.updateIncident,
  audit: { action: "event_incident.update", entityType: "event_incident" },
  handler: ({ db, params, body }) => svc.updateIncident(db, params.id, body),
});

/* ───────────────────────── Tasks ───────────────────────── */

export const listTasks = defineRoute({
  method: "GET", path: "/api/v1/tasks", summary: "Production tasks across projects", tags: taskTags, permission: "events.tasks.read", query: events.listTasksQuery,
  handler: ({ db, query, actor }) => svc.listTasks(db, query, actor!.userId),
});
export const createTask = defineRoute({
  method: "POST", path: "/api/v1/tasks", summary: "Create a task", tags: taskTags, permission: "events.tasks.write", body: events.createTask, idempotent: true,
  audit: { action: "event_task.create", entityType: "event_task" },
  handler: ({ db, body, actor }) => svc.createTask(db, body, actor!.userId),
});
export const updateTask = defineRoute({
  method: "PATCH", path: "/api/v1/tasks/{id}", summary: "Update a task (assignees may update their own tasks)", tags: taskTags, permission: ["events.tasks.write", "events.tasks.read"], params: idParam, body: events.updateTask,
  audit: { action: "event_task.update", entityType: "event_task" },
  handler: ({ db, params, body, actor }) => svc.updateTask(db, params.id, body, actor!.userId),
});
export const deleteTask = defineRoute({
  method: "DELETE", path: "/api/v1/tasks/{id}", summary: "Delete a task", tags: taskTags, permission: "events.tasks.write", params: idParam,
  audit: { action: "event_task.delete", entityType: "event_task" },
  handler: async ({ db, params }) => { await svc.deleteTask(db, params.id); return deleted; },
});
export const listTaskComments = defineRoute({
  method: "GET", path: "/api/v1/tasks/{id}/comments", summary: "Task comments", tags: taskTags, permission: "events.tasks.read", params: idParam,
  handler: ({ db, params }) => svc.listTaskComments(db, params.id),
});
export const addTaskComment = defineRoute({
  method: "POST", path: "/api/v1/tasks/{id}/comments", summary: "Comment on a task", tags: taskTags, permission: "events.tasks.read", params: idParam, body: events.createTaskComment,
  handler: ({ db, params, body, actor }) => svc.addTaskComment(db, params.id, body.body, actor!.userId),
});
