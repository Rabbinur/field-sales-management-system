"use client";

import React, { useState } from "react";
import { ERPConfigDTO } from "@/types/erp/config";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Save, KeyRound, Check, AlertCircle } from "lucide-react";

interface ERPConfigFormProps {
  config: ERPConfigDTO;
  onSaved: () => void;
}

export function ERPConfigForm({ config, onSaved }: ERPConfigFormProps) {
  const [baseUrl, setBaseUrl] = useState(config.baseUrl);
  const [syncInterval, setSyncInterval] = useState(config.syncIntervalMinutes);
  const [apiKey, setApiKey] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [syncProducts, setSyncProducts] = useState(config.syncProductsEnabled);
  const [syncCustomers, setSyncCustomers] = useState(config.syncCustomersEnabled);
  const [syncPrices, setSyncPrices] = useState(config.syncPricesEnabled);
  const [syncStock, setSyncStock] = useState(config.syncStockEnabled);
  const [realtimeOrders, setRealtimeOrders] = useState(config.realtimeOrdersEnabled);

  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    try {
      const payload: Record<string, unknown> = {
        baseUrl,
        syncIntervalMinutes: Number(syncInterval),
        syncProductsEnabled: syncProducts,
        syncCustomersEnabled: syncCustomers,
        syncPricesEnabled: syncPrices,
        syncStockEnabled: syncStock,
        realtimeOrdersEnabled: realtimeOrders,
      };

      if (apiKey.trim()) payload.apiKey = apiKey.trim();
      if (secretKey.trim()) payload.secretKey = secretKey.trim();

      const res = await fetch("/api/integrations/erp", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update ERP configuration");
      }

      setSuccessMsg("Configuration saved successfully.");
      setApiKey("");
      setSecretKey("");
      onSaved();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="border-slate-800 bg-slate-900/60 shadow-lg">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold text-white">Gateway & Connection Settings</CardTitle>
        <p className="text-xs text-slate-400">
          Configure ERP endpoints, background sync intervals, and cryptographic credentials
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-slate-300 font-medium">Gateway Base URL</label>
              <Input
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://erp.example.com/api/v1"
                className="bg-slate-800/80 border-slate-700 text-slate-200 text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-300 font-medium">Sync Interval (Minutes)</label>
              <Input
                type="number"
                min={5}
                max={1440}
                value={syncInterval}
                onChange={(e) => setSyncInterval(Number(e.target.value))}
                className="bg-slate-800/80 border-slate-700 text-slate-200 text-xs"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-slate-300 font-medium flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-blue-400" />
                API Client Key
              </label>
              <Input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={config.hasCredentials ? "•••••••••••••••• (Leave blank to keep existing)" : "Enter API key"}
                className="bg-slate-800/80 border-slate-700 text-slate-200 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-300 font-medium flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-blue-400" />
                API Secret Key
              </label>
              <Input
                type="password"
                value={secretKey}
                onChange={(e) => setSecretKey(e.target.value)}
                placeholder={config.hasCredentials ? "•••••••••••••••• (Leave blank to keep existing)" : "Enter Secret key"}
                className="bg-slate-800/80 border-slate-700 text-slate-200 text-xs"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800">
            <span className="text-slate-300 font-medium block mb-2">Automated Synchronization Flags</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncProducts}
                  onChange={(e) => setSyncProducts(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-0"
                />
                Sync Products
              </label>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncCustomers}
                  onChange={(e) => setSyncCustomers(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-0"
                />
                Sync Customers
              </label>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncPrices}
                  onChange={(e) => setSyncPrices(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-0"
                />
                Sync Prices
              </label>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncStock}
                  onChange={(e) => setSyncStock(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-0"
                />
                Sync Stock
              </label>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={realtimeOrders}
                  onChange={(e) => setRealtimeOrders(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-0"
                />
                Real-Time Orders
              </label>
            </div>
          </div>

          {successMsg && (
            <div className="p-2.5 rounded-md bg-emerald-950/30 border border-emerald-800/40 text-emerald-300 flex items-center gap-2">
              <Check className="h-4 w-4 text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-md bg-rose-950/30 border border-rose-800/40 text-rose-300 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <Button
              type="submit"
              disabled={saving}
              className="bg-blue-600 hover:bg-blue-700 text-white gap-2"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Settings"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
