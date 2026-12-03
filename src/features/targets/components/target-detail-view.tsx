"use client";

import * as React from "react";
import Link from "next/link";
import { useAppSelector } from "@/store/hooks";
import {
  useAssignTargetMutation,
  useCancelTargetMutation,
  useGetDealershipsQuery,
  useGetSalesRepsQuery,
  useGetTargetByIdQuery,
  usePauseTargetMutation,
  useResumeTargetMutation,
} from "@/redux";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { ArrowLeft, Pause, Play, XCircle, Share2, AlertCircle } from "lucide-react";

export function TargetDetailView({ targetId }: { targetId: string }) {
  const currentUser = useAppSelector((s) => s.ui.currentUser);
  const canManage = currentUser?.role === "MOTHER_COMPANY_ADMIN" || currentUser?.role === "DEALERSHIP_ADMIN";

  const { data, isLoading, error, refetch } = useGetTargetByIdQuery(targetId);
  const [pauseTarget, { isLoading: pausing }] = usePauseTargetMutation();
  const [resumeTarget, { isLoading: resuming }] = useResumeTargetMutation();
  const [cancelTarget, { isLoading: cancelling }] = useCancelTargetMutation();
  const [assignTarget, { isLoading: assigning }] = useAssignTargetMutation();

  const target = data?.target;
  const [assignDealershipId, setAssignDealershipId] = React.useState("");
  const [assignSrId, setAssignSrId] = React.useState("");
  const [assignValue, setAssignValue] = React.useState("");
  const [actionError, setActionError] = React.useState<string | null>(null);

  const { data: dealershipsData } = useGetDealershipsQuery(
    { limit: 100 },
    { skip: target?.targetLevel !== "COMPANY" }
  );
  const { data: salesRepsData } = useGetSalesRepsQuery(
    { dealershipId: target?.dealershipId || "" },
    { skip: target?.targetLevel !== "DEALERSHIP" || !target?.dealershipId }
  );

  if (isLoading) return <LoadingState message="Loading target details..." />;
  if (error || !target) {
    return <ErrorState title="Target Not Found" message="Could not load target details." onRetry={() => refetch()} />;
  }

  const ach = target.achievement;
  const pct = Math.min(100, ach?.achievementPercentage ?? 0);
  const canAssign =
    canManage &&
    (target.status === "ACTIVE" || target.status === "DRAFT") &&
    target.targetLevel !== "SALES_REPRESENTATIVE";

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const val = Number(assignValue);
    if (!Number.isFinite(val) || val <= 0) {
      setActionError("Enter a valid allocation amount.");
      return;
    }
    try {
      await assignTarget({
        id: target.targetId,
        body:
          target.targetLevel === "COMPANY"
            ? { targetLevel: "DEALERSHIP", dealershipId: assignDealershipId, targetValue: val }
            : {
                targetLevel: "SALES_REPRESENTATIVE",
                dealershipId: target.dealershipId,
                srId: assignSrId,
                targetValue: val,
              },
      }).unwrap();
      setAssignValue("");
      setAssignDealershipId("");
      setAssignSrId("");
    } catch (err: any) {
      setActionError(err?.data?.error || "Failed to assign child target.");
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="icon">
            <Link href="/targets">
              <ArrowLeft className="w-4 h-4" />
            </Link>
          </Button>
          <div>
            <div className="text-xs font-mono text-slate-400">{target.targetNumber}</div>
            <h1 className="text-xl font-bold text-white">{target.targetName}</h1>
          </div>
        </div>
        <Badge variant="outline">{target.status}</Badge>
      </div>

      {actionError && (
        <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Target Goal</div>
          <div className="text-xl font-bold text-white">
            {target.targetValue.toLocaleString()} {target.unit}
          </div>
          <div className="text-[11px] text-slate-500">
            Unallocated: {target.unallocatedValue.toLocaleString()} {target.unit}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Authoritative Achieved</div>
          <div className="text-xl font-bold text-emerald-400">
            {(ach?.achievedValue ?? 0).toLocaleString()} {target.unit}
          </div>
          <div className="text-[11px] text-slate-500">
            Eligible Orders: {ach?.eligibleOrderCount ?? 0} • Visits: {ach?.eligibleVisitCount ?? 0}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
          <div className="flex justify-between text-xs">
            <span className="text-slate-400">Achievement</span>
            <span className="font-bold text-blue-400">{(ach?.achievementPercentage ?? 0).toFixed(1)}%</span>
          </div>
          <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
          </div>
          <div className="text-[11px] text-slate-500">
            Remaining: {(ach?.remainingValue ?? target.targetValue).toLocaleString()} {target.unit}
          </div>
        </div>
      </div>

      {canManage && (
        <div className="flex flex-wrap gap-2">
          {target.status === "ACTIVE" && (
            <Button variant="outline" size="sm" disabled={pausing} onClick={() => void pauseTarget({ id: target.targetId })}>
              <Pause className="w-4 h-4 mr-1.5" /> Pause
            </Button>
          )}
          {target.status === "PAUSED" && (
            <Button variant="outline" size="sm" disabled={resuming} onClick={() => void resumeTarget({ id: target.targetId })}>
              <Play className="w-4 h-4 mr-1.5" /> Resume
            </Button>
          )}
          {(target.status === "ACTIVE" || target.status === "PAUSED" || target.status === "DRAFT") && (
            <Button variant="destructive" size="sm" disabled={cancelling} onClick={() => void cancelTarget({ id: target.targetId })}>
              <XCircle className="w-4 h-4 mr-1.5" /> Cancel Target
            </Button>
          )}
        </div>
      )}

      {canAssign && (
        <form onSubmit={handleAssign} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <Share2 className="w-4 h-4 text-blue-400" />
            Distribute Child Target ({target.targetLevel === "COMPANY" ? "To Dealership" : "To SR"})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {target.targetLevel === "COMPANY" ? (
              <select
                value={assignDealershipId}
                onChange={(e) => setAssignDealershipId(e.target.value)}
                className="h-10 bg-slate-950 border border-slate-800 rounded-md px-3 text-xs text-slate-200"
              >
                <option value="">Select Dealership...</option>
                {(dealershipsData?.dealerships || dealershipsData?.data || []).map((d: any) => (
                  <option key={d.dealershipId} value={d.dealershipId}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={assignSrId}
                onChange={(e) => setAssignSrId(e.target.value)}
                className="h-10 bg-slate-950 border border-slate-800 rounded-md px-3 text-xs text-slate-200"
              >
                <option value="">Select SR...</option>
                {(salesRepsData?.salesReps || []).map((sr: any) => (
                  <option key={sr.userId || sr.id} value={sr.userId || sr.id}>
                    {sr.name}
                  </option>
                ))}
              </select>
            )}
            <Input
              type="number"
              step="0.01"
              min="0.01"
              placeholder={`Amount (max ${target.unallocatedValue})`}
              value={assignValue}
              onChange={(e) => setAssignValue(e.target.value)}
              className="bg-slate-950 border-slate-800 text-xs"
            />
            <Button type="submit" disabled={assigning} className="bg-blue-600 hover:bg-blue-700 text-xs">
              {assigning ? "Assigning..." : "Assign Target"}
            </Button>
          </div>
        </form>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
        <h3 className="text-sm font-bold text-white">Target History</h3>
        <div className="space-y-2">
          {target.history.map((h, i) => (
            <div key={i} className="text-xs flex items-start justify-between border-b border-slate-800/80 pb-2">
              <div>
                <span className="font-semibold text-slate-200">{h.event}</span>
                <p className="text-slate-400">{h.note}</p>
              </div>
              <div className="text-right text-[11px] text-slate-500">
                <div>{h.actorName}</div>
                <div>{new Date(h.timestamp).toLocaleString()}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
