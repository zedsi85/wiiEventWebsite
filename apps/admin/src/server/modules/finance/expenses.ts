import "server-only";
import { supabaseService } from "@/lib/supabase/server";
import { hasServiceRole } from "@/lib/env";
import type { TablesInsert, TablesUpdate } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { paginated } from "@wiievent/shared/pagination";
import type { finance } from "@wiievent/validation";
import type { z } from "zod";
import { applyPage } from "@/server/http/pagination";
import { throwIfError } from "@/server/http/errors";
import { check, ilike, n, safeFileName, type Db } from "./shared";

const EXPENSE_COLUMNS = "id,expense_number,status,category_id,description,amount,tax_amount,total,currency,expense_date,supplier_id,event_project_id,rental_order_id,budget_item_id,paid_from_account_id,receipt_path,submitted_at,approved_at,paid_at,rejection_reason,notes,created_by,created_at";
const EXPENSE_EMBEDS = "category:expense_categories!expenses_category_id_fkey(id,code,name),supplier:suppliers!expenses_supplier_id_fkey(id,name),event_project:event_projects!expenses_event_project_id_fkey(id,project_number,title),rental_order:rental_orders!expenses_rental_order_id_fkey(id,order_number),budget_item:event_budget_items!expenses_budget_item_id_fkey(id,description,category)";

export async function listExpenses(db: Db, q: z.output<typeof finance.listExpensesQuery>) {
  let query = db.from("expenses").select(`${EXPENSE_COLUMNS},${EXPENSE_EMBEDS}`, { count: "exact" });
  if (q.q) { const s = ilike(q.q); if (s) query = query.or(`expense_number.ilike.%${s}%,description.ilike.%${s}%,notes.ilike.%${s}%`); }
  if (q.status) query = query.eq("status", q.status);
  if (q.categoryId) query = query.eq("category_id", q.categoryId);
  if (q.eventProjectId) query = query.eq("event_project_id", q.eventProjectId);
  if (q.rentalOrderId) query = query.eq("rental_order_id", q.rentalOrderId);
  if (q.supplierId) query = query.eq("supplier_id", q.supplierId);
  if (q.from) query = query.gte("expense_date", q.from);
  if (q.to) query = query.lte("expense_date", q.to);
  query = applyPage(query, q, ["expense_date", "amount", "total", "status", "expense_number", "created_at"], "expense_date");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getExpense(db: Db, id: string) {
  const { data, error } = await db.from("expenses").select(`${EXPENSE_COLUMNS},${EXPENSE_EMBEDS}`).eq("id", id).maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Expense", id);
  return data;
}

/**
 * Budget lines are read with the service role for the expense form only: the route requires
 * `finance.expenses.write`, not `events.budgets.read` (the accountant allocates an expense to a budget line
 * without reading budgets), and only the line's id, label and category leave this module.
 */
const budgetReader = (db: Db): Db => (hasServiceRole() ? supabaseService() : db);

async function validateLinks(db: Db, input: { eventProjectId?: string | null; rentalOrderId?: string | null; budgetItemId?: string | null }) {
  if (input.budgetItemId) {
    const { data } = await budgetReader(db).from("event_budget_items").select("id,budget:event_budgets!event_budget_items_budget_id_fkey(project_id,status)").eq("id", input.budgetItemId).maybeSingle();
    if (!data) throw errors.validation("Unknown budget line", [{ path: "budgetItemId", message: "Budget line not found" }]);
    const budget = data.budget as { project_id: string; status: string } | null;
    if (input.eventProjectId && budget?.project_id && budget.project_id !== input.eventProjectId) throw errors.validation("The budget item belongs to another project", [{ path: "budgetItemId", message: "Budget item of another project" }]);
    if (budget?.status !== "APPROVED") throw errors.validation("Choose a line of the project's approved budget", [{ path: "budgetItemId", message: `This line belongs to a ${String(budget?.status ?? "missing").toLowerCase()} budget` }]);
  }
}

export async function createExpense(db: Db, input: z.output<typeof finance.createExpense>, actorId: string) {
  await validateLinks(db, input);
  const row: TablesInsert<"expenses"> = {
    expense_number: "", category_id: input.categoryId ?? null, description: input.description, amount: n(input.amount), tax_amount: n(input.taxAmount),
    expense_date: input.expenseDate, supplier_id: input.supplierId ?? null, event_project_id: input.eventProjectId ?? null, rental_order_id: input.rentalOrderId ?? null,
    budget_item_id: input.budgetItemId ?? null, notes: input.notes ?? null, status: input.submit ? "SUBMITTED" : "DRAFT", created_by: actorId, updated_by: actorId,
  };
  const { data, error } = await db.from("expenses").insert(row).select("id").single();
  if (error) throw check({ data: null, error });
  return getExpense(db, data.id);
}

export async function updateExpense(db: Db, id: string, input: z.output<typeof finance.updateExpense>, actorId: string) {
  const current = await getExpense(db, id);
  if (current.status !== "DRAFT" && current.status !== "REJECTED" && current.status !== "SUBMITTED") {
    throw errors.documentImmutable(`Expense is ${current.status}; approved expenses cannot be edited`);
  }
  await validateLinks(db, { eventProjectId: input.eventProjectId ?? current.event_project_id, rentalOrderId: input.rentalOrderId ?? current.rental_order_id,
    // a line kept from before (possibly of a budget version that has since been replaced) is not re-validated
    budgetItemId: input.budgetItemId && input.budgetItemId !== current.budget_item_id ? input.budgetItemId : undefined });
  const patch: TablesUpdate<"expenses"> = { updated_by: actorId };
  if (input.categoryId !== undefined) patch.category_id = input.categoryId ?? null;
  if (input.description !== undefined) patch.description = input.description;
  if (input.amount !== undefined) patch.amount = n(input.amount);
  if (input.taxAmount !== undefined) patch.tax_amount = n(input.taxAmount);
  if (input.expenseDate !== undefined) patch.expense_date = input.expenseDate;
  if (input.supplierId !== undefined) patch.supplier_id = input.supplierId ?? null;
  if (input.eventProjectId !== undefined) patch.event_project_id = input.eventProjectId ?? null;
  if (input.rentalOrderId !== undefined) patch.rental_order_id = input.rentalOrderId ?? null;
  if (input.budgetItemId !== undefined) patch.budget_item_id = input.budgetItemId ?? null;
  if (input.notes !== undefined) patch.notes = input.notes ?? null;
  const { data, error } = await db.from("expenses").update(patch).eq("id", id).select("id");
  if (error) throw check({ data: null, error });
  if (!data?.length) throw errors.forbidden("You cannot edit this expense");
  return getExpense(db, id);
}

export async function deleteExpense(db: Db, id: string) {
  const current = await getExpense(db, id);
  if (current.status !== "DRAFT" && current.status !== "REJECTED") throw errors.conflict(`Expense is ${current.status}; only draft or rejected expenses can be deleted`);
  const { data, error } = await db.from("expenses").delete().eq("id", id).select("id");
  if (error) throw check({ data: null, error });
  if (!data?.length) throw errors.forbidden("You cannot delete this expense");
  if (current.receipt_path) await db.storage.from("documents").remove([current.receipt_path]);
  return { deleted: true };
}

export async function transitionExpense(db: Db, id: string, input: z.output<typeof finance.transitionExpense>) {
  return check(await db.rpc("transition_expense", { p_id: id, p_status: input.status, p_reason: input.reason ?? undefined, p_account_id: input.accountId }));
}

export async function uploadExpenseReceipt(db: Db, id: string, file: File, actorId: string) {
  const current = await getExpense(db, id);
  const path = `expenses/${id}/${Date.now()}-${safeFileName(file.name)}`;
  const { error: upErr } = await db.storage.from("documents").upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false });
  if (upErr) throw errors.forbidden(`Upload refused: ${upErr.message}`);
  const { data, error } = await db.from("expenses").update({ receipt_path: path, updated_by: actorId }).eq("id", id).select("id");
  if (error || !data?.length) {
    await db.storage.from("documents").remove([path]);
    if (error) throw check({ data: null, error });
    throw errors.forbidden("You cannot attach a receipt to this expense");
  }
  if (current.receipt_path) await db.storage.from("documents").remove([current.receipt_path]);
  return { receiptPath: path };
}

