import { idParam, rental } from "@wiievent/validation";
import { defineRoute } from "@/server/http/route";
import * as svc from "./service";

const reqTags = ["rental-requests"];
const qTags = ["rental-quotations"];
const oTags = ["rental-orders"];
const lookupTags = ["rental-lookups"];

const RENTAL_READ = ["rental.requests.read", "rental.quotations.read", "rental.orders.read"];

/* ───────────────────────── Lookups ───────────────────────── */

export const searchEquipment = defineRoute({
  method: "GET", path: "/api/v1/rentals/equipment-search", summary: "Rentable equipment picker (name / SKU)", tags: lookupTags,
  permission: ["rental.requests.write", "rental.quotations.write", "catalog.equipment.read"], query: rental.equipmentSearchQuery,
  handler: ({ db, query }) => svc.searchEquipment(db, query.q, query.limit),
});
export const availabilityCalendar = defineRoute({
  method: "GET", path: "/api/v1/rentals/availability-calendar", summary: "Day-by-day availability of one equipment item (availability_calendar)", tags: lookupTags,
  permission: ["rental.orders.read", "inventory.reservations.read"], query: rental.availabilityCalendarQuery,
  handler: ({ db, query }) => svc.availabilityCalendar(db, query),
});
export const assignableUsers = defineRoute({
  method: "GET", path: "/api/v1/rentals/assignable-users", summary: "Users who can process rental requests", tags: lookupTags, permission: RENTAL_READ,
  handler: ({ db }) => svc.assignableUsers(db),
});

/* ───────────────────────── Requests ───────────────────────── */

export const listRequests = defineRoute({
  method: "GET", path: "/api/v1/rentals/requests", summary: "List rental requests", tags: reqTags, permission: "rental.requests.read", query: rental.listRequestsQuery,
  handler: ({ db, query }) => svc.listRequests(db, query),
});
export const createRequest = defineRoute({
  method: "POST", path: "/api/v1/rentals/requests", summary: "Record a rental request (submit_rental_request, source ADMIN by default)", tags: reqTags, permission: "rental.requests.write",
  body: rental.createRequest, idempotent: true, audit: { action: "rental.request.create", entityType: "rental_request" },
  handler: ({ db, body, req }) => svc.createRequest(db, body, req.headers.get("idempotency-key")),
});
export const getRequest = defineRoute({
  method: "GET", path: "/api/v1/rentals/requests/{id}", summary: "Rental request with items and live availability", tags: reqTags, permission: "rental.requests.read", params: idParam,
  handler: async ({ db, params }) => {
    const r = await svc.getRequest(db, params.id);
    return { ...r, availability: await svc.requestAvailability(db, r) };
  },
});
export const updateRequest = defineRoute({
  method: "PATCH", path: "/api/v1/rentals/requests/{id}", summary: "Assign, annotate or mark a request as under review", tags: reqTags, permission: "rental.requests.write", params: idParam,
  body: rental.updateRequest, audit: { action: "rental.request.update", entityType: "rental_request" },
  handler: ({ db, params, body, actor }) => svc.updateRequest(db, params.id, body, actor!.userId),
});
export const identifyRequestCustomer = defineRoute({
  method: "POST", path: "/api/v1/rentals/requests/{id}/identify-customer", summary: "Attach an existing customer or create one from the request (identify_request_customer)", tags: reqTags,
  permission: "rental.requests.write", params: idParam, body: rental.identifyCustomer, audit: { action: "rental.request.identify_customer", entityType: "rental_request" },
  handler: ({ db, params, body }) => svc.identifyRequestCustomer(db, params.id, body.customerId),
});
export const createQuotationFromRequest = defineRoute({
  method: "POST", path: "/api/v1/rentals/requests/{id}/quotation", summary: "Create a draft quotation from the request (create_quotation_from_request)", tags: reqTags,
  permission: "rental.quotations.write", params: idParam, idempotent: true, audit: { action: "rental.quotation.create", entityType: "rental_request" },
  handler: ({ db, params }) => svc.createQuotationFromRequest(db, params.id),
});
export const declineRequest = defineRoute({
  method: "POST", path: "/api/v1/rentals/requests/{id}/decline", summary: "Decline a request with a reason (lead marked LOST)", tags: reqTags, permission: "rental.requests.write", params: idParam,
  body: rental.declineRequest, audit: { action: "rental.request.decline", entityType: "rental_request" },
  handler: ({ db, params, body, actor }) => svc.declineRequest(db, params.id, body.reason, actor!.userId),
});

/* ───────────────────────── Quotations ───────────────────────── */

