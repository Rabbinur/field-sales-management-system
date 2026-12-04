"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Store, ShoppingBag, Banknote, RefreshCw } from "lucide-react";
import { useAppSelector } from "@/store/hooks";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const navItems: NavItem[] = [
  { label: "Home", href: "/sr/home", icon: Home },
  { label: "Outlets", href: "/sr/outlets", icon: Store },
  { label: "Orders", href: "/sr/orders", icon: ShoppingBag },
  { label: "Collect", href: "/sr/collections", icon: Banknote },
  { label: "Sync", href: "/sr/sync", icon: RefreshCw },
];

export function SrBottomNav() {
  const pathname = usePathname();
  const { pendingCount, conflictCount } = useAppSelector((s) => s.offline);
  const badgeCount = pendingCount + conflictCount;

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 flex justify-center pointer-events-none">
      <div className="w-full max-w-md bg-slate-900/95 backdrop-blur border-t border-slate-800 px-2 py-1 flex items-center justify-around pointer-events-auto shadow-2xl">
        {navItems.map((item) => {
          const isActive = pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center flex-1 py-1.5 min-h-[48px] rounded-lg transition-colors ${
                isActive
                  ? "text-blue-400 font-semibold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${isActive ? "text-blue-400 scale-110" : ""}`} />
                {item.href === "/sr/sync" && badgeCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-bold flex items-center justify-center">
                    {badgeCount}
                  </span>
                )}
                {isActive && (
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-blue-400" />
                )}
              </div>
              <span className="text-[11px] mt-1 leading-none">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
