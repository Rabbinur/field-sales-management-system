"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";

interface OutletLocationFieldsProps {
  email: string;
  setEmail: (val: string) => void;
  assignedSrId: string;
  setAssignedSrId: (val: string) => void;
  availableSrs: Array<{ id: string; name: string }>;
  address: string;
  setAddress: (val: string) => void;
  latitude: string;
  setLatitude: (val: string) => void;
  longitude: string;
  setLongitude: (val: string) => void;
}

export function OutletLocationFields({
  email,
  setEmail,
  assignedSrId,
  setAssignedSrId,
  availableSrs,
  address,
  setAddress,
  latitude,
  setLatitude,
  longitude,
  setLongitude,
}: OutletLocationFieldsProps) {
  return (
    <>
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
    </>
  );
}
