import { errors } from "@wiievent/shared/errors";
import { idParam, logistics, procurement, workforce } from "@wiievent/validation";
import { defineRoute } from "@/server/http/route";
import { hasPermission } from "@/lib/permissions";
import { generateDocument } from "@/server/pdf/generate";
import { signedDocumentUrl } from "@/server/pdf/storage";
import * as wf from "./service-workforce";
import * as pr from "./service-procurement";
import * as lg from "./service-logistics";

const wfTags = ["workforce"];
const supTags = ["suppliers"];
const poTags = ["procurement"];
const lgTags = ["logistics"];

const STAFF_READ = "workforce.staff.read";
const STAFF_WRITE = "workforce.staff.write";

/* ═════════════════════════ Workforce ═════════════════════════ */

export const listEmployees = defineRoute({
  method: "GET", path: "/api/v1/workforce/employees", summary: "List employees", tags: wfTags, permission: STAFF_READ, query: workforce.listEmployeesQuery,
  handler: ({ db, query }) => wf.listEmployees(db, query),
});
export const createEmployee = defineRoute({
  method: "POST", path: "/api/v1/workforce/employees", summary: "Create an employee", tags: wfTags, permission: STAFF_WRITE, body: workforce.createEmployee, idempotent: true,
  audit: { action: "employee.create", entityType: "employee" },
  handler: ({ db, body, actor }) => wf.createEmployee(db, body, actor!.userId),
});
export const getEmployee = defineRoute({
  method: "GET", path: "/api/v1/workforce/employees/{id}", summary: "Get an employee", tags: wfTags, permission: STAFF_READ, params: idParam,
  handler: ({ db, params }) => wf.getEmployee(db, params.id),
});
export const updateEmployee = defineRoute({
  method: "PATCH", path: "/api/v1/workforce/employees/{id}", summary: "Update an employee", tags: wfTags, permission: STAFF_WRITE, params: idParam, body: workforce.updateEmployee,
  audit: { action: "employee.update", entityType: "employee" },
  handler: ({ db, params, body, actor }) => wf.updateEmployee(db, params.id, body, actor!.userId),
});

export const listFreelancers = defineRoute({
  method: "GET", path: "/api/v1/workforce/freelancers", summary: "List freelancers", tags: wfTags, permission: STAFF_READ, query: workforce.listFreelancersQuery,
  handler: ({ db, query }) => wf.listFreelancers(db, query),
});
export const createFreelancer = defineRoute({
  method: "POST", path: "/api/v1/workforce/freelancers", summary: "Create a freelancer", tags: wfTags, permission: STAFF_WRITE, body: workforce.createFreelancer, idempotent: true,
  audit: { action: "freelancer.create", entityType: "freelancer" },
  handler: ({ db, body, actor }) => wf.createFreelancer(db, body, actor!.userId),
});
export const getFreelancer = defineRoute({
  method: "GET", path: "/api/v1/workforce/freelancers/{id}", summary: "Get a freelancer", tags: wfTags, permission: STAFF_READ, params: idParam,
  handler: ({ db, params }) => wf.getFreelancer(db, params.id),
});
export const updateFreelancer = defineRoute({
  method: "PATCH", path: "/api/v1/workforce/freelancers/{id}", summary: "Update a freelancer", tags: wfTags, permission: STAFF_WRITE, params: idParam, body: workforce.updateFreelancer,
  audit: { action: "freelancer.update", entityType: "freelancer" },
  handler: ({ db, params, body, actor }) => wf.updateFreelancer(db, params.id, body, actor!.userId),
});

export const listSkills = defineRoute({
  method: "GET", path: "/api/v1/workforce/skills", summary: "List skills with the number of people holding them", tags: wfTags, permission: STAFF_READ,
  handler: ({ db }) => wf.listSkills(db),
});
export const createSkill = defineRoute({
  method: "POST", path: "/api/v1/workforce/skills", summary: "Create a skill", tags: wfTags, permission: STAFF_WRITE, body: workforce.createSkill, idempotent: true,
  audit: { action: "skill.create", entityType: "skill" },
  handler: ({ db, body }) => wf.createSkill(db, body),
});
export const updateSkill = defineRoute({
  method: "PATCH", path: "/api/v1/workforce/skills/{code}", summary: "Rename or recategorise a skill", tags: wfTags, permission: STAFF_WRITE, params: workforce.skillCodeParam, body: workforce.updateSkill,
  audit: { action: "skill.update", entityType: "skill" },
  handler: ({ db, params, body }) => wf.updateSkill(db, params.code, body),
});
export const deleteSkill = defineRoute({
  method: "DELETE", path: "/api/v1/workforce/skills/{code}", summary: "Delete a skill (removes it from every person)", tags: wfTags, permission: STAFF_WRITE, params: workforce.skillCodeParam,
  audit: { action: "skill.delete", entityType: "skill" },
  handler: async ({ db, params }) => { await wf.deleteSkill(db, params.code); return { deleted: true }; },
});

