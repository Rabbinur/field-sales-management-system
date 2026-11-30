"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ERPConfigDTO } from "@/types/erp/config";
import { ERPStatusCard } from "./erp-status-card";
import { ERPCapabilitiesCard } from "./erp-capabilities-card";
import { ERPOutboxCard } from "./erp-outbox-card";
import { ERPConfigForm } from "./erp-config-form";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { ShieldCheck, ArrowLeft } from "lucide-react";
import Link from "next/link";

export function ERPIntegrationView() {
  const [config, setConfig] = useState<ERPConfigDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchConfig = useCallback(async (isInitial = false) => {
    try {
      if (isInitial) setLoading(true);
      setError(null);
      const res = await fetch("/api/integrations/erp");
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load ERP configuration");
      }
      setConfig(data.data || data.config);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (isInitial) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConfig(true);
  }, [fetchConfig]);

  if (loading) {
    return (
      <div className="p-6">
        <LoadingState message="Loading ERP Integration configurations..." />
      </div>
    );
  }

  if (error || !config) {
    return (
      <div className="p-6">
        <ErrorState
          title="ERP Integration Unavailable"
          message={error || "Failed to retrieve ERP configuration."}
          onRetry={fetchConfig}
        />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              href="/settings"
              className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Settings
            </Link>
            <span className="text-slate-600">/</span>
            <span className="text-xs text-slate-300 font-medium">ERP Integration</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-blue-500" />
            Enterprise ERP Integration
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Phase 5 — Provider-based foundation, resilient circuit breaker & durable outbox queue
          </p>
        </div>
      </div>

      {/* Main Grid */}
      <div className="space-y-6">
        <ERPStatusCard config={config} onRefresh={fetchConfig} />
        <ERPCapabilitiesCard config={config} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ERPConfigForm config={config} onSaved={fetchConfig} />
          <ERPOutboxCard />
        </div>
      </div>
    </div>
  );
}
