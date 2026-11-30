"use client";

import React from "react";
import { ERPConfigDTO } from "@/types/erp/config";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, Package, Users, DollarSign, Database, ShoppingCart } from "lucide-react";

interface ERPCapabilitiesCardProps {
  config: ERPConfigDTO;
}

export function ERPCapabilitiesCard({ config }: ERPCapabilitiesCardProps) {
  const capabilities = [
    {
      name: "Product Catalog Master",
      desc: "Synchronizes product SKUs, categories, and base pricing",
      enabled: config.syncProductsEnabled,
      icon: Package,
    },
    {
      name: "Customer & Credit Master",
      desc: "Validates customer account standing and credit limits",
      enabled: config.syncCustomersEnabled,
      icon: Users,
    },
    {
      name: "Pricing Engine Contract",
      desc: "Live tier discounts and bulk quantity pricing calculation",
      enabled: config.syncPricesEnabled,
      icon: DollarSign,
    },
    {
      name: "Warehouse Stock Availability",
      desc: "Real-time query for available vs reserved inventory",
      enabled: config.syncStockEnabled,
      icon: Database,
    },
    {
      name: "Real-Time Order Submission",
      desc: "Idempotent downstream order creation via outbox queue",
      enabled: config.realtimeOrdersEnabled,
      icon: ShoppingCart,
    },
  ];

  return (
    <Card className="border-slate-800 bg-slate-900/60 shadow-lg">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold text-white">Integration Capabilities & Contracts</CardTitle>
        <p className="text-xs text-slate-400">
          Standardized ERP provider interfaces implemented in Phase 5
        </p>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {capabilities.map((c, i) => {
            const Icon = c.icon;
            return (
              <div
                key={i}
                className="p-3 rounded-lg bg-slate-800/40 border border-slate-700/50 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-md bg-blue-500/10 text-blue-400">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-semibold text-slate-200">{c.name}</span>
                    </div>
                    {c.enabled ? (
                      <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[10px]">
                        Active
                      </Badge>
                    ) : (
                      <Badge className="bg-slate-500/10 text-slate-400 text-[10px]">Disabled</Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{c.desc}</p>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-700/40 flex items-center gap-1.5 text-[11px] text-emerald-400">
                  <Check className="h-3 w-3" />
                  <span>Typed Contract Implemented</span>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
