"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function SrMobileErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-slate-900 border border-rose-500/30 rounded-2xl p-5 text-center space-y-3 shadow-xl">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mx-auto text-rose-400">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-white">Workspace Error</h2>
        <p className="text-xs text-slate-400 leading-relaxed">
          {error?.message || "An unexpected error occurred in the SR workspace. Your local RxDB data is safe."}
        </p>
        <div className="flex flex-col gap-2 pt-1">
          <Button
            type="button"
            onClick={() => reset()}
            className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Retry Screen
          </Button>
          <Button
            asChild
            variant="outline"
            className="w-full h-11 rounded-xl border-slate-700 text-xs font-semibold"
          >
            <Link href="/sr/home">
              <Home className="w-4 h-4 mr-2" />
              Return to SR Home
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
