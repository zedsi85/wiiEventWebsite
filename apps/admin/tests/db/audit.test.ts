import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import { asUser, connect, createUser, uuid, type TestUser } from "./helpers";

let sql: Sql;
let admin: TestUser; // super_admin: system.audit.read + identity.activity.read
let activityOnly: TestUser; // custom role: identity.activity.read, no system.audit.read
let nobody: TestUser; // signed in, no role
let customerId: string;

beforeAll(async () => {
  sql = connect(4);
  admin = await createUser(sql, ["super_admin"], "auditadmin");
  await sql`insert into public.roles (code, name) values ('activity_reader_test', 'Activity reader (test)') on conflict (code) do nothing`;
  await sql`select app.grant_role_permissions('activity_reader_test', 'identity.activity.read')`;
  activityOnly = await createUser(sql, ["activity_reader_test"], "activityreader");
  nobody = await createUser(sql, [], "norole");

  // one audited change and one activity entry to read back
  const [c] = await asUser(sql, admin, (tx) => tx`insert into public.customers (display_name, type) values (${"Audit test " + uuid().slice(0, 8)}, 'COMPANY') returning id`);
  customerId = c!.id;
  await sql`insert into public.user_activity_logs (user_id, action, entity_type, entity_id) values (${admin.id}, 'customer.create', 'customer', ${customerId})`;
});
afterAll(async () => { await sql.end(); });

describe("audit log access", () => {
  it("lets a user with system.audit.read read the audit log (System › Audit logs)", async () => {
    const rows = await asUser(sql, admin, (tx) => tx`select table_name, operation, actor_id from public.audit_logs where table_name = 'customers' and row_id = ${customerId}`);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.operation).toBe("INSERT");
    expect(rows[0]!.actor_id).toBe(admin.id);
  });

  it("returns audit changes and activity entries in the activity feed (Overview › Activity)", async () => {
    const feed = await asUser(sql, admin, (tx) => tx`select source, entity_id from public.activity_feed(200)`);
    expect(feed.some((r) => r.source === "audit" && r.entity_id === customerId)).toBe(true);
    expect(feed.some((r) => r.source === "activity" && r.entity_id === customerId)).toBe(true);
  });

  it("shows the feed without audit rows to a user who may read activity but not the audit log", async () => {
    const feed = await asUser(sql, activityOnly, (tx) => tx`select source from public.activity_feed(200)`);
    expect(feed.length).toBeGreaterThan(0);
    expect(feed.every((r) => r.source === "activity")).toBe(true);
    const direct = await asUser(sql, activityOnly, (tx) => tx`select id from public.audit_logs limit 1`);
    expect(direct).toHaveLength(0);
  });

  it("hides every audit row from a signed-in user without the permission", async () => {
    const rows = await asUser(sql, nobody, (tx) => tx`select id from public.audit_logs limit 1`);
    expect(rows).toHaveLength(0);
  });

  it("stays read-only: no signed-in user can insert, change or delete audit rows", async () => {
    await expect(asUser(sql, admin, (tx) => tx`insert into public.audit_logs (table_name, row_id, operation) values ('customers', 'x', 'INSERT')`)).rejects.toThrow(/permission denied/);
    await expect(asUser(sql, admin, (tx) => tx`update public.audit_logs set table_name = 'tampered'`)).rejects.toThrow(/permission denied/);
    await expect(asUser(sql, admin, (tx) => tx`delete from public.audit_logs`)).rejects.toThrow(/permission denied/);
  });

  it("is closed to anonymous callers", async () => {
    await expect(asUser(sql, null, (tx) => tx`select id from public.audit_logs limit 1`)).rejects.toThrow(/permission denied/);
  });
});
