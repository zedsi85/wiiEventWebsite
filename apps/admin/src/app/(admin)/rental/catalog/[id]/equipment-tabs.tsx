"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@wiievent/ui";

export function EquipmentTabs({ tabs, initial }: { tabs: { value: string; label: string; content: ReactNode }[]; initial: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const current = tabs.some((t) => t.value === initial) ? initial : tabs[0]!.value;
  return (
    <Tabs
      defaultValue={current}
      onValueChange={(v) => {
        const next = new URLSearchParams(params.toString());
        next.set("tab", v);
        router.replace(`${pathname}?${next.toString()}`, { scroll: false });
      }}
    >
      <div className="overflow-x-auto pb-1"><TabsList>{tabs.map((t) => <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>)}</TabsList></div>
      {tabs.map((t) => <TabsContent key={t.value} value={t.value} className="mt-4 space-y-4 focus:outline-none">{t.content}</TabsContent>)}
    </Tabs>
  );
}
