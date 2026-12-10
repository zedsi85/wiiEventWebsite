import { Badge, PageHeader, Panel, PanelBody } from "@wiievent/ui";
import { requirePermission } from "@/server/auth/session";
import { throwIfError } from "@/server/http/errors";
import { dateTime } from "@/lib/format";

export const metadata = { title: "Activity" };
export const dynamic = "force-dynamic";

interface FeedRow { occurred_at: string; actor_id: string | null; actor_name: string | null; source: string; action: string; entity_type: string | null; entity_id: string | null; summary: string }

export default async function ActivityPage() {
  const { db } = await requirePermission("identity.activity.read", "system.audit.read");
  const rows = throwIfError(await db.rpc("activity_feed", { p_limit: 100 })) as unknown as FeedRow[];
  return (
    <>
      <PageHeader eyebrow="Overview" title="Activity" description="What happened across the platform: API actions by users and data changes captured by the database." />
      <Panel>
        <PanelBody flush>
          {rows.length === 0 ? <p className="p-5 text-sm text-muted">No activity recorded yet.</p> : (
            <ol className="divide-y divide-line">
              {rows.map((r, i) => (
                <li key={i} className="flex items-start gap-3 px-5 py-3">
                  <span className="num shrink-0 w-36 text-xs text-muted pt-0.5">{dateTime(r.occurred_at)}</span>
                  <span className="w-20 shrink-0"><Badge tone={r.source === "audit" ? "neutral" : "voltage"}>{r.source}</Badge></span>
                  <div className="min-w-0">
                    <p className="text-sm text-strong">{r.summary}</p>
                    <p className="text-xs text-muted">{r.actor_name ?? "System"}{r.entity_type ? ` · ${r.entity_type}` : ""}{r.entity_id ? ` · ${String(r.entity_id).slice(0, 8)}…` : ""}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </PanelBody>
      </Panel>
    </>
  );
}