export const getStaffProfile = defineRoute({
  method: "GET", path: "/api/v1/workforce/staff/{type}/{id}", summary: "Staff profile with skills, rates, availability, assignments and timesheets", tags: wfTags, permission: STAFF_READ, params: workforce.staffParams,
  handler: ({ db, params }) => wf.getStaffProfile(db, params.type, params.id),
});
export const setStaffSkill = defineRoute({
  method: "POST", path: "/api/v1/workforce/staff/{type}/{id}/skills", summary: "Add or update a skill (level 1–5) on a person", tags: wfTags, permission: STAFF_WRITE, params: workforce.staffParams, body: workforce.setStaffSkill,
  audit: { action: "staff.skill.set", entityType: "staff" },
  handler: ({ db, params, body }) => wf.setStaffSkill(db, params.type, params.id, body),
});
export const removeStaffSkill = defineRoute({
  method: "DELETE", path: "/api/v1/workforce/staff/{type}/{id}/skills/{code}", summary: "Remove a skill from a person", tags: wfTags, permission: STAFF_WRITE, params: workforce.staffSkillParams,
  audit: { action: "staff.skill.remove", entityType: "staff" },
  handler: async ({ db, params }) => { await wf.removeStaffSkill(db, params.id, params.code); return { deleted: true }; },
});
export const listStaffRates = defineRoute({
  method: "GET", path: "/api/v1/workforce/staff/{type}/{id}/rates", summary: "Rate history of a person", tags: wfTags, permission: STAFF_READ, params: workforce.staffParams,
  handler: ({ db, params }) => wf.listStaffRates(db, params.id),
});
export const createStaffRate = defineRoute({
  method: "POST", path: "/api/v1/workforce/staff/{type}/{id}/rates", summary: "Add a rate (hourly/daily/event)", tags: wfTags, permission: STAFF_WRITE, params: workforce.staffParams, body: workforce.createStaffRate,
  audit: { action: "staff.rate.create", entityType: "staff" },
  handler: ({ db, params, body }) => wf.createStaffRate(db, params.type, params.id, body),
});
export const updateStaffRate = defineRoute({
  method: "PATCH", path: "/api/v1/workforce/staff/{type}/{id}/rates/{childId}", summary: "Update a rate", tags: wfTags, permission: STAFF_WRITE, params: workforce.staffChildParams, body: workforce.updateStaffRate,
  audit: { action: "staff.rate.update", entityType: "staff" },
  handler: ({ db, params, body }) => wf.updateStaffRate(db, params.id, params.childId, body),
});
export const deleteStaffRate = defineRoute({
  method: "DELETE", path: "/api/v1/workforce/staff/{type}/{id}/rates/{childId}", summary: "Delete a rate", tags: wfTags, permission: STAFF_WRITE, params: workforce.staffChildParams,
  audit: { action: "staff.rate.delete", entityType: "staff" },
  handler: async ({ db, params }) => { await wf.deleteStaffRate(db, params.id, params.childId); return { deleted: true }; },
});
export const listAvailability = defineRoute({
  method: "GET", path: "/api/v1/workforce/staff/{type}/{id}/availability", summary: "Availability periods of a person", tags: wfTags, permission: STAFF_READ, params: workforce.staffParams,
  handler: ({ db, params }) => wf.listAvailability(db, params.id),
});
export const createAvailability = defineRoute({
  method: "POST", path: "/api/v1/workforce/staff/{type}/{id}/availability", summary: "Record leave / unavailability", tags: wfTags, permission: STAFF_WRITE, params: workforce.staffParams, body: workforce.createAvailability,
  audit: { action: "staff.availability.create", entityType: "staff" },
  handler: ({ db, params, body, actor }) => wf.createAvailability(db, params.type, params.id, body, actor!.userId),
});
export const updateAvailability = defineRoute({
  method: "PATCH", path: "/api/v1/workforce/staff/{type}/{id}/availability/{childId}", summary: "Update an availability period", tags: wfTags, permission: STAFF_WRITE, params: workforce.staffChildParams, body: workforce.updateAvailability,
  audit: { action: "staff.availability.update", entityType: "staff" },
  handler: ({ db, params, body }) => wf.updateAvailability(db, params.id, params.childId, body),
});
export const deleteAvailability = defineRoute({
  method: "DELETE", path: "/api/v1/workforce/staff/{type}/{id}/availability/{childId}", summary: "Delete an availability period", tags: wfTags, permission: STAFF_WRITE, params: workforce.staffChildParams,
  audit: { action: "staff.availability.delete", entityType: "staff" },
  handler: async ({ db, params }) => { await wf.deleteAvailability(db, params.id, params.childId); return { deleted: true }; },
});