export const listQuotations = defineRoute({
  method: "GET", path: "/api/v1/rental-quotations", summary: "List rental quotations", tags: qTags, permission: "rental.quotations.read", query: rental.listQuotationsQuery,
  handler: ({ db, query }) => svc.listQuotations(db, query),
});
export const getQuotation = defineRoute({
  method: "GET", path: "/api/v1/rental-quotations/{id}", summary: "Quotation with lines, contacts and version history", tags: qTags, permission: "rental.quotations.read", params: idParam,
  handler: ({ db, params }) => svc.getQuotation(db, params.id),
});
export const updateQuotation = defineRoute({
  method: "PATCH", path: "/api/v1/rental-quotations/{id}", summary: "Edit a draft quotation header (period change re-prices lines)", tags: qTags, permission: "rental.quotations.write", params: idParam,
  body: rental.updateQuotation, audit: { action: "rental.quotation.update", entityType: "rental_quotation" },
  handler: ({ db, params, body, actor }) => svc.updateQuotation(db, params.id, body, actor!.userId),
});
export const addQuotationItem = defineRoute({
  method: "POST", path: "/api/v1/rental-quotations/{id}/items", summary: "Add an equipment line (catalog-priced) or a service/free line", tags: qTags, permission: "rental.quotations.write", params: idParam,
  body: rental.addQuotationItem, audit: { action: "rental.quotation.item.create", entityType: "rental_quotation" },
  handler: ({ db, params, body }) => svc.addQuotationItem(db, params.id, body),
});
export const updateQuotationItem = defineRoute({
  method: "PATCH", path: "/api/v1/rental-quotations/{id}/items/{itemId}", summary: "Edit a draft quotation line", tags: qTags, permission: "rental.quotations.write", params: rental.quotationItemParams,
  body: rental.updateQuotationItem, audit: { action: "rental.quotation.item.update", entityType: "rental_quotation" },
  handler: ({ db, params, body }) => svc.updateQuotationItem(db, params.id, params.itemId, body),
});
export const deleteQuotationItem = defineRoute({
  method: "DELETE", path: "/api/v1/rental-quotations/{id}/items/{itemId}", summary: "Delete a draft quotation line", tags: qTags, permission: "rental.quotations.write", params: rental.quotationItemParams,
  audit: { action: "rental.quotation.item.delete", entityType: "rental_quotation" },
  handler: ({ db, params }) => svc.deleteQuotationItem(db, params.id, params.itemId),
});
export const repriceQuotation = defineRoute({
  method: "POST", path: "/api/v1/rental-quotations/{id}/reprice", summary: "Re-price catalog lines and deposit (reprice_quotation)", tags: qTags, permission: "rental.quotations.write", params: idParam,
  audit: { action: "rental.quotation.reprice", entityType: "rental_quotation" },
  handler: ({ db, params }) => svc.repriceQuotation(db, params.id),
});
export const sendQuotation = defineRoute({
  method: "POST", path: "/api/v1/rental-quotations/{id}/send", summary: "Send: freeze lines, generate the QUOTATION PDF and e-mail it", tags: qTags, permission: "rental.quotations.send", params: idParam,
  body: rental.sendQuotation, audit: { action: "rental.quotation.send", entityType: "rental_quotation" },
  handler: ({ db, params, body }) => svc.sendQuotation(db, params.id, body),
});
export const acceptQuotation = defineRoute({
  method: "POST", path: "/api/v1/rental-quotations/{id}/accept", summary: "Record customer acceptance (record_quotation_acceptance)", tags: qTags, permission: "rental.quotations.send", params: idParam,
  body: rental.acceptQuotation, audit: { action: "rental.quotation.accept", entityType: "rental_quotation" },
  handler: ({ db, params, body }) => svc.acceptQuotation(db, params.id, body),
});
export const rejectQuotation = defineRoute({
  method: "POST", path: "/api/v1/rental-quotations/{id}/reject", summary: "Record a rejection (reject_quotation)", tags: qTags, permission: "rental.quotations.send", params: idParam,
  body: rental.rejectQuotation, audit: { action: "rental.quotation.reject", entityType: "rental_quotation" },
  handler: ({ db, params, body }) => svc.rejectQuotation(db, params.id, body.reason),
});
export const reviseQuotation = defineRoute({
  method: "POST", path: "/api/v1/rental-quotations/{id}/revise", summary: "Create version n+1 (revise_quotation)", tags: qTags, permission: "rental.quotations.write", params: idParam, idempotent: true,
  audit: { action: "rental.quotation.revise", entityType: "rental_quotation" },
  handler: ({ db, params }) => svc.reviseQuotation(db, params.id),
});
export const createOrderFromQuotation = defineRoute({
  method: "POST", path: "/api/v1/rental-quotations/{id}/order", summary: "Create the rental order from an accepted quotation (sales or rental manager; confirming stays with rental.orders.confirm)", tags: qTags,
  permission: ["rental.orders.write", "rental.quotations.write"], params: idParam, idempotent: true,
  audit: { action: "rental.order.create", entityType: "rental_quotation" },
  handler: ({ db, params }) => svc.createOrderFromQuotation(db, params.id),
});
export const quotationPdf = defineRoute({
  method: "GET", path: "/api/v1/rental-quotations/{id}/pdf", summary: "Short-lived signed URL of the QUOTATION PDF", tags: qTags, permission: "rental.quotations.read", params: idParam,
  handler: ({ db, params }) => svc.quotationPdf(db, params.id),
});

