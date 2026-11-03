import { Badge, PageHeader } from "@wiievent/ui";
import { identity } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { listRoles, listUsers } from "@/server/modules/identity/service";
import { parsePage, type SearchParams } from "@/lib/search-params";
import { dateTime, relative } from "@/lib/format";
import { UsersTable } from "./users-table";
import { CreateUserButton } from "./user-dialogs";

export const metadata = { title: "Users" };
export const dynamic = "force-dynamic";

export default async function UsersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("identity.users.read");
  const q = identity.listUsersQuery.parse({ ...parsePage(sp, { sort: "full_name", order: "asc" }), role: sp.role, active: sp.active });
  const [users, roles] = await Promise.all([listUsers(db, q), listRoles(db)]);
  const canWrite = hasPermission(actor, "identity.users.write");
  return (
    <>
      <PageHeader eyebrow="System" title="Users" description="Staff accounts, their roles and status. Accounts are invited by email or created with a password." actions={canWrite ? <CreateUserButton roles={roles} /> : null} />
      <UsersTable
        rows={users.data.map((u) => ({ ...u, lastSeen: u.lastSeenAt ? relative(u.lastSeenAt) : "Never", created: dateTime(u.createdAt) }))}
        total={users.total} page={users.page} pageSize={users.pageSize} sort={q.sort} order={q.order}
        roles={roles} canWrite={canWrite} actorId={actor.userId}
      />
      <p className="mt-4 text-xs text-muted">
        <Badge tone="voltage">{users.total}</Badge> accounts · {roles.length} roles
      </p>
    </>
  );
}
