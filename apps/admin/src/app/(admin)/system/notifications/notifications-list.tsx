"use client";

import { RelativeTime } from "@/components/relative-time";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCheck } from "lucide-react";
import { Button, Checkbox, EmptyState, Panel, PanelBody, PanelHeader, cn } from "@wiievent/ui";
import { NOTIFICATION_TYPES, humanize } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";

interface Item { id: string; type: string; title: string; body: string | null; url: string | null; is_read: boolean; created_at: string }
interface Pref { type: string; inApp: boolean; email: boolean }

export function NotificationsList({ items, preferences }: { items: Item[]; preferences: Pref[] }) {
  const router = useRouter();
  const [prefs, setPrefs] = useState<Record<string, Pref>>(Object.fromEntries(NOTIFICATION_TYPES.map((t) => [t, preferences.find((p) => p.type === t) ?? { type: t, inApp: true, email: true }])));
  const [saving, setSaving] = useState(false);
  const unread = items.filter((i) => !i.is_read).length;

  const markAll = async () => { try { await api.post("/api/v1/notifications/read", {}); router.refresh(); } catch (e) { toast.error(errorMessage(e)); } };
  const markOne = async (id: string) => { try { await api.post("/api/v1/notifications/read", { ids: [id] }); router.refresh(); } catch { /* ignore */ } };
  const savePrefs = async () => {
    setSaving(true);
    try { await api.put("/api/v1/notifications/preferences", { preferences: Object.values(prefs) }); toast.success("Preferences saved"); }
    catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
      <Panel>
        <PanelHeader title={`Inbox${unread ? ` · ${unread} unread` : ""}`} actions={unread ? <Button size="sm" variant="secondary" onClick={markAll} leftIcon={<CheckCheck className="h-3.5 w-3.5" />}>Mark all read</Button> : null} />
        <PanelBody flush>
          {items.length === 0 ? <div className="p-5"><EmptyState title="No notifications yet" /></div> : (
            <ul className="divide-y divide-line">
              {items.map((n) => (
                <li key={n.id} className={cn("flex gap-3 px-5 py-3", !n.is_read && "bg-voltage-050/40")}>
                  <span className={cn("mt-2 h-2 w-2 shrink-0 rounded-full", n.is_read ? "bg-neutral-300" : "bg-voltage-500")} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-strong truncate">{n.url ? <Link href={n.url} onClick={() => markOne(n.id)} className="hover:underline">{n.title}</Link> : n.title}</p>
                      <span className="shrink-0 text-xs text-muted"><RelativeTime value={n.created_at} /></span>
                    </div>
                    {n.body ? <p className="text-xs text-muted mt-0.5">{n.body}</p> : null}
                    <p className="eyebrow mt-1">{humanize(n.type)}</p>
                  </div>
                  {!n.is_read ? <button type="button" onClick={() => markOne(n.id)} className="self-start text-xs text-muted hover:text-strong">Read</button> : null}
                </li>
              ))}
            </ul>
          )}
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title="Preferences" description="Choose how you receive each kind of alert." actions={<Button size="sm" variant="primary" loading={saving} onClick={savePrefs}>Save</Button>} />
        <PanelBody>
          <table className="w-full text-sm">
            <thead><tr><th className="eyebrow text-left py-1">Type</th><th className="eyebrow py-1">In-app</th><th className="eyebrow py-1">Email</th></tr></thead>
            <tbody className="divide-y divide-line">
              {NOTIFICATION_TYPES.map((t) => (
                <tr key={t}>
                  <td className="py-2 text-[13px]">{humanize(t)}</td>
                  <td className="py-2 text-center"><Checkbox checked={prefs[t]!.inApp} onChange={(e) => setPrefs({ ...prefs, [t]: { ...prefs[t]!, inApp: e.target.checked } })} /></td>
                  <td className="py-2 text-center"><Checkbox checked={prefs[t]!.email} onChange={(e) => setPrefs({ ...prefs, [t]: { ...prefs[t]!, email: e.target.checked } })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </PanelBody>
      </Panel>
    </div>
  );
}