export const listAssignments = defineRoute({
  method: "GET", path: "/api/v1/workforce/assignments", summary: "List staff assignments", tags: wfTags, permission: "workforce.assignments.read", query: workforce.listAssignmentsQuery,
  handler: ({ db, query }) => wf.listAssignments(db, query),
});
export const assignStaff = defineRoute({
  method: "POST", path: "/api/v1/workforce/assignments", summary: "Assign a person to a project or rental order (assign_staff; STAFF_DOUBLE_BOOKED on overlap or unavailability)", tags: wfTags,
  permission: "workforce.assignments.write", body: workforce.assignStaff, idempotent: true,
  audit: { action: "assignment.create", entityType: "staff_assignment" },
  handler: ({ db, body }) => wf.assignStaff(db, body),
});
export const getAssignment = defineRoute({
  method: "GET", path: "/api/v1/workforce/assignments/{id}", summary: "Get an assignment", tags: wfTags, permission: "workforce.assignments.read", params: idParam,
  handler: ({ db, params }) => wf.getAssignment(db, params.id),
});
export const updateAssignment = defineRoute({
  method: "PATCH", path: "/api/v1/workforce/assignments/{id}", summary: "Update an assignment (confirm, complete, cancel, period, rate)", tags: wfTags, permission: "workforce.assignments.write", params: idParam, body: workforce.updateAssignment,
  audit: { action: "assignment.update", entityType: "staff_assignment" },
  handler: ({ db, params, body, actor }) => wf.updateAssignment(db, params.id, body, actor!.userId),
});

export const listTimesheets = defineRoute({
  method: "GET", path: "/api/v1/workforce/timesheets", summary: "List timesheets", tags: wfTags, permission: "workforce.timesheets.read", query: workforce.listTimesheetsQuery,
  handler: ({ db, query }) => wf.listTimesheets(db, query),
});
export const createTimesheet = defineRoute({
  method: "POST", path: "/api/v1/workforce/timesheets", summary: "Record hours (draft or submitted)", tags: wfTags, permission: "workforce.timesheets.write", body: workforce.createTimesheet, idempotent: true,
  audit: { action: "timesheet.create", entityType: "staff_timesheet" },
  handler: ({ db, body, actor }) => wf.createTimesheet(db, body, actor!.userId),
});
export const updateTimesheet = defineRoute({
  method: "PATCH", path: "/api/v1/workforce/timesheets/{id}", summary: "Edit, submit or reject a timesheet", tags: wfTags, permission: ["workforce.timesheets.write", "workforce.timesheets.approve"], params: idParam, body: workforce.updateTimesheet,
  audit: { action: "timesheet.update", entityType: "staff_timesheet" },
  handler: ({ db, params, body, actor }) => {
    if (body.status === "REJECTED" && !hasPermission(actor, "workforce.timesheets.approve")) throw errors.forbidden("Rejecting timesheets requires workforce.timesheets.approve");
    return wf.updateTimesheet(db, params.id, body, actor!.userId);
  },
});
export const approveTimesheets = defineRoute({
  method: "POST", path: "/api/v1/workforce/timesheets/approve", summary: "Approve submitted timesheets (approve_timesheets) — rolls cost into assignments and projects", tags: wfTags,
  permission: "workforce.timesheets.approve", body: workforce.approveTimesheets,
  audit: { action: "timesheet.approve", entityType: "staff_timesheet" },
  handler: ({ db, body }) => wf.approveTimesheets(db, body.ids),
});

export const staffDirectory = defineRoute({
  method: "GET", path: "/api/v1/workforce/directory", summary: "Employees and freelancers for pickers (staff_directory)", tags: wfTags, permission: [STAFF_READ, "workforce.assignments.read"], query: workforce.directoryQuery,
  handler: ({ db, query }) => wf.staffDirectory(db, query),
});
export const staffSchedule = defineRoute({
  method: "GET", path: "/api/v1/workforce/schedule", summary: "Assignments and unavailability per person for a date range", tags: wfTags, permission: "workforce.assignments.read", query: workforce.scheduleQuery,
  handler: ({ db, query }) => wf.schedule(db, query),
});

