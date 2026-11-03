import { PageHeader } from "@wiievent/ui";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { listPermissions, listRoles } from "@/server/modules/identity/service";
import { RolesMatrix } from "./roles-matrix";

export const metadata = { title: "Roles and permissions" };
export const dynamic = "force-dynamic";

export default async function RolesPage() {
  const { db, actor } = await requirePermission("identity.roles.read", "identity.users.read");
  const [roles, permissions] = await Promise.all([listRoles(db), listPermissions(db)]);
  return (
    <>
      <PageHeader eyebrow="System" title="Roles and permissions" description="Permissions are enforced in the API and in the database (row-level security). Changes apply immediately to every user holding the role." />
      <RolesMatrix roles={roles} permissions={permissions} canWrite={hasPermission(actor, "identity.roles.write")} />
    </>
  );
}
