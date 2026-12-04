"use client";

import * as React from "react";
import type { OfflineCashCollectionDoc, OfflineOutletDoc } from "@/types/offline";
import {
  captureOfflineCashCollection,
  resubmitRejectedCashCollection,
} from "@/lib/offline/operations/field-actions";
import { useOfflineSync } from "@/features/offline/hooks/use-offline-sync";
import { useAppSelector } from "@/store/hooks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Banknote,
  CheckCircle2,
  AlertCircle,
  Search,
  Receipt,
  Printer,
  Share2,
  RotateCcw,
  Clock,
  WifiOff,
} from "lucide-react";

function formatSyncBadge(col: OfflineCashCollectionDoc) {
  if (col.erpVerificationStatus === "VERIFIED" && col.syncStatus === "synced") {
    return { label: "VERIFIED", className: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" };
  }
  if (col.syncStatus === "synced") {
    return {
      label: "SUBMITTED • PENDING VERIFICATION",
      className: "bg-blue-500/15 text-blue-300 border-blue-500/30",
    };
  }
  if (col.syncStatus === "syncing") {
    return { label: "SYNCING...", className: "bg-amber-500/15 text-amber-300 border-amber-500/30" };
  }
  if (col.syncStatus === "sync_failed" || col.localStatus === "REJECTED") {
    return { label: "REJECTED", className: "bg-rose-500/15 text-rose-300 border-rose-500/30" };
  }
  if (col.syncStatus === "conflict") {
    return { label: "CONFLICT", className: "bg-rose-500/15 text-rose-300 border-rose-500/30" };
  }
  return { label: "PENDING SYNC", className: "bg-amber-500/15 text-amber-300 border-amber-500/30" };
}

export default function SrCollectionsPage() {
  const { db, user, businessId, isReady, triggerSync } = useOfflineSync();
  const { connectivity } = useAppSelector((s) => s.offline);

  const [outlets, setOutlets] = React.useState<OfflineOutletDoc[]>([]);
  const [collections, setCollections] = React.useState<OfflineCashCollectionDoc[]>([]);
  const [customerSearch, setCustomerSearch] = React.useState("");
  const [selectedOutletId, setSelectedOutletId] = React.useState("");
  const [amountInput, setAmountInput] = React.useState("");
  const [transactionReference, setTransactionReference] = React.useState("");
  const [erpCustomerId, setErpCustomerId] = React.useState("");
  const [orderId, setOrderId] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [isSaving, setIsSaving] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = React.useState<OfflineCashCollectionDoc | null>(null);

  const [resubmittingId, setResubmittingId] = React.useState<string | null>(null);
  const [resubmitAmount, setResubmitAmount] = React.useState("");
  const [resubmitRef, setResubmitRef] = React.useState("");
  const [resubmitErpCustomerId, setResubmitErpCustomerId] = React.useState("");
  const [resubmitOrderId, setResubmitOrderId] = React.useState("");
  const [resubmitNotes, setResubmitNotes] = React.useState("");

  React.useEffect(() => {
    if (!db || !isReady) return;
    const subs = [
      db.outlets.find({ selector: { isDeleted: false } }).$.subscribe((docs) => {
        const list = docs.map((d) => d.toJSON() as OfflineOutletDoc);
        setOutlets(list);
        if (list.length > 0) setSelectedOutletId((prev) => prev || list[0].outletId);
      }),
      db.cash_collections.find({ selector: { userId: user.id } }).$.subscribe((docs) => {
        const sorted = docs
          .map((d) => d.toJSON() as OfflineCashCollectionDoc)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setCollections(sorted);
        setActiveReceipt((prev) =>
          prev ? sorted.find((c) => c.clientCollectionUuid === prev.clientCollectionUuid) || prev : null
        );
      }),
    ];
    return () => subs.forEach((s) => s.unsubscribe());
  }, [db, isReady, user.id]);

  const filteredOutlets = React.useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return outlets;
    return outlets.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.outletCode.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q)
    );
  }, [outlets, customerSearch]);

  const selectedOutlet =
    filteredOutlets.find((o) => o.outletId === selectedOutletId) ||
    outlets.find((o) => o.outletId === selectedOutletId) ||
    filteredOutlets[0];

  const handleRecordCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setError(null);
    setMessage(null);

    if (!db || !selectedOutlet) {
      setError("Select a valid customer/outlet from cached territory data.");
      return;
    }

    const parsedAmount = Number(amountInput);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Enter a valid positive collection amount.");
      return;
    }

    setIsSaving(true);
    try {
      const saved = await captureOfflineCashCollection(db, {
        userId: user.id,
        collectorName: user.name,
        businessId,
        dealershipId: selectedOutlet.dealershipId,
        outletId: selectedOutlet.outletId,
        erpCustomerId: erpCustomerId.trim() || undefined,
        orderId: orderId.trim() || undefined,
        amount: parsedAmount,
        paymentMethod: "cash",
        transactionReference: transactionReference.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      setAmountInput("");
      setTransactionReference("");
      setOrderId("");
      setNotes("");
      setActiveReceipt(saved);
      setMessage(
        `Cash collection saved locally (${saved.localReceiptNumber}). Status: PENDING SYNC.`
      );
      void triggerSync();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save cash collection.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleResubmit = async (col: OfflineCashCollectionDoc) => {
    if (!db) return;
    setError(null);
    try {
      const updated = await resubmitRejectedCashCollection(db, {
        clientCollectionUuid: col.clientCollectionUuid,
        userId: user.id,
        amount: Number(resubmitAmount) || col.amount,
        transactionReference: resubmitRef,
        erpCustomerId: resubmitErpCustomerId,
        orderId: resubmitOrderId,
        notes: resubmitNotes,
      });
      setResubmittingId(null);
      setActiveReceipt(updated);
      setMessage(`Collection ${updated.localReceiptNumber} re-queued for sync.`);
      void triggerSync();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resubmit collection.");
    }
  };

  const handleShareReceipt = async (receipt: OfflineCashCollectionDoc) => {
    const text = [
      `FSMS Cash Collection Receipt`,
      `Receipt: ${receipt.officialReceiptNumber || receipt.localReceiptNumber}`,
      `Status: ${formatSyncBadge(receipt).label}`,
      `Customer: ${receipt.outletName}`,
      `Amount: BDT ${receipt.amount.toFixed(2)} (Cash)`,
      `Date: ${new Date(receipt.collectedAt).toLocaleString()}`,
      `Collector: ${receipt.collectorName || user.name}`,
    ].join("\n");

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Collection Receipt", text });
        return;
      } catch {
        // Fallback to clipboard/print
      }
    }
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      setMessage("Receipt summary copied to clipboard.");
    }
  };

  const pendingCount = collections.filter((c) => c.syncStatus !== "synced").length;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Banknote className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="truncate">Offline Cash Collection</span>
          </h2>
          <p className="text-xs text-slate-400">
            Record physical cash payments offline. ERP verification remains authoritative on sync.
          </p>
        </div>
        {pendingCount > 0 && (
          <Badge variant="outline" className="bg-amber-500/10 text-amber-300 border-amber-500/30 text-[10px] shrink-0">
            {pendingCount} Pending
          </Badge>
        )}
      </div>

      {connectivity === "OFFLINE" && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex items-center gap-2 text-xs text-amber-200">
          <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Offline mode active. Saved collections receive a temporary local receipt and auto-sync when reconnected.</span>
        </div>
      )}

      {message && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 rounded-xl p-3 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-xl p-3 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleRecordCollection}
        className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3"
      >
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold text-slate-300 uppercase">
            Search Cached Customer / Outlet
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Search name, code, or phone..."
              className="pl-9 h-11 bg-slate-950 border-slate-800 rounded-xl text-sm"
            />
          </div>
          <select
            aria-label="Customer Outlet"
            value={selectedOutlet?.outletId || ""}
            onChange={(e) => setSelectedOutletId(e.target.value)}
            className="w-full h-11 rounded-xl bg-slate-950 border border-slate-800 px-3 text-sm text-white"
          >
            {filteredOutlets.length === 0 ? (
              <option value="">No cached outlets available</option>
            ) : (
              filteredOutlets.map((o) => (
                <option key={o.outletId} value={o.outletId}>
                  {o.name} ({o.outletCode})
                </option>
              ))
            )}
          </select>
          {selectedOutlet && (
            <div className="text-[11px] text-slate-400 px-1 flex flex-wrap gap-x-3 gap-y-0.5">
              <span>Owner: {selectedOutlet.ownerName || "N/A"}</span>
              <span>Phone: {selectedOutlet.phone || "N/A"}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label htmlFor="collection-amount" className="text-[11px] font-semibold text-slate-300 uppercase">
              Amount (BDT)
            </label>
            <Input
              id="collection-amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="0.00"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="h-11 bg-slate-950 border-slate-800 rounded-xl text-sm font-semibold"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-300 uppercase">
              Method
            </label>
            <Input
              value="Physical Cash"
              readOnly
              className="h-11 bg-slate-950/60 border-slate-800 rounded-xl text-xs text-slate-300"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label htmlFor="collection-ref" className="text-[11px] font-semibold text-slate-300 uppercase">
              Ref / Voucher #
            </label>
            <Input
              id="collection-ref"
              placeholder="Optional reference"
              value={transactionReference}
              onChange={(e) => setTransactionReference(e.target.value)}
              className="h-10 bg-slate-950 border-slate-800 rounded-xl text-xs"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="collection-order-id" className="text-[11px] font-semibold text-slate-300 uppercase">
              Order ID (Optional)
            </label>
            <Input
              id="collection-order-id"
              placeholder="ERP Order ID"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              className="h-10 bg-slate-950 border-slate-800 rounded-xl text-xs"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="collection-erp-customer" className="text-[11px] font-semibold text-slate-300 uppercase">
            ERP Customer ID (Optional)
          </label>
          <Input
            id="collection-erp-customer"
            placeholder="Optional Mother ERP Customer ID"
            value={erpCustomerId}
            onChange={(e) => setErpCustomerId(e.target.value)}
            className="h-10 bg-slate-950 border-slate-800 rounded-xl text-xs"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="collection-notes" className="text-[11px] font-semibold text-slate-300 uppercase">
            Notes
          </label>
          <Input
            id="collection-notes"
            placeholder="Optional collection notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="h-10 bg-slate-950 border-slate-800 rounded-xl text-xs"
          />
        </div>

        <Button
          type="submit"
          disabled={isSaving || !selectedOutlet}
          className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-sm font-bold text-white"
        >
          {isSaving ? "Saving Offline..." : "Record Cash Collection"}
        </Button>
      </form>

      {activeReceipt && (
        <div
          data-testid="collection-receipt-card"
          className="bg-slate-900 border border-blue-500/40 rounded-2xl p-4 space-y-2.5 shadow-lg"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Receipt className="w-4 h-4 text-blue-400" />
              <span>Collection Receipt</span>
            </div>
            <Badge variant="outline" className={`text-[10px] ${formatSyncBadge(activeReceipt).className}`}>
              {formatSyncBadge(activeReceipt).label}
            </Badge>
          </div>

          <div className="bg-slate-950 rounded-xl p-3 space-y-1.5 text-xs border border-slate-800">
            <div className="flex justify-between">
              <span className="text-slate-400">Local Receipt</span>
              <span className="font-mono text-white">{activeReceipt.localReceiptNumber}</span>
            </div>
            {activeReceipt.officialReceiptNumber && (
              <div className="flex justify-between">
                <span className="text-slate-400">Official Ref</span>
                <span className="font-mono text-emerald-300">{activeReceipt.officialReceiptNumber}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-400">Customer</span>
              <span className="font-semibold text-white">{activeReceipt.outletName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Amount</span>
              <span className="font-bold text-emerald-400">BDT {activeReceipt.amount.toFixed(2)} (Cash)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Collected At</span>
              <span className="text-slate-300">{new Date(activeReceipt.collectedAt).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">SR</span>
              <span className="text-slate-300">{activeReceipt.collectorName || user.name}</span>
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleShareReceipt(activeReceipt)}
              className="flex-1 h-10 rounded-xl border-slate-700 text-xs"
            >
              <Share2 className="w-3.5 h-3.5 mr-1.5" />
              Share / Copy
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => typeof window !== "undefined" && window.print()}
              className="flex-1 h-10 rounded-xl border-slate-700 text-xs"
            >
              <Printer className="w-3.5 h-3.5 mr-1.5" />
              Print
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-slate-400" />
            Collection History ({collections.length})
          </h3>
        </div>

        {collections.length === 0 ? (
          <div className="p-6 text-center bg-slate-900/50 border border-slate-800 rounded-2xl text-xs text-slate-400">
            No collections recorded yet.
          </div>
        ) : (
          <div className="space-y-2">
            {collections.map((col) => {
              const badge = formatSyncBadge(col);
              const isRejected = col.syncStatus === "sync_failed" || col.localStatus === "REJECTED";
              return (
                <div
                  key={col.clientCollectionUuid}
                  className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{col.outletName}</div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {col.officialReceiptNumber || col.localReceiptNumber}
                      </div>
                    </div>
                    <Badge variant="outline" className={`text-[9px] shrink-0 ${badge.className}`}>
                      {badge.label}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-emerald-400">BDT {col.amount.toFixed(2)}</span>
                    <span className="text-[11px] text-slate-500">
                      {new Date(col.collectedAt).toLocaleString()}
                    </span>
                  </div>

                  {col.lastError && (
                    <div className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg p-2">
                      {col.lastError}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setActiveReceipt(col)}
                      className="h-8 text-[11px] border-slate-700 rounded-lg"
                    >
                      <Receipt className="w-3 h-3 mr-1" />
                      Receipt
                    </Button>
                    {isRejected && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setResubmittingId(col.clientCollectionUuid);
                          setResubmitAmount(String(col.amount));
                          setResubmitRef(col.transactionReference || "");
                          setResubmitErpCustomerId(col.erpCustomerId || "");
                          setResubmitOrderId(col.orderId || "");
                          setResubmitNotes(col.notes || "");
                        }}
                        className="h-8 text-[11px] border-amber-500/40 text-amber-300 rounded-lg"
                      >
                        <RotateCcw className="w-3 h-3 mr-1" />
                        Fix & Resubmit
                      </Button>
                    )}
                  </div>

                  {resubmittingId === col.clientCollectionUuid && (
                    <div className="pt-2 border-t border-slate-800 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          type="number"
                          step="0.01"
                          value={resubmitAmount}
                          onChange={(e) => setResubmitAmount(e.target.value)}
                          placeholder="Amount"
                          className="h-9 bg-slate-950 border-slate-700 text-xs"
                        />
                        <Input
                          value={resubmitRef}
                          onChange={(e) => setResubmitRef(e.target.value)}
                          placeholder="Reference"
                          className="h-9 bg-slate-950 border-slate-700 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          data-testid="resubmit-erp-customer"
                          value={resubmitErpCustomerId}
                          onChange={(e) => setResubmitErpCustomerId(e.target.value)}
                          placeholder="ERP Customer ID"
                          className="h-9 bg-slate-950 border-slate-700 text-xs"
                        />
                        <Input
                          data-testid="resubmit-order-id"
                          value={resubmitOrderId}
                          onChange={(e) => setResubmitOrderId(e.target.value)}
                          placeholder="Order ID (Optional)"
                          className="h-9 bg-slate-950 border-slate-700 text-xs"
                        />
                      </div>
                      <Input
                        value={resubmitNotes}
                        onChange={(e) => setResubmitNotes(e.target.value)}
                        placeholder="Correction notes"
                        className="h-9 bg-slate-950 border-slate-700 text-xs"
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void handleResubmit(col)}
                          className="h-8 bg-blue-600 hover:bg-blue-700 text-xs"
                        >
                          Resubmit
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setResubmittingId(null)}
                          className="h-8 text-xs text-slate-400"
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
