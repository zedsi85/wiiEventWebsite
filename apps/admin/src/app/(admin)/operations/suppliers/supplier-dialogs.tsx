"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import { Badge, Button, Checkbox, Field, Input, Textarea } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { api } from "@/lib/api-client";
import { addressFrom, type PostalAddress } from "@/server/modules/operations/helpers";
import { FormDialog, opt, optNull } from "@/components/operations/ui";

export interface SupplierRow {
  id: string; supplier_number: string; name: string; legal_name: string | null; tax_id: string | null; category: string | null; email: string | null; phone: string | null; website: string | null;
  address: unknown; payment_terms_days: number; currency: string; rating: number | null; is_preferred: boolean; is_active: boolean; notes: string | null; tags: string[];
}

export function SuppliersTable({ rows, categories, ...paging }: { rows: SupplierRow[]; categories: string[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" }) {
  return (
    <DataTable<SupplierRow>
      {...paging}
      rows={rows}
      rowKey={(r) => r.id}
      rowHref={(r) => `/operations/suppliers/${r.id}`}
      searchPlaceholder="Search name, email, phone, category or number…"
      filters={<>
        <FilterSelect param="category" label="Category" options={categories.map((c) => ({ value: c, label: humanize(c) }))} />
        <FilterSelect param="preferred" label="Preferred" options={[{ value: "true", label: "Preferred" }, { value: "false", label: "Not preferred" }]} />
        <FilterSelect param="active" label="Status" options={[{ value: "true", label: "Active" }, { value: "false", label: "Inactive" }]} />
      </>}
      emptyTitle="No suppliers"
      emptyDescription="Caterers, security, decoration, transport and other subcontractors."
      columns={[
        { key: "name", header: "Supplier", sortable: true, cell: (r) => (
          <span className="block min-w-0">
            <span className="flex items-center gap-2 truncate font-semibold text-strong">{r.name}{r.is_preferred ? <Badge tone="gold">Preferred</Badge> : null}</span>
            <span className="block font-mono text-[11px] text-muted">{r.supplier_number}</span>
          </span>
        ) },
        { key: "category", header: "Category", sortable: true, cell: (r) => r.category ? <Badge tone="neutral">{humanize(r.category)}</Badge> : <span className="text-neutral-400">—</span> },
        { key: "contact", header: "Contact", cell: (r) => <span className="text-xs"><span className="block">{r.email ?? "—"}</span><span className="block text-muted">{r.phone ?? ""}</span></span> },
        { key: "city", header: "City", cell: (r) => <span className="text-xs">{(r.address as PostalAddress | null)?.city ?? "—"}</span> },
        { key: "payment_terms_days", header: "Terms", sortable: true, align: "right", cell: (r) => <span className="num text-xs">{r.payment_terms_days} d</span> },
        { key: "rating", header: "Rating", sortable: true, align: "right", cell: (r) => r.rating != null ? <span className="num text-sm">{Number(r.rating).toFixed(1)}</span> : <span className="text-neutral-400">—</span> },
        { key: "status", header: "", align: "right", cell: (r) => r.is_active ? null : <Badge tone="danger">Inactive</Badge> },
      ]}
    />
  );
}

function SupplierFields({ s }: { s?: SupplierRow }) {
  const a = (s?.address ?? {}) as PostalAddress;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Name" required htmlFor="sp-name"><Input id="sp-name" name="name" required maxLength={160} defaultValue={s?.name ?? ""} /></Field>
      <Field label="Legal name" htmlFor="sp-legal"><Input id="sp-legal" name="legalName" defaultValue={s?.legal_name ?? ""} /></Field>
      <Field label="Category" htmlFor="sp-cat" hint="CATERING, SECURITY, DECORATION, TRANSPORT…"><Input id="sp-cat" name="category" defaultValue={s?.category ?? ""} /></Field>
      <Field label="Tax ID (matricule fiscal)" htmlFor="sp-tax"><Input id="sp-tax" name="taxId" defaultValue={s?.tax_id ?? ""} /></Field>
      <Field label="Email" htmlFor="sp-email"><Input id="sp-email" name="email" type="email" defaultValue={s?.email ?? ""} /></Field>
      <Field label="Phone" htmlFor="sp-phone"><Input id="sp-phone" name="phone" defaultValue={s?.phone ?? ""} /></Field>
      <Field label="Website" htmlFor="sp-web"><Input id="sp-web" name="website" type="url" placeholder="https://" defaultValue={s?.website ?? ""} /></Field>
      <Field label="Payment terms (days)" htmlFor="sp-terms"><Input id="sp-terms" name="paymentTermsDays" type="number" min={0} max={365} defaultValue={String(s?.payment_terms_days ?? 30)} /></Field>
      <Field label="Address" htmlFor="sp-l1"><Input id="sp-l1" name="line1" defaultValue={a.line1 ?? ""} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="City" htmlFor="sp-city"><Input id="sp-city" name="city" defaultValue={a.city ?? ""} /></Field>
        <Field label="Postal code" htmlFor="sp-pc"><Input id="sp-pc" name="postalCode" defaultValue={a.postalCode ?? ""} /></Field>
      </div>
      <Field label="Rating (0–5)" htmlFor="sp-rating"><Input id="sp-rating" name="rating" type="number" min={0} max={5} step={0.5} defaultValue={s?.rating != null ? String(s.rating) : ""} /></Field>
      <Field label="Tags (comma separated)" htmlFor="sp-tags"><Input id="sp-tags" name="tags" defaultValue={s?.tags.join(", ") ?? ""} /></Field>
      <Field label="Notes" htmlFor="sp-notes" className="sm:col-span-2"><Textarea id="sp-notes" name="notes" rows={2} defaultValue={s?.notes ?? ""} /></Field>
    </div>
  );
}

function supplierBody(fd: FormData) {
  const rating = opt(fd, "rating");
  return {
    name: opt(fd, "name"), legalName: optNull(fd, "legalName"), category: optNull(fd, "category"), taxId: optNull(fd, "taxId"), email: optNull(fd, "email"), phone: optNull(fd, "phone"),
    website: optNull(fd, "website"), paymentTermsDays: Number(opt(fd, "paymentTermsDays") ?? 30), rating: rating ? Number(rating) : null,
    address: addressFrom({ line1: opt(fd, "line1"), city: opt(fd, "city"), postalCode: opt(fd, "postalCode") }) ?? null,
    tags: String(fd.get("tags") ?? "").split(",").map((t) => t.trim()).filter(Boolean), notes: optNull(fd, "notes"),
  };
}

export function SupplierDialog({ supplier }: { supplier?: SupplierRow }) {
  const router = useRouter();
  const [preferred, setPreferred] = useState(supplier?.is_preferred ?? false);
  const [active, setActive] = useState(supplier?.is_active ?? true);
  return (
    <FormDialog
      trigger={supplier ? <Button variant="secondary" leftIcon={<Pencil className="h-4 w-4" />}>Edit</Button> : <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New supplier</Button>}
      title={supplier ? "Edit supplier" : "New supplier"}
      size="xl"
      submitLabel={supplier ? "Save" : "Create supplier"}
      success={supplier ? "Supplier updated" : "Supplier created"}
      onSubmit={async (fd) => {
        if (supplier) {
          await api.patch(`/api/v1/suppliers/${supplier.id}`, { ...supplierBody(fd), isPreferred: preferred, isActive: active });
        } else {
          const res = await api.post<{ data: { id: string } }>("/api/v1/suppliers", { ...supplierBody(fd), isPreferred: preferred });
          router.push(`/operations/suppliers/${res.data.id}`);
        }
      }}
    >
      <SupplierFields s={supplier} />
      <div className="flex gap-6">
        <Checkbox checked={preferred} onChange={(e) => setPreferred(e.target.checked)} label="Preferred supplier" />
        {supplier ? <Checkbox checked={active} onChange={(e) => setActive(e.target.checked)} label="Active" /> : null}
      </div>
    </FormDialog>
  );
}

