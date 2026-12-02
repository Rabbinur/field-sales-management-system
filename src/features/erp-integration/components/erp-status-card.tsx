"use client";

import React, { useState } from "react";
import { ERPConfigDTO } from "@/types/erp/config";
import { ERPHealthResult } from "@/types/erp/contracts";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Activity, CheckCircle2, AlertTriangle, ShieldCheck, RefreshCw } from "lucide-react";
import { useCheckErpHealthMutation } from "@/redux";

interface ERPStatusCardProps {
  config: ERPConfigDTO;
  onRefresh: () => void;
}

export function ERPStatusCard({ config }: ERPStatusCardProps) {
  const [checkErpHealth] = useCheckErpHealthMutation();
  const [testing, setTesting] = useState(false);
  const [healthResult, setHealthResult] = useState<ERPHealthResult | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const handleTestConnection = async () => {
    setTesting(true);
    setTestError(null);
    try {
      const data = await checkErpHealth().unwrap();
      if (!data.success) {
        throw new Error(data.error || "Health check failed");
      }
      setHealthResult(data.data);
    } catch (err: any) {
      const msg = err?.data?.error || (err instanceof Error ? err.message : String(err));
      setTestError(msg);
    } finally {
      setTesting(false);
    }
  };

  const getCircuitBreakerBadge = (state: string) => {
    switch (state) {
      case "CLOSED":
        return <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">CLOSED (Operational)</Badge>;
      case "HALF_OPEN":
        return <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/20">HALF-OPEN (Probing)</Badge>;
      case "OPEN":
        return <Badge className="bg-rose-500/10 text-rose-400 border-rose-500/20">OPEN (Tripped)</Badge>;
      default:
        return <Badge className="bg-slate-500/10 text-slate-400">{state}</Badge>;
    }
  };

  return (
    <Card className="border-slate-800 bg-slate-900/60 shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CardTitle className="text-lg font-semibold text-white">ERP Provider Status</CardTitle>
            <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 font-mono text-xs">
              MOCK ERP ACTIVE
            </Badge>
          </div>
          <p className="text-xs text-slate-400">
            Authoritative Enterprise Resource Planning (ERP) gateway connector
          </p>
        </div>
        <Button
          onClick={handleTestConnection}
          disabled={testing}
          size="sm"
          className="bg-blue-600 hover:bg-blue-700 text-white gap-2"
        >
          <RefreshCw className={`h-4 w-4 ${testing ? "animate-spin" : ""}`} />
          {testing ? "Testing..." : "Test Connection"}
        </Button>
      </CardHeader>
      <CardContent className="space-y-4 pt-1">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
          <div className="p-3 rounded-lg bg-slate-800/40 border border-slate-700/50">
            <span className="text-xs text-slate-400 block mb-1">Active Provider</span>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-400" />
              <span className="font-semibold text-slate-200">{config.providerType} Provider</span>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-800/40 border border-slate-700/50">
            <span className="text-xs text-slate-400 block mb-1">Circuit Breaker</span>
            <div className="mt-0.5">{getCircuitBreakerBadge(config.circuitBreakerState)}</div>
          </div>

          <div className="p-3 rounded-lg bg-slate-800/40 border border-slate-700/50">
            <span className="text-xs text-slate-400 block mb-1">Base URL</span>
            <span className="font-mono text-xs text-slate-300 truncate block" title={config.baseUrl}>
              {config.baseUrl}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-slate-800/40 border border-slate-700/50">
            <span className="text-xs text-slate-400 block mb-1">Credentials Stored</span>
            <span className="text-xs font-medium text-slate-300">
              {config.hasCredentials ? "AES-256-GCM Encrypted" : "Default Test Keys"}
            </span>
          </div>
        </div>

        {healthResult && (
          <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-800/40 flex items-center justify-between text-xs text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>
                Gateway reached successfully. Provider: <strong>{healthResult.providerType}</strong>. Status:{" "}
                <strong>{healthResult.status}</strong>.
              </span>
            </div>
            <span className="font-mono text-emerald-400 font-semibold">{healthResult.latencyMs}ms latency</span>
          </div>
        )}

        {testError && (
          <div className="p-3 rounded-lg bg-rose-950/30 border border-rose-800/40 flex items-center gap-2 text-xs text-rose-300">
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
            <span>Connection test failed: {testError}</span>
          </div>
        )}

        <div className="p-3 rounded-md bg-amber-950/20 border border-amber-800/30 text-xs text-amber-300/90 flex items-start gap-2">
          <Activity className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            <strong>Simulation Note:</strong> Phase 5 runs in Mock ERP Provider mode with deterministic FMCG fixtures
            and simulated error triggers for testing resilience, circuit breaking, and outbox reconciliation.
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
