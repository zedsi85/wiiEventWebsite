import { Badge, PageHeader } from "@wiievent/ui";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { listCategories } from "@/server/modules/catalog/service";
import { CategoryTree, CategoryDialog } from "./category-tree";

export const metadata = { title: "Categories" };
export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const { db, actor } = await requirePermission("catalog.equipment.read");
  const categories = await listCategories(db);
  const canWrite = hasPermission(actor, "catalog.equipment.write");
  const rows = categories.map((c) => ({ ...c, default_internal_cost_percent: c.default_internal_cost_percent }));
  return (
    <>
      <PageHeader
        eyebrow="Rental"
        title="Equipment categories"
        description="Tree used by the catalog, the website and internal costing. The internal cost % of daily price costs equipment used on event projects."
        actions={canWrite ? <CategoryDialog categories={rows} /> : null}
        meta={<Badge tone="neutral">{categories.length} categories</Badge>}
      />
      <CategoryTree categories={rows} canWrite={canWrite} />
    </>
  );
}
