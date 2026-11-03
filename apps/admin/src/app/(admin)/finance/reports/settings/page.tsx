import { PageHeader } from "@wiievent/ui";
import { requirePermission } from "@/server/auth/session";
import { listAccounts, listTaxRates } from "@/server/modules/finance/service";
import { AccountsPanel, TaxRatesPanel } from "./settings-client";

export const metadata = { title: "Accounts & tax rates" };
export const dynamic = "force-dynamic";

export default async function FinanceSettingsPage() {
  const { db } = await requirePermission("finance.accounts.write");
  const [accounts, taxRates] = await Promise.all([listAccounts(db), listTaxRates(db)]);
  return (
    <>
      <PageHeader crumbs={[{ label: "Reports", href: "/finance/reports" }, { label: "Accounts & tax rates" }]} eyebrow="Finance settings" title="Accounts & tax rates"
        description="The default account receives payments when none is chosen and its bank details are printed on invoices. Tax rates are copied onto each line, so changing a rate never alters issued documents." />
      <div className="space-y-4">
        <AccountsPanel accounts={accounts} />
        <TaxRatesPanel rates={taxRates} />
      </div>
    </>
  );
}
