"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { cn } from "@wiievent/ui";
import { NAVIGATION } from "@/config/navigation";
import { hasAnyPermission, type Actor } from "@/lib/permissions";
import { NavIcon } from "./nav-icon";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

export function Sidebar({ actor, mobileOpen, onClose }: { actor: Actor; mobileOpen: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const groups = NAVIGATION.map((g) => ({ ...g, items: g.items.filter((i) => i.permissions.length === 0 || hasAnyPermission(actor, i.permissions)) })).filter((g) => g.items.length);

  const content = (
    <div className="flex h-full flex-col bg-ink-900 text-neutral-100">
      <div className="flex items-center justify-between px-5 pt-5 pb-4">
        <Link href="/" className="flex items-center gap-3" onClick={onClose}>
          <Image src="/brand/wii-logo-white.png" alt="Wii Event" width={92} height={28} priority className="h-7 w-auto" />
          <span className="font-mono text-[9.5px] uppercase tracking-[0.22em] text-neutral-500 leading-tight">Admin</span>
        </Link>
        <button type="button" onClick={onClose} className="lg:hidden grid h-9 w-9 place-items-center rounded-full text-neutral-400 hover:bg-white/10" aria-label="Close menu">
          <X className="h-4 w-4" />
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-6" aria-label="Main">
        {groups.map((g) => (
          <div key={g.label} className="mt-4 first:mt-1">
            <p className="px-3 pb-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500">{g.label}</p>
            <ul className="space-y-0.5">
              {g.items.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onClose}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-[12px] px-3 py-2 text-[13.5px] font-medium transition-colors",
                        active ? "bg-white/10 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]" : "text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-100",
                      )}
                    >
                      <NavIcon name={item.icon} className={cn("h-4 w-4 shrink-0", active ? "text-voltage-400" : "text-neutral-500")} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 px-5 py-4">
        <p className="font-mono text-[10px] tracking-[0.12em] text-neutral-500">
          RENT <span className="text-voltage-500">◆</span> DESIGN <span className="text-voltage-500">◆</span> PRODUCE
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block sticky top-0 h-screen">{content}</aside>
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink-900/60" onClick={onClose} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-[284px] shadow-[var(--shadow-lg)]">{content}</aside>
        </div>
      ) : null}
    </>
  );
}
