/**
 * Event production module — SQL-level flow and RLS, executed as real users (asUser):
 * brief → assign/decline → convert → proposal sections/items → totals/margins → send →
 * immutability → reject → new version → approve → budget revision → planning → requirements →
 * reserve equipment (and stock conflict) → crew → transitions → execution → RLS denials.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import { asUser, connect, createUser, period, type TestUser } from "./helpers";

let sql: Sql;
let sales: TestUser; let eventManager: TestUser; let pm: TestUser; let technician: TestUser; let accountant: TestUser;

const SUBWOOFER = "00000000-0000-4000-8000-000000000306"; // 8 in stock (seed)
const WAREHOUSE = "00000000-0000-4000-8000-000000000101";
const CATERER = "00000000-0000-4000-8000-000000000401";
const FREELANCER_AMIRA = "00000000-0000-4000-8000-000000000612";
const LUMEN = "00000000-0000-4000-8000-000000000702";

beforeAll(async () => {
  sql = connect(4);
  sales = await createUser(sql, ["sales_manager"], "ev-sales");
  eventManager = await createUser(sql, ["event_manager"], "ev-em");
  pm = await createUser(sql, ["project_manager"], "ev-pm");
  technician = await createUser(sql, ["technician"], "ev-tech");
  accountant = await createUser(sql, ["accountant"], "ev-acct");
});
afterAll(async () => { await sql.end(); });

describe("events module — brief to execution", () => {
  let briefId: string; let projectId: string; let proposalId: string; let v1: string; let v2: string; let leadId: string;

  it("records an internal brief with every field, assigns it and declines another", async () => {
    const [b] = await asUser(sql, sales, (tx) => tx`select * from public.submit_event_brief(${tx.json({
      source: "ADMIN", contactName: "Omar Khelifi", contactEmail: "prod@lumen.tn", contactPhone: "+216 71 900 200", companyName: "Agence Lumen Events", customerType: "AGENCY",
      title: "Lancement produit Lumen 2027", eventType: "PRODUCT_LAUNCH", eventDate: "2027-11-12", eventEndDate: "2027-11-12", startTime: "18:30", durationHours: 6,
      locationName: "Les Berges du Lac", city: "Tunis", venueNeeded: false, expectedAttendees: 250, objectives: "Lancer la nouvelle gamme",
      creativeDirection: "Minimal, néon bleu", technicalRequirements: "Régie complète", soundRequirements: "Sono 250 pers.", lightingRequirements: "Wash + beams",
      ledRequirements: "Mur LED 4×3", stageRequirements: "Scène 6×4", furnitureRequirements: "Mange-debout", cateringRequirements: "Cocktail", entertainmentRequirements: "DJ",
      estimatedBudget: 30000, referenceFiles: [{ name: "moodboard", url: "https://example.com/m.pdf" }], notes: "Client pressé",
    })})`);
    briefId = b!.id; leadId = b!.lead_id;
    expect(b!.source).toBe("ADMIN");
    expect(b!.customer_id).toBe(LUMEN); // matched by e-mail
    expect(b!.led_requirements).toBe("Mur LED 4×3");
    expect(b!.reference_files).toHaveLength(1);

    const [assigned] = await asUser(sql, sales, (tx) => tx`select * from public.assign_event_brief(${briefId}, ${sales.id})`);
    expect(assigned!.status).toBe("REVIEWING");
    expect(assigned!.assigned_to).toBe(sales.id);

    const [other] = await asUser(sql, sales, (tx) => tx`select * from public.submit_event_brief(${tx.json({ source: "ADMIN", contactName: "X", contactPhone: "+216 20 111 222", title: "Fête privée" })})`);
    await expect(asUser(sql, sales, (tx) => tx`select * from public.decline_event_brief(${other!.id}, '')`)).rejects.toMatchObject({ code: "22023" });
    const [declined] = await asUser(sql, sales, (tx) => tx`select * from public.decline_event_brief(${other!.id}, 'Date indisponible')`);
    expect(declined!.status).toBe("DECLINED");
    const [lostLead] = await sql`select status from public.leads where id = ${other!.lead_id}`;
    expect(lostLead!.status).toBe("LOST");
    await expect(asUser(sql, sales, (tx) => tx`select * from public.decline_event_brief(${other!.id}, 'again')`)).rejects.toMatchObject({ code: "WE003" });
    // technicians cannot create briefs
    await expect(asUser(sql, technician, (tx) => tx`select * from public.submit_event_brief(${tx.json({ contactName: "T", contactPhone: "+216 20 000 000", title: "t" })})`)).rejects.toMatchObject({ code: "WE006" });
  });

  it("converts the brief into a project with PM and sales owner", async () => {
    const [p] = await asUser(sql, eventManager, (tx) => tx`select * from public.create_project_from_brief(${briefId}, null, ${pm.id}, ${sales.id})`);
    projectId = p!.id;
    expect(p!.status).toBe("BRIEFING");
    expect(p!.customer_id).toBe(LUMEN);
    expect(p!.project_manager_id).toBe(pm.id);
    const [b] = await sql`select status, converted_project_id from public.event_briefs where id = ${briefId}`;
    expect(b!.status).toBe("CONVERTED");
    expect(b!.converted_project_id).toBe(projectId);
    // converting twice returns the same project
    const [again] = await asUser(sql, eventManager, (tx) => tx`select id from public.create_project_from_brief(${briefId})`);
    expect(again!.id).toBe(projectId);
    // invalid jump is rejected by the state machine
    await expect(asUser(sql, eventManager, (tx) => tx`select * from public.transition_event_project(${projectId}, 'EVENT_LIVE')`)).rejects.toMatchObject({ code: "WE003" });
    await asUser(sql, eventManager, (tx) => tx`select * from public.transition_event_project(${projectId}, 'CONCEPT_DEVELOPMENT')`);
    await asUser(sql, eventManager, (tx) => tx`update public.event_projects set setup_starts_at = '2027-11-11T08:00:00Z', dismantle_ends_at = '2027-11-13T06:00:00Z' where id = ${projectId}`);
  });

  it("builds the proposal; the database computes line and version totals and margins", async () => {
    const [pr] = await asUser(sql, eventManager, (tx) => tx`select * from public.create_event_proposal(${projectId}, 'Lancement Lumen — proposition')`);
    proposalId = pr!.id; v1 = pr!.current_version_id;
    const [proj] = await sql`select status from public.event_projects where id = ${projectId}`;
    expect(proj!.status).toBe("PROPOSAL_PREPARATION");
    const [tax] = await sql`select id from public.tax_rates where code = 'TVA19'`;
    await asUser(sql, eventManager, async (tx) => {
      const [s1] = await tx`insert into public.event_proposal_sections (version_id, title, sort_order) values (${v1}, 'Technique', 1) returning id`;
      const [s2] = await tx`insert into public.event_proposal_sections (version_id, title, sort_order) values (${v1}, 'Prestations', 2) returning id`;
      await tx`insert into public.event_proposal_items (version_id, section_id, category, description, equipment_id, quantity, duration, unit, unit_cost, unit_price, tax_rate_id, sort_order) values
        (${v1}, ${s1!.id}, 'EQUIPMENT', 'Caissons de basses 18"', ${SUBWOOFER}, 6, 2, 'day', 0, 140, ${tax!.id}, 1),
        (${v1}, ${s1!.id}, 'STAFF', 'Régisseur plateau', null, 1, 2, 'day', 220, 400, ${tax!.id}, 2),
        (${v1}, ${s2!.id}, 'CATERING', 'Cocktail 250 personnes', null, 250, 1, 'person', 45, 60, ${tax!.id}, 3)`;
      // 10 % discount line + an optional line that must not count
      await tx`insert into public.event_proposal_items (version_id, section_id, category, description, quantity, unit_cost, unit_price, discount_percent, tax_rate_id, sort_order) values (${v1}, ${s2!.id}, 'SERVICE', 'Coordination', 1, 1000, 3000, 10, ${tax!.id}, 4)`;
      await tx`insert into public.event_proposal_items (version_id, section_id, category, description, quantity, unit_cost, unit_price, is_optional, tax_rate_id, sort_order) values (${v1}, ${s2!.id}, 'ENTERTAINMENT', 'DJ (option)', 1, 500, 1200, true, ${tax!.id}, 5)`;
    });
    const [item] = await sql`select gross, discount, net, tax, total, total_cost, margin_percent from public.event_proposal_items where version_id = ${v1} and description = 'Coordination'`;
    expect(item).toMatchObject({ gross: "3000.000", discount: "300.000", net: "2700.000", tax: "513.000", total: "3213.000", total_cost: "1000.000" });
    expect(Number(item!.margin_percent)).toBeCloseTo(62.96, 2);
    const [v] = await sql`select * from public.event_proposal_versions where id = ${v1}`;
    // 6×2×140=1680 + 2×400=800 + 250×60=15000 + 2700 = 20180 net (optional DJ excluded)
    expect(v!.subtotal).toBe("20480.000");
    expect(v!.discount_total).toBe("300.000");
    expect(v!.net_total).toBe("20180.000");
    expect(v!.tax_total).toBe("3834.200");
    expect(v!.total).toBe("24014.200");
    // cost: 0 + 440 + 11250 + 1000 = 12690
    expect(v!.total_cost).toBe("12690.000");
    expect(v!.expected_profit).toBe("7490.000");
    expect(v!.expected_margin_percent).toBe("37.12");
  });

  it("sends (issues) the proposal; issued versions are immutable", async () => {
    await expect(asUser(sql, sales, (tx) => tx`select * from public.reject_event_proposal(${proposalId}, 'too early')`)).rejects.toMatchObject({ code: "WE003" });
    await expect(asUser(sql, pm, (tx) => tx`select * from public.send_event_proposal(${proposalId})`)).rejects.toMatchObject({ code: "WE006" });
    const [sent] = await asUser(sql, sales, (tx) => tx`select * from public.send_event_proposal(${proposalId}, 'prod@lumen.tn')`);
    expect(sent!.status).toBe("SENT");
    const [ver] = await sql`select status, issued_at from public.event_proposal_versions where id = ${v1}`;
    expect(ver!.status).toBe("ISSUED");
    expect(ver!.issued_at).toBeTruthy();
    await expect(asUser(sql, eventManager, (tx) => tx`update public.event_proposal_items set unit_price = 1 where version_id = ${v1}`)).rejects.toMatchObject({ code: "WE004" });
    await expect(asUser(sql, eventManager, (tx) => tx`update public.event_proposal_sections set title = 'x' where version_id = ${v1}`)).rejects.toMatchObject({ code: "WE004" });
    await expect(asUser(sql, eventManager, (tx) => tx`delete from public.event_proposal_items where version_id = ${v1}`)).rejects.toMatchObject({ code: "WE004" });
    const [p] = await sql`select status from public.event_projects where id = ${projectId}`;
    expect(p!.status).toBe("NEGOTIATION");
  });

  it("records a rejection, then a revised version is sent again", async () => {
    const [rej] = await asUser(sql, sales, (tx) => tx`select * from public.reject_event_proposal(${proposalId}, 'Budget trop élevé')`);
    expect(rej!.status).toBe("REJECTED");
    expect(rej!.rejection_reason).toBe("Budget trop élevé");
    const [p] = await sql`select status from public.event_projects where id = ${projectId}`;
    expect(p!.status).toBe("PROPOSAL_PREPARATION");
    const [nv] = await asUser(sql, eventManager, (tx) => tx`select * from public.new_proposal_version(${proposalId})`);
    v2 = nv!.id;
    expect(nv!.version_number).toBe(2);
    expect(nv!.status).toBe("DRAFT");
    expect(nv!.net_total).toBe("20180.000");
    const sections = (await sql`select count(*)::int as c from public.event_proposal_sections where version_id = ${v2}`)[0]!.c;
    expect(sections).toBe(2);
    await asUser(sql, eventManager, (tx) => tx`update public.event_proposal_items set unit_price = 55 where version_id = ${v2} and description like 'Cocktail%'`);
    const [v] = await sql`select net_total from public.event_proposal_versions where id = ${v2}`;
    expect(v!.net_total).toBe("18930.000");
    const [sent] = await asUser(sql, sales, (tx) => tx`select * from public.send_event_proposal(${proposalId})`);
    expect(sent!.status).toBe("SENT");
    expect(sent!.sent_to_email).toBe("prod@lumen.tn");
    const statuses = await sql`select version_number, status from public.event_proposal_versions where proposal_id = ${proposalId} order by version_number`;
    expect(statuses.map((r) => r.status)).toEqual(["SUPERSEDED", "ISSUED"]);
  });

  it("only users with events.proposals.approve can record approval; approval spins up the project", async () => {
    await expect(asUser(sql, technician, (tx) => tx`select * from public.approve_event_proposal(${proposalId}, 'Omar Khelifi', 'SIGNED_DOCUMENT')`)).rejects.toMatchObject({ code: "WE006" });
    await expect(asUser(sql, pm, (tx) => tx`select * from public.approve_event_proposal(${proposalId}, 'Omar Khelifi', 'SIGNED_DOCUMENT')`)).rejects.toMatchObject({ code: "WE006" });
    const [approved] = await asUser(sql, eventManager, (tx) => tx`select * from public.approve_event_proposal(${proposalId}, 'Omar Khelifi', 'PURCHASE_ORDER', 'BC 2027-118', ${pm.id})`);
    expect(approved!.status).toBe("APPROVED");
    expect(approved!.contract_value).toBe("18930.000");
    expect(approved!.approved_version_id).toBe(v2);
    const [lead] = await sql`select status from public.leads where id = ${leadId}`;
    expect(lead!.status).toBe("WON");
    const counts = (await sql`select
      (select count(*) from public.event_milestones where project_id = ${projectId})::int as milestones,
      (select count(*) from public.event_tasks where project_id = ${projectId})::int as tasks,
      (select count(*) from public.event_equipment_requirements where project_id = ${projectId})::int as eq,
      (select count(*) from public.event_staff_requirements where project_id = ${projectId})::int as staff,
      (select count(*) from public.event_supplier_requirements where project_id = ${projectId})::int as sup,
      (select count(*) from public.event_timeline_entries where project_id = ${projectId})::int as timeline`)[0]!;
    expect(counts).toEqual({ milestones: 9, tasks: 16, eq: 1, staff: 1, sup: 1, timeline: 5 });
    // approving twice is impossible
    await expect(asUser(sql, eventManager, (tx) => tx`select * from public.approve_event_proposal(${proposalId}, 'Omar', 'EMAIL')`)).rejects.toMatchObject({ code: "WE003" });
  });

  it("freezes the approved budget, and a DRAFT revision recomputes estimates and becomes the approved budget", async () => {
    const [b1] = await sql`select * from public.event_budgets where project_id = ${projectId}`;
    expect(b1!.status).toBe("APPROVED");
    expect(b1!.total_revenue).toBe("18930.000");
    await expect(asUser(sql, pm, (tx) => tx`update public.event_budget_items set estimated_unit_cost = 1 where budget_id = ${b1!.id}`)).rejects.toMatchObject({ code: "WE004" });
    const [draft] = await asUser(sql, pm, (tx) => tx`select * from public.revise_event_budget(${projectId})`);
    expect(draft!.status).toBe("DRAFT");
    expect(draft!.version).toBe(2);
    expect(draft!.total_estimated_cost).toBe(b1!.total_estimated_cost);
    const [same] = await asUser(sql, pm, (tx) => tx`select id from public.revise_event_budget(${projectId})`);
    expect(same!.id).toBe(draft!.id);
    await asUser(sql, pm, (tx) => tx`update public.event_budget_items set estimated_unit_cost = 50 where budget_id = ${draft!.id} and category = 'CATERING'`);
    const [line] = await sql`select quantity, estimated_cost from public.event_budget_items where budget_id = ${draft!.id} and category = 'CATERING'`;
    expect(line!.estimated_cost).toBe("12500.000");
    const [approved] = await asUser(sql, pm, (tx) => tx`select * from public.approve_event_budget(${draft!.id})`);
    expect(approved!.status).toBe("APPROVED");
    const [old] = await sql`select status from public.event_budgets where id = ${b1!.id}`;
    expect(old!.status).toBe("LOCKED");
    const [p] = await sql`select estimated_cost from public.event_projects where id = ${projectId}`;
    expect(p!.estimated_cost).toBe(approved!.total_estimated_cost);
    await expect(asUser(sql, pm, (tx) => tx`select * from public.approve_event_budget(${draft!.id})`)).rejects.toMatchObject({ code: "WE003" });
    await expect(asUser(sql, technician, (tx) => tx`select * from public.revise_event_budget(${projectId})`)).rejects.toMatchObject({ code: "WE006" });
  });

  it("plans milestones, tasks and comments; assignees update only their own tasks", async () => {
    const [ms] = await sql`select id from public.event_milestones where project_id = ${projectId} and kind = 'KICKOFF'`;
    const [done] = await asUser(sql, pm, (tx) => tx`update public.event_milestones set status = 'DONE', completed_at = now(), completed_by = ${pm.id} where id = ${ms!.id} returning status`);
    expect(done!.status).toBe("DONE");
    const [task] = await asUser(sql, pm, (tx) => tx`insert into public.event_tasks (project_id, title, category, priority, assignee_id, is_event_day, created_by) values (${projectId}, 'Patch list DJ', 'TECHNICAL', 'HIGH', ${technician.id}, true, ${pm.id}) returning id`);
    const [own] = await asUser(sql, technician, (tx) => tx`update public.event_tasks set status = 'DONE' where id = ${task!.id} returning status, completed_at`);
    expect(own!.status).toBe("DONE");
    expect(own!.completed_at).toBeTruthy();
    const [other] = await sql`select id from public.event_tasks where project_id = ${projectId} and assignee_id = ${pm.id} limit 1`;
    const none = await asUser(sql, technician, (tx) => tx`update public.event_tasks set status = 'DONE' where id = ${other!.id} returning id`);
    expect(none).toHaveLength(0);
    await asUser(sql, technician, (tx) => tx`insert into public.event_task_comments (task_id, body, created_by) values (${task!.id}, 'Câblage OK', ${technician.id})`);
    const comments = (await sql`select count(*)::int as c from public.event_task_comments where task_id = ${task!.id}`)[0]!.c;
    expect(comments).toBe(1);
  });

  it("reserves equipment through the inventory engine and reports conflicts as INSUFFICIENT_STOCK", async () => {
    // A rental takes 3 of the 8 subwoofers over the setup window: only 5 remain for the 6 required.
    const [rental] = await sql`select * from public.reserve_inventory(${SUBWOOFER}, ${WAREHOUSE}, ${period("2027-11-11T00:00Z", "2027-11-12T00:00Z")}, 3, 'RENTAL_ORDER', gen_random_uuid(), null, 'CONFIRMED')`;
    await expect(asUser(sql, pm, (tx) => tx`select public.reserve_project_equipment(${projectId}) as n`)).rejects.toMatchObject({ code: "WE001" });
    const [still] = await sql`select status from public.event_equipment_requirements where project_id = ${projectId}`;
    expect(still!.status).toBe("REQUIRED");
    await sql`update public.inventory_reservations set status = 'RELEASED', released_at = now() where id = ${rental!.id}`;
    const [req] = await sql`select id from public.event_equipment_requirements where project_id = ${projectId}`;
    const [n] = await asUser(sql, pm, (tx) => tx`select public.reserve_project_equipment(${projectId}, ${[req!.id]}::uuid[]) as n`);
    expect(n!.n).toBe(1);
    const [after] = await sql`select status from public.event_equipment_requirements where id = ${req!.id}`;
    expect(after!.status).toBe("RESERVED");
    await expect(asUser(sql, technician, (tx) => tx`select public.reserve_project_equipment(${projectId})`)).rejects.toMatchObject({ code: "WE006" });
  });

  it("assigns crew to the staff requirement and orders the caterer", async () => {
    const [req] = await sql`select id, headcount from public.event_staff_requirements where project_id = ${projectId}`;
    await asUser(sql, pm, (tx) => tx`select * from public.assign_staff('FREELANCER', ${FREELANCER_AMIRA}, ${period("2027-11-11T08:00Z", "2027-11-13T02:00Z")}, 'Régisseur plateau', ${projectId}, null, ${req!.id}, 'DAILY', 220, 'CONFIRMED')`);
    const [sreq] = await sql`select status from public.event_staff_requirements where id = ${req!.id}`;
    expect(sreq!.status).toBe("FULFILLED");
    await expect(asUser(sql, pm, (tx) => tx`select * from public.assign_staff('FREELANCER', ${FREELANCER_AMIRA}, ${period("2027-11-12T08:00Z", "2027-11-12T20:00Z")}, 'Other', ${projectId})`)).rejects.toMatchObject({ code: "WE005" });
    const [supReq] = await sql`select id from public.event_supplier_requirements where project_id = ${projectId}`;
    const [po] = await asUser(sql, pm, (tx) => tx`select * from public.create_purchase_order_from_requirement(${supReq!.id}, ${CATERER})`);
    expect(po!.status).toBe("DRAFT");
    const [sr] = await sql`select status, purchase_order_id from public.event_supplier_requirements where id = ${supReq!.id}`;
    expect(sr).toMatchObject({ status: "ORDERED", purchase_order_id: po!.id });
  });

  it("runs the execution phase: checklists, timeline and incidents by the crew", async () => {
    for (const s of ["PRE_PRODUCTION", "PRODUCTION", "EVENT_LIVE"]) await asUser(sql, pm, (tx) => tx`select * from public.transition_event_project(${projectId}, ${s}::public.event_project_status)`);
    // a technician (execution.write) ticks checklist items, moves the timeline and reports incidents
    const ticked = await asUser(sql, technician, (tx) => tx`update public.event_checklist_items i set is_done = true, done_by = ${technician.id}, done_at = now()
      from public.event_checklists c where c.id = i.checklist_id and c.project_id = ${projectId} and c.kind = 'INSTALLATION' returning i.id`);
    expect(ticked).toHaveLength(5);
    const tl = await asUser(sql, technician, (tx) => tx`update public.event_timeline_entries set status = 'DONE' where project_id = ${projectId} and kind = 'LOAD_IN' returning id`);
    expect(tl).toHaveLength(1);
    const [inc] = await asUser(sql, technician, (tx) => tx`insert into public.event_incidents (project_id, severity, title, reported_by) values (${projectId}, 'HIGH', 'Panne disjoncteur', ${technician.id}) returning id, status`);
    expect(inc!.status).toBe("OPEN");
    await asUser(sql, technician, (tx) => tx`update public.event_incidents set status = 'RESOLVED', resolved_at = now(), resolution = 'Remplacé' where id = ${inc!.id}`);
    // …but cannot edit the project itself or move its status
    const upd = await asUser(sql, technician, (tx) => tx`update public.event_projects set title = 'hack' where id = ${projectId} returning id`);
    expect(upd).toHaveLength(0);
    await expect(asUser(sql, technician, (tx) => tx`select * from public.transition_event_project(${projectId}, 'DISMANTLING')`)).rejects.toMatchObject({ code: "WE006" });
    // emergency contacts
    await asUser(sql, pm, (tx) => tx`insert into public.event_project_contacts (project_id, name, role, phone, is_emergency) values (${projectId}, 'Protection civile', 'EMERGENCY', '198', true)`);
    const em = await asUser(sql, technician, (tx) => tx`select name from public.event_project_contacts where project_id = ${projectId} and is_emergency`);
    expect(em).toHaveLength(1);
  });

  it("closing requires events.projects.close; completion releases reservations", async () => {
    await asUser(sql, pm, (tx) => tx`select * from public.transition_event_project(${projectId}, 'DISMANTLING')`);
    await asUser(sql, pm, (tx) => tx`select * from public.transition_event_project(${projectId}, 'FINANCIAL_CLOSURE')`);
    await expect(asUser(sql, pm, (tx) => tx`select * from public.transition_event_project(${projectId}, 'COMPLETED')`)).rejects.toMatchObject({ code: "WE006" });
    const prof = await asUser(sql, pm, (tx) => tx`select public.project_profitability(${projectId}) as p`);
    expect(Number(prof[0]!.p.contractValue)).toBe(18930);
    const [done] = await asUser(sql, eventManager, (tx) => tx`select * from public.transition_event_project(${projectId}, 'COMPLETED')`);
    expect(done!.status).toBe("COMPLETED");
    const active = (await sql`select count(*)::int as c from public.inventory_reservations where source_id = ${projectId} and status in ('HELD','CONFIRMED')`)[0]!.c;
    expect(active).toBe(0);
    const log = await sql`select type from public.event_project_activity_logs where project_id = ${projectId}`;
    expect(log.map((l) => l.type)).toEqual(expect.arrayContaining(["CREATED", "STATUS_CHANGE", "PROPOSAL_SENT", "PROPOSAL_REJECTED", "APPROVED", "EQUIPMENT_RESERVED", "BUDGET_REVISED", "BUDGET_APPROVED"]));
  });

  it("RLS: accountants see projects but not proposals, briefs or budgets; cancellation needs a writer", async () => {
    const projects = await asUser(sql, accountant, (tx) => tx`select id from public.event_projects where id = ${projectId}`);
    expect(projects).toHaveLength(1);
    expect(await asUser(sql, accountant, (tx) => tx`select id from public.event_proposals`)).toHaveLength(0);
    expect(await asUser(sql, accountant, (tx) => tx`select id from public.event_briefs`)).toHaveLength(0);
    expect(await asUser(sql, accountant, (tx) => tx`select id from public.event_budgets`)).toHaveLength(0);
    const blocked = await asUser(sql, accountant, (tx) => tx`update public.event_checklist_items set is_done = false returning id`);
    expect(blocked).toHaveLength(0);
    // a separate project gets cancelled with a reason by a writer, and its open tasks are cancelled
    const [p2] = await asUser(sql, eventManager, (tx) => tx`insert into public.event_projects (customer_id, title, created_by) values (${LUMEN}, 'Projet annulé', ${eventManager.id}) returning id`);
    await asUser(sql, eventManager, (tx) => tx`insert into public.event_tasks (project_id, title) values (${p2!.id}, 'À faire')`);
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.transition_event_project(${p2!.id}, 'CANCELLED', 'x')`)).rejects.toMatchObject({ code: "WE006" });
    const [c] = await asUser(sql, eventManager, (tx) => tx`select * from public.transition_event_project(${p2!.id}, 'CANCELLED', 'Client a annulé')`);
    expect(c!.status).toBe("CANCELLED");
    expect(c!.cancellation_reason).toBe("Client a annulé");
    const [t] = await sql`select status from public.event_tasks where project_id = ${p2!.id}`;
    expect(t!.status).toBe("CANCELLED");
  });
});
