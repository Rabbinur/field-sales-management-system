"use client";

import * as React from "react";
import { VisitDTO } from "@/types/field-operations";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, MapPin, Navigation, AlertCircle } from "lucide-react";
import { useOfflineSync } from "@/features/offline/hooks/use-offline-sync";
import { performOfflineCheckIn } from "@/lib/offline/operations/field-actions";

interface SrCheckInDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visit: VisitDTO | null;
  onSuccess: (updated: VisitDTO) => void;
}

export function SrCheckInDialog({
  open,
  onOpenChange,
  visit,
  onSuccess,
}: SrCheckInDialogProps) {
  const { db, user, triggerSync } = useOfflineSync();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [gpsCoordinates, setGpsCoordinates] = React.useState<{
    latitude: number | null;
    longitude: number | null;
    accuracy: number | null;
  }>({ latitude: null, longitude: null, accuracy: null });
  const [isLocating, setIsLocating] = React.useState(false);

  // Capture GPS coordinates on open if available
  React.useEffect(() => {
    if (open && typeof window !== "undefined" && "geolocation" in navigator) {
      setIsLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGpsCoordinates({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          });
          setIsLocating(false);
        },
        () => {
          // Geolocation denied or unavailable; proceed without GPS
          setIsLocating(false);
        },
        { timeout: 8000, enableHighAccuracy: true }
      );
    }
  }, [open]);

  const handleCheckIn = async () => {
    if (!visit) return;
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      if (db) {
        const updated = await performOfflineCheckIn(db, {
          userId: user.id,
          visitId: visit.visitId,
          latitude: gpsCoordinates.latitude,
          longitude: gpsCoordinates.longitude,
          accuracy: gpsCoordinates.accuracy,
        });
        onSuccess({
          ...visit,
          status: "IN_PROGRESS",
          checkIn: {
            timestamp: updated.checkInTimestamp,
            latitude: updated.checkInLatitude,
            longitude: updated.checkInLongitude,
            accuracy: updated.checkInAccuracy,
            verified: updated.checkInLatitude !== null,
          },
        });
        onOpenChange(false);
        void triggerSync();
        return;
      }

      const res = await fetch(`/api/visits/${visit.visitId}/check-in`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude: gpsCoordinates.latitude,
          longitude: gpsCoordinates.longitude,
          accuracy: gpsCoordinates.accuracy,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to check in to visit.");
      }

      onSuccess(data.visit);
      onOpenChange(false);
    } catch (err: any) {
      setErrorMessage(err.message || "An unexpected error occurred during check-in.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!visit) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm w-[92vw] p-5 rounded-2xl bg-slate-900 border-slate-800">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <div className="p-2 bg-blue-500/10 text-blue-400 rounded-lg">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-white">Confirm Check-In</DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                Record your physical arrival at this customer outlet.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3 py-2">
          {errorMessage && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-lg flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1.5">
            <div className="text-xs text-slate-400 font-medium">Target Outlet:</div>
            <div className="text-sm font-semibold text-white">{visit.outletName || "Outlet"}</div>
            <div className="text-xs text-slate-400">{visit.outletAddress || visit.outletCode}</div>
          </div>

          <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Navigation className="w-4 h-4 text-emerald-400" />
              <span className="text-slate-300">Device Location</span>
            </div>
            {isLocating ? (
              <span className="text-amber-400 flex items-center gap-1 text-[11px]">
                <Loader2 className="w-3 h-3 animate-spin" /> Detecting GPS...
              </span>
            ) : gpsCoordinates.latitude ? (
              <span className="text-emerald-400 font-medium text-[11px]">GPS Acquired</span>
            ) : (
              <span className="text-slate-500 text-[11px]">GPS Unavailable</span>
            )}
          </div>
        </div>

        <DialogFooter className="pt-2 flex flex-col sm:flex-row gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
            className="w-full text-xs h-11"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleCheckIn}
            disabled={isSubmitting}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs h-11"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Checking In...
              </>
            ) : (
              "Confirm & Start Visit"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
