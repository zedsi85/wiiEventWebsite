import "server-only";
import type { Db } from "./shared";

/** Picker options for finance screens (read with the session client: RLS trims what the user cannot see). */
export async function customerOptions(db: Db) {
  const { data } = await db.from("customers").select("id,display_name,customer_number").eq("is_active", true).order("display_name").limit(1000);
  return (data ?? []).map((c) => ({ id: c.id, label: `${c.display_name} · ${c.customer_number}` }));
}

export async function supplierOptions(db: Db) {
  const { data } = await db.from("suppliers").select("id,name,supplier_number").eq("is_active", true).order("name").limit(1000);
  return (data ?? []).map((s) => ({ id: s.id, label: `${s.name} · ${s.supplier_number}` }));
}

export async function accountOptions(db: Db) {
  const { data } = await db.from("financial_accounts").select("id,code,name,is_default").eq("is_active", true).order("is_default", { ascending: false }).order("code");
  return data ?? [];
}

export async function taxRateOptions(db: Db) {
  const { data } = await db.from("tax_rates").select("id,code,name,rate_percent,is_default").eq("is_active", true).order("rate_percent", { ascending: false });
  return data ?? [];
}

export async function projectOptions(db: Db) {
  const { data } = await db.from("event_projects").select("id,project_number,title,status,customer_id,approved_version_id").not("status", "in", "(CANCELLED,LOST)").order("created_at", { ascending: false }).limit(300);
  return (data ?? []).map((p) => ({ id: p.id, label: `${p.project_number} · ${p.title}`, status: p.status, customerId: p.customer_id, hasApprovedProposal: Boolean(p.approved_version_id) }));
}

export async function orderOptions(db: Db) {
  const { data } = await db.from("rental_orders").select("id,order_number,status,customer_id,customer:customers!rental_orders_customer_id_fkey(display_name)").not("status", "in", "(DRAFT,CANCELLED)").order("created_at", { ascending: false }).limit(300);
  return (data ?? []).map((o) => ({ id: o.id, label: `${o.order_number} · ${(o.customer as { display_name: string } | null)?.display_name ?? ""}`, status: o.status, customerId: o.customer_id }));
}

export async function equipmentOptions(db: Db) {
  const { data } = await db.from("equipment").select("id,name,sku").eq("is_active", true).order("name").limit(1000);
  return (data ?? []).map((e) => ({ id: e.id, label: `${e.name} · ${e.sku}` }));
}

export async function categoryOptions(db: Db) {
  const { data } = await db.from("expense_categories").select("id,code,name,is_active").order("name");
  return data ?? [];
}

/** Deposits still awaiting the customer's payment (for the payment dialog). */
export async function pendingDepositOptions(db: Db) {
  const { data } = await db.from("rental_deposits").select("id,amount,order_id,order:rental_orders!rental_deposits_order_id_fkey(order_number,customer_id)").eq("status", "PENDING").order("created_at", { ascending: false }).limit(200);
  return (data ?? []).map((d) => {
    const o = d.order as { order_number: string; customer_id: string } | null;
    return { id: d.id, amount: d.amount, orderId: d.order_id, customerId: o?.customer_id ?? "", label: `Deposit ${o?.order_number ?? ""} · ${d.amount.toFixed(3)} TND` };
  });
}
