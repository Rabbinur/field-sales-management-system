import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

/**
 * Shared base RTK Query API instance for Field Sales Management System.
 * All feature modules must inject endpoints into this base API via baseApi.injectEndpoints().
 */
export const baseApi = createApi({
  reducerPath: "api",
  baseQuery: fetchBaseQuery({
    baseUrl: typeof window !== "undefined" ? "/api" : "http://localhost/api",
    credentials: "include",
    prepareHeaders: (headers) => {
      // Ensure JSON headers for mutating requests
      if (!headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      return headers;
    },
  }),
  tagTypes: [
    "Auth",
    "Product",
    "Category",
    "CatalogSync",
    "ERPConfig",
    "ERPHealth",
    "Outbox",
    "Outlet",
    "Beat",
    "Route",
    "Visit",
    "SalesRep",
    "Dealership",
    "Order",
    "OrderSummary",
    "PreOrder",
    "PreOrderSummary",
    "CustomOrder",
    "CustomOrderSummary",
    "ERPStatus",
    "Reconciliation",
    "ReconciliationSummary",
    "ReconciliationRun",
    "Target",
    "TargetAchievement",
    "Analytics",
    "Notification",
    "NotificationCount",
    "NotificationPreference",
    "AuditLog",
    "ERPCustomer",
    "ERPOrder",
    "ERPCollection",
  ],
  endpoints: () => ({}),
});
