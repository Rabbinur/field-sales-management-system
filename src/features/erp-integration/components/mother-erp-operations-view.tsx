"use client";

import React, { useState } from "react";
import {
  useSearchErpCustomersQuery,
  useCreateErpCustomerMutation,
  useListErpOrdersQuery,
  useCancelErpOrderMutation,
  useListErpCollectionsQuery,
  useRecordErpCollectionMutation,
  useVerifyErpCollectionMutation,
  useCheckErpHealthMutation,
} from "@/redux";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { Activity, Users, ShoppingBag, Banknote, RefreshCw } from "lucide-react";

type TabKey = "customers" | "orders" | "collections";

export function MotherERPOperationsView() {
  const [tab, setTab] = useState<TabKey>("customers");
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Customer form state
  const [custName, setCustName] = useState("");
  const [shopName, setShopName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");

  // Collection form state
  const [colCustomerId, setColCustomerId] = useState("");
  const [colOrderId, setColOrderId] = useState("");
  const [colAmount, setColAmount] = useState("");
  const [colNotes, setColNotes] = useState("");

  const customersQ = useSearchErpCustomersQuery({ search, limit: 25 }, { skip: tab !== "customers" });
  const ordersQ = useListErpOrdersQuery({ limit: 25 }, { skip: tab !== "orders" });
  const collectionsQ = useListErpCollectionsQuery({}, { skip: tab !== "collections" });

  const [createCustomer, { isLoading: creatingCustomer }] = useCreateErpCustomerMutation();
  const [cancelOrder, { isLoading: cancellingOrder }] = useCancelErpOrderMutation();
  const [recordCollection, { isLoading: recordingCol }] = useRecordErpCollectionMutation();
  const [verifyCollection, { isLoading: verifyingCol }] = useVerifyErpCollectionMutation();
  const [checkHealth, { data: healthData, isLoading: checkingHealth }] = useCheckErpHealthMutation();

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await createCustomer({ name: custName, shopName, phone, address }).unwrap();
      setFeedback(`Mother ERP Customer saved (${res.customer?.customerCode || res.data?.customerCode})`);
      setCustName("");
      setShopName("");
      setPhone("");
      setAddress("");
    } catch (err: any) {
      setErrorMsg(err?.data?.error || "Failed to create customer in Mother ERP.");
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    const reason = window.prompt("Enter cancellation reason (required):");
    if (!reason || reason.trim().length < 3) return;
    setFeedback(null);
    setErrorMsg(null);
    try {
      await cancelOrder({ id: orderId, reason: reason.trim() }).unwrap();
      setFeedback(`Order ${orderId} cancelled and stock reservations released.`);
    } catch (err: any) {
      setErrorMsg(err?.data?.error || "Failed to cancel ERP order.");
    }
  };

  const handleRecordCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setErrorMsg(null);
    try {
      const idempotencyKey = `col-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await recordCollection({
        customerId: colCustomerId || undefined,
        orderId: colOrderId || undefined,
        amount: Number(colAmount),
        paymentMethod: "cash",
        notes: colNotes || undefined,
        idempotencyKey,
      }).unwrap();
      setFeedback(`Cash collection ${res.data?.collectionId || ""} recorded (status: ${res.data?.status || "pending_verification"}).`);
      setColAmount("");
      setColNotes("");
    } catch (err: any) {
      setErrorMsg(err?.data?.error || "Failed to record collection in Mother ERP.");
    }
  };

  const handleVerify = async (collectionId: string) => {
    setFeedback(null);
    setErrorMsg(null);
    try {
      await verifyCollection({ id: collectionId }).unwrap();
      setFeedback(`Collection ${collectionId} verified and settled to ledger.`);
    } catch (err: any) {
      setErrorMsg(err?.data?.error || "Failed to verify collection.");
    }
  };

  const customers = customersQ.data?.data || customersQ.data?.items || [];
  const orders = ordersQ.data?.data?.orders || ordersQ.data?.data?.items || (Array.isArray(ordersQ.data?.data) ? ordersQ.data.data : []);
  const collections = Array.isArray(collectionsQ.data?.data) ? collectionsQ.data.data : [];

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Mother ERP Live Operations</h1>
          <p className="text-sm text-slate-400">
            Authoritative customers, stock-reserved orders, and cash collections synced directly with Mother Company ERP.
          </p>
        </div>
        <Button variant="outline" onClick={() => checkHealth()} disabled={checkingHealth}>
          <Activity className="h-4 w-4 mr-2" />
          {checkingHealth ? "Checking..." : "Test ERP Health"}
        </Button>
      </div>

      {healthData?.health && (
        <Card className="p-3 bg-slate-900/60 border-slate-800 text-xs text-slate-200 flex items-center justify-between">
          <span>
            Status: <strong>{healthData.health.status}</strong> ({healthData.health.providerType})
          </span>
          <span>Latency: {healthData.health.latencyMs}ms</span>
        </Card>
      )}

      {feedback && (
        <div className="p-3 rounded-lg bg-emerald-950/50 border border-emerald-700 text-emerald-200 text-sm">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-700 text-rose-200 text-sm">
          {errorMsg}
        </div>
      )}

      <div className="flex gap-2">
        <Button variant={tab === "customers" ? "default" : "outline"} onClick={() => setTab("customers")}>
          <Users className="h-4 w-4 mr-2" /> Customers
        </Button>
        <Button variant={tab === "orders" ? "default" : "outline"} onClick={() => setTab("orders")}>
          <ShoppingBag className="h-4 w-4 mr-2" /> ERP Orders
        </Button>
        <Button variant={tab === "collections" ? "default" : "outline"} onClick={() => setTab("collections")}>
          <Banknote className="h-4 w-4 mr-2" /> Collections
        </Button>
      </div>

      {tab === "customers" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="p-4 bg-slate-900/60 border-slate-800 space-y-3">
            <h2 className="font-semibold text-slate-100">Register / Link Customer</h2>
            <form onSubmit={handleCreateCustomer} className="space-y-3">
              <Input placeholder="Contact Name" value={custName} onChange={(e) => setCustName(e.target.value)} required />
              <Input placeholder="Shop / Business Name" value={shopName} onChange={(e) => setShopName(e.target.value)} required />
              <Input placeholder="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} required />
              <Input placeholder="Address (optional)" value={address} onChange={(e) => setAddress(e.target.value)} />
              <Button type="submit" disabled={creatingCustomer} className="w-full">
                {creatingCustomer ? "Saving to Mother ERP..." : "Save Customer"}
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-2 p-4 bg-slate-900/60 border-slate-800 space-y-4">
            <div className="flex gap-2">
              <Input
                placeholder="Search Mother ERP customers by name, shop, phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Button variant="outline" onClick={() => customersQ.refetch()}>
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
            {customersQ.isLoading ? (
              <LoadingState message="Loading customers from Mother ERP..." />
            ) : customersQ.error ? (
              <ErrorState title="Mother ERP Disconnected" message="Unable to load customers from Mother ERP." onRetry={customersQ.refetch} />
            ) : customers.length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">No matching customers found in Mother ERP.</p>
            ) : (
              <div className="divide-y divide-slate-800">
                {customers.map((c: any) => (
                  <div key={c.externalId || c.id} className="py-3 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium text-slate-100">{c.businessName || c.shopName}</p>
                      <p className="text-xs text-slate-400">{c.contactName || c.name} · {c.phone} · {c.customerCode}</p>
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {c.creditStatus || c.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "orders" && (
        <Card className="p-4 bg-slate-900/60 border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-100">Authoritative Mother ERP Orders</h2>
            <Button variant="outline" size="sm" onClick={() => ordersQ.refetch()}>
              <RefreshCw className="h-4 w-4 mr-1" /> Refresh
            </Button>
          </div>
          {ordersQ.isLoading ? (
            <LoadingState message="Loading orders from Mother ERP..." />
          ) : ordersQ.error ? (
            <ErrorState title="Mother ERP Disconnected" message="Unable to load orders from Mother ERP." onRetry={ordersQ.refetch} />
          ) : orders.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">No ERP orders found for this dealership.</p>
          ) : (
            <div className="divide-y divide-slate-800">
              {orders.map((o: any) => {
                const oid = o.orderId || o._id;
                const status = o.status || o.orderStatus;
                return (
                  <div key={oid} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                    <div>
                      <p className="font-medium text-slate-100">{o.orderNumber}</p>
                      <p className="text-xs text-slate-400">
                        Total: BDT {o.grandTotal ?? o.orderTotal} · Status: {status} · Delivery: {o.deliveryStatus || "pending"}
                      </p>
                    </div>
                    {status !== "cancelled" && status !== "delivered" && status !== "fulfilled" && (
                      <Button variant="destructive" size="sm" disabled={cancellingOrder} onClick={() => handleCancelOrder(oid)}>
                        Cancel Order
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {tab === "collections" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="p-4 bg-slate-900/60 border-slate-800 space-y-3">
            <h2 className="font-semibold text-slate-100">Record Cash Collection</h2>
            <form onSubmit={handleRecordCollection} className="space-y-3">
              <Input placeholder="Customer ID (optional if Order ID set)" value={colCustomerId} onChange={(e) => setColCustomerId(e.target.value)} />
              <Input placeholder="Order ID (optional if Customer ID set)" value={colOrderId} onChange={(e) => setColOrderId(e.target.value)} />
              <Input type="number" step="0.01" placeholder="Amount (BDT)" value={colAmount} onChange={(e) => setColAmount(e.target.value)} required />
              <Input placeholder="Notes (optional)" value={colNotes} onChange={(e) => setColNotes(e.target.value)} />
              <Button type="submit" disabled={recordingCol} className="w-full">
                {recordingCol ? "Submitting..." : "Submit Cash Collection"}
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-2 p-4 bg-slate-900/60 border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-100">Collection History & Verification</h2>
              <Button variant="outline" size="sm" onClick={() => collectionsQ.refetch()}>
                <RefreshCw className="h-4 w-4 mr-1" /> Refresh
              </Button>
            </div>
            {collectionsQ.isLoading ? (
              <LoadingState message="Loading collections from Mother ERP..." />
            ) : collectionsQ.error ? (
              <ErrorState title="Mother ERP Disconnected" message="Unable to load collections from Mother ERP." onRetry={collectionsQ.refetch} />
            ) : collections.length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">No cash collections recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-800">
                {collections.map((c: any) => (
                  <div key={c.collectionId} className="py-3 flex items-center justify-between gap-2 text-sm">
                    <div>
                      <p className="font-medium text-slate-100">{c.collectionId} · BDT {c.amount}</p>
                      <p className="text-xs text-slate-400">
                        Method: {c.paymentMethod} · Status: {c.status} · Collector: {c.collectorRole}
                      </p>
                    </div>
                    {c.status === "pending_verification" && (
                      <Button size="sm" disabled={verifyingCol} onClick={() => handleVerify(c.collectionId)}>
                        Verify
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
