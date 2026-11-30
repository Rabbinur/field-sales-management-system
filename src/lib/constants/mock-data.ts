import { KPICardData, DealershipPerformance, FieldActivity } from "@/types";
import { mockRecentOrders } from "./mock-orders";

export { mockRecentOrders };

export const mockKPICards: KPICardData[] = [
  {
    title: "Total Dealerships",
    value: "18",
    change: "+2 this month",
    isPositive: true,
    trendText: "Active in 6 regions",
    iconName: "Building2",
  },
  {
    title: "Active Sales Reps",
    value: "142",
    change: "94% on duty",
    isPositive: true,
    trendText: "134 currently in field",
    iconName: "Users",
  },
  {
    title: "Total Outlets",
    value: "8,450",
    change: "+128 added",
    isPositive: true,
    trendText: "Across 48 assigned beats",
    iconName: "Store",
  },
  {
    title: "Orders Today",
    value: "1,284",
    change: "+18.4%",
    isPositive: true,
    trendText: "vs. 1,085 yesterday",
    iconName: "ShoppingBag",
  },
  {
    title: "Pending Orders",
    value: "67",
    change: "5 needing review",
    isPositive: false,
    trendText: "Average wait: 24 mins",
    iconName: "Clock",
  },
  {
    title: "Confirmed Sales",
    value: "৳ 4,820,500",
    change: "+14.2%",
    isPositive: true,
    trendText: "Daily target ৳ 5.0M (96%)",
    iconName: "TrendingUp",
  },
];

export const mockDealershipPerformance: DealershipPerformance[] = [
  {
    id: "dlr-1",
    name: "Dhaka Central Distributor",
    region: "Dhaka Division",
    activeSRs: 24,
    todayOrders: 284,
    revenue: 1245000,
    completionRate: 94,
  },
  {
    id: "dlr-2",
    name: "Chittagong Port Trade",
    region: "Chittagong Division",
    activeSRs: 18,
    todayOrders: 196,
    revenue: 960000,
    completionRate: 91,
  },
  {
    id: "dlr-3",
    name: "Dhaka North Agency",
    region: "Dhaka Division",
    activeSRs: 16,
    todayOrders: 172,
    revenue: 810000,
    completionRate: 88,
  },
  {
    id: "dlr-4",
    name: "Sylhet Valley Traders",
    region: "Sylhet Division",
    activeSRs: 12,
    todayOrders: 135,
    revenue: 620000,
    completionRate: 85,
  },
  {
    id: "dlr-5",
    name: "Bogura Food Supply",
    region: "Rajshahi Division",
    activeSRs: 10,
    todayOrders: 118,
    revenue: 495000,
    completionRate: 92,
  },
];

export const mockFieldActivities: FieldActivity[] = [
  {
    id: "act-1",
    srName: "Rahim Chowdhury",
    action: "Checked in at",
    target: "Prince Super Bazar (Mirpur-10)",
    timestamp: "2 mins ago",
    type: "checkin",
    location: "Mirpur-10",
  },
  {
    id: "act-2",
    srName: "Tanvir Hasan",
    action: "Collected payment ৳ 12,650 for",
    target: "ORD-2026-0841",
    timestamp: "12 mins ago",
    type: "payment",
    location: "Agrabad",
  },
  {
    id: "act-3",
    srName: "Arifur Rahman",
    action: "Created order ৳ 34,200 for",
    target: "Uttara Daily Fresh",
    timestamp: "24 mins ago",
    type: "order",
    location: "Uttara Sec 3",
  },
  {
    id: "act-4",
    srName: "Kamrul Islam",
    action: "Flagged credit limit hold for",
    target: "Shahjalal Grocery Mart",
    timestamp: "45 mins ago",
    type: "alert",
    location: "Zindabazar",
  },
];