/* ───────────────────────── Orders ───────────────────────── */

export const listOrders = defineRoute({
  method: "GET", path: "/api/v1/rental-orders", summary: "List rental orders", tags: oTags, permission: "rental.orders.read", query: rental.listOrdersQuery,
  handler: async ({ db, query, actor }) => {
    const page = await svc.listOrders(db, query);
    return svc.canSeeRentalFinancials(actor) ? page : { ...page, data: page.data.map(svc.withoutOrderFinancials) };
  },
});
export const ordersCalendar = defineRoute({
  method: "GET", path: "/api/v1/rental-orders/calendar", summary: "Orders overlapping a date window (calendar)", tags: oTags, permission: "rental.orders.read", query: rental.calendarQuery,
  handler: async ({ db, query, actor }) => {
    const orders = await svc.ordersCalendar(db, query);
    return svc.canSeeRentalFinancials(actor) ? orders : orders.map(svc.withoutOrderFinancials);
  },
});
export const getOrder = defineRoute({
  method: "GET", path: "/api/v1/rental-orders/{id}", summary: "Order with lines, allocations, deposits, returns, incidents, deliveries and invoices", tags: oTags, permission: "rental.orders.read", params: idParam,
  handler: async ({ db, params, actor }) => svc.orderFor(actor, await svc.getOrder(db, params.id)),
});
export const updateOrder = defineRoute({
  method: "PATCH", path: "/api/v1/rental-orders/{id}", summary: "Update order notes", tags: oTags, permission: "rental.orders.write", params: idParam,
  body: rental.updateOrder, audit: { action: "rental.order.update", entityType: "rental_order" },
  handler: async ({ db, params, body, actor }) => svc.orderFor(actor, await svc.updateOrder(db, params.id, body, actor!.userId)),
});
export const confirmOrder = defineRoute({
  method: "POST", path: "/api/v1/rental-orders/{id}/confirm", summary: "Confirm and reserve stock atomically (confirm_rental_order)", tags: oTags, permission: "rental.orders.confirm", params: idParam,
  audit: { action: "rental.order.confirm", entityType: "rental_order" },
  handler: async ({ db, params, actor }) => svc.orderFor(actor, await svc.confirmOrder(db, params.id)),
});
export const transitionOrder = defineRoute({
  method: "POST", path: "/api/v1/rental-orders/{id}/transition", summary: "Move the order through its workflow (transition_rental_order)", tags: oTags,
  permission: ["rental.orders.write", "rental.orders.dispatch", "rental.orders.return", "rental.orders.cancel"], params: idParam, body: rental.transitionOrder,
  audit: { action: "rental.order.transition", entityType: "rental_order" },
  handler: async ({ db, params, body, actor }) => svc.orderFor(actor, await svc.transitionOrder(db, params.id, body)),
});
export const orderPickList = defineRoute({
  method: "GET", path: "/api/v1/rental-orders/{id}/pick-list", summary: "Pick list (reservations, on-hand, free serialized assets)", tags: oTags, permission: "rental.orders.read", params: idParam,
  handler: ({ db, params }) => svc.pickList(db, params.id),
});
export const orderPickListPdf = defineRoute({
  method: "GET", path: "/api/v1/rental-orders/{id}/pick-list/pdf", summary: "Generate the PICK_LIST PDF and return a signed URL", tags: oTags, permission: ["rental.orders.dispatch", "rental.orders.write"], params: idParam,
  handler: ({ db, params }) => svc.pickListPdf(db, params.id),
});
export const checkoutReservation = defineRoute({
  method: "POST", path: "/api/v1/rental-orders/{id}/checkout", summary: "Check out a reservation (checkout_reservation), optionally binding a serialized asset", tags: oTags,
  permission: "rental.orders.dispatch", params: idParam, body: rental.checkoutReservation, audit: { action: "rental.order.checkout", entityType: "rental_order" },
  handler: ({ db, params, body }) => svc.checkout(db, params.id, body),
});
export const openReturn = defineRoute({
  method: "POST", path: "/api/v1/rental-orders/{id}/returns", summary: "Open a return (open_rental_return)", tags: oTags, permission: "rental.orders.return", params: idParam,
  body: rental.openReturn, audit: { action: "rental.order.return.open", entityType: "rental_order" },
  handler: async ({ db, params, body, actor }) => {
    const r = await svc.openReturn(db, params.id, body);
    return r && !svc.canSeeRentalFinancials(actor) ? svc.withoutReturnFinancials(r) : r;
  },
});
export const inspectReturn = defineRoute({
  method: "POST", path: "/api/v1/rental-orders/{id}/returns/{returnId}/inspect", summary: "Inspect a checked-out allocation (return_allocation)", tags: oTags, permission: "rental.orders.return",
  params: rental.returnParams, body: rental.inspectAllocation, audit: { action: "rental.order.return.inspect", entityType: "rental_order" },
  handler: ({ db, params, body }) => svc.inspectAllocation(db, params.id, params.returnId, body),
});
export const finalizeReturn = defineRoute({
  method: "POST", path: "/api/v1/rental-orders/{id}/returns/{returnId}/finalize", summary: "Roll up charges and create incidents (finalize_rental_return)", tags: oTags, permission: "rental.orders.return",
  params: rental.returnParams, audit: { action: "rental.order.return.finalize", entityType: "rental_order" },
  handler: async ({ db, params, actor }) => {
    const r = await svc.finalizeReturn(db, params.id, params.returnId);
    return r && !svc.canSeeRentalFinancials(actor) ? svc.withoutReturnFinancials(r) : r;
  },
});
export const createIncident = defineRoute({
  method: "POST", path: "/api/v1/rental-orders/{id}/incidents", summary: "Record a manual incident", tags: oTags, permission: "rental.incidents.write", params: idParam,
  body: rental.createIncident, idempotent: true, audit: { action: "rental.incident.create", entityType: "rental_order" },
  handler: ({ db, params, body, actor }) => svc.createIncident(db, params.id, body, actor!.userId),
});
export const updateIncident = defineRoute({
  method: "PATCH", path: "/api/v1/rental-orders/{id}/incidents/{incidentId}", summary: "Update or resolve an incident", tags: oTags, permission: "rental.incidents.write",
  params: rental.incidentParams, body: rental.updateIncident, audit: { action: "rental.incident.update", entityType: "rental_order" },
  handler: async ({ db, params, body, actor }) => {
    const incident = await svc.updateIncident(db, params.id, params.incidentId, body, actor!.userId);
    return svc.canSeeRentalFinancials(actor) ? incident : svc.withoutIncidentFinancials(incident);
  },
});
export const recordDepositPayment = defineRoute({
  method: "POST", path: "/api/v1/rental-orders/{id}/deposit/payment", summary: "Record the deposit receipt (record_payment with rentalDepositId)", tags: oTags,
  permission: ["rental.deposits.write", "finance.payments.write"], params: idParam, body: rental.recordDepositPayment, idempotent: true,
  audit: { action: "rental.deposit.receive", entityType: "rental_order" },
  handler: ({ db, params, body }) => svc.recordDepositPayment(db, params.id, body),
});
export const settleDeposit = defineRoute({
  method: "POST", path: "/api/v1/rental-orders/{id}/deposit/settle", summary: "Retain part of the deposit and refund the rest (settle_rental_deposit)", tags: oTags,
  permission: ["rental.deposits.write", "finance.payments.write"], params: idParam, body: rental.settleDeposit, audit: { action: "rental.deposit.settle", entityType: "rental_order" },
  handler: ({ db, params, body }) => svc.settleDeposit(db, params.id, body),
});
export const createOrderInvoice = defineRoute({
  method: "POST", path: "/api/v1/rental-orders/{id}/invoices", summary: "Create a deposit or final invoice (create_invoice_from_rental_order)", tags: oTags, permission: "finance.invoices.write",
  params: idParam, body: rental.createOrderInvoice, idempotent: true, audit: { action: "rental.order.invoice", entityType: "rental_order" },
  handler: ({ db, params, body }) => svc.createOrderInvoice(db, params.id, body.kind),
});
export const orderProfitability = defineRoute({
  method: "GET", path: "/api/v1/rental-orders/{id}/profitability", summary: "Order profitability (rental_order_profitability)", tags: oTags,
  permission: ["finance.invoices.read", "finance.overview.read", "rental.orders.write"], params: idParam,
  handler: ({ db, params }) => svc.orderProfitability(db, params.id),
});
