import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import { AdminShell } from "@/components/shell/admin-shell";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const { db, actor } = session;
  const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("is_read", false);
  return (
    <AdminShell actor={actor} unreadNotifications={count ?? 0}>
      {children}
    </AdminShell>
  );
}
