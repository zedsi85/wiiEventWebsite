"use client";

import {
  Activity, ArrowLeftRight, BarChart3, Banknote, Bell, Boxes, Building2, Calculator, Calendar, CalendarDays, CarFront, ChartNoAxesCombined, ClipboardList, Contact,
  Drama, FileSignature, FileStack, FileText, Files, FolderTree, GitBranch, Handshake, Inbox, Kanban, LayoutDashboard, Package, Radio, ReceiptText, Scroll, ScrollText,
  Settings, ShieldCheck, ShoppingCart, Sparkles, TrendingUp, Truck, Undo2, UserCog, Users, Wallet, Warehouse, Wrench, type LucideProps,
} from "lucide-react";

const ICONS: Record<string, React.ComponentType<LucideProps>> = {
  "layout-dashboard": LayoutDashboard, activity: Activity, package: Package, "folder-tree": FolderTree, inbox: Inbox, "file-text": FileText, "clipboard-list": ClipboardList,
  "calendar-days": CalendarDays, "undo-2": Undo2, sparkles: Sparkles, "file-signature": FileSignature, drama: Drama, "scroll-text": ScrollText, calculator: Calculator,
  kanban: Kanban, calendar: Calendar, radio: Radio, boxes: Boxes, warehouse: Warehouse, "arrow-left-right": ArrowLeftRight, wrench: Wrench, users: Users, handshake: Handshake,
  "shopping-cart": ShoppingCart, truck: Truck, "car-front": CarFront, "building-2": Building2, contact: Contact, "git-branch": GitBranch, "chart-no-axes-combined": ChartNoAxesCombined,
  "receipt-text": ReceiptText, banknote: Banknote, wallet: Wallet, "file-stack": FileStack, "trending-up": TrendingUp, "bar-chart-3": BarChart3, files: Files, bell: Bell,
  "user-cog": UserCog, "shield-check": ShieldCheck, settings: Settings, scroll: Scroll,
};

export function NavIcon({ name, ...props }: { name: string } & LucideProps) {
  const Icon = ICONS[name] ?? Package;
  return <Icon {...props} />;
}
