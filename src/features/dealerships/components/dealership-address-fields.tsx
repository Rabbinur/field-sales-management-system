"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";

interface DealershipAddressFieldsProps {
  address: string;
  city: string;
  district: string;
  region: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  disabled?: boolean;
  testIdPrefix?: string;
}

export function DealershipAddressFields({
  address,
  city,
  district,
  region,
  onChange,
  disabled,
  testIdPrefix,
}: DealershipAddressFieldsProps) {
  const p = testIdPrefix ? `${testIdPrefix}-` : "";

  return (
    <div className="pt-2 border-t border-border/60">
      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
        Location & Jurisdiction
      </h4>
      <div className="space-y-3">
        <div>
          <label className="text-xs font-semibold text-slate-700 block mb-1">
            Physical Address *
          </label>
          <Input
            name="address"
            value={address}
            onChange={onChange}
            placeholder="Street / Warehouse / Plot address"
            required
            disabled={disabled}
            className="h-9 text-xs"
            data-testid={`input-${p}address`}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              City *
            </label>
            <Input
              name="city"
              value={city}
              onChange={onChange}
              placeholder="e.g. Sylhet"
              required
              disabled={disabled}
              className="h-9 text-xs"
              data-testid={`input-${p}city`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              District *
            </label>
            <Input
              name="district"
              value={district}
              onChange={onChange}
              placeholder="e.g. Sylhet"
              required
              disabled={disabled}
              className="h-9 text-xs"
              data-testid={`input-${p}district`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Region *
            </label>
            <Input
              name="region"
              value={region}
              onChange={onChange}
              placeholder="e.g. North-East"
              required
              disabled={disabled}
              className="h-9 text-xs"
              data-testid={`input-${p}region`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
