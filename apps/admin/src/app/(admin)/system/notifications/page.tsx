import { PageHeader } from "@wiievent/ui";
import { requireSession } from "@/server/auth/session";
import { NotificationsList } from "./notifications-list";

export const metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const { db, actor } = await requireSession();
  const [{ data: items }, { data: prefs }] = await Promise.all([
    db.from("notifications").select("id,type,title,body,entity_type,entity_id,url,is_read,read_at,created_at").order("created_at", { ascending: false }).limit(100),
    db.from("notification_preferences").select("type,in_app,email").eq("user_id", actor.userId),
  ]);
  return (
    <>
      <PageHeader eyebrow="System" title="Notifications" description="In-app alerts for requests, quotations, orders, deliveries, events, tasks, payments and maintenance." />
      <NotificationsList items={items ?? []} preferences={(prefs ?? []).map((p) => ({ type: p.type, inApp: p.in_app, email: p.email }))} />
    </>
  );
}
