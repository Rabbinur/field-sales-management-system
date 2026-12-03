"use client";

import * as React from "react";
import type { AuditLogDTO } from "@/types/notifications-audit";
import { useGetAuditLogsQuery, useGetAuditSummaryQuery } from "@/redux";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { Shield, RefreshCw, Eye } from "lucide-react";
import { AuditDetailModal } from "./audit-detail-modal";

export function AuditLogsView() {
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [resourceType, setResourceType] = React.useState("");
  const [outcome, setOutcome] = React.useState("ALL");
  const [page, setPage] = React.useState(1);
  const [selectedLog, setSelectedLog] = React.useState<AuditLogDTO | null>(null);

  const { data, isLoading, error, refetch } = useGetAuditLogsQuery({
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    resourceType: resourceType.trim() || undefined,
    outcome,
    page,
    limit: 25,
  });
  const { data: summaryData } = useGetAuditSummaryQuery({
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  });

  if (isLoading) return <LoadingState message="Loading read-only audit trail..." />;
  if (error || !data?.success) {
    return <ErrorState title="Audit Logs Unavailable" message="Access denied or failed to load audit logs." onRetry={() => refetch()} />;
  }

  const logs = data.logs || [];
  const summary = summaryData?.summary;
  const pagination = data.pagination;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <Shield className="w-6 h-6 text-emerald-400" />
            Immutable Audit Logs
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Read-only, secret-redacted operational & security audit history.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          <RefreshCw className="w-4 h-4 mr-1.5" /> Refresh
        </Button>
      </div>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">Total Events</div>
            <div className="text-xl font-bold text-white">{summary.totalEvents}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">Success</div>
            <div className="text-xl font-bold text-emerald-400">{summary.successCount}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">Failure</div>
            <div className="text-xl font-bold text-amber-400">{summary.failureCount}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">Denied</div>
            <div className="text-xl font-bold text-red-400">{summary.deniedCount}</div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3 bg-slate-900 border border-slate-800 p-3 rounded-xl">
        <Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); }} className="h-9 w-36 bg-slate-950 border-slate-800 text-xs" />
        <Input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); }} className="h-9 w-36 bg-slate-950 border-slate-800 text-xs" />
        <Input placeholder="Resource type (e.g. ORDER, TARGET)" value={resourceType} onChange={(e) => { setResourceType(e.target.value.toUpperCase()); setPage(1); }} className="h-9 w-56 bg-slate-950 border-slate-800 text-xs" />
        <select value={outcome} onChange={(e) => { setOutcome(e.target.value); setPage(1); }} className="h-9 bg-slate-950 border border-slate-800 rounded-md px-3 text-xs text-slate-200">
          <option value="ALL">All Outcomes</option>
          <option value="SUCCESS">Success</option>
          <option value="FAILURE">Failure</option>
          <option value="DENIED">Denied</option>
        </select>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
        {logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">No audit events match your filter.</div>
        ) : (
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-slate-800">
              <tr>
                <th className="p-3">Time</th>
                <th className="p-3">Actor</th>
                <th className="p-3">Action</th>
                <th className="p-3">Resource</th>
                <th className="p-3">Outcome</th>
                <th className="p-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {logs.map((log) => (
                <tr key={log.auditId} className="hover:bg-slate-800/30">
                  <td className="p-3 font-mono text-[11px] text-slate-400">
                    {new Date(log.occurredAt).toLocaleString()}
                  </td>
                  <td className="p-3">
                    <div className="font-semibold text-white">{log.actorName}</div>
                    <div className="text-[10px] text-slate-500">{log.actorRole}</div>
                  </td>
                  <td className="p-3 font-mono text-blue-300">{log.action}</td>
                  <td className="p-3">{log.resourceType} • {log.resourceId.slice(0, 14)}</td>
                  <td className="p-3">
                    <Badge variant="outline" className="text-[10px]">{log.outcome}</Badge>
                  </td>
                  <td className="p-3 text-right">
                    <Button size="sm" variant="ghost" onClick={() => setSelectedLog(log)} className="h-7 text-xs">
                      <Eye className="w-3.5 h-3.5 mr-1" /> View
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="text-xs text-slate-400">Page {page} of {pagination.totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}

      <AuditDetailModal
        log={selectedLog}
        open={Boolean(selectedLog)}
        onOpenChange={(open) => !open && setSelectedLog(null)}
      />
    </div>
  );
}
