import {
  LayoutDashboard,
  Building2,
  Sparkles,
  Timer,
  Activity,
  Users,
  SlidersHorizontal,
  Workflow as WorkflowIcon,
  ShieldCheck,
  UserPlus,
  UsersRound,
  UserRound,
  Hash,
  ScrollText,
  TrendingUp,
  FileSpreadsheet,
  FileText,
  ShoppingCart,
  Wrench,
  Receipt,
  CreditCard,
  FileMinus,
  RotateCcw,
  Truck,
  Building,
  ClipboardList,
  Package,
  Inbox,
  FileCheck,
  Banknote,
  FilePlus,
  Wallet,
  Landmark,
  ListTree,
  Settings2,
  Fingerprint,
  Link2,
  Warehouse,
  MapPin,
  ClipboardEdit,
  Repeat,
  ClipboardCheck,
  ClipboardPlus,
  Layers,
  Boxes,
  ArrowLeftRight,
  CalendarDays,
  CalendarClock,
  CalendarRange,
  LayoutGrid,
  KeyRound,
  LifeBuoy,
  MessageSquareText,
  Upload,
  ShieldAlert,
  PackagePlus,
  BarChart3,
  Gauge,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavPermission {
  resource: string;
  action: string;
}

/** Live counters a link can show beside its label. The config only names the
 *  counter; Sidebar resolves the number, which keeps this file static data. */
export type NavBadge = "support-unread" | "approvals-pending";

export interface NavLink {
  type: "link";
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  /** Tailwind text-color classes applied to the icon only (light + dark). */
  iconColor: string;
  permission?: NavPermission;
  platformAdminOnly?: boolean;
  /** Opt out of permission gating for links every signed-in STAFF user may
   *  see. Required: a link with neither `permission` nor `alwaysVisible` is
   *  hidden, so forgetting to declare a permission fails closed rather than
   *  exposing a module the API will refuse. */
  alwaysVisible?: boolean;
  /** Also show an `alwaysVisible` link to customer-portal sessions, which
   *  otherwise never see one (a permission-gated link reaches customers through
   *  useUserPermissions' portal allowlist instead). The path must also be in
   *  CUSTOMER_ALLOWED_PATH_PREFIXES or MainLayout bounces the customer away. */
  customerVisible?: boolean;
  /** Show the link to customer-portal sessions ONLY — staff never see it, not
   *  even for the moment permissions are still loading. For a page that exists
   *  purely for the portal (Created Orders) and has no staff-side module. Must
   *  be paired with `alwaysVisible` + `customerVisible`. */
  customerOnly?: boolean;
  /** Live counter shown as a pill beside the label. */
  badge?: NavBadge;
  /** Hide the link while its `badge` count is 0 and the user is not an approver
   *  of any module (Approvals: nothing to show, nothing they could be asked for). */
  hideWhenIdle?: boolean;
  /** Workflow key (Configuration > Workflows) backing this link's form, e.g.
   *  "lead". When set, the link is hidden for every user — independent of
   *  permission — while that workflow is disabled. Omit for links with no
   *  backing workflow. */
  workflowKey?: string;
}

export interface NavGroup {
  type: "group";
  id: string;
  label: string;
  icon: LucideIcon;
  /** Tailwind text-color classes applied to the icon only (light + dark). */
  iconColor: string;
  matchPaths: string[];
  children: NavLink[];
  permission?: NavPermission;
  platformAdminOnly?: boolean;
}

export type NavEntry = NavLink | NavGroup;

export interface NavSection {
  id: string;
  label: string;
  entries: NavEntry[];
  platformAdminOnly?: boolean;
}

export interface SidebarNavConfig {
  topItems: NavLink[];
  sections: NavSection[];
}

// Add new nav items here — no changes to Sidebar.tsx required.
// Each item declares its required permission; the sidebar hides items
// the signed-in user does not have a grant for.
//
// `iconColor` must be a literal Tailwind class string (never composed at
// runtime) so the Tailwind scanner keeps the utility in the build. Colors are
// grouped by domain: CRM = blue family, Sales = green/teal family,
// Purchases = amber/orange family, Inventory = purple/pink family,
// Configure = violet/slate family.
export const sidebarNav: SidebarNavConfig = {
  topItems: [
    {
      type: "link",
      id: "dashboard",
      label: "Dashboard",
      path: "/dashboard",
      icon: LayoutDashboard,
      iconColor: "text-indigo-500 dark:text-indigo-400",
      // The landing route for every signed-in user; it has no single backing
      // resource and each widget gates its own data server-side.
      alwaysVisible: true,
    },
    {
      type: "link",
      id: "approvals",
      label: "Approvals",
      path: "/approvals",
      icon: ClipboardCheck,
      iconColor: "text-amber-600 dark:text-amber-400",
      // Staff only: no `customerVisible`, and the path is outside
      // CUSTOMER_ALLOWED_PATH_PREFIXES. The server filters the inbox, so there
      // is no role-editor row for it either.
      alwaysVisible: true,
      badge: "approvals-pending",
      hideWhenIdle: true,
    },
    {
      type: "link",
      id: "anomalies",
      label: "Anomalies",
      path: "/anomalies",
      icon: ShieldAlert,
      iconColor: "text-rose-500 dark:text-rose-400",
      // Open to every signed-in staff user: the API returns only the findings
      // addressed to the caller (all of them for a super admin), so the page is
      // empty for most people and there is no role-editor row for it.
      alwaysVisible: true,
    },
  ],
  sections: [
    {
      id: "workspace",
      label: "Workspace",
      entries: [
        {
          type: "group",
          id: "crm",
          label: "CRM",
          icon: Building2,
          iconColor: "text-blue-600 dark:text-blue-400",
          matchPaths: ["/crm"],
          children: [
            {
              type: "link",
              id: "leads",
              label: "Leads",
              path: "/crm/lead",
              icon: Sparkles,
              iconColor: "text-amber-500 dark:text-amber-400",
              permission: { resource: "lead", action: "read" },
              workflowKey: "lead",
            },
            {
              type: "link",
              id: "prospects",
              label: "Prospects",
              path: "/crm/prospect",
              icon: Users,
              iconColor: "text-sky-500 dark:text-sky-400",
              permission: { resource: "prospect", action: "read" },
              workflowKey: "prospect",
            },
            {
              type: "link",
              id: "customers",
              label: "Customers",
              path: "/crm/customer",
              icon: Building2,
              iconColor: "text-blue-600 dark:text-blue-400",
              permission: { resource: "customer", action: "read" },
              workflowKey: "customer",
            },
          ],
        },
        {
          type: "group",
          id: "sales",
          label: "Sales",
          icon: TrendingUp,
          iconColor: "text-emerald-600 dark:text-emerald-400",
          matchPaths: ["/sales"],
          children: [
            {
              type: "link",
              id: "created-orders",
              label: "Created Orders",
              path: "/sales/created-orders",
              icon: ClipboardPlus,
              iconColor: "text-lime-600 dark:text-lime-400",
              // The countertop orders a customer files from the portal. It has
              // no staff module (and no resource in the role matrix), so like
              // Support it declares no `permission` — `customerOnly` is what
              // keeps it out of every staff sidebar.
              alwaysVisible: true,
              customerVisible: true,
              customerOnly: true,
            },
            {
              type: "link",
              id: "estimates",
              label: "Estimates",
              path: "/sales/estimate",
              icon: FileSpreadsheet,
              iconColor: "text-teal-600 dark:text-teal-400",
              permission: { resource: "estimate", action: "read" },
              workflowKey: "estimate",
            },
            {
              type: "link",
              id: "quotes",
              label: "Quotes",
              path: "/sales/quote",
              icon: FileText,
              iconColor: "text-cyan-600 dark:text-cyan-400",
              permission: { resource: "quote", action: "read" },
              workflowKey: "quote",
            },
            {
              type: "link",
              id: "sales-orders",
              label: "Sales Orders",
              path: "/sales/sales_order",
              icon: ShoppingCart,
              iconColor: "text-emerald-600 dark:text-emerald-400",
              permission: { resource: "sales_order", action: "read" },
              workflowKey: "sales_order",
            },
            {
              type: "link",
              id: "installation",
              label: "Installation / Fabrication",
              path: "/sales/installation",
              icon: Wrench,
              iconColor: "text-orange-500 dark:text-orange-400",
              permission: { resource: "installation", action: "read" },
              workflowKey: "installation",
            },
            {
              type: "link",
              id: "invoices",
              label: "Invoices",
              path: "/sales/invoice",
              icon: Receipt,
              iconColor: "text-violet-500 dark:text-violet-400",
              permission: { resource: "invoice", action: "read" },
              workflowKey: "invoice",
            },
            {
              type: "link",
              id: "payments",
              label: "Payments",
              path: "/sales/payment",
              icon: CreditCard,
              iconColor: "text-green-600 dark:text-green-400",
              permission: { resource: "payment", action: "read" },
              workflowKey: "payment",
            },
            {
              type: "link",
              id: "credit-memos",
              label: "Credit Memos",
              path: "/sales/credit_memo",
              icon: FileMinus,
              iconColor: "text-rose-500 dark:text-rose-400",
              permission: { resource: "credit_memo", action: "read" },
              workflowKey: "credit_memo",
            },
            {
              type: "link",
              id: "refunds",
              label: "Refunds",
              path: "/sales/refund",
              icon: RotateCcw,
              iconColor: "text-red-500 dark:text-red-400",
              permission: { resource: "refund", action: "read" },
              workflowKey: "refund",
            },
          ],
        },
        {
          type: "group",
          id: "purchases",
          label: "Purchases",
          icon: Truck,
          iconColor: "text-amber-600 dark:text-amber-400",
          matchPaths: ["/purchases"],
          children: [
            {
              type: "link",
              id: "vendors",
              label: "Vendors",
              path: "/purchases/vendor",
              icon: Building,
              iconColor: "text-indigo-500 dark:text-indigo-400",
              permission: { resource: "vendor", action: "read" },
              workflowKey: "vendor",
            },
            {
              type: "link",
              id: "requisitions",
              label: "Requisitions",
              path: "/purchases/requisition",
              icon: ClipboardList,
              iconColor: "text-amber-500 dark:text-amber-400",
              permission: { resource: "requisition", action: "read" },
              workflowKey: "requisition",
            },
            {
              type: "link",
              id: "purchase-orders",
              label: "Purchase Orders",
              path: "/purchases/purchase_order",
              icon: Package,
              iconColor: "text-orange-500 dark:text-orange-400",
              permission: { resource: "purchase_order", action: "read" },
              workflowKey: "purchase_order",
            },
            {
              type: "link",
              id: "reorder",
              label: "Reorder",
              path: "/purchases/reorder",
              icon: PackagePlus,
              iconColor: "text-red-500 dark:text-red-400",
              permission: { resource: "replenishment", action: "read" },
            },
            {
              type: "link",
              id: "item-receipts",
              label: "Item Receipts",
              path: "/purchases/item_receipt",
              icon: Inbox,
              iconColor: "text-lime-600 dark:text-lime-400",
              permission: { resource: "item_receipt", action: "read" },
              workflowKey: "item_receipt",
            },
            {
              type: "link",
              id: "vendor-bills",
              label: "Vendor Bills",
              path: "/purchases/vendor_bill",
              icon: FileCheck,
              iconColor: "text-teal-600 dark:text-teal-400",
              permission: { resource: "vendor_bill", action: "read" },
              workflowKey: "vendor_bill",
            },
            {
              type: "link",
              id: "vendor-payments",
              label: "Vendor Payments",
              path: "/purchases/vendor_payment",
              icon: Banknote,
              iconColor: "text-green-600 dark:text-green-400",
              permission: { resource: "vendor_payment", action: "read" },
              workflowKey: "vendor_payment",
            },
            {
              type: "link",
              id: "vendor-credits",
              label: "Vendor Credits",
              path: "/purchases/vendor_credit",
              icon: FilePlus,
              iconColor: "text-rose-500 dark:text-rose-400",
              permission: { resource: "vendor_credit", action: "read" },
              workflowKey: "vendor_credit",
            },
            {
              type: "link",
              id: "expenses",
              label: "Expenses",
              path: "/purchases/expense",
              icon: Wallet,
              iconColor: "text-fuchsia-500 dark:text-fuchsia-400",
              permission: { resource: "expense", action: "read" },
              workflowKey: "expense",
            },
          ],
        },
        {
          type: "group",
          id: "inventory",
          label: "Inventory",
          icon: Warehouse,
          iconColor: "text-purple-600 dark:text-purple-400",
          matchPaths: ["/inventory"],
          children: [
            {
              type: "link",
              id: "inventory-items",
              label: "Items",
              path: "/inventory/item",
              icon: Package,
              iconColor: "text-violet-600 dark:text-violet-400",
              permission: { resource: "inventory_item", action: "read" },
            },
            {
              type: "link",
              id: "units-slabs",
              label: "Inventory",
              path: "/inventory/unit",
              icon: Layers,
              iconColor: "text-fuchsia-500 dark:text-fuchsia-400",
              permission: { resource: "inventory_unit", action: "read" },
            },
            {
              type: "link",
              id: "bundles",
              label: "Bundles",
              path: "/inventory/bundle",
              icon: Boxes,
              iconColor: "text-amber-600 dark:text-amber-400",
              permission: { resource: "inventory_bundle", action: "read" },
            },
            {
              type: "link",
              id: "bin-management",
              label: "Bin Management",
              path: "/inventory/bin",
              icon: MapPin,
              iconColor: "text-purple-600 dark:text-purple-400",
              permission: { resource: "inventory_bin", action: "read" },
            },
            {
              type: "link",
              id: "bin-transfer",
              label: "Bin Transfer",
              path: "/inventory/bin_transfer",
              icon: ArrowLeftRight,
              iconColor: "text-violet-500 dark:text-violet-400",
              permission: { resource: "bin_transfer", action: "read" },
              workflowKey: "bin_transfer",
            },
            {
              type: "link",
              id: "locations",
              label: "Locations",
              path: "/inventory/location",
              icon: Warehouse,
              iconColor: "text-teal-600 dark:text-teal-400",
              permission: { resource: "warehouse", action: "read" },
            },
            {
              type: "link",
              id: "adjust-inventory",
              label: "Adjust Inventory",
              path: "/inventory/adjustment",
              icon: ClipboardEdit,
              iconColor: "text-pink-500 dark:text-pink-400",
              permission: { resource: "inventory_adjustment", action: "read" },
            },
            {
              type: "link",
              id: "transfer-inventory",
              label: "Transfer Inventory",
              path: "/inventory/transfer",
              icon: Repeat,
              iconColor: "text-rose-500 dark:text-rose-400",
              permission: { resource: "inventory_transfer", action: "read" },
            },
            {
              type: "link",
              id: "inventory-count",
              label: "Inventory Count",
              path: "/inventory/count",
              icon: ClipboardCheck,
              iconColor: "text-indigo-500 dark:text-indigo-400",
              permission: { resource: "inventory_count", action: "read" },
            },
          ],
        },
        {
          type: "group",
          id: "finance",
          label: "Finance",
          icon: Landmark,
          iconColor: "text-cyan-700 dark:text-cyan-400",
          matchPaths: ["/finance"],
          children: [
            {
              type: "link",
              id: "journal-entries",
              label: "Journal Entries",
              path: "/finance/journal-entries",
              icon: ArrowLeftRight,
              iconColor: "text-sky-600 dark:text-sky-400",
              permission: { resource: "cash_transfer", action: "read" },
            },
            {
              type: "link",
              id: "chart-of-accounts",
              label: "Chart of Accounts",
              path: "/finance/chart-of-accounts",
              icon: ListTree,
              iconColor: "text-teal-600 dark:text-teal-400",
              permission: { resource: "chart_of_account", action: "read" },
            },
            {
              type: "link",
              id: "accounting-periods",
              label: "Accounting Periods",
              path: "/finance/accounting-periods",
              icon: CalendarClock,
              iconColor: "text-cyan-600 dark:text-cyan-400",
              permission: { resource: "accounting_period", action: "read" },
            },
            {
              type: "link",
              id: "account-defaults",
              label: "Default Accounts",
              path: "/finance/account-defaults",
              icon: Settings2,
              iconColor: "text-slate-500 dark:text-slate-400",
              permission: { resource: "chart_of_account", action: "configure" },
            },
          ],
        },
        {
          type: "group",
          id: "calendar",
          label: "Calendar",
          icon: CalendarDays,
          iconColor: "text-sky-600 dark:text-sky-400",
          matchPaths: ["/calendar"],
          children: [
            {
              type: "link",
              id: "activity-planner",
              label: "Activity Planner",
              path: "/calendar/activity-planner",
              icon: CalendarRange,
              iconColor: "text-sky-500 dark:text-sky-400",
              // A view over every order's schedule, so it reuses the Sales
              // Order grant instead of naming a resource of its own. Keep this
              // group AFTER Sales: buildPermModules keeps the first occurrence
              // of a resource, and the role matrix must still list
              // sales_order under Sales.
              permission: { resource: "sales_order", action: "read" },
              workflowKey: "sales_order",
            },
            {
              type: "link",
              id: "install-schedule",
              label: "Install Schedule",
              path: "/calendar/install-schedule",
              icon: CalendarClock,
              iconColor: "text-emerald-500 dark:text-emerald-400",
              permission: { resource: "install_appointment", action: "read" },
            },
          ],
        },
        {
          type: "group",
          id: "reports",
          label: "Reports",
          icon: BarChart3,
          iconColor: "text-fuchsia-600 dark:text-fuchsia-400",
          matchPaths: ["/reports"],
          // One read grant per sub-module (report_<module>:read), so a role can
          // get Sales reports without CRM reports. These are the only rows the
          // role matrix shows for the group. Custom Reports has its own
          // resource (read = open/run, create = save/share); each source a
          // custom report uses also needs that module's report grant.
          children: [
            {
              type: "link",
              id: "reports-crm",
              label: "CRM Reports",
              path: "/reports/crm",
              icon: Building2,
              iconColor: "text-blue-600 dark:text-blue-400",
              permission: { resource: "report_crm", action: "read" },
            },
            {
              type: "link",
              id: "reports-sales",
              label: "Sales Reports",
              path: "/reports/sales",
              icon: TrendingUp,
              iconColor: "text-emerald-600 dark:text-emerald-400",
              permission: { resource: "report_sales", action: "read" },
            },
            {
              type: "link",
              id: "reports-purchases",
              label: "Purchases Reports",
              path: "/reports/purchases",
              icon: ShoppingCart,
              iconColor: "text-amber-600 dark:text-amber-400",
              permission: { resource: "report_purchases", action: "read" },
            },
            {
              type: "link",
              id: "reports-inventory",
              label: "Inventory Reports",
              path: "/reports/inventory",
              icon: Boxes,
              iconColor: "text-purple-600 dark:text-purple-400",
              permission: { resource: "report_inventory", action: "read" },
            },
            {
              type: "link",
              id: "reports-calendar",
              label: "Calendar Reports",
              path: "/reports/calendar",
              icon: CalendarDays,
              iconColor: "text-sky-600 dark:text-sky-400",
              permission: { resource: "report_calendar", action: "read" },
            },
            {
              type: "link",
              id: "reports-finance",
              label: "Finance Reports",
              path: "/reports/finance",
              icon: Landmark,
              iconColor: "text-slate-600 dark:text-slate-400",
              permission: { resource: "report_finance", action: "read" },
            },
            {
              type: "link",
              id: "reports-custom",
              label: "Custom Reports",
              path: "/reports/custom",
              icon: SlidersHorizontal,
              iconColor: "text-violet-500 dark:text-violet-400",
              permission: { resource: "custom_report", action: "read" },
            },
          ],
        },
      ],
    },
    {
      id: "configure",
      label: "Configure",
      entries: [
        {
          type: "group",
          id: "configuration",
          label: "Configuration",
          icon: SlidersHorizontal,
          iconColor: "text-slate-500 dark:text-slate-400",
          matchPaths: ["/config"],
          children: [
            {
              type: "link",
              id: "company-profile",
              label: "Company Info",
              path: "/config/company-profile",
              icon: Building2,
              iconColor: "text-violet-600 dark:text-violet-400",
              permission: { resource: "company_profile", action: "read" },
            },
            {
              type: "link",
              id: "workflows",
              label: "Workflows",
              path: "/config/workflows",
              icon: WorkflowIcon,
              iconColor: "text-violet-500 dark:text-violet-400",
              permission: { resource: "workflow", action: "read" },
            },
            {
              type: "link",
              id: "roles-access",
              label: "Roles & Access",
              path: "/config/roles",
              icon: ShieldCheck,
              iconColor: "text-emerald-600 dark:text-emerald-400",
              permission: { resource: "role", action: "read" },
            },
            {
              type: "link",
              id: "users",
              label: "Users",
              path: "/config/users",
              icon: UsersRound,
              iconColor: "text-sky-500 dark:text-sky-400",
              permission: { resource: "user", action: "read" },
            },
            {
              type: "link",
              id: "employees",
              label: "Employee",
              path: "/config/employees",
              icon: UserRound,
              iconColor: "text-indigo-500 dark:text-indigo-400",
              permission: { resource: "employee", action: "read" },
            },
            {
              type: "link",
              id: "portal-users",
              label: "Customer Portal Users",
              path: "/config/portal-users",
              icon: KeyRound,
              iconColor: "text-teal-500 dark:text-teal-400",
              permission: { resource: "portal_access", action: "read" },
            },
            {
              type: "link",
              id: "record-numbering",
              label: "Record Numbering",
              path: "/config/record-numbering",
              icon: Hash,
              iconColor: "text-amber-500 dark:text-amber-400",
              permission: { resource: "workflow_config", action: "configure" },
            },
            {
              type: "link",
              id: "dashboard-widgets",
              label: "Dashboard Widgets",
              path: "/config/dashboard-widgets",
              icon: LayoutGrid,
              iconColor: "text-cyan-500 dark:text-cyan-400",
              permission: { resource: "dashboard_widget", action: "configure" },
            },
            {
              type: "link",
              id: "inventory-setup",
              label: "Inventory Setup",
              path: "/config/inventory-setup",
              icon: Boxes,
              iconColor: "text-purple-500 dark:text-purple-400",
              permission: { resource: "inventory_lookup", action: "read" },
            },
            {
              type: "link",
              id: "integrations",
              label: "Integrations",
              // The hub; each integration (QuickBooks, ...) opens from a tile there,
              // so the sidebar stays one link however many are added.
              path: "/config/integrations",
              icon: Link2,
              iconColor: "text-green-600 dark:text-green-400",
              permission: { resource: "integration", action: "read" },
            },
            {
              type: "link",
              id: "saml-setup",
              label: "SAML Setup",
              path: "/config/saml-setup",
              icon: Fingerprint,
              iconColor: "text-indigo-500 dark:text-indigo-400",
              permission: { resource: "sso_config", action: "read" },
            },
            {
              type: "link",
              id: "audit",
              label: "Audit Log",
              path: "/config/audit",
              icon: ScrollText,
              iconColor: "text-stone-500 dark:text-stone-400",
              permission: { resource: "audit", action: "read" },
            },
            {
              type: "link",
              id: "import",
              label: "Import Data",
              path: "/config/import",
              icon: Upload,
              iconColor: "text-lime-600 dark:text-lime-400",
              // The page itself supports importing into any workflow the
              // caller can create records in, and filters its own workflow
              // picker accordingly (the real authorization on each import
              // write is per-workflow create, not this permission). `import`
              // exists purely to gate this sidebar entry's own visibility —
              // it used to reuse lead:create for that, which made the role
              // editor's Leads row read as fully granted whenever this one
              // was checked, since both mapped to the same resource.
              permission: { resource: "import", action: "read" },
            },
            {
              type: "link",
              id: "automation",
              label: "Automation",
              path: "/config/automation",
              icon: Timer,
              iconColor: "text-amber-500 dark:text-amber-400",
              permission: { resource: "automation", action: "read" },
            },
          ],
        },
      ],
    },
    {
      id: "account",
      label: "Account",
      entries: [
        {
          type: "link",
          id: "subscription",
          label: "Subscription",
          path: "/subscription",
          icon: CreditCard,
          iconColor: "text-purple-500 dark:text-purple-400",
          // Billing has no catalog resource, so only the wildcard super_admin
          // grant (the tenant's owner) ever satisfies this — every other
          // staff role is fail-closed out, matching PermissionGuard on the
          // /subscription route in router/index.tsx.
          permission: { resource: "subscription", action: "read" },
        },
      ],
    },
    {
      id: "support",
      label: "Support",
      entries: [
        {
          type: "link",
          id: "my-tickets",
          label: "My Tickets",
          path: "/support",
          icon: LifeBuoy,
          iconColor: "text-teal-500 dark:text-teal-400",
          badge: "support-unread",
          // Open to every signed-in user — staff and customers alike — so it
          // declares no `permission`: no role can grant or withhold it, and it
          // never shows up as a row in the role editor's matrix. That is why
          // Support has its own section instead of living under Configuration.
          alwaysVisible: true,
          customerVisible: true,
        },
      ],
    },
    {
      id: "platform",
      label: "Platform",
      platformAdminOnly: true,
      entries: [
        {
          type: "link",
          id: "tenant-usage",
          label: "Tenant Usage",
          path: "/platform/tenant-usage",
          icon: Gauge,
          iconColor: "text-rose-500 dark:text-rose-400",
          platformAdminOnly: true,
        },
        {
          type: "link",
          id: "onboarding",
          label: "Onboarding",
          path: "/customer/onboarding",
          icon: UserPlus,
          iconColor: "text-pink-500 dark:text-pink-400",
          platformAdminOnly: true,
        },
        {
          type: "link",
          id: "support-tickets",
          label: "Support Tickets",
          path: "/platform/feedback",
          icon: MessageSquareText,
          iconColor: "text-teal-500 dark:text-teal-400",
          platformAdminOnly: true,
        },
        {
          type: "link",
          id: "ai-assistant",
          label: "AI Assistant",
          path: "/platform/ai",
          icon: Sparkles,
          iconColor: "text-brand dark:text-brand",
          platformAdminOnly: true,
        },
        {
          type: "link",
          id: "automation-scheduler",
          label: "Automation",
          path: "/platform/automation",
          icon: Timer,
          iconColor: "text-amber-500 dark:text-amber-400",
          platformAdminOnly: true,
        },
        {
          type: "link",
          id: "system-health",
          label: "System Health",
          path: "/platform/system-health",
          icon: Activity,
          iconColor: "text-emerald-500 dark:text-emerald-400",
          platformAdminOnly: true,
        },
      ],
    },
  ],
};
