"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Save, Send, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { useGetAuthorizedDealershipsQuery } from "@/features/orders/api/orders-api";
import { useCreateCustomOrderMutation } from "@/features/custom-orders/api/custom-orders-api";
import {
  resetCustomOrderDraft,
  setCustomOrderDealershipId,
} from "@/features/custom-orders/store/custom-order-draft-slice";
import { ErpStatusBanner } from "./erp-status-banner";

interface CustomOrderCreateViewProps {
  businessId: string;
  source?: "WEB_PORTAL" | "SR_MOBILE";
}

export function CustomOrderCreateView({
  businessId,
  source = "WEB_PORTAL",
}: CustomOrderCreateViewProps) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const draft = useAppSelector((state) => state.customOrderDraft);

  const { data: dealershipsRes } = useGetAuthorizedDealershipsQuery();
  const [createCustomOrder, { isLoading: isSubmitting }] = useCreateCustomOrderMutation();

  const [title, setTitle] = useState("");
  const [customerReference, setCustomerReference] = useState("");
  const [description, setDescription] = useState("");
  const [specifications, setSpecifications] = useState("");
  const [referenceSku, setReferenceSku] = useState("");
  const [requestedQuantity, setRequestedQuantity] = useState(10);
  const [unit, setUnit] = useState("Pack");
  const [estimatedUnitPrice, setEstimatedUnitPrice] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");
  const [validateWithErp, setValidateWithErp] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dealerships = dealershipsRes?.data || [];

  useEffect(() => {
    if (!draft.dealershipId && dealerships.length === 1) {
      dispatch(setCustomOrderDealershipId(dealerships[0].dealershipId));
    }
  }, [draft.dealershipId, dealerships, dispatch]);

  const handleSubmit = async (submitImmediately: boolean) => {
    if (!draft.dealershipId || isSubmitting) return;
    setErrorMsg(null);

    const parsedEstimate =
      estimatedUnitPrice.trim().length > 0 ? Number(estimatedUnitPrice) : undefined;
    const idempotencyKey = `custom-order:${businessId}:${draft.dealershipId}:${draft.draftUuid}`;

    try {
      const res = await createCustomOrder({
        dealershipId: draft.dealershipId,
        customerReference: customerReference.trim() || undefined,
        title: title.trim(),
        description: description.trim(),
        specifications: specifications.trim(),
        referenceSku: referenceSku.trim() || undefined,
        requestedQuantity: Math.max(1, requestedQuantity),
        unit: unit.trim(),
        customerNotes: customerNotes.trim() || undefined,
        estimatedUnitPrice:
          parsedEstimate !== undefined && !Number.isNaN(parsedEstimate)
            ? parsedEstimate
            : undefined,
        validateWithErp,
        submitImmediately,
        source,
        idempotencyKey,
      }).unwrap();

      dispatch(resetCustomOrderDraft());
      router.push(`/custom-orders/${res.data.id}`);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "data" in err
          ? (err as { data?: { error?: string } }).data?.error || "Failed to create custom order."
          : "Failed to create custom order.";
      setErrorMsg(msg);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3 pb-4 border-b border-border/60">
        <Link
          href="/custom-orders"
          className="h-9 w-9 rounded-lg border border-border/60 flex items-center justify-center text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">Create Custom Order</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Capture non-standard specifications or fallback safely when ERP is unavailable
          </p>
        </div>
      </div>

      <ErpStatusBanner />

      <div className="rounded-xl border border-border/60 bg-card p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="custom-dealership" className="text-xs font-semibold block">
              Assigned Dealership *
            </label>
            <select
              id="custom-dealership"
              value={draft.dealershipId}
              onChange={(e) => dispatch(setCustomOrderDealershipId(e.target.value))}
              className="w-full h-11 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Select authorized dealership...</option>
              {dealerships.map((d) => (
                <option key={d.dealershipId} value={d.dealershipId}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="custom-customer-ref" className="text-xs font-semibold block">
              Customer / Outlet Reference (Optional)
            </label>
            <Input
              id="custom-customer-ref"
              value={customerReference}
              onChange={(e) => setCustomerReference(e.target.value)}
              placeholder="e.g. Dhaka Wholesale Depot"
              className="h-11"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="custom-title" className="text-xs font-semibold block">
            Request Title *
          </label>
          <Input
            id="custom-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Custom 50kg Bulk Packaging for Miniket Rice"
            className="h-11"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="custom-description" className="text-xs font-semibold block">
            Commercial Requirement Description *
          </label>
          <textarea
            id="custom-description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the non-standard commercial requirement..."
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="custom-specs" className="text-xs font-semibold block">
            Custom Specifications *
          </label>
          <textarea
            id="custom-specs"
            rows={3}
            value={specifications}
            onChange={(e) => setSpecifications(e.target.value)}
            placeholder="Packaging weight, labeling, formulation, delivery window..."
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="custom-qty" className="text-xs font-semibold block">
              Quantity *
            </label>
            <Input
              id="custom-qty"
              type="number"
              min={1}
              value={requestedQuantity}
              onChange={(e) => setRequestedQuantity(parseInt(e.target.value, 10) || 1)}
              className="h-11"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="custom-unit" className="text-xs font-semibold block">
              Unit *
            </label>
            <Input
              id="custom-unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="Pack / Sack / Box"
              className="h-11"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="custom-ref-sku" className="text-xs font-semibold block">
              Reference SKU (Optional)
            </label>
            <Input
              id="custom-ref-sku"
              value={referenceSku}
              onChange={(e) => setReferenceSku(e.target.value)}
              placeholder="e.g. SKU-OIL-5L"
              className="h-11"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="custom-est-price" className="text-xs font-semibold block">
              Est. Unit Price (Optional)
            </label>
            <Input
              id="custom-est-price"
              type="number"
              min={0}
              value={estimatedUnitPrice}
              onChange={(e) => setEstimatedUnitPrice(e.target.value)}
              placeholder="BDT"
              className="h-11"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="custom-notes" className="text-xs font-medium text-muted-foreground block">
            Customer Notes (Optional)
          </label>
          <Input
            id="custom-notes"
            value={customerNotes}
            onChange={(e) => setCustomerNotes(e.target.value)}
            placeholder="Any additional notes..."
            className="h-10"
          />
        </div>

        <label className="flex items-center gap-2 text-xs font-medium cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={validateWithErp}
            onChange={(e) => setValidateWithErp(e.target.checked)}
          />
          Attempt ERP reference validation (if ERP is unavailable, capture safely in Degraded Mode)
        </label>

        {errorMsg && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={!draft.dealershipId || !title || !description || !specifications || isSubmitting}
            onClick={() => handleSubmit(false)}
            className="h-11 gap-2 flex-1"
          >
            <Save className="h-4 w-4" /> Save Draft
          </Button>
          <Button
            type="button"
            disabled={!draft.dealershipId || !title || !description || !specifications || isSubmitting}
            onClick={() => handleSubmit(true)}
            className="h-11 gap-2 flex-1 font-semibold"
          >
            <Send className="h-4 w-4" />
            {isSubmitting ? "Submitting..." : "Submit Custom Order"}
          </Button>
        </div>
      </div>
    </div>
  );
}
