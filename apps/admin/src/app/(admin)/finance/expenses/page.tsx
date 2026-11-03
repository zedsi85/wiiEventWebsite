import { Badge, PageHeader } from "@wiievent/ui";
import { finance } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { listExpenses } from "@/server/modules/finance/service";
import { accountOptions, categoryOptions, orderOptions, projectOptions, supplierOptions } from "@/server/modules/finance/lookups";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { ExpensesTable } from "./expenses-table";
import { CategoriesPanel, ExpenseFormButton } from "./expense-dialogs";

export const metadata = { title: "Expenses" };
export const dynamic = "force-dynamic";

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("finance.expenses.read");
  const parsed = finance.listExpensesQuery.safeParse({
    ...parsePage(sp, { sort: "expense_date", order: "desc" }), status: str(sp, "status"), categoryId: str(sp, "categoryId"), eventProjectId: str(sp, "eventProjectId"),
    rentalOrderId: str(sp, "rentalOrderId"), supplierId: str(sp, "supplierId"), from: str(sp, "from"), to: str(sp, "to"),
  });
  const q = parsed.success ? parsed.data : finance.listExpensesQuery.parse(parsePage(sp));
  const perms = { write: hasPermission(actor, "finance.expenses.write"), approve: hasPermission(actor, "finance.expenses.approve"), categories: hasPermission(actor, "finance.accounts.write") };
  const [result, categories, projects, orders, suppliers, accounts] = await Promise.all([
    listExpenses(db, q), categoryOptions(db), projectOptions(db), orderOptions(db), supplierOptions(db), perms.approve ? accountOptions(db) : Promise.resolve([]),
  ]);
  const lookups = {
    categories: categories.filter((c) => c.is_active).map((c) => ({ id: c.id, label: c.name })),
    projects: projects.map((p) => ({ id: p.id, label: p.label })), orders: orders.map((o) => ({ id: o.id, label: o.label })), suppliers,
    accounts: accounts.map((a) => ({ id: a.id, label: `${a.code} · ${a.name}`, isDefault: a.is_default })),
  };
  return (
    <>
      <PageHeader eyebrow="Finance" title="Expenses" description="Operating costs. Approved expenses are booked as actual cost on their event project or rental order (and budget item); paying them creates a ledger entry."
        meta={<Badge tone="neutral">{result.total} expenses</Badge>}
        actions={perms.write ? <ExpenseFormButton lookups={lookups} /> : null} />
      <ExpensesTable rows={result.data as never} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} perms={perms} lookups={lookups} userId={actor.userId} />
      {perms.categories || categories.length ? <div className="mt-6"><CategoriesPanel categories={categories} canWrite={perms.categories} /></div> : null}
    </>
  );
}
