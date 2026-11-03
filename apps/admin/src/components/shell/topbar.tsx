"use client";

import Link from "next/link";
import { Bell, LogOut, Menu as MenuIcon, Search, UserRound } from "lucide-react";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@wiievent/ui";
import type { Actor } from "@/lib/permissions";
import { GlobalSearch } from "./global-search";

export function Topbar({ actor, unreadNotifications, onMenu }: { actor: Actor; unreadNotifications: number; onMenu: () => void }) {
  const initials = actor.fullName.split(" ").map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase() || actor.email[0]!.toUpperCase();
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-page/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <button type="button" onClick={onMenu} className="lg:hidden grid h-10 w-10 place-items-center rounded-full border border-line bg-card" aria-label="Open menu">
        <MenuIcon className="h-4.5 w-4.5" />
      </button>
      <div className="flex-1 max-w-xl">
        <GlobalSearch actor={actor} />
      </div>
      <div className="ml-auto flex items-center gap-2">
        <Link href="/system/notifications" className="relative grid h-10 w-10 place-items-center rounded-full border border-line bg-card hover:bg-neutral-050" aria-label={`${unreadNotifications} unread notifications`}>
          <Bell className="h-4.5 w-4.5" />
          {unreadNotifications > 0 ? (
            <span className="absolute -top-1 -right-1 grid min-w-5 h-5 place-items-center rounded-full bg-voltage-500 px-1 font-mono text-[10px] text-white">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>
          ) : null}
        </Link>
        <Menu>
          <MenuTrigger asChild>
            <button type="button" className="flex items-center gap-2.5 rounded-full border border-line bg-card py-1 pl-1 pr-3 hover:bg-neutral-050" aria-label="Account menu">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-ink-900 font-mono text-[11px] text-white">{initials}</span>
              <span className="hidden sm:block text-left leading-tight">
                <span className="block text-[13px] font-semibold text-strong">{actor.fullName}</span>
                <span className="block text-[11px] text-muted">{actor.roles[0]?.name ?? "No role"}</span>
              </span>
            </button>
          </MenuTrigger>
          <MenuContent>
            <MenuLabel>{actor.email}</MenuLabel>
            <MenuItem asChild><Link href="/system/profile"><UserRound className="h-4 w-4" /> My profile</Link></MenuItem>
            <MenuItem asChild><Link href="/system/notifications"><Bell className="h-4 w-4" /> Notifications</Link></MenuItem>
            <MenuSeparator />
            <MenuItem asChild>
              <form action="/auth/signout" method="post" className="w-full">
                <button type="submit" className="flex w-full items-center gap-2 text-left"><LogOut className="h-4 w-4" /> Sign out</button>
              </form>
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>
      <Search className="hidden" />
    </header>
  );
}
