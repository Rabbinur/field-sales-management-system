"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useAppSelector } from "@/store/hooks";
import {
  useCreateTargetMutation,
  useGetDealershipsQuery,
  useGetSalesRepsQuery,
} from "@/redux";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertCircle, Target } from "lucide-react";

export function CreateTargetForm() {
  const router = useRouter();
  const currentUser = useAppSelector((s) => s.ui.currentUser);
  const isMotherAdmin = currentUser?.role === "MOTHER_COMPANY_ADMIN";

  const [createTarget, { isLoading }] = useCreateTargetMutation();
  const [targetName, setTargetName] = React.useState("");
  const [targetLevel, setTargetLevel] = React.useState<"COMPANY" | "DEALERSHIP" | "SALES_REPRESENTATIVE">(
    isMotherAdmin ? "COMPANY" : "DEALERSHIP"
  );
  const [targetMetric, setTargetMetric] = React.useState("SALES_REVENUE");
  const [periodType, setPeriodType] = React.useState("MONTHLY");
  const [periodStart, setPeriodStart] = React.useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [periodEnd, setPeriodEnd] = React.useState(() => {
    const d = new Date();
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return last.toISOString().slice(0, 10);
  });
  const [targetValue, setTargetValue] = React.useState("");
  const [dealershipId, setDealershipId] = React.useState(currentUser?.dealershipId || "");
  const [srId, setSrId] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const { data: dealershipsData } = useGetDealershipsQuery({ limit: 100 }, { skip: !isMotherAdmin });
  const { data: salesRepsData } = useGetSalesRepsQuery(
    { dealershipId },
    { skip: targetLevel !== "SALES_REPRESENTATIVE" || !dealershipId }
  );

  const dealerships = dealershipsData?.dealerships || dealershipsData?.data || [];
  const salesReps = salesRepsData?.salesReps || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const val = Number(targetValue);
    if (!targetName.trim() || !Number.isFinite(val) || val <= 0) {
      setError("Enter a valid target name and positive target value.");
      return;
    }

    try {
      const res = await createTarget({
        targetName: targetName.trim(),
        targetLevel,
        targetMetric,
        periodType,
        periodStart,
        periodEnd,
        targetValue: val,
        dealershipId: targetLevel !== "COMPANY" ? dealershipId : undefined,
        srId: targetLevel === "SALES_REPRESENTATIVE" ? srId : undefined,
        notes: notes.trim() || undefined,
      }).unwrap();

      if (res.success && res.target) {
        router.push(`/targets/${res.target.targetId}`);
      }
    } catch (err: any) {
      setError(err?.data?.error || err?.message || "Failed to create target.");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
      <div className="flex items-center gap-2.5 pb-2 border-b border-slate-800">
        <Target className="w-5 h-5 text-blue-400" />
        <h2 className="text-lg font-bold text-white">Create Sales Target</h2>
      </div>

      {error && (
        <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-slate-300">Target Name *</label>
        <Input
          value={targetName}
          onChange={(e) => setTargetName(e.target.value)}
          placeholder="e.g. December Q4 Revenue Target"
          className="bg-slate-950 border-slate-800"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Hierarchy Level</label>
          <select
            value={targetLevel}
            onChange={(e) => setTargetLevel(e.target.value as typeof targetLevel)}
            className="w-full h-10 bg-slate-950 border border-slate-800 rounded-md px-3 text-xs text-slate-200"
          >
            {isMotherAdmin && <option value="COMPANY">Company Level</option>}
            <option value="DEALERSHIP">Dealership Level</option>
            <option value="SALES_REPRESENTATIVE">Sales Representative</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Metric</label>
          <select
            value={targetMetric}
            onChange={(e) => setTargetMetric(e.target.value)}
            className="w-full h-10 bg-slate-950 border-slate-800 border rounded-md px-3 text-xs text-slate-200"
          >
            <option value="SALES_REVENUE">Sales Revenue (BDT)</option>
            <option value="ORDER_COUNT">Eligible Order Count</option>
            <option value="PRODUCT_QUANTITY">Ordered Product Quantity</option>
            <option value="VISIT_COUNT">Completed Visit Count</option>
            <option value="UNIQUE_OUTLET_VISITS">Unique Outlet Visits</option>
          </select>
        </div>
      </div>

      {targetLevel !== "COMPANY" && isMotherAdmin && (
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Dealership</label>
          <select
            value={dealershipId}
            onChange={(e) => setDealershipId(e.target.value)}
            className="w-full h-10 bg-slate-950 border border-slate-800 rounded-md px-3 text-xs text-slate-200"
          >
            <option value="">Select dealership...</option>
            {dealerships.map((d: any) => (
              <option key={d.dealershipId} value={d.dealershipId}>
                {d.name} ({d.code})
              </option>
            ))}
          </select>
        </div>
      )}

      {targetLevel === "SALES_REPRESENTATIVE" && (
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Sales Representative</label>
          <select
            value={srId}
            onChange={(e) => setSrId(e.target.value)}
            className="w-full h-10 bg-slate-950 border border-slate-800 rounded-md px-3 text-xs text-slate-200"
          >
            <option value="">Select SR...</option>
            {salesReps.map((sr: any) => (
              <option key={sr.userId || sr.id} value={sr.userId || sr.id}>
                {sr.name} ({sr.email})
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Period Type</label>
          <select
            value={periodType}
            onChange={(e) => setPeriodType(e.target.value)}
            className="w-full h-10 bg-slate-950 border border-slate-800 rounded-md px-3 text-xs text-slate-200"
          >
            <option value="DAILY">Daily</option>
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
            <option value="QUARTERLY">Quarterly</option>
            <option value="YEARLY">Yearly</option>
            <option value="CUSTOM">Custom</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Period Start</label>
          <Input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} className="bg-slate-950 border-slate-800 text-xs" />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Period End</label>
          <Input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} className="bg-slate-950 border-slate-800 text-xs" />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-slate-300">Target Value *</label>
        <Input
          type="number"
          step="0.01"
          min="0.01"
          value={targetValue}
          onChange={(e) => setTargetValue(e.target.value)}
          placeholder="e.g. 500000"
          className="bg-slate-950 border-slate-800"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-slate-300">Notes</label>
        <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional target notes..." className="bg-slate-950 border-slate-800" />
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={() => router.push("/targets")}>
          Cancel
        </Button>
        <Button type="submit" disabled={isLoading} className="bg-blue-600 hover:bg-blue-700">
          {isLoading ? "Creating..." : "Create Target"}
        </Button>
      </div>
    </form>
  );
}
