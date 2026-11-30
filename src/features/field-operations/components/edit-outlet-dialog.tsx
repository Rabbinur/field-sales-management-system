"use client";

import * as React from "react";
import { OutletDTO } from "@/types/field-operations";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Store, AlertCircle } from "lucide-react";

interface EditOutletDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  outlet: OutletDTO | null;
  onSuccess: (updated: OutletDTO) => void;
}

export function EditOutletDialog({
  open,
  onOpenChange,
  outlet,
  onSuccess,
}: EditOutletDialogProps) {
  const [name, setName] = React.useState("");
  const [outletCode, setOutletCode] = React.useState("");
  const [ownerName, setOwnerName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [latitude, setLatitude] = React.useState("");
  const [longitude, setLongitude] = React.useState("");
  const [assignedSrId, setAssignedSrId] = React.useState("");
  const [status, setStatus] = React.useState<"ACTIVE" | "INACTIVE">("ACTIVE");

  const [availableSrs, setAvailableSrs] = React.useState<Array<{ id: string; name: string }>>([]);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (outlet) {
      setName(outlet.name || "");
      setOutletCode(outlet.outletCode || "");
      setOwnerName(outlet.ownerName || "");
      setPhone(outlet.phone || "");
      setEmail(outlet.email || "");
      setAddress(outlet.address || "");
      setLatitude(outlet.latitude !== undefined && outlet.latitude !== null ? String(outlet.latitude) : "");
      setLongitude(outlet.longitude !== undefined && outlet.longitude !== null ? String(outlet.longitude) : "");
      setAssignedSrId(outlet.assignedSrId || "");
      setStatus(outlet.status || "ACTIVE");
      setErrorMessage(null);

      // Fetch available SRs for this outlet's dealership
      fetch(`/api/sales-reps?dealershipId=${encodeURIComponent(outlet.dealershipId)}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.success && Array.isArray(data.salesReps)) {
            setAvailableSrs(data.salesReps);
          }
        })
        .catch(() => {});
    }
  }, [outlet]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outlet) return;
    setErrorMessage(null);

    if (!name.trim() || !outletCode.trim() || !ownerName.trim() || !phone.trim() || !address.trim()) {
      setErrorMessage("Please fill in all mandatory fields.");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload: Record<string, any> = {
        name: name.trim(),
        outletCode: outletCode.trim().toUpperCase(),
        ownerName: ownerName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        status,
        email: email.trim() || undefined,
        assignedSrId: assignedSrId.trim() || undefined,
        latitude: latitude.trim() && !isNaN(Number(latitude)) ? Number(latitude) : null,
        longitude: longitude.trim() && !isNaN(Number(longitude)) ? Number(longitude) : null,
      };

      const res = await fetch(`/api/outlets/${outlet.outletId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update outlet.");
      }

      onSuccess(data.outlet);
      onOpenChange(false);
    } catch (err: any) {
      setErrorMessage(err.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!outlet) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-500/10 text-blue-500 rounded-lg">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle>Edit Retail Outlet</DialogTitle>
              <DialogDescription>
                Update outlet credentials, contact details, or assigned Sales Representative.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {errorMessage && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-lg flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Outlet Name *
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Outlet Code *
              </label>
              <Input
                value={outletCode}
                onChange={(e) => setOutletCode(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Owner / Contact Person *
              </label>
              <Input
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Phone Number *
              </label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Assigned Sales Rep
              </label>
              <select
                value={assignedSrId}
                onChange={(e) => setAssignedSrId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">-- Unassigned --</option>
                {availableSrs.map((sr) => (
                  <option key={sr.id} value={sr.id}>
                    {sr.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
              Email Address
            </label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
              Full Physical Address *
            </label>
            <Input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Latitude
              </label>
              <Input
                type="number"
                step="any"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Longitude
              </label>
              <Input
                type="number"
                step="any"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter className="pt-4 border-t border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} className="bg-blue-600 hover:bg-blue-700">
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
