import Link from "next/link";
import { PageHeader, Panel, PanelBody } from "@wiievent/ui";

export const metadata = { title: "No access" };

export default async function NoAccessPage({ searchParams }: { searchParams: Promise<{ need?: string }> }) {
  const { need } = await searchParams;
  const codes = (need ?? "").split(",").map((c) => c.trim()).filter((c) => /^[a-z_.*]+$/.test(c)).slice(0, 6);
  return (
    <>
      <PageHeader eyebrow="Access" title="This page is not part of your role" />
      <Panel>
        <PanelBody>
          <p className="text-sm text-strong">Your account does not include the permission this page needs. If you need it for your work, ask an administrator to add the right role in System › Users.</p>
          {codes.length ? <p className="mt-3 text-xs text-muted">Needed: {codes.map((c) => <code key={c} className="mr-1 rounded bg-sunken px-1.5 py-0.5 font-mono">{c}</code>)}</p> : null}
          <p className="mt-5"><Link href="/" className="text-sm font-semibold text-voltage-600 underline">Back to the dashboard</Link></p>
        </PanelBody>
      </Panel>
    </>
  );
}
