import { configureStore } from "@reduxjs/toolkit";
import uiReducer from "./ui-slice";
import orderCartReducer from "@/features/orders/store/cart-slice";
import preOrderCartReducer from "@/features/pre-orders/store/pre-order-cart-slice";
import customOrderDraftReducer from "@/features/custom-orders/store/custom-order-draft-slice";
import offlineReducer from "@/features/offline/store/offline-slice";
import { baseApi } from "@/lib/api/base-api";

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
      getDefaultMiddleware().concat(baseApi.middleware),
  });
};

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