/* ═════════════════════════ Suppliers ═════════════════════════ */

const SUP_READ = "procurement.suppliers.read";
const SUP_WRITE = "procurement.suppliers.write";
const supChild = procurement.childParams;

export const listSuppliers = defineRoute({
  method: "GET", path: "/api/v1/suppliers", summary: "List suppliers", tags: supTags, permission: SUP_READ, query: procurement.listSuppliersQuery,
  handler: ({ db, query }) => pr.listSuppliers(db, query),
});
export const createSupplier = defineRoute({
  method: "POST", path: "/api/v1/suppliers", summary: "Create a supplier", tags: supTags, permission: SUP_WRITE, body: procurement.createSupplier, idempotent: true,
  audit: { action: "supplier.create", entityType: "supplier" },
  handler: ({ db, body, actor }) => pr.createSupplier(db, body, actor!.userId),
});
export const getSupplier = defineRoute({
  method: "GET", path: "/api/v1/suppliers/{id}", summary: "Supplier with contacts, services and rate cards", tags: supTags, permission: SUP_READ, params: idParam,
  handler: ({ db, params }) => pr.getSupplier(db, params.id),
});
export const updateSupplier = defineRoute({
  method: "PATCH", path: "/api/v1/suppliers/{id}", summary: "Update a supplier", tags: supTags, permission: SUP_WRITE, params: idParam, body: procurement.updateSupplier,
  audit: { action: "supplier.update", entityType: "supplier" },
  handler: ({ db, params, body, actor }) => pr.updateSupplier(db, params.id, body, actor!.userId),
});
export const addSupplierContact = defineRoute({
  method: "POST", path: "/api/v1/suppliers/{id}/contacts", summary: "Add a supplier contact", tags: supTags, permission: SUP_WRITE, params: idParam, body: procurement.createSupplierContact,
  audit: { action: "supplier.contact.create", entityType: "supplier" },
  handler: ({ db, params, body }) => pr.addSupplierContact(db, params.id, body),
});
export const updateSupplierContact = defineRoute({
  method: "PATCH", path: "/api/v1/suppliers/{id}/contacts/{childId}", summary: "Update a supplier contact", tags: supTags, permission: SUP_WRITE, params: supChild, body: procurement.updateSupplierContact,
  audit: { action: "supplier.contact.update", entityType: "supplier" },
  handler: ({ db, params, body }) => pr.updateSupplierContact(db, params.id, params.childId, body),
});
export const deleteSupplierContact = defineRoute({
  method: "DELETE", path: "/api/v1/suppliers/{id}/contacts/{childId}", summary: "Delete a supplier contact", tags: supTags, permission: SUP_WRITE, params: supChild,
  audit: { action: "supplier.contact.delete", entityType: "supplier" },
  handler: async ({ db, params }) => { await pr.deleteSupplierContact(db, params.id, params.childId); return { deleted: true }; },
});
export const addSupplierService = defineRoute({
  method: "POST", path: "/api/v1/suppliers/{id}/services", summary: "Add a service the supplier provides", tags: supTags, permission: SUP_WRITE, params: idParam, body: procurement.createSupplierService,
  audit: { action: "supplier.service.create", entityType: "supplier" },
  handler: ({ db, params, body }) => pr.addSupplierService(db, params.id, body),
});
export const updateSupplierService = defineRoute({
  method: "PATCH", path: "/api/v1/suppliers/{id}/services/{childId}", summary: "Update a supplier service", tags: supTags, permission: SUP_WRITE, params: supChild, body: procurement.updateSupplierService,
  audit: { action: "supplier.service.update", entityType: "supplier" },
  handler: ({ db, params, body }) => pr.updateSupplierService(db, params.id, params.childId, body),
});
export const deleteSupplierService = defineRoute({
  method: "DELETE", path: "/api/v1/suppliers/{id}/services/{childId}", summary: "Delete a supplier service (and its rate cards)", tags: supTags, permission: SUP_WRITE, params: supChild,
  audit: { action: "supplier.service.delete", entityType: "supplier" },
  handler: async ({ db, params }) => { await pr.deleteSupplierService(db, params.id, params.childId); return { deleted: true }; },
});
export const listRateCards = defineRoute({
  method: "GET", path: "/api/v1/suppliers/{id}/rate-cards", summary: "Active rate cards of a supplier (purchase-order prefill)", tags: supTags, permission: [SUP_READ, "procurement.orders.read"], params: idParam,
  handler: ({ db, params }) => pr.rateCardsFor(db, params.id),
});
export const addRateCard = defineRoute({
  method: "POST", path: "/api/v1/suppliers/{id}/rate-cards", summary: "Add a rate card", tags: supTags, permission: SUP_WRITE, params: idParam, body: procurement.createRateCard,
  audit: { action: "supplier.rate_card.create", entityType: "supplier" },
  handler: ({ db, params, body }) => pr.addRateCard(db, params.id, body),
});
export const updateRateCard = defineRoute({
  method: "PATCH", path: "/api/v1/suppliers/{id}/rate-cards/{childId}", summary: "Update a rate card", tags: supTags, permission: SUP_WRITE, params: supChild, body: procurement.updateRateCard,
  audit: { action: "supplier.rate_card.update", entityType: "supplier" },
  handler: ({ db, params, body }) => pr.updateRateCard(db, params.id, params.childId, body),
});
export const deleteRateCard = defineRoute({
  method: "DELETE", path: "/api/v1/suppliers/{id}/rate-cards/{childId}", summary: "Delete a rate card", tags: supTags, permission: SUP_WRITE, params: supChild,
  audit: { action: "supplier.rate_card.delete", entityType: "supplier" },
  handler: async ({ db, params }) => { await pr.deleteRateCard(db, params.id, params.childId); return { deleted: true }; },
});
export const supplierPurchaseOrders = defineRoute({
  method: "GET", path: "/api/v1/suppliers/{id}/purchase-orders", summary: "Purchase orders placed with a supplier", tags: supTags, permission: "procurement.orders.read", params: idParam,
  handler: ({ db, params }) => pr.supplierPurchaseOrders(db, params.id),
});

