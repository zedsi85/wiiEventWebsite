import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader } from "@wiievent/ui";
import { requireSession } from "@/server/auth/session";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "My profile" };
export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const { actor } = await requireSession();
  return (
    <>
      <PageHeader eyebrow="Account" title="My profile" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Details" />
          <PanelBody><ProfileForm actor={{ fullName: actor.fullName, phone: null, jobTitle: actor.jobTitle }} /></PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Access" description="Roles and effective permissions." />
          <PanelBody>
            <DescriptionList columns={1} items={[
              { label: "Email", value: actor.email },
              { label: "Roles", value: <span className="flex flex-wrap gap-1">{actor.roles.map((r) => <Badge key={r.id} tone="voltage">{r.name}</Badge>)}</span> },
              { label: "Permissions", value: <span className="flex flex-wrap gap-1">{actor.permissions.map((p) => <span key={p} className="rounded-md bg-sunken px-1.5 py-0.5 font-mono text-[11px]">{p}</span>)}</span> },
            ]} />
          </PanelBody>
        </Panel>
      </div>
    </>
  );
}
