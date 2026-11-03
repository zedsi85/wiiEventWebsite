"use client";

import { useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@wiievent/ui";

export function ProjectTabs({ tabs, initial }: { tabs: { value: string; label: string; content: ReactNode }[]; initial: string }) {
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const [value, setValue] = useState(tabs.some((t) => t.value === initial) ? initial : tabs[0]!.value);
  return (
    <Tabs value={value} onValueChange={(v) => {
      setValue(v);
      const next = new URLSearchParams(params.toString()); next.set("tab", v); next.delete("task");
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    }}>
      <div className="mb-4 overflow-x-auto"><TabsList>{tabs.map((t) => <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>)}</TabsList></div>
      {tabs.map((t) => <TabsContent key={t.value} value={t.value}>{t.content}</TabsContent>)}
    </Tabs>
  );
}