/* ═════════════════════════ Procurement ═════════════════════════ */

const PO_READ = "procurement.orders.read";
const PO_WRITE = "procurement.orders.write";

export const listPurchaseOrders = defineRoute({
  method: "GET", path: "/api/v1/procurement/orders", summary: "List purchase orders", tags: poTags, permission: PO_READ, query: procurement.listPurchaseOrdersQuery,
  handler: ({ db, query }) => pr.listPurchaseOrders(db, query),
});
export const createPurchaseOrder = defineRoute({
  method: "POST", path: "/api/v1/procurement/orders", summary: "Create a draft purchase order (optionally from an event supplier requirement)", tags: poTags, permission: PO_WRITE, body: procurement.createPurchaseOrder, idempotent: true,
  audit: { action: "purchase_order.create", entityType: "purchase_order" },
  handler: ({ db, body, actor }) => pr.createPurchaseOrder(db, body, actor!.userId),
});
export const getPurchaseOrder = defineRoute({
  method: "GET", path: "/api/v1/procurement/orders/{id}", summary: "Purchase order with lines and totals", tags: poTags, permission: PO_READ, params: idParam,
  handler: ({ db, params }) => pr.getPurchaseOrder(db, params.id),
});
export const updatePurchaseOrder = defineRoute({
  method: "PATCH", path: "/api/v1/procurement/orders/{id}", summary: "Update the purchase order header", tags: poTags, permission: PO_WRITE, params: idParam, body: procurement.updatePurchaseOrder,
  audit: { action: "purchase_order.update", entityType: "purchase_order" },
  handler: ({ db, params, body, actor }) => pr.updatePurchaseOrder(db, params.id, body, actor!.userId),
});
export const addPurchaseOrderItem = defineRoute({
  method: "POST", path: "/api/v1/procurement/orders/{id}/items", summary: "Add a line (DRAFT only; totals recomputed in the database)", tags: poTags, permission: PO_WRITE, params: idParam, body: procurement.createPurchaseOrderItem,
  audit: { action: "purchase_order.item.create", entityType: "purchase_order" },
  handler: ({ db, params, body }) => pr.addPurchaseOrderItem(db, params.id, body),
});
export const updatePurchaseOrderItem = defineRoute({
  method: "PATCH", path: "/api/v1/procurement/orders/{id}/items/{childId}", summary: "Update a line (DRAFT only)", tags: poTags, permission: PO_WRITE, params: procurement.childParams, body: procurement.updatePurchaseOrderItem,
  audit: { action: "purchase_order.item.update", entityType: "purchase_order" },
  handler: ({ db, params, body }) => pr.updatePurchaseOrderItem(db, params.id, params.childId, body),
});
export const deletePurchaseOrderItem = defineRoute({
  method: "DELETE", path: "/api/v1/procurement/orders/{id}/items/{childId}", summary: "Delete a line (DRAFT only)", tags: poTags, permission: PO_WRITE, params: procurement.childParams,
  audit: { action: "purchase_order.item.delete", entityType: "purchase_order" },
  handler: async ({ db, params }) => { await pr.deletePurchaseOrderItem(db, params.id, params.childId); return { deleted: true }; },
});
export const transitionPurchaseOrder = defineRoute({
  method: "POST", path: "/api/v1/procurement/orders/{id}/transition", summary: "Send, confirm, receive or cancel (transition_purchase_order)", tags: poTags,
  permission: [PO_WRITE, "procurement.orders.approve"], params: idParam, body: procurement.transitionPurchaseOrder,
  audit: { action: "purchase_order.transition", entityType: "purchase_order" },
  handler: ({ db, params, body }) => pr.transitionPurchaseOrder(db, params.id, body.status),
});
export const receivePurchaseOrder = defineRoute({
  method: "POST", path: "/api/v1/procurement/orders/{id}/receive", summary: "Record goods received, in full or per line (receive_purchase_order)", tags: poTags, permission: PO_WRITE, params: idParam, body: procurement.receivePurchaseOrder,
  audit: { action: "purchase_order.receive", entityType: "purchase_order" },
  handler: ({ db, params, body }) => pr.receivePurchaseOrder(db, params.id, body),
});
export const purchaseOrderPdf = defineRoute({
  method: "GET", path: "/api/v1/procurement/orders/{id}/pdf", summary: "Generate the PURCHASE_ORDER PDF and return a short-lived signed URL", tags: poTags, permission: PO_READ, params: idParam,
  handler: async ({ db, params, actor }) => {
    const po = await pr.getPurchaseOrder(db, params.id); // RLS check with the session client
    const doc = await generateDocument("PURCHASE_ORDER", po.id, actor?.userId);
    return { url: await signedDocumentUrl(doc.storagePath, 600, `${po.po_number}.pdf`), documentId: doc.id, version: doc.version };
  },
});

