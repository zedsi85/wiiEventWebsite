"use client";

import { Badge } from "@wiievent/ui";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import type { RoleRow, UserRow } from "@/server/modules/identity/service";
import { EditUserButton } from "./user-dialogs";

type Row = UserRow & { lastSeen: string; created: string };

export function UsersTable({ rows, total, page, pageSize, sort, order, roles, canWrite, actorId }: { rows: Row[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc"; roles: RoleRow[]; canWrite: boolean; actorId: string }) {
  return (
    <DataTable<Row>
      rows={rows} total={total} page={page} pageSize={pageSize} sort={sort} order={order}
      rowKey={(r) => r.id}
      searchPlaceholder="Search name or email…"
      filters={
        <>
          <FilterSelect param="role" label="Role" options={roles.map((r) => ({ value: r.code, label: r.name }))} />
          <FilterSelect param="active" label="Status" options={[{ value: "true", label: "Active" }, { value: "false", label: "Deactivated" }]} />
        </>
      }
      emptyTitle="No users match"
      columns={[
        { key: "full_name", header: "Name", sortable: true, cell: (r) => (
          <div className="flex items-center gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink-900 font-mono text-[11px] text-white">{r.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}</span>
            <span className="min-w-0"><span className="block font-semibold text-strong truncate">{r.fullName}{r.id === actorId ? <span className="ml-2 text-xs text-muted">(you)</span> : null}</span><span className="block text-xs text-muted truncate">{r.email}</span></span>
          </div>
        ) },
        { key: "job", header: "Job title", cell: (r) => r.jobTitle ?? <span className="text-neutral-400">—</span> },
        { key: "roles", header: "Roles", cell: (r) => <span className="flex flex-wrap gap-1">{r.roles.length ? r.roles.map((x) => <Badge key={x.id} tone="voltage">{x.name}</Badge>) : <Badge tone="warning">No role</Badge>}</span> },
        { key: "last_seen_at", header: "Last seen", sortable: true, cell: (r) => <span className="text-xs text-muted">{r.lastSeen}</span> },
        { key: "status", header: "Status", cell: (r) => <Badge tone={r.isActive ? "success" : "danger"} dot>{r.isActive ? "Active" : "Deactivated"}</Badge> },
        { key: "actions", header: "", align: "right", cell: (r) => canWrite ? <EditUserButton user={r} roles={roles} isSelf={r.id === actorId} /> : null },
      ]}
    />
  );
}
