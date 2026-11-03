"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsList, TabsTrigger } from "@wiievent/ui";

export function ProfitabilityTabs({ type }: { type: "projects" | "orders" }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <Tabs value={type} onValueChange={(v) => {
      const next = new URLSearchParams(params.toString());
      next.set("type", v); next.delete("projectStatus"); next.delete("orderStatus");
      router.push(`${pathname}?${next.toString()}`);
    }}>
      <TabsList><TabsTrigger value="projects">Event projects</TabsTrigger><TabsTrigger value="orders">Rental orders</TabsTrigger></TabsList>
    </Tabs>
  );
}
