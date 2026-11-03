import Link from "next/link";
import { Badge, PageHeader } from "@wiievent/ui";
import { requirePermission } from "@/server/auth/session";
import { parsePage, type SearchParams } from "@/lib/search-params";
import { applyPage } from "@/server/http/pagination";
import { ContactsTable } from "./contacts-table";

export const metadata = { title: "Contacts" };
export const dynamic = "force-dynamic";

export default async function ContactsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db } = await requirePermission("crm.customers.read");
  const page = parsePage(sp, { sort: "last_name", order: "asc" });
  let query = db.from("customer_contacts").select("id,first_name,last_name,job_title,email,phone,mobile,is_primary,receives_invoices,customer:customers(id,display_name,customer_number)", { count: "exact" });
  if (page.q) query = query.or(`first_name.ilike.%${page.q}%,last_name.ilike.%${page.q}%,email.ilike.%${page.q}%,phone.ilike.%${page.q}%`);
  query = applyPage(query, page, ["last_name", "first_name", "email", "created_at"], "last_name");
  const { data, count } = await query;
  return (
    <>
      <PageHeader eyebrow="Customers" title="Contacts" description="Every person attached to a customer account." meta={<Badge tone="neutral">{count ?? 0} contacts</Badge>} actions={<Link href="/customers" className="text-sm font-semibold text-voltage-600 hover:underline">Manage from customer pages</Link>} />
      <ContactsTable rows={(data ?? []) as never} total={count ?? 0} page={page.page} pageSize={page.pageSize} sort={page.sort} order={page.order} />
    </>
  );
}
