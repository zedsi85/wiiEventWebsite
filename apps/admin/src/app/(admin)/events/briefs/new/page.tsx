import { PageHeader } from "@wiievent/ui";
import { requirePermission } from "@/server/auth/session";
import { BriefForm } from "./brief-form";

export const metadata = { title: "New event brief" };
export const dynamic = "force-dynamic";

export default async function NewBriefPage() {
  await requirePermission("events.briefs.write");
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Event briefs", href: "/events/briefs" }, { label: "New" }]}
        eyebrow="Event production" title="New brief"
        description="Record a brief received by phone, e-mail or in person. It creates the event lead; existing customers are matched by e-mail."
      />
      <BriefForm />
    </>
  );
}
