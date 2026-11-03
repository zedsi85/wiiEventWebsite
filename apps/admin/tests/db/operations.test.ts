/**
 * Operations domain (workforce, procurement, logistics) at the SQL layer.
 * Every run creates its own staff, vehicles and project so the file can be re-run
 * against the same database (SKIP_DB_RESET=1).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import { asUser, connect, createUser, period, uuid, type TestUser } from "./helpers";

let sql: Sql;
let gm: TestUser;
let pm: TestUser; // project_manager: assignments + timesheet approval, PO write but not approve
let em: TestUser; // event_manager: PO approve
let logistics: TestUser; // logistics_manager
let technician: TestUser;

const CUSTOMER = "00000000-0000-4000-8000-000000000701";
const SUPPLIER = "00000000-0000-4000-8000-000000000401";

let projectId: string;
let employeeId: string;
let freelancerId: string;
let vehicleId: string;
let driverId: string;
let driverStaffId: string;
const tag = uuid().slice(0, 8);

beforeAll(async () => {
  sql = connect(4);
  [gm, pm, em, logistics, technician] = await Promise.all([
    createUser(sql, ["general_manager"], "gm"),
    createUser(sql, ["project_manager"], "pm"),
    createUser(sql, ["event_manager"], "em"),
    createUser(sql, ["logistics_manager"], "logi"),
    createUser(sql, ["technician"], "tech"),
  ]);
  const [p] = await sql`insert into public.event_projects (project_number, customer_id, title, status, venue_name) values ('', ${CUSTOMER}, ${"Ops test " + tag}, 'PRE_PRODUCTION', 'Palais') returning id`;
  projectId = p!.id;
  const [e] = await sql`insert into public.employees (employee_number, first_name, last_name, hourly_cost, daily_cost) values ('', 'Test', ${"Employee " + tag}, 20, 160) returning id`;
  employeeId = e!.id;
  const [f] = await sql`insert into public.freelancers (freelancer_number, first_name, last_name, hourly_rate, daily_rate) values ('', 'Test', ${"Freelancer " + tag}, 30, 240) returning id`;
  freelancerId = f!.id;
  const [v] = await sql`insert into public.vehicles (code, name, plate_number) values (${"VT-" + tag}, 'Test van', ${"999 TU " + tag}) returning id`;
  vehicleId = v!.id;
  const [ds] = await sql`insert into public.employees (employee_number, first_name, last_name) values ('', 'Driver', ${tag}) returning id`;
  driverStaffId = ds!.id;
  const [d] = await sql`insert into public.drivers (staff_type, staff_id, license_number) values ('EMPLOYEE', ${driverStaffId}, ${"LIC-" + tag}) returning id`;
  driverId = d!.id;
});
afterAll(async () => { await sql.end(); });

describe("workforce — assign_staff", () => {
  it("prevents overlapping assignments with WE005 and frees the slot when cancelled", async () => {
    const [a] = await asUser(sql, pm, (tx) => tx`select * from public.assign_staff('FREELANCER', ${freelancerId}, ${period("2031-03-10T08:00Z", "2031-03-12T18:00Z")}, 'Lighting', ${projectId}, null, null, 'DAILY', null, 'CONFIRMED')`);
    expect(a!.status).toBe("CONFIRMED");
    expect(a!.rate_amount).toBe("240.000"); // freelancer default daily rate
    expect(a!.planned_cost).toBe("720.000"); // 3 started days × 240
    await expect(asUser(sql, pm, (tx) => tx`select * from public.assign_staff('FREELANCER', ${freelancerId}, ${period("2031-03-11T08:00Z", "2031-03-11T20:00Z")}, 'Other gig', ${projectId})`))
      .rejects.toMatchObject({ code: "WE005", message: expect.stringContaining("overlapping") });
    // adjacent (half-open) periods are fine
    await asUser(sql, pm, (tx) => tx`select * from public.assign_staff('FREELANCER', ${freelancerId}, ${period("2031-03-12T18:00Z", "2031-03-12T23:00Z")}, 'Wrap', ${projectId})`);
    await asUser(sql, pm, (tx) => tx`update public.staff_assignments set status = 'CANCELLED' where id = ${a!.id}`);
    const [again] = await asUser(sql, pm, (tx) => tx`select * from public.assign_staff('FREELANCER', ${freelancerId}, ${period("2031-03-11T08:00Z", "2031-03-11T20:00Z")}, 'Other gig', ${projectId})`);
    expect(again!.status).toBe("PLANNED");
  });

  it("respects unavailability (WE005) for new and confirmed assignments", async () => {
    await asUser(sql, gm, (tx) => tx`insert into public.staff_availability (staff_type, staff_id, kind, period) values ('EMPLOYEE', ${employeeId}, 'LEAVE', ${period("2031-04-01T00:00Z", "2031-04-05T00:00Z")})`);
    await expect(asUser(sql, pm, (tx) => tx`select * from public.assign_staff('EMPLOYEE', ${employeeId}, ${period("2031-04-02T08:00Z", "2031-04-02T18:00Z")}, 'Stage hand', ${projectId})`))
      .rejects.toMatchObject({ code: "WE005", message: expect.stringContaining("unavailable") });
    const [ok] = await asUser(sql, pm, (tx) => tx`select * from public.assign_staff('EMPLOYEE', ${employeeId}, ${period("2031-04-06T08:00Z", "2031-04-06T18:00Z")}, 'Stage hand', ${projectId}, null, null, 'HOURLY')`);
    expect(ok!.rate_amount).toBe("20.000");
    expect(ok!.planned_cost).toBe("200.000"); // 10 h × 20
  });

  it("is denied to roles without workforce.assignments.write", async () => {
    await expect(asUser(sql, logistics, (tx) => tx`select * from public.assign_staff('EMPLOYEE', ${employeeId}, ${period("2031-05-01T08:00Z", "2031-05-01T18:00Z")}, 'x', ${projectId})`))
      .rejects.toMatchObject({ code: "WE006" });
  });
});

describe("workforce — timesheets", () => {
  it("approval rolls cost into the assignment actual cost and the project cost allocations", async () => {
    const [a] = await asUser(sql, pm, (tx) => tx`select * from public.assign_staff('EMPLOYEE', ${employeeId}, ${period("2031-06-10T08:00Z", "2031-06-10T20:00Z")}, 'Technician', ${projectId}, null, null, 'HOURLY', 25, 'CONFIRMED')`);
    const [ts] = await asUser(sql, gm, (tx) => tx`insert into public.staff_timesheets (staff_type, staff_id, assignment_id, event_project_id, work_date, hours, status)
      values ('EMPLOYEE', ${employeeId}, ${a!.id}, ${projectId}, '2031-06-10', 10, 'SUBMITTED') returning *`);
    expect(ts!.rate_amount).toBe("25.000"); // taken from the hourly assignment
    expect(ts!.cost).toBe("250.000");
    expect(ts!.submitted_at).toBeNull(); // only set on a status change
    // technicians cannot approve
    await expect(asUser(sql, technician, (tx) => tx`select public.approve_timesheets(${[ts!.id]}::uuid[])`)).rejects.toMatchObject({ code: "WE006" });
    const before = (await sql`select actual_cost from public.event_projects where id = ${projectId}`)[0]!.actual_cost;
    const [n] = await asUser(sql, pm, (tx) => tx`select public.approve_timesheets(${[ts!.id]}::uuid[]) as n`);
    expect(n!.n).toBe(1);
    const [asg] = await sql`select actual_cost from public.staff_assignments where id = ${a!.id}`;
    expect(asg!.actual_cost).toBe("250.000");
    const [alloc] = await sql`select * from public.project_cost_allocations where source_type = 'TIMESHEET' and source_id = ${ts!.id}`;
    expect(alloc!.amount).toBe("250.000");
    expect(alloc!.event_project_id).toBe(projectId);
    const [proj] = await sql`select actual_cost from public.event_projects where id = ${projectId}`;
    expect(Number(proj!.actual_cost) - Number(before)).toBeCloseTo(250, 3);
    // approved timesheets are frozen
    await expect(sql`update public.staff_timesheets set hours = 11 where id = ${ts!.id}`).rejects.toMatchObject({ code: "WE004" });
    // a second approval call is a no-op
    const [n2] = await asUser(sql, pm, (tx) => tx`select public.approve_timesheets(${[ts!.id]}::uuid[]) as n`);
    expect(n2!.n).toBe(0);
  });
});

describe("procurement — purchase order lifecycle", () => {
  it("DRAFT lines → send → confirm → partial receipt → received fulfils the requirement; lines frozen after SENT", async () => {
    const [req] = await sql`insert into public.event_supplier_requirements (project_id, category, description, quantity, estimated_cost) values (${projectId}, 'CATERING', 'Cocktail 100 pax', 100, 4500) returning id`;
    const [po] = await asUser(sql, em, (tx) => tx`select * from public.create_purchase_order_from_requirement(${req!.id}, ${SUPPLIER})`);
    expect(po!.status).toBe("DRAFT");
    const [line2] = await asUser(sql, em, (tx) => tx`insert into public.purchase_order_items (purchase_order_id, description, quantity, unit_cost, discount_percent) values (${po!.id}, 'Service staff', 4, 100, 10) returning *`);
    expect(line2!.net).toBe("360.000");
    const [totals] = await sql`select net_total, total from public.purchase_orders where id = ${po!.id}`;
    expect(totals!.net_total).toBe("4860.000"); // 4500 + 360

    // project managers can write but not send
    await expect(asUser(sql, pm, (tx) => tx`select * from public.transition_purchase_order(${po!.id}, 'SENT')`)).rejects.toMatchObject({ code: "WE006" });
    const [sent] = await asUser(sql, em, (tx) => tx`select * from public.transition_purchase_order(${po!.id}, 'SENT')`);
    expect(sent!.status).toBe("SENT");
    expect(sent!.sent_at).not.toBeNull();
    await expect(asUser(sql, em, (tx) => tx`insert into public.purchase_order_items (purchase_order_id, description, quantity, unit_cost) values (${po!.id}, 'Late add', 1, 1)`)).rejects.toMatchObject({ code: "WE004" });
    await expect(asUser(sql, em, (tx) => tx`update public.purchase_order_items set unit_cost = 1 where id = ${line2!.id}`)).rejects.toMatchObject({ code: "WE004" });
    await expect(asUser(sql, em, (tx) => tx`select * from public.receive_purchase_order(${po!.id})`)).rejects.toMatchObject({ code: "WE003" });

    await asUser(sql, em, (tx) => tx`select * from public.transition_purchase_order(${po!.id}, 'CONFIRMED')`);
    const [partial] = await asUser(sql, em, (tx) => tx`select * from public.receive_purchase_order(${po!.id}, ${tx.json([{ itemId: line2!.id, receivedQuantity: 4 }])})`);
    expect(partial!.status).toBe("PARTIALLY_RECEIVED");
    const [reqMid] = await sql`select status from public.event_supplier_requirements where id = ${req!.id}`;
    expect(reqMid!.status).toBe("ORDERED");
    await expect(asUser(sql, em, (tx) => tx`select * from public.receive_purchase_order(${po!.id}, ${tx.json([{ itemId: line2!.id, receivedQuantity: 5 }])})`)).rejects.toMatchObject({ code: "22023" });

    // Regression (0019): finishing the receipt while one line is already complete used to fail with WE004.
    const [done] = await asUser(sql, em, (tx) => tx`select * from public.transition_purchase_order(${po!.id}, 'RECEIVED')`);
    expect(done!.status).toBe("RECEIVED");
    expect(done!.received_at).not.toBeNull();
    const lines = await sql`select quantity, received_quantity from public.purchase_order_items where purchase_order_id = ${po!.id}`;
    for (const l of lines) expect(l.received_quantity).toBe(l.quantity);
    const [reqEnd] = await sql`select status from public.event_supplier_requirements where id = ${req!.id}`;
    expect(reqEnd!.status).toBe("FULFILLED");
    await expect(asUser(sql, em, (tx) => tx`select * from public.transition_purchase_order(${po!.id}, 'CANCELLED')`)).rejects.toMatchObject({ code: "WE003" });
  });

  it("per-line receipt that completes every line moves straight to RECEIVED", async () => {
    const [po] = await asUser(sql, em, (tx) => tx`insert into public.purchase_orders (po_number, supplier_id, event_project_id) values ('', ${SUPPLIER}, ${projectId}) returning *`);
    const [l1] = await asUser(sql, em, (tx) => tx`insert into public.purchase_order_items (purchase_order_id, description, quantity, unit_cost) values (${po!.id}, 'Flowers', 10, 60) returning id`);
    await asUser(sql, em, (tx) => tx`select public.transition_purchase_order(${po!.id}, 'SENT')`);
    await asUser(sql, em, (tx) => tx`select public.transition_purchase_order(${po!.id}, 'CONFIRMED')`);
    const [r] = await asUser(sql, pm, (tx) => tx`select * from public.receive_purchase_order(${po!.id}, ${tx.json([{ itemId: l1!.id, receivedQuantity: 10 }])})`);
    expect(r!.status).toBe("RECEIVED");
  });
});

describe("logistics — plan_delivery and transitions", () => {
  it("prevents vehicle and driver double booking (WE005) while the first delivery is active", async () => {
    const [d1] = await asUser(sql, logistics, (tx) => tx`select * from public.plan_delivery('DELIVERY', ${period("2031-07-01T06:00Z", "2031-07-01T10:00Z")}, null, ${projectId}, ${vehicleId}, ${driverId}, null, 'Site lead', '+216 20 000 000')`);
    expect(d1!.status).toBe("PLANNED");
    expect(d1!.delivery_number).toMatch(/^BL/);
    const checklist = (await sql`select count(*)::int as n from public.delivery_checklists where delivery_id = ${d1!.id}`)[0]!.n;
    expect(checklist).toBe(6);
    await expect(asUser(sql, logistics, (tx) => tx`select * from public.plan_delivery('DELIVERY', ${period("2031-07-01T08:00Z", "2031-07-01T12:00Z")}, null, ${projectId}, ${vehicleId})`))
      .rejects.toMatchObject({ code: "WE005", message: expect.stringContaining("Vehicle or driver") });
    await expect(asUser(sql, logistics, (tx) => tx`select * from public.plan_delivery('PICKUP', ${period("2031-07-01T09:00Z", "2031-07-01T11:00Z")}, null, ${projectId}, null, ${driverId})`))
      .rejects.toMatchObject({ code: "WE005" });
    await expect(asUser(sql, logistics, (tx) => tx`select * from public.plan_delivery('DELIVERY', ${period("2031-07-01T08:00Z", "2031-07-01T12:00Z")})`))
      .rejects.toMatchObject({ code: "22023" });
    await asUser(sql, logistics, (tx) => tx`select public.transition_delivery(${d1!.id}, 'CANCELLED')`);
    const [d2] = await asUser(sql, logistics, (tx) => tx`select * from public.plan_delivery('DELIVERY', ${period("2031-07-01T08:00Z", "2031-07-01T12:00Z")}, null, ${projectId}, ${vehicleId}, ${driverId})`);
    expect(d2!.status).toBe("PLANNED");
  });

  it("enforces the delivery state machine and books transport cost on delivery", async () => {
    const [d] = await asUser(sql, logistics, (tx) => tx`select * from public.plan_delivery('DELIVERY', ${period("2031-08-01T06:00Z", "2031-08-01T10:00Z")}, null, ${projectId}, ${vehicleId})`);
    await expect(asUser(sql, logistics, (tx) => tx`select * from public.transition_delivery(${d!.id}, 'DELIVERED')`)).rejects.toMatchObject({ code: "WE003" });
    await asUser(sql, logistics, (tx) => tx`update public.deliveries set cost = 180 where id = ${d!.id}`);
    await asUser(sql, logistics, (tx) => tx`select public.transition_delivery(${d!.id}, 'LOADING')`);
    const [transit] = await asUser(sql, logistics, (tx) => tx`select * from public.transition_delivery(${d!.id}, 'IN_TRANSIT')`);
    expect(transit!.departed_at).not.toBeNull();
    const [delivered] = await asUser(sql, logistics, (tx) => tx`select * from public.transition_delivery(${d!.id}, 'DELIVERED')`);
    expect(delivered!.arrived_at).not.toBeNull();
    const [alloc] = await sql`select amount, category from public.project_cost_allocations where source_type = 'TRANSPORT' and source_id = ${d!.id}`;
    expect(alloc!.amount).toBe("180.000");
    const [returned] = await asUser(sql, logistics, (tx) => tx`select * from public.transition_delivery(${d!.id}, 'RETURNED')`);
    expect(returned!.completed_at).not.toBeNull();
    await expect(asUser(sql, logistics, (tx) => tx`select * from public.transition_delivery(${d!.id}, 'LOADING')`)).rejects.toMatchObject({ code: "WE003" });
    // technicians can read but not move deliveries
    await expect(asUser(sql, technician, (tx) => tx`select * from public.transition_delivery(${d!.id}, 'CANCELLED')`)).rejects.toMatchObject({ code: "WE006" });
  });
});

describe("RLS", () => {
  it("logistics managers can read but not edit employees", async () => {
    const rows = await asUser(sql, logistics, (tx) => tx`select id, last_name from public.employees where id = ${employeeId}`);
    expect(rows).toHaveLength(1);
    const updated = await asUser(sql, logistics, (tx) => tx`update public.employees set job_title = 'Hacked' where id = ${employeeId} returning id`);
    expect(updated).toHaveLength(0);
    const [e] = await sql`select job_title from public.employees where id = ${employeeId}`;
    expect(e!.job_title).toBeNull();
    await expect(asUser(sql, logistics, (tx) => tx`insert into public.employees (employee_number, first_name, last_name) values ('', 'No', 'Way')`)).rejects.toMatchObject({ code: "42501" });
  });

  it("logistics managers manage vehicles but cannot see purchase orders", async () => {
    const [v] = await asUser(sql, logistics, (tx) => tx`update public.vehicles set odometer_km = 12345 where id = ${vehicleId} returning odometer_km`);
    expect(v!.odometer_km).toBe(12345);
    const pos = await asUser(sql, logistics, (tx) => tx`select id from public.purchase_orders`);
    expect(pos).toHaveLength(0);
  });

  it("technicians cannot create suppliers", async () => {
    await expect(asUser(sql, technician, (tx) => tx`insert into public.suppliers (supplier_number, name) values ('', 'Nope')`)).rejects.toMatchObject({ code: "42501" });
  });
});
