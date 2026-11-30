"use client";

import React, { useState, useEffect, useCallback } from "react";
import { OutboxSummaryDTO, OutboxEventDTO } from "@/types/erp/config";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RefreshCw, Play, Inbox } from "lucide-react";

export function ERPOutboxCard() {
  const [summary, setSummary] = useState<OutboxSummaryDTO | null>(null);
  const [events, setEvents] = useState<OutboxEventDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [processMessage, setProcessMessage] = useState<string | null>(null);

  const fetchOutbox = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/integrations/erp/outbox?limit=10");
      const data = await res.json();
      if (res.ok && data.success) {
        setSummary(data.summary);
        setEvents(data.events || []);
      }
    } catch (err) {
      console.error("Failed to load ERP outbox data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOutbox();
  }, [fetchOutbox]);

  const handleProcessBatch = async () => {
    setProcessing(true);
    setProcessMessage(null);
    try {
      const res = await fetch("/api/integrations/erp/outbox/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchSize: 10 }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setProcessMessage(data.message);
        fetchOutbox();
      } else {
        setProcessMessage(data.error || "Failed to process outbox batch");
      }
    } catch (err: unknown) {
      setProcessMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setProcessing(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "SUCCEEDED":
        return <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[10px]">SUCCEEDED</Badge>;
      case "PROCESSING":
        return <Badge className="bg-blue-500/10 text-blue-400 border-blue-500/20 text-[10px]">PROCESSING</Badge>;
      case "PENDING":
        return <Badge className="bg-slate-500/10 text-slate-300 border-slate-700 text-[10px]">PENDING</Badge>;
      case "FAILED":
        return <Badge className="bg-amber-500/10 text-amber-400 border-amber-500/20 text-[10px]">FAILED</Badge>;
      case "DEAD_LETTER":
        return <Badge className="bg-rose-500/10 text-rose-400 border-rose-500/20 text-[10px]">DEAD_LETTER</Badge>;
      default:
        return <Badge className="text-[10px]">{status}</Badge>;
    }
  };

  return (
    <Card className="border-slate-800 bg-slate-900/60 shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base font-semibold text-white">Durable Outbox Queue</CardTitle>
            <Badge className="bg-slate-800 text-slate-300 font-mono text-[10px]">
              {summary ? `${summary.total} Total Events` : "Loading..."}
            </Badge>
          </div>
          <p className="text-xs text-slate-400">
            Guaranteed at-least-once delivery with exponential backoff and lease locking
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={fetchOutbox}
            disabled={loading}
            variant="outline"
            size="sm"
            className="border-slate-700 bg-slate-800 text-slate-300 hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button
            onClick={handleProcessBatch}
            disabled={processing}
            size="sm"
            className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
          >
            <Play className={`h-3.5 w-3.5 ${processing ? "animate-spin" : ""}`} />
            {processing ? "Processing..." : "Process Outbox"}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-2.5 rounded-lg bg-slate-800/30 border border-slate-700/40 text-center">
              <span className="text-[11px] text-slate-400 block">Pending</span>
              <span className="text-lg font-bold text-slate-200">{summary.pending}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-950/20 border border-blue-800/30 text-center">
              <span className="text-[11px] text-blue-400 block">Processing</span>
              <span className="text-lg font-bold text-blue-300">{summary.processing}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-800/30 text-center">
              <span className="text-[11px] text-emerald-400 block">Succeeded</span>
              <span className="text-lg font-bold text-emerald-300">{summary.succeeded}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-950/20 border border-amber-800/30 text-center">
              <span className="text-[11px] text-amber-400 block">Failed (Retryable)</span>
              <span className="text-lg font-bold text-amber-300">{summary.failed}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-rose-950/20 border border-rose-800/30 text-center">
              <span className="text-[11px] text-rose-400 block">Dead-Letter</span>
              <span className="text-lg font-bold text-rose-300">{summary.deadLetter}</span>
            </div>
          </div>
        )}

        {processMessage && (
          <div className="p-2.5 rounded-md bg-slate-800/70 border border-slate-700 text-xs text-slate-300">
            {processMessage}
          </div>
        )}

        <div className="rounded-lg border border-slate-800 overflow-hidden">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-800/60 text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2 px-3 font-medium">Event ID</th>
                <th className="py-2 px-3 font-medium">Event Type</th>
                <th className="py-2 px-3 font-medium">Status</th>
                <th className="py-2 px-3 font-medium">Retries</th>
                <th className="py-2 px-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    <Inbox className="h-6 w-6 mx-auto mb-1 text-slate-600" />
                    No recent outbox queue events found
                  </td>
                </tr>
              ) : (
                events.map((evt) => (
                  <tr key={evt.eventId} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-2 px-3 font-mono text-[11px] text-blue-400">{evt.eventId}</td>
                    <td className="py-2 px-3 font-medium">{evt.eventType}</td>
                    <td className="py-2 px-3">{getStatusBadge(evt.status)}</td>
                    <td className="py-2 px-3">
                      <span className="text-[11px] text-slate-400">
                        {evt.retryCount} / {evt.maxRetries}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-[11px] text-slate-400">
                      {new Date(evt.createdAt).toLocaleTimeString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
