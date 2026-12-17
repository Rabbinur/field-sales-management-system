import {
  configureStore,
  isFulfilled,
  isRejectedWithValue,
  type Middleware,
} from "@reduxjs/toolkit";
import uiReducer from "./ui-slice";
import orderCartReducer from "@/features/orders/store/cart-slice";
import preOrderCartReducer from "@/features/pre-orders/store/pre-order-cart-slice";
import customOrderDraftReducer from "@/features/custom-orders/store/custom-order-draft-slice";
import offlineReducer from "@/features/offline/store/offline-slice";
import { baseApi } from "@/lib/api/base-api";
import { toast } from "@/components/ui/toaster";

const SILENT_ENDPOINTS = new Set(["login", "logout", "checkErpHealth"]);

const rtkMutationToastMiddleware: Middleware = () => (next) => (action) => {
  const result = next(action);

  if (typeof window === "undefined") {
    return result;
  }

  const meta = (action as { meta?: { arg?: { type?: string; endpointName?: string } } })?.meta;
  const isMutation = meta?.arg?.type === "mutation";
  const endpointName = meta?.arg?.endpointName || "";

  if (!isMutation || SILENT_ENDPOINTS.has(endpointName)) {
    return result;
  }

  if (isFulfilled(action)) {
    const payload = action.payload as { success?: boolean; message?: string } | undefined;
    if (payload && payload.success !== false) {
      toast.success(payload.message || "Saved successfully");
    }
  } else if (isRejectedWithValue(action)) {
    const payload = action.payload as
      | { data?: { error?: string; message?: string }; error?: string }
      | undefined;
    const msg =
      payload?.data?.error || payload?.data?.message || payload?.error || "Operation failed";
    toast.error(msg);
  }

  return result;
};

export const makeStore = () => {
  return configureStore({
    reducer: {
      ui: uiReducer,
      orderCart: orderCartReducer,
      preOrderCart: preOrderCartReducer,
      customOrderDraft: customOrderDraftReducer,
      offline: offlineReducer,
      [baseApi.reducerPath]: baseApi.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware, rtkMutationToastMiddleware),
  });
};

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
