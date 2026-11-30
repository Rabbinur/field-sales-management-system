"use client";

import * as React from "react";
import { useAppSelector } from "@/store/hooks";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Store, Calendar, Navigation, MapPin, Building2 } from "lucide-react";
import { OutletsTab } from "./outlets-tab";
import { BeatsTab } from "./beats-tab";
import { RoutesTab } from "./routes-tab";
import { VisitsTab } from "./visits-tab";

export function FieldOperationsView() {
  const currentUser = useAppSelector((state) => state.ui.currentUser);
  const [activeTab, setActiveTab] = React.useState("outlets");
  const [selectedDealershipId, setSelectedDealershipId] = React.useState<string>("all");
  const [dealershipsList, setDealershipsList] = React.useState<Array<{ id: string; name: string }>>([]);

  const isMotherAdmin = currentUser?.role === "MOTHER_COMPANY_ADMIN";
  const isDealershipAdmin = currentUser?.role === "DEALERSHIP_ADMIN";
  const canManage = isMotherAdmin || isDealershipAdmin;

  // Fetch authorized dealerships on mount and when user context changes
  React.useEffect(() => {
    const fetchDealerships = async () => {
      try {
        const res = await fetch("/api/dealerships?limit=100");
        const data = await res.json();
        if (data.success && Array.isArray(data.dealerships)) {
          const list = data.dealerships.map((d: any) => ({
            id: d.dealershipId,
            name: `${d.name} (${d.code})`,
          }));
          setDealershipsList(list);
          if (currentUser?.dealershipId) {
            setSelectedDealershipId(currentUser.dealershipId);
          } else if (list.length > 0 && selectedDealershipId === "all") {
            setSelectedDealershipId("all");
          }
        }
      } catch {
        // Non-blocking
      }
    };

    fetchDealerships();
  }, [currentUser, selectedDealershipId]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <div className="p-2 bg-blue-600/20 text-blue-400 rounded-lg">
              <MapPin className="w-6 h-6" />
            </div>
            Field Operations & Territory Dispatch
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage retail customer outlets, recurring beat assignments, delivery routes, and live field visit logs.
          </p>
        </div>

        {/* Mother Company Admin Dealership Switcher */}
        {isMotherAdmin && dealershipsList.length > 0 && (
          <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 p-2 rounded-xl">
            <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={selectedDealershipId}
              onChange={(e) => setSelectedDealershipId(e.target.value)}
              className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none cursor-pointer pr-4"
            >
              <option value="all" className="bg-slate-900 text-slate-200">
                All Authorized Hubs
              </option>
              {dealershipsList.map((d) => (
                <option key={d.id} value={d.id} className="bg-slate-900 text-slate-200">
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Main Tabbed Interface */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="bg-slate-900 border border-slate-800 p-1 rounded-xl">
          <TabsTrigger
            value="outlets"
            className="flex items-center gap-2 data-[state=active]:bg-blue-600 data-[state=active]:text-white text-slate-400"
          >
            <Store className="w-4 h-4" />
            Outlets & Stores
          </TabsTrigger>
          <TabsTrigger
            value="beats"
            className="flex items-center gap-2 data-[state=active]:bg-indigo-600 data-[state=active]:text-white text-slate-400"
          >
            <Calendar className="w-4 h-4" />
            Beats
          </TabsTrigger>
          <TabsTrigger
            value="routes"
            className="flex items-center gap-2 data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-400"
          >
            <Navigation className="w-4 h-4" />
            Routes & Sequencing
          </TabsTrigger>
          <TabsTrigger
            value="visits"
            className="flex items-center gap-2 data-[state=active]:bg-amber-600 data-[state=active]:text-white text-slate-400"
          >
            <MapPin className="w-4 h-4" />
            Field Visits
          </TabsTrigger>
        </TabsList>

        <TabsContent value="outlets">
          <OutletsTab
            dealershipId={selectedDealershipId}
            dealershipsList={dealershipsList}
            canManage={canManage}
          />
        </TabsContent>

        <TabsContent value="beats">
          <BeatsTab
            dealershipId={selectedDealershipId}
            dealershipsList={dealershipsList}
            canManage={canManage}
          />
        </TabsContent>

        <TabsContent value="routes">
          <RoutesTab
            dealershipId={selectedDealershipId}
            dealershipsList={dealershipsList}
            canManage={canManage}
          />
        </TabsContent>

        <TabsContent value="visits">
          <VisitsTab
            dealershipId={selectedDealershipId}
            dealershipsList={dealershipsList}
            canManage={canManage}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
