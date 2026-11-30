"use client";

import * as React from "react";
import { useAppSelector } from "@/store/hooks";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { User, Building2, Shield, LogOut, CheckCircle, Loader2 } from "lucide-react";

export default function SrProfilePage() {
  const currentUser = useAppSelector((state) => state.ui.currentUser);
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      window.location.href = "/login";
    } catch {
      window.location.href = "/login";
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-white">Representative Profile</h2>
        <p className="text-xs text-slate-400">Account details and territory configuration.</p>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-center space-y-3">
        <div className="w-16 h-16 rounded-full bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center mx-auto text-xl font-bold">
          {currentUser?.name?.slice(0, 2).toUpperCase() || "SR"}
        </div>
        <div>
          <h3 className="font-bold text-base text-white">{currentUser?.name || "Sales Representative"}</h3>
          <p className="text-xs text-slate-400">{currentUser?.email}</p>
        </div>
        <Badge variant="outline" className="bg-blue-500/10 text-blue-400 border-blue-500/20 text-xs">
          {currentUser?.role?.replace("_", " ") || "Sales Representative"}
        </Badge>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
        <div className="flex items-center justify-between py-2 border-b border-slate-800/80">
          <div className="flex items-center gap-2 text-slate-400">
            <Building2 className="w-4 h-4 text-slate-500" />
            <span>Assigned Hub</span>
          </div>
          <span className="font-semibold text-slate-200">
            {currentUser?.dealershipId || "Dhaka Central Distribution Hub"}
          </span>
        </div>

        <div className="flex items-center justify-between py-2 border-b border-slate-800/80">
          <div className="flex items-center gap-2 text-slate-400">
            <Shield className="w-4 h-4 text-slate-500" />
            <span>Data Isolation</span>
          </div>
          <span className="font-semibold text-emerald-400 flex items-center gap-1">
            <CheckCircle className="w-3.5 h-3.5" /> Enforced
          </span>
        </div>

        <div className="flex items-center justify-between py-2">
          <div className="flex items-center gap-2 text-slate-400">
            <User className="w-4 h-4 text-slate-500" />
            <span>App Version</span>
          </div>
          <span className="font-mono text-slate-400">v0.4.0 (Phase 4)</span>
        </div>
      </div>

      <Button
        onClick={handleLogout}
        disabled={isLoggingOut}
        variant="destructive"
        className="w-full h-12 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
      >
        {isLoggingOut ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Signing out...
          </>
        ) : (
          <>
            <LogOut className="w-4 h-4" />
            Sign Out from Device
          </>
        )}
      </Button>
    </div>
  );
}