/* ═════════════════════════ Logistics ═════════════════════════ */

const DEL_READ = "logistics.deliveries.read";
const DEL_WRITE = "logistics.deliveries.write";
const VEH_READ = "logistics.vehicles.read";
const VEH_WRITE = "logistics.vehicles.write";
const lgChild = logistics.childParams;

export const listDeliveries = defineRoute({
  method: "GET", path: "/api/v1/logistics/deliveries", summary: "List deliveries", tags: lgTags, permission: DEL_READ, query: logistics.listDeliveriesQuery,
  handler: ({ db, query }) => lg.listDeliveries(db, query),
});
export const planDelivery = defineRoute({
  method: "POST", path: "/api/v1/logistics/deliveries", summary: "Plan a delivery (plan_delivery): items + standard checklist; vehicle/driver double booking → STAFF_DOUBLE_BOOKED", tags: lgTags,
  permission: DEL_WRITE, body: logistics.planDelivery, idempotent: true,
  audit: { action: "delivery.plan", entityType: "delivery" },
  handler: ({ db, body }) => lg.planDelivery(db, body),
});
export const getDelivery = defineRoute({
  method: "GET", path: "/api/v1/logistics/deliveries/{id}", summary: "Delivery with items, route, checklist and incidents", tags: lgTags, permission: DEL_READ, params: idParam,
  handler: ({ db, params }) => lg.getDelivery(db, params.id),
});
export const updateDelivery = defineRoute({
  method: "PATCH", path: "/api/v1/logistics/deliveries/{id}", summary: "Update window, vehicle, driver, address, contact, cost", tags: lgTags, permission: DEL_WRITE, params: idParam, body: logistics.updateDelivery,
  audit: { action: "delivery.update", entityType: "delivery" },
  handler: ({ db, params, body, actor }) => lg.updateDelivery(db, params.id, body, actor!.userId),
});
export const updateDeliveryItem = defineRoute({
  method: "PATCH", path: "/api/v1/logistics/deliveries/{id}/items/{childId}", summary: "Mark an item loaded / delivered", tags: lgTags, permission: DEL_WRITE, params: lgChild, body: logistics.updateDeliveryItem,
  handler: ({ db, params, body }) => lg.updateDeliveryItem(db, params.id, params.childId, body),
});
export const addRouteStop = defineRoute({
  method: "POST", path: "/api/v1/logistics/deliveries/{id}/routes", summary: "Add a route stop", tags: lgTags, permission: DEL_WRITE, params: idParam, body: logistics.createRouteStop,
  audit: { action: "delivery.route.create", entityType: "delivery" },
  handler: ({ db, params, body }) => lg.addRouteStop(db, params.id, body),
});
export const updateRouteStop = defineRoute({
  method: "PATCH", path: "/api/v1/logistics/deliveries/{id}/routes/{childId}", summary: "Update a route stop", tags: lgTags, permission: DEL_WRITE, params: lgChild, body: logistics.updateRouteStop,
  handler: ({ db, params, body }) => lg.updateRouteStop(db, params.id, params.childId, body),
});
export const deleteRouteStop = defineRoute({
  method: "DELETE", path: "/api/v1/logistics/deliveries/{id}/routes/{childId}", summary: "Delete a route stop", tags: lgTags, permission: DEL_WRITE, params: lgChild,
  audit: { action: "delivery.route.delete", entityType: "delivery" },
  handler: async ({ db, params }) => { await lg.deleteRouteStop(db, params.id, params.childId); return { deleted: true }; },
});
export const toggleChecklistItem = defineRoute({
  method: "PATCH", path: "/api/v1/logistics/deliveries/{id}/checklist/{childId}", summary: "Tick or untick a checklist item", tags: lgTags, permission: DEL_WRITE, params: lgChild, body: logistics.updateChecklistItem,
  handler: ({ db, params, body, actor }) => lg.toggleChecklistItem(db, params.id, params.childId, body.isDone, actor!.userId),
});
export const addIncident = defineRoute({
  method: "POST", path: "/api/v1/logistics/deliveries/{id}/incidents", summary: "Report an incident", tags: lgTags, permission: DEL_WRITE, params: idParam, body: logistics.createIncident,
  audit: { action: "delivery.incident.create", entityType: "delivery" },
  handler: ({ db, params, body, actor }) => lg.addIncident(db, params.id, body, actor!.userId),
});
export const updateIncident = defineRoute({
  method: "PATCH", path: "/api/v1/logistics/deliveries/{id}/incidents/{childId}", summary: "Update or resolve an incident", tags: lgTags, permission: DEL_WRITE, params: lgChild, body: logistics.updateIncident,
  audit: { action: "delivery.incident.update", entityType: "delivery" },
  handler: ({ db, params, body }) => lg.updateIncident(db, params.id, params.childId, body),
});
export const transitionDelivery = defineRoute({
  method: "POST", path: "/api/v1/logistics/deliveries/{id}/transition", summary: "Move a delivery through its workflow (transition_delivery)", tags: lgTags, permission: DEL_WRITE, params: idParam, body: logistics.transitionDelivery,
  audit: { action: "delivery.transition", entityType: "delivery" },
  handler: ({ db, params, body }) => lg.transitionDelivery(db, params.id, body.status),
});
export const uploadProof = defineRoute({
  method: "POST", path: "/api/v1/logistics/deliveries/{id}/proof", summary: "Upload proof of delivery (multipart: file, kind=PHOTO|SIGNATURE) to the private documents bucket", tags: lgTags, permission: DEL_WRITE, params: idParam,
  audit: { action: "delivery.proof.upload", entityType: "delivery" },
  handler: async ({ db, params, req, actor }) => {
    let form: FormData;
    try { form = await req.formData(); } catch { throw errors.validation("Expected multipart/form-data"); }
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw errors.validation("A file is required", [{ path: "file", message: "Required" }]);
    if (file.size > logistics.PROOF_MAX_BYTES) throw errors.validation("File is larger than 10 MB", [{ path: "file", message: "Max 10 MB" }]);
    if (!(logistics.PROOF_MIME_TYPES as readonly string[]).includes(file.type)) throw errors.validation("Only PNG, JPEG, WebP images or PDF files are accepted", [{ path: "file", message: `Unsupported type ${file.type || "unknown"}` }]);
    const kind = logistics.proofKind.parse(String(form.get("kind") ?? "PHOTO"));
    return lg.uploadProof(db, params.id, file, kind, actor!.userId);
  },
});
export const listProofs = defineRoute({
  method: "GET", path: "/api/v1/logistics/deliveries/{id}/proof", summary: "Proof files with short-lived signed URLs", tags: lgTags, permission: DEL_READ, params: idParam,
  handler: async ({ db, params }) => {
    const d = await lg.getDelivery(db, params.id);
    const proofs = (Array.isArray(d.proof_photos) ? d.proof_photos : []) as unknown as lg.ProofEntry[];
    return Promise.all(proofs.map(async (p) => ({ ...p, url: await signedDocumentUrl(p.path, 600) })));
  },
});
export const deliveryNotePdf = defineRoute({
  method: "GET", path: "/api/v1/logistics/deliveries/{id}/pdf", summary: "Generate the DELIVERY_NOTE PDF and return a short-lived signed URL", tags: lgTags, permission: DEL_READ, params: idParam,
  handler: async ({ db, params, actor }) => {
    const d = await lg.getDelivery(db, params.id);
    const doc = await generateDocument("DELIVERY_NOTE", d.id, actor?.userId);
    return { url: await signedDocumentUrl(doc.storagePath, 600, `${d.delivery_number}.pdf`), documentId: doc.id, version: doc.version };
  },
});
export const deliveryCalendar = defineRoute({
  method: "GET", path: "/api/v1/logistics/calendar", summary: "Deliveries overlapping a date range (calendar)", tags: lgTags, permission: DEL_READ, query: logistics.calendarQuery,
  handler: ({ db, query }) => lg.deliveryCalendar(db, query),
});

