"use client";

import * as React from "react";
import { useOfflineSync } from "@/features/offline/hooks/use-offline-sync";
import { clearAllOfflineUserData } from "@/lib/offline/database/rxdb-client";
import { clearOfflineSession } from "@/lib/offline/auth/offline-session";
import { getStorageEstimate, type StorageEstimateInfo } from "@/lib/offline/storage/storage-guard";
import { useAppDispatch } from "@/store/hooks";
import { resetOfflineState } from "@/features/offline/store/offline-slice";
import { useLogoutMutation } from "@/redux";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { User, Building2, Shield, LogOut, CheckCircle, Loader2, HardDrive } from "lucide-react";

export default function SrProfilePage() {
  const { user } = useOfflineSync();
  const dispatch = useAppDispatch();
  const [logout] = useLogoutMutation();
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);
  const [storageInfo, setStorageInfo] = React.useState<StorageEstimateInfo | null>(null);

  React.useEffect(() => {
    getStorageEstimate().then(setStorageInfo);
  }, []);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await clearAllOfflineUserData(user.id);
      clearOfflineSession();
      dispatch(resetOfflineState());
      if (typeof navigator !== "undefined" && navigator.serviceWorker?.controller) {
        navigator.serviceWorker.controller.postMessage({ type: "CLEAR_CACHES" });
      }
      await logout().unwrap();
      window.location.href = "/login";
    } catch {
      window.location.href = "/login";
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-white">Representative Profile</h2>
        <p className="text-xs text-slate-400">Account details, offline storage, and territory isolation.</p>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-center space-y-3">
        <div className="w-16 h-16 rounded-full bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center mx-auto text-xl font-bold">
          {user.name?.slice(0, 2).toUpperCase() || "SR"}
        </div>
        <div>
          <h3 className="font-bold text-base text-white">{user.name || "Sales Representative"}</h3>
          <p className="text-xs text-slate-400">{user.email}</p>
        </div>
        <Badge variant="outline" className="bg-blue-500/10 text-blue-400 border-blue-500/20 text-xs">
          {user.role?.replace(/_/g, " ") || "Sales Representative"}
        </Badge>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
        <div className="flex items-center justify-between py-2 border-b border-slate-800/80">
          <div className="flex items-center gap-2 text-slate-400">
            <Building2 className="w-4 h-4 text-slate-500" />
            <span>Assigned Hub</span>
          </div>
          <span className="font-semibold text-slate-200">{user.dealershipId || "Assigned Hub"}</span>
        </div>

        <div className="flex items-center justify-between py-2 border-b border-slate-800/80">
          <div className="flex items-center gap-2 text-slate-400">
            <Shield className="w-4 h-4 text-slate-500" />
            <span>RxDB Account Isolation</span>
          </div>
          <span className="font-semibold text-emerald-400 flex items-center gap-1">
            <CheckCircle className="w-3.5 h-3.5" /> Scoped & Enforced
          </span>
        </div>

        <div className="flex items-center justify-between py-2 border-b border-slate-800/80">
          <div className="flex items-center gap-2 text-slate-400">
            <HardDrive className="w-4 h-4 text-slate-500" />
            <span>Local IndexedDB Usage</span>
          </div>
          <span className="font-mono text-slate-300">
            {storageInfo ? `${(storageInfo.usageBytes / 1024 / 1024).toFixed(2)} MB` : "Active"}
          </span>
        </div>

        <div className="flex items-center justify-between py-2">
          <div className="flex items-center gap-2 text-slate-400">
            <User className="w-4 h-4 text-slate-500" />
            <span>App Version</span>
          </div>
          <span className="font-mono text-slate-400">v0.11.0 (Phase 11 PWA)</span>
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
            Clearing local cache & signing out...
          </>
        ) : (
          <>
            <LogOut className="w-4 h-4" />
            Sign Out & Clear Device Cache
          </>
        )}
      </Button>
    </div>
  );
}
