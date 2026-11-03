/**
 * Admin sidebar navigation (brief §8). Each entry declares the permissions that
 * reveal it; the shell filters by the signed-in actor.
 */
export interface NavItem {
  label: string;
  href: string;
  icon: string; // lucide icon name (resolved in the shell)
  permissions: string[]; // any-of; empty = everyone
}
export interface NavGroup { label: string; items: NavItem[] }

export const NAVIGATION: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { label: "Dashboard", href: "/", icon: "layout-dashboard", permissions: [] },
      { label: "Activity", href: "/activity", icon: "activity", permissions: ["identity.activity.read", "system.audit.read"] },
    ],
  },
  {
    label: "Rental",
    items: [
      { label: "Equipment Catalog", href: "/rental/catalog", icon: "package", permissions: ["catalog.equipment.read"] },
      { label: "Categories", href: "/rental/categories", icon: "folder-tree", permissions: ["catalog.equipment.read"] },
      { label: "Rental Requests", href: "/rental/requests", icon: "inbox", permissions: ["rental.requests.read"] },
      { label: "Quotations", href: "/rental/quotations", icon: "file-text", permissions: ["rental.quotations.read"] },
      { label: "Rental Orders", href: "/rental/orders", icon: "clipboard-list", permissions: ["rental.orders.read"] },
      { label: "Rental Calendar", href: "/rental/calendar", icon: "calendar-days", permissions: ["rental.orders.read", "inventory.reservations.read"] },
      { label: "Returns and Incidents", href: "/rental/returns", icon: "undo-2", permissions: ["rental.orders.read"] },
    ],
  },
  {
    label: "Event Production",
    items: [
      { label: "Event Leads", href: "/events/leads", icon: "sparkles", permissions: ["crm.leads.read"] },
      { label: "Event Briefs", href: "/events/briefs", icon: "file-signature", permissions: ["events.briefs.read"] },
      { label: "Event Projects", href: "/events/projects", icon: "drama", permissions: ["events.projects.read"] },
      { label: "Proposals", href: "/events/proposals", icon: "scroll-text", permissions: ["events.proposals.read"] },
      { label: "Budgets", href: "/events/budgets", icon: "calculator", permissions: ["events.budgets.read"] },
      { label: "Production Planning", href: "/events/planning", icon: "kanban", permissions: ["events.tasks.read"] },
      { label: "Event Calendar", href: "/events/calendar", icon: "calendar", permissions: ["events.projects.read"] },
      { label: "Event Execution", href: "/events/execution", icon: "radio", permissions: ["events.projects.read"] },
    ],
  },
  {
    label: "Operations",
    items: [
      { label: "Inventory", href: "/operations/inventory", icon: "boxes", permissions: ["inventory.stock.read"] },
      { label: "Warehouses", href: "/operations/warehouses", icon: "warehouse", permissions: ["inventory.warehouses.read"] },
      { label: "Stock Movements", href: "/operations/movements", icon: "arrow-left-right", permissions: ["inventory.stock.read"] },
      { label: "Maintenance", href: "/operations/maintenance", icon: "wrench", permissions: ["inventory.maintenance.read"] },
      { label: "Staff and Crew", href: "/operations/staff", icon: "users", permissions: ["workforce.staff.read", "workforce.assignments.read"] },
      { label: "Suppliers", href: "/operations/suppliers", icon: "handshake", permissions: ["procurement.suppliers.read"] },
      { label: "Procurement", href: "/operations/procurement", icon: "shopping-cart", permissions: ["procurement.orders.read"] },
      { label: "Logistics", href: "/operations/logistics", icon: "truck", permissions: ["logistics.deliveries.read"] },
      { label: "Vehicles", href: "/operations/vehicles", icon: "car-front", permissions: ["logistics.vehicles.read"] },
    ],
  },
  {
    label: "Customers",
    items: [
      { label: "Customers", href: "/customers", icon: "building-2", permissions: ["crm.customers.read"] },
      { label: "Contacts", href: "/customers/contacts", icon: "contact", permissions: ["crm.customers.read"] },
      { label: "CRM Pipeline", href: "/customers/pipeline", icon: "git-branch", permissions: ["crm.leads.read"] },
    ],
  },
  {
    label: "Finance",
    items: [
      { label: "Financial Overview", href: "/finance", icon: "chart-no-axes-combined", permissions: ["finance.overview.read"] },
      { label: "Invoices", href: "/finance/invoices", icon: "receipt-text", permissions: ["finance.invoices.read"] },
      { label: "Payments", href: "/finance/payments", icon: "banknote", permissions: ["finance.payments.read"] },
      { label: "Deposits", href: "/finance/deposits", icon: "wallet", permissions: ["finance.payments.read", "rental.deposits.write"] },
      { label: "Expenses", href: "/finance/expenses", icon: "wallet", permissions: ["finance.expenses.read"] },
      { label: "Supplier Bills", href: "/finance/bills", icon: "file-stack", permissions: ["procurement.bills.read"] },
      { label: "Project Profitability", href: "/finance/profitability", icon: "trending-up", permissions: ["finance.overview.read"] },
      { label: "Reports", href: "/finance/reports", icon: "bar-chart-3", permissions: ["finance.overview.read"] },
    ],
  },
  {
    label: "System",
    items: [
      { label: "Documents", href: "/system/documents", icon: "files", permissions: ["system.documents.read"] },
      { label: "Notifications", href: "/system/notifications", icon: "bell", permissions: [] },
      { label: "Users", href: "/system/users", icon: "user-cog", permissions: ["identity.users.read"] },
      { label: "Roles and Permissions", href: "/system/roles", icon: "shield-check", permissions: ["identity.roles.read"] },
      { label: "Settings", href: "/system/settings", icon: "settings", permissions: ["system.settings.read"] },
      { label: "Audit Logs", href: "/system/audit", icon: "scroll", permissions: ["system.audit.read"] },
    ],
  },
];