export async function expenseReceiptUrl(db: Db, id: string) {
  const current = await getExpense(db, id);
  if (!current.receipt_path) throw errors.notFound("Receipt");
  const { data, error } = await db.storage.from("documents").createSignedUrl(current.receipt_path, 600);
  if (error || !data) throw errors.forbidden(`Cannot open the receipt: ${error?.message ?? "denied"}`);
  return { url: data.signedUrl };
}

/* ── Categories ── */

export async function listExpenseCategories(db: Db) {
  return throwIfError(await db.from("expense_categories").select("id,code,name,parent_id,is_active,created_at").order("name")) ?? [];
}

export async function createExpenseCategory(db: Db, input: z.output<typeof finance.expenseCategory>) {
  const { data, error } = await db.from("expense_categories").insert({ code: input.code, name: input.name, parent_id: input.parentId ?? null, is_active: input.isActive }).select("*").single();
  if (error) throw check({ data: null, error });
  return data;
}

export async function updateExpenseCategory(db: Db, id: string, input: z.output<typeof finance.updateExpenseCategory>) {
  const patch: TablesUpdate<"expense_categories"> = {};
  if (input.code !== undefined) patch.code = input.code;
  if (input.name !== undefined) patch.name = input.name;
  if (input.parentId !== undefined) { if (input.parentId === id) throw errors.validation("A category cannot be its own parent"); patch.parent_id = input.parentId ?? null; }
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  const { data, error } = await db.from("expense_categories").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) throw check({ data: null, error });
  if (!data) throw errors.notFound("Expense category", id);
  return data;
}

export async function deleteExpenseCategory(db: Db, id: string) {
  const { count } = await db.from("expenses").select("id", { count: "exact", head: true }).eq("category_id", id);
  if ((count ?? 0) > 0) throw errors.conflict(`Category is used by ${count} expense(s); deactivate it instead`);
  const { data, error } = await db.from("expense_categories").delete().eq("id", id).select("id");
  if (error) throw check({ data: null, error });
  if (!data?.length) throw errors.notFound("Expense category", id);
  return { deleted: true };
}

/** Lines of the project's APPROVED budget (expense picker): a draft or superseded version is never offered. */
export async function projectBudgetItems(db: Db, projectId: string) {
  const rows = throwIfError(await budgetReader(db).from("event_budget_items")
    .select("id,description,category,budget:event_budgets!event_budget_items_budget_id_fkey!inner(project_id,status,version)")
    .eq("budget.project_id", projectId).eq("budget.status", "APPROVED").order("sort_order")) ?? [];
  return rows.map((r) => ({ id: r.id, description: r.description, category: r.category }));
}
