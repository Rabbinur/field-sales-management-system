"use client";

import * as React from "react";
import Link from "next/link";
import { User, Shield } from "lucide-react";
import { ConnectivityBadge } from "@/features/offline/components/connectivity-banner";

interface SrTopBarProps {
  currentUser: {
    id: string;
    name: string;
    email: string;
    role: string;
    dealershipId?: string;
  };
}

export function SrTopBar({ currentUser }: SrTopBarProps) {
  return (
    <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-4 py-3 flex items-center justify-between">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white text-xs shadow-md shadow-blue-500/20">
          FS
        </div>
        <div>
          <h1 className="text-sm font-bold text-white leading-tight">FieldSales SR</h1>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[10px] text-slate-400 font-medium">Territory Active</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <ConnectivityBadge />
        {currentUser.role !== "SALES_REPRESENTATIVE" && (
          <Link
            href="/dashboard"
            className="text-[11px] font-semibold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-1 rounded-md flex items-center gap-1"
            title="Return to Admin Dashboard"
          >
            <Shield className="w-3 h-3" />
            Admin
          </Link>
        )}

        <Link
          href="/sr/profile"
          className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300 hover:text-white"
        >
          <User className="w-4 h-4" />
        </Link>
      </div>
    </header>
  );
}
