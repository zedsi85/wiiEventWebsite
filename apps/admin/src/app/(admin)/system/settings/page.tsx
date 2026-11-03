import { PageHeader } from "@wiievent/ui";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { listSettings } from "@/server/modules/identity/service";
import { SettingsEditor } from "./settings-editor";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { db, actor } = await requirePermission("system.settings.read");
  const settings = await listSettings(db);
  return (
    <>
      <PageHeader eyebrow="System" title="Settings" description="Company identity, numbering prefixes, rental policy, internal cost policy, payment terms and document defaults." />
      <SettingsEditor settings={settings.map((s) => ({ key: s.key, value: s.value, description: s.description, updatedAt: s.updated_at }))} canWrite={hasPermission(actor, "system.settings.write")} />
    </>
  );
}
