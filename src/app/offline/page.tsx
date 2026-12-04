"use client";

import * as React from "react";
import Link from "next/link";
import { WifiOff, RefreshCw, Home, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readOfflineSession, validateOfflineSession } from "@/lib/offline/auth/offline-session";

export default function OfflineFallbackPage() {
  const [hasValidSession, setHasValidSession] = React.useState<boolean | null>(null);

  React.useEffect(() => {
    const rec = readOfflineSession();
    if (!rec) {
      setHasValidSession(false);
      return;
    }
    const check = validateOfflineSession(rec.userId, rec.businessId);
    setHasValidSession(check.valid);
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-4 shadow-xl">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400">
          <WifiOff className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-white">You Are Currently Offline</h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            {hasValidSession === false
              ? "Your offline session is missing or expired. Connect to the internet and sign in to access your workspace."
              : "This page is not cached yet, but your local RxDB field database remains available on your SR Home screen."}
          </p>
        </div>
        <div className="flex flex-col gap-2 pt-2">
          {hasValidSession !== false ? (
            <Button asChild className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold">
              <Link href="/sr/home">
                <Home className="w-4 h-4 mr-2" />
                Open SR Offline Workspace
              </Link>
            </Button>
          ) : (
            <Button asChild className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold">
              <Link href="/login">
                <LogIn className="w-4 h-4 mr-2" />
                Sign In Online
              </Link>
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => window.location.reload()}
            className="w-full h-11 rounded-xl border-slate-700 text-xs font-semibold"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Retry Connection
          </Button>
        </div>
      </div>
    </div>
  );
}
