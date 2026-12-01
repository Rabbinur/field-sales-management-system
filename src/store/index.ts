import { configureStore } from "@reduxjs/toolkit";
import uiReducer from "./ui-slice";
import orderCartReducer from "@/features/orders/store/cart-slice";
import { baseApi } from "@/lib/api/base-api";

export const makeStore = () => {
  return configureStore({
    reducer: {
      ui: uiReducer,
      orderCart: orderCartReducer,
      [baseApi.reducerPath]: baseApi.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware),
  });
};

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
