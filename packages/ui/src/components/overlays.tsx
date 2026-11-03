"use client";

import { Dialog as RDialog, DropdownMenu as RMenu, Tabs as RTabs, Tooltip as RTooltip } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "../cn";

/* ───────────── Dialog ───────────── */
export const Dialog = RDialog.Root;
export const DialogTrigger = RDialog.Trigger;
export const DialogClose = RDialog.Close;

export function DialogContent({ title, description, children, className, size = "md", footer }: { title: React.ReactNode; description?: React.ReactNode; children: React.ReactNode; className?: string; size?: "sm" | "md" | "lg" | "xl"; footer?: React.ReactNode }) {
  const widths = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" };
  return (
    <RDialog.Portal>
      <RDialog.Overlay className="fixed inset-0 z-50 bg-ink-900/55 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      <RDialog.Content
        className={cn(
          "fixed left-1/2 top-1/2 z-50 w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 rounded-[24px] bg-card shadow-[var(--shadow-lg)] border border-line focus:outline-none flex flex-col max-h-[calc(100vh-48px)]",
          widths[size], className,
        )}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-3">
          <div>
            <RDialog.Title className="text-lg font-bold text-strong">{title}</RDialog.Title>
            {description ? <RDialog.Description className="mt-0.5 text-sm text-muted">{description}</RDialog.Description> : null}
          </div>
          <RDialog.Close className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-neutral-500 hover:bg-neutral-150 hover:text-strong" aria-label="Close">
            <X className="h-4 w-4" />
          </RDialog.Close>
        </div>
        <div className="overflow-y-auto px-6 pb-5">{children}</div>
        {footer ? <div className="flex items-center justify-end gap-2 border-t border-line px-6 py-4">{footer}</div> : null}
      </RDialog.Content>
    </RDialog.Portal>
  );
}

/* ───────────── Dropdown menu ───────────── */
export const Menu = RMenu.Root;
export const MenuTrigger = RMenu.Trigger;
export function MenuContent({ children, align = "end", className }: { children: React.ReactNode; align?: "start" | "end"; className?: string }) {
  return (
    <RMenu.Portal>
      <RMenu.Content align={align} sideOffset={6} className={cn("z-50 min-w-48 rounded-[14px] border border-line bg-card p-1.5 shadow-[var(--shadow-md)]", className)}>
        {children}
      </RMenu.Content>
    </RMenu.Portal>
  );
}
export function MenuItem({ children, className, destructive, ...rest }: React.ComponentProps<typeof RMenu.Item> & { destructive?: boolean }) {
  return (
    <RMenu.Item
      className={cn("flex cursor-pointer select-none items-center gap-2 rounded-[10px] px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-neutral-100 data-[disabled]:opacity-40", destructive ? "text-danger-500" : "text-body", className)}
      {...rest}
    >
      {children}
    </RMenu.Item>
  );
}
export function MenuSeparator() {
  return <RMenu.Separator className="my-1.5 h-px bg-line" />;
}
export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <RMenu.Label className="px-2.5 py-1.5 eyebrow">{children}</RMenu.Label>;
}

/* ───────────── Tabs ───────────── */
export const Tabs = RTabs.Root;
export function TabsList({ children, className }: { children: React.ReactNode; className?: string }) {
  return <RTabs.List className={cn("inline-flex items-center gap-1 rounded-full bg-sunken p-1", className)}>{children}</RTabs.List>;
}
export function TabsTrigger({ children, className, ...rest }: React.ComponentProps<typeof RTabs.Trigger>) {
  return (
    <RTabs.Trigger
      className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-semibold text-muted transition-colors data-[state=active]:bg-card data-[state=active]:text-strong data-[state=active]:shadow-[var(--shadow-xs)]", className)}
      {...rest}
    >
      {children}
    </RTabs.Trigger>
  );
}
export const TabsContent = RTabs.Content;

/* ───────────── Tooltip ───────────── */
export function Tooltip({ content, children }: { content: React.ReactNode; children: React.ReactNode }) {
  return (
    <RTooltip.Provider delayDuration={300}>
      <RTooltip.Root>
        <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
        <RTooltip.Portal>
          <RTooltip.Content sideOffset={6} className="z-50 rounded-[10px] bg-ink-900 px-2.5 py-1.5 text-xs text-neutral-100 shadow-[var(--shadow-md)]">
            {content}
            <RTooltip.Arrow className="fill-ink-900" />
          </RTooltip.Content>
        </RTooltip.Portal>
      </RTooltip.Root>
    </RTooltip.Provider>
  );
}
