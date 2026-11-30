"use client";

import * as React from "react";
import { useAppSelector } from "@/store/hooks";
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

interface CreateOutletDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (newOutlet: OutletDTO) => void;
  defaultDealershipId?: string;
  dealershipsList?: Array<{ id: string; name: string }>;
}

export function CreateOutletDialog({
  open,
  onOpenChange,
  onSuccess,
  defaultDealershipId,
  dealershipsList = [],
}: CreateOutletDialogProps) {
  const currentUser = useAppSelector((state) => state.ui.currentUser);

  const [dealerships, setDealerships] = React.useState<Array<{ id: string; name: string }>>(dealershipsList);
  const [dealershipId, setDealershipId] = React.useState<string>(
    (defaultDealershipId && defaultDealershipId !== "all" ? defaultDealershipId : null) ||
    currentUser?.dealershipId ||
    (dealershipsList.length > 0 ? dealershipsList[0].id : "")
  );

  const [name, setName] = React.useState("");
  const [outletCode, setOutletCode] = React.useState("");
  const [ownerName, setOwnerName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [latitude, setLatitude] = React.useState("");
  const [longitude, setLongitude] = React.useState("");
  const [assignedSrId, setAssignedSrId] = React.useState("");

  const [availableSrs, setAvailableSrs] = React.useState<Array<{ id: string; name: string }>>([]);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Sync or fetch dealerships
  React.useEffect(() => {
    if (dealershipsList.length > 0) {
      setDealerships(dealershipsList);
      if (!dealershipId || dealershipId === "all") {
        setDealershipId(defaultDealershipId && defaultDealershipId !== "all" ? defaultDealershipId : dealershipsList[0].id);
      }
    } else {
      fetch("/api/dealerships?limit=100")
        .then((r) => r.json())
        .then((d) => {
          if (d.success && Array.isArray(d.dealerships)) {
            const list = d.dealerships.map((dealer: any) => ({
              id: dealer.dealershipId,
              name: `${dealer.name} (${dealer.code})`,
            }));
            setDealerships(list);
            if (!dealershipId || dealershipId === "all") {
              setDealershipId(list[0]?.id || "dlr-1");
            }
          }
        })
        .catch(() => {});
    }
  }, [dealershipsList, dealershipId, defaultDealershipId]);

  // Sync selected dealership when opened or list updates
  React.useEffect(() => {
    if (open) {
      const activeList = dealerships.length > 0 ? dealerships : dealershipsList;
      const activeDealership =
        (defaultDealershipId && defaultDealershipId !== "all" ? defaultDealershipId : null) ||
        currentUser?.dealershipId ||
        (activeList.length > 0 ? activeList[0].id : "dlr-1");
      if (activeDealership) {
        setDealershipId(activeDealership);
      }
    }
  }, [open, defaultDealershipId, currentUser, dealershipsList, dealerships]);

  // Fetch available SRs for this dealership
  React.useEffect(() => {
    if (!dealershipId || dealershipId === "all") return;
    const fetchSrs = async () => {
      try {
        const res = await fetch(`/api/sales-reps?dealershipId=${encodeURIComponent(dealershipId)}`);
        const data = await res.json();
        if (data.success && Array.isArray(data.salesReps)) {
          setAvailableSrs(data.salesReps);
        }
      } catch {
        // Non-blocking
      }
    };
    fetchSrs();
  }, [dealershipId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const activeList = dealerships.length > 0 ? dealerships : dealershipsList;
    const targetDealership =
      (dealershipId && dealershipId !== "all" ? dealershipId : null) ||
      (defaultDealershipId && defaultDealershipId !== "all" ? defaultDealershipId : null) ||
      currentUser?.dealershipId ||
      (activeList.length > 0 ? activeList[0].id : "dlr-1");

    if (!name.trim() || !outletCode.trim() || !ownerName.trim() || !phone.trim() || !address.trim()) {
      setErrorMessage("Please fill in all mandatory fields.");
      return;
    }

    if (!targetDealership) {
      setErrorMessage("Please select a target dealership.");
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
        dealershipId: targetDealership,
        status: "ACTIVE",
      };

      if (email.trim()) payload.email = email.trim();
      if (assignedSrId.trim()) payload.assignedSrId = assignedSrId.trim();
      if (latitude.trim() && !isNaN(Number(latitude))) payload.latitude = Number(latitude);
      if (longitude.trim() && !isNaN(Number(longitude))) payload.longitude = Number(longitude);

      const res = await fetch("/api/outlets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to create outlet.");
      }

      onSuccess(data.outlet);
      onOpenChange(false);

      // Reset form
      setName("");
      setOutletCode("");
      setOwnerName("");
      setPhone("");
      setEmail("");
      setAddress("");
      setLatitude("");
      setLongitude("");
      setAssignedSrId("");
    } catch (err: any) {
      setErrorMessage(err.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isMotherAdmin = currentUser?.role === "MOTHER_COMPANY_ADMIN";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-500/10 text-blue-500 rounded-lg">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle>Register Retail Outlet</DialogTitle>
              <DialogDescription>
                Add a new customer store or retail partner to the distribution network.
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

          {/* Dealership Selector (Mother Admin only) */}
          {isMotherAdmin && (dealerships.length > 0 || dealershipsList.length > 0) && (
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Assigned Dealership *
              </label>
              <select
                value={dealershipId && dealershipId !== "all" ? dealershipId : (dealerships.length > 0 ? dealerships[0].id : "")}
                onChange={(e) => setDealershipId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {(dealerships.length > 0 ? dealerships : dealershipsList).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Outlet Name *
              </label>
              <Input
                placeholder="e.g. Al-Madina General Store"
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
                placeholder="e.g. OUT-DHK-001"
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
                placeholder="e.g. Mohammad Rafiq"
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
                placeholder="e.g. +8801712345678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Email Address (Optional)
              </label>
              <Input
                type="email"
                placeholder="store@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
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
              Full Physical Address *
            </label>
            <Input
              placeholder="e.g. 142/A Mirpur Road, Dhanmondi, Dhaka"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Latitude (Optional)
              </label>
              <Input
                type="number"
                step="any"
                placeholder="23.8103"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Longitude (Optional)
              </label>
              <Input
                type="number"
                step="any"
                placeholder="90.4125"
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
            <Button
              type="submit"
              data-testid="submit-create-outlet"
              disabled={isSubmitting}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Registering...
                </>
              ) : (
                "Register Outlet"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
