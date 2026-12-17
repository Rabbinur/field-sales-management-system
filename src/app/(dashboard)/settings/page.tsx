import Link from "next/link";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, ChevronRight, Sliders, Database } from "lucide-react";

export default function SettingsPage() {
  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Platform Settings & Governance</h1>
        <p className="text-xs text-slate-400 mt-1">
          System governance, ERP integrations, security compliance, and tenant operational preferences
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Active Phase 5 ERP Integration Card */}
        <Link href="/settings/erp" className="group">
          <Card className="border-slate-800 bg-slate-900/60 hover:bg-slate-800/60 transition-colors border-l-4 border-l-sky-500 shadow-xs">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-base text-white group-hover:text-blue-400 transition-colors">
                    ERP Integration
                  </CardTitle>
                  <span className="text-[11px] text-slate-400">Phase 5 Production-Ready</span>
                </div>
              </div>
              <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 text-[10px]">
                MOCK ERP
              </Badge>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                Configure provider contracts, circuit breaker thresholds, credentials encryption, and inspect the durable outbox queue.
              </p>
              <div className="flex items-center text-xs font-medium text-blue-400 group-hover:translate-x-1 transition-transform">
                <span>Manage ERP Gateway</span>
                <ChevronRight className="h-4 w-4 ml-1" />
              </div>
            </CardContent>
          </Card>
        </Link>

        {/* Placeholder: Audit Logs */}
        <Card className="border-slate-800 bg-slate-900/40 opacity-75">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-slate-800 text-slate-400">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-base text-slate-300">Audit Logs & Governance</CardTitle>
                <span className="text-[11px] text-slate-500">Phase 16 Planned</span>
              </div>
            </div>
            <Badge className="bg-slate-800 text-slate-400 text-[10px]">Planned</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-slate-500 leading-relaxed">
              System access records, immutable mutation histories, and multi-tenant security verification reports.
            </p>
          </CardContent>
        </Card>

        {/* Placeholder: Global Preferences */}
        <Card className="border-slate-800 bg-slate-900/40 opacity-75">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-slate-800 text-slate-400">
                <Sliders className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-base text-slate-300">Operational Preferences</CardTitle>
                <span className="text-[11px] text-slate-500">Phase 16 Planned</span>
              </div>
            </div>
            <Badge className="bg-slate-800 text-slate-400 text-[10px]">Planned</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-slate-500 leading-relaxed">
              Tenant-wide currency standards, calendar intervals, notification rules, and report schedules.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
