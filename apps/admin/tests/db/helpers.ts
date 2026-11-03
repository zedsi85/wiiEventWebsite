import postgres, { type Sql, type TransactionSql } from "postgres";
import { randomUUID } from "node:crypto";

export const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54339/wiievent_test";

export function connect(max = 4): Sql {
  return postgres(DATABASE_URL, { max, onnotice: () => {}, transform: undefined });
}

export interface TestUser { id: string; email: string }

/** Create an auth user (profile created by trigger) and grant role codes. */
export async function createUser(sql: Sql, roles: string[], label = "user"): Promise<TestUser> {
  const id = randomUUID();
  const email = `${label}-${id.slice(0, 8)}@test.wiievent.local`;
  await sql`insert into auth.users (id, email, raw_user_meta_data) values (${id}, ${email}, ${sql.json({ full_name: label })})`;
  if (roles.length) {
    await sql`insert into public.user_roles (user_id, role_id)
      select ${id}::uuid, r.id from public.roles r where r.code = any(${roles})`;
  }
  return { id, email };
}

/** Run `fn` inside a transaction impersonating an authenticated user, exactly as PostgREST does. */
export async function asUser<T>(sql: Sql, user: TestUser | null, fn: (tx: TransactionSql) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    if (user) {
      const claims = JSON.stringify({ sub: user.id, role: "authenticated", email: user.email });
      await tx.unsafe(`set local role authenticated`);
      await tx.unsafe(`select set_config('request.jwt.claims', '${claims.replace(/'/g, "''")}', true)`);
    } else {
      await tx.unsafe(`set local role anon`);
      await tx.unsafe(`select set_config('request.jwt.claims', '{"role":"anon"}', true)`);
    }
    return fn(tx);
  }) as Promise<T>;
}

export async function asService<T>(sql: Sql, fn: (tx: TransactionSql) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    await tx.unsafe(`select set_config('request.jwt.claims', '{"role":"service_role"}', true)`);
    return fn(tx);
  }) as Promise<T>;
}

export interface Fixture { categoryId: string; equipmentId: string; warehouseId: string; sku: string }

export async function createBulkEquipment(sql: Sql, opts: { quantity: number; name?: string; tracking?: "BULK" | "SERIALIZED"; dailyPrice?: string }): Promise<Fixture> {
  const suffix = randomUUID().slice(0, 8);
  const [cat] = await sql`insert into public.equipment_categories (name, slug) values (${"Cat " + suffix}, ${"cat-" + suffix}) returning id`;
  const [wh] = await sql`insert into public.warehouses (code, name) values (${"WH-" + suffix}, ${"Warehouse " + suffix}) returning id`;
  const [eq] = await sql`insert into public.equipment (sku, name, slug, category_id, tracking_type, replacement_value)
    values (${"SKU-" + suffix}, ${opts.name ?? "Item " + suffix}, ${"item-" + suffix}, ${cat!.id}, ${opts.tracking ?? "BULK"}, 100) returning id`;
  await sql`insert into public.equipment_pricing (equipment_id, daily_price, weekend_price, weekly_price, deposit_amount)
    values (${eq!.id}, ${opts.dailyPrice ?? "10.000"}, 18, 50, 20)`;
  if ((opts.tracking ?? "BULK") === "BULK" && opts.quantity > 0) {
    await sql`insert into public.inventory_movements (equipment_id, warehouse_id, movement_type, quantity, reason)
      values (${eq!.id}, ${wh!.id}, 'RECEIPT', ${opts.quantity}, 'initial stock')`;
  } else {
    for (let i = 0; i < opts.quantity; i++) {
      await sql`insert into public.inventory_assets (equipment_id, warehouse_id, asset_tag) values (${eq!.id}, ${wh!.id}, ${"AST-" + suffix + "-" + i})`;
    }
  }
  return { categoryId: cat!.id, equipmentId: eq!.id, warehouseId: wh!.id, sku: "SKU-" + suffix };
}

export const period = (from: string, to: string) => `[${from},${to})`;
export const uuid = () => randomUUID();
