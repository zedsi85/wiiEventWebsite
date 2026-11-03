"use client";

import { useState } from "react";
import type { Actor } from "@/lib/permissions";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

export function AdminShell({ actor, unreadNotifications, children }: { actor: Actor; unreadNotifications: number; children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_1fr]">
      <Sidebar actor={actor} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="flex min-w-0 flex-col">
        <Topbar actor={actor} unreadNotifications={unreadNotifications} onMenu={() => setMobileOpen(true)} />
        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-7 max-w-[1600px] w-full">{children}</main>
      </div>
    </div>
  );
}
