"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAppSelector } from "@/store/hooks";
import { useGetDealershipsQuery } from "@/redux";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";

interface AnalyticsFiltersBarProps {
  startDate: string;
  endDate: string;
  dealershipId: string;
  onStartDateChange: (v: string) => void;
  onEndDateChange: (v: string) => void;
  onDealershipChange: (v: string) => void;
  onRefresh: () => void;
}

const subTabs = [
  { label: "Overview", href: "/analytics" },
  { label: "Sales & Rankings", href: "/analytics/sales" },
  { label: "Field Performance", href: "/analytics/field-performance" },
  { label: "Products", href: "/analytics/products" },
];

export function AnalyticsFiltersBar({
  startDate,
  endDate,
  dealershipId,
  onStartDateChange,
  onEndDateChange,
  onDealershipChange,
  onRefresh,
}: AnalyticsFiltersBarProps) {
  const pathname = usePathname();
  const currentUser = useAppSelector((s) => s.ui.currentUser);
  const isMotherAdmin = currentUser?.role === "MOTHER_COMPANY_ADMIN";
  const { data: dealershipsData } = useGetDealershipsQuery({ limit: 100 }, { skip: !isMotherAdmin });
  const dealerships = dealershipsData?.dealerships || dealershipsData?.data || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {subTabs.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                active ? "bg-blue-600 text-white" : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end gap-3 bg-slate-900 border border-slate-800 p-3 rounded-xl">
        <div className="space-y-1">
          <label className="text-[10px] uppercase text-slate-400 font-semibold">From</label>
          <Input type="date" value={startDate} onChange={(e) => onStartDateChange(e.target.value)} className="h-9 w-36 bg-slate-950 border-slate-800 text-xs" />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] uppercase text-slate-400 font-semibold">To</label>
          <Input type="date" value={endDate} onChange={(e) => onEndDateChange(e.target.value)} className="h-9 w-36 bg-slate-950 border-slate-800 text-xs" />
        </div>
        {isMotherAdmin && (
          <div className="space-y-1">
            <label className="text-[10px] uppercase text-slate-400 font-semibold">Dealership</label>
            <select
              value={dealershipId}
              onChange={(e) => onDealershipChange(e.target.value)}
              className="h-9 bg-slate-950 border border-slate-800 rounded-md px-3 text-xs text-slate-200"
            >
              <option value="ALL">All Authorized Hubs</option>
              {dealerships.map((d: any) => (
                <option key={d.dealershipId} value={d.dealershipId}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>
        )}
        <Button variant="outline" size="sm" onClick={onRefresh} className="h-9">
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
        </Button>
      </div>
    </div>
  );
}
