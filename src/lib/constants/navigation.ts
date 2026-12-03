export interface NavItem {
  title: string;
  href: string;
  icon: string;
  badge?: string;
  isPlaceholder?: boolean;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export const navigationSections: NavSection[] = [
  {
    title: "Core Operations",
    items: [
      {
        title: "Overview",
        href: "/dashboard",
        icon: "LayoutDashboard",
      },
      {
        title: "Orders",
        href: "/orders",
        icon: "ShoppingBag",
        badge: "Live",
      },
      {
        title: "Pre-Orders",
        href: "/pre-orders",
        icon: "Clock",
        badge: "Live",
      },
      {
        title: "Custom Orders",
        href: "/custom-orders",
        icon: "Sparkles",
        badge: "Live",
      },
      {
        title: "Field Operations",
        href: "/field-operations",
        icon: "MapPin",
        badge: "Dispatch",
      },
    ],
  },
  {
    title: "Network & Distribution",
    items: [
      {
        title: "Dealerships",
        href: "/dealerships",
        icon: "Building2",
      },
      {
        title: "Sales Representatives",
        href: "/sales-reps",
        icon: "Users2",
        isPlaceholder: true,
      },
      {
        title: "Outlets",
        href: "/outlets",
        icon: "Store",
      },
      {
        title: "Products",
        href: "/products",
        icon: "Package",
        badge: "Catalog",
      },
    ],
  },
  {
    title: "Governance & Management",
    items: [
      {
        title: "Targets",
        href: "/targets",
        icon: "Target",
        badge: "Live",
      },
      {
        title: "Targets & Analytics",
        href: "/analytics",
        icon: "BarChart3",
        badge: "Live",
      },
      {
        title: "Notifications",
        href: "/notifications",
        icon: "Bell",
        badge: "Live",
      },
      {
        title: "Audit Logs",
        href: "/audit-logs",
        icon: "ShieldCheck",
        badge: "Read-Only",
      },
      {
        title: "Settings",
        href: "/settings",
        icon: "Settings",
        isPlaceholder: true,
      },
      {
        title: "ERP Integration",
        href: "/settings/erp",
        icon: "ShieldCheck",
        badge: "Mock ERP",
      },
      {
        title: "Reconciliation",
        href: "/reconciliation",
        icon: "RefreshCw",
        badge: "Live",
      },
    ],
  },
];