export const listVehicles = defineRoute({
  method: "GET", path: "/api/v1/logistics/vehicles", summary: "List vehicles", tags: lgTags, permission: VEH_READ, query: logistics.listVehiclesQuery,
  handler: ({ db, query }) => lg.listVehicles(db, query),
});
export const createVehicle = defineRoute({
  method: "POST", path: "/api/v1/logistics/vehicles", summary: "Create a vehicle", tags: lgTags, permission: VEH_WRITE, body: logistics.createVehicle, idempotent: true,
  audit: { action: "vehicle.create", entityType: "vehicle" },
  handler: ({ db, body, actor }) => lg.createVehicle(db, body, actor!.userId),
});
export const getVehicle = defineRoute({
  method: "GET", path: "/api/v1/logistics/vehicles/{id}", summary: "Get a vehicle", tags: lgTags, permission: VEH_READ, params: idParam,
  handler: ({ db, params }) => lg.getVehicle(db, params.id),
});
export const updateVehicle = defineRoute({
  method: "PATCH", path: "/api/v1/logistics/vehicles/{id}", summary: "Update a vehicle", tags: lgTags, permission: VEH_WRITE, params: idParam, body: logistics.updateVehicle,
  audit: { action: "vehicle.update", entityType: "vehicle" },
  handler: ({ db, params, body, actor }) => lg.updateVehicle(db, params.id, body, actor!.userId),
});
export const deleteVehicle = defineRoute({
  method: "DELETE", path: "/api/v1/logistics/vehicles/{id}", summary: "Delete a vehicle never used on a delivery", tags: lgTags, permission: VEH_WRITE, params: idParam,
  audit: { action: "vehicle.delete", entityType: "vehicle" },
  handler: async ({ db, params }) => { await lg.deleteVehicle(db, params.id); return { deleted: true }; },
});
export const listDrivers = defineRoute({
  method: "GET", path: "/api/v1/logistics/drivers", summary: "List drivers", tags: lgTags, permission: VEH_READ, query: logistics.listDriversQuery,
  handler: ({ db, query }) => lg.listDrivers(db, query),
});
export const createDriver = defineRoute({
  method: "POST", path: "/api/v1/logistics/drivers", summary: "Register a staff member as a driver", tags: lgTags, permission: VEH_WRITE, body: logistics.createDriver, idempotent: true,
  audit: { action: "driver.create", entityType: "driver" },
  handler: ({ db, body }) => lg.createDriver(db, body),
});
export const updateDriver = defineRoute({
  method: "PATCH", path: "/api/v1/logistics/drivers/{id}", summary: "Update a driver's licence", tags: lgTags, permission: VEH_WRITE, params: idParam, body: logistics.updateDriver,
  audit: { action: "driver.update", entityType: "driver" },
  handler: ({ db, params, body }) => lg.updateDriver(db, params.id, body),
});
export const deleteDriver = defineRoute({
  method: "DELETE", path: "/api/v1/logistics/drivers/{id}", summary: "Remove a driver never assigned to a delivery", tags: lgTags, permission: VEH_WRITE, params: idParam,
  audit: { action: "driver.delete", entityType: "driver" },
  handler: async ({ db, params }) => { await lg.deleteDriver(db, params.id); return { deleted: true }; },
});

