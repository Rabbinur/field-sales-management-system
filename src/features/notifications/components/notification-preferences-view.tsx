"use client";

import * as React from "react";
import Link from "next/link";
import {
  useGetNotificationPreferencesQuery,
  useUpdateNotificationPreferencesMutation,
} from "@/redux";
import type { NotificationCategory } from "@/types/notifications-audit";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/loading-state";
import { ArrowLeft, CheckCircle2 } from "lucide-react";

const CATEGORIES: Array<{ id: NotificationCategory; label: string }> = [
  { id: "ORDERS", label: "Regular Orders" },
  { id: "PRE_ORDERS", label: "Pre-Orders" },
  { id: "CUSTOM_ORDERS", label: "Custom Orders" },
  { id: "FIELD_OPERATIONS", label: "Field Operations" },
  { id: "ERP", label: "ERP Integration" },
  { id: "RECONCILIATION", label: "Reconciliation" },
  { id: "TARGETS", label: "Targets & Milestones" },
  { id: "SYSTEM", label: "System Notices" },
  { id: "SECURITY", label: "Security Alerts (Always Enabled)" },
];

export function NotificationPreferencesView() {
  const { data, isLoading } = useGetNotificationPreferencesQuery();
  const [updatePrefs, { isLoading: saving }] = useUpdateNotificationPreferencesMutation();
  const [enabledCategories, setEnabledCategories] = React.useState<NotificationCategory[]>([]);
  const [inAppEnabled, setInAppEnabled] = React.useState(true);
  const [savedMsg, setSavedMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (data?.preferences) {
      setInAppEnabled(data.preferences.inAppEnabled);
      setEnabledCategories(data.preferences.enabledCategories);
    }
  }, [data]);

  if (isLoading) return <LoadingState message="Loading notification preferences..." />;

  const toggleCategory = (cat: NotificationCategory) => {
    if (cat === "SECURITY") return;
    setEnabledCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleSave = async () => {
    setSavedMsg(null);
    await updatePrefs({ inAppEnabled, enabledCategories }).unwrap();
    setSavedMsg("Notification preferences saved.");
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="outline" size="icon">
          <Link href="/notifications">
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-xl font-bold text-white">In-App Notification Preferences</h1>
          <p className="text-xs text-slate-400">Configure which operational categories appear in your inbox.</p>
        </div>
      </div>

      {savedMsg && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {savedMsg}
        </div>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <label className="flex items-center justify-between text-sm font-semibold text-white pb-3 border-b border-slate-800">
          <span>Enable In-App Notifications</span>
          <input
            type="checkbox"
            checked={inAppEnabled}
            onChange={(e) => setInAppEnabled(e.target.checked)}
            className="h-4 w-4"
          />
        </label>

        <div className="space-y-2.5">
          {CATEGORIES.map((c) => (
            <label key={c.id} className="flex items-center justify-between text-xs text-slate-300">
              <span>{c.label}</span>
              <input
                type="checkbox"
                checked={c.id === "SECURITY" || enabledCategories.includes(c.id)}
                disabled={c.id === "SECURITY"}
                onChange={() => toggleCategory(c.id)}
                className="h-4 w-4"
              />
            </label>
          ))}
        </div>

        <Button onClick={() => void handleSave()} disabled={saving} className="bg-blue-600 hover:bg-blue-700 text-xs">
          {saving ? "Saving..." : "Save Preferences"}
        </Button>
      </div>
    </div>
  );
}
