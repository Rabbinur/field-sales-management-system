import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export interface CartItem {
  sku: string;
  name: string;
  unit: string;
  quantity: number;
  displayedUnitPrice: number;
  currency: string;
}

export interface OrderCartState {
  dealershipId: string;
  items: CartItem[];
  notes: string;
  draftUuid: string;
}

function createDraftUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const initialState: OrderCartState = {
  dealershipId: "",
  items: [],
  notes: "",
  draftUuid: createDraftUuid(),
};

const orderCartSlice = createSlice({
  name: "orderCart",
  initialState,
  reducers: {
    setDealershipId(state, action: PayloadAction<string>) {
      state.dealershipId = action.payload;
      state.draftUuid = createDraftUuid();
    },
    addCartItem(state, action: PayloadAction<CartItem>) {
      const incoming = action.payload;
      const existing = state.items.find((i) => i.sku === incoming.sku);
      if (existing) {
        existing.quantity += incoming.quantity;
        existing.displayedUnitPrice = incoming.displayedUnitPrice;
      } else {
        state.items.push(incoming);
      }
      state.draftUuid = createDraftUuid();
    },
    updateCartItemQuantity(
      state,
      action: PayloadAction<{ sku: string; quantity: number }>
    ) {
      const target = state.items.find((i) => i.sku === action.payload.sku);
      if (target) {
        if (action.payload.quantity <= 0) {
          state.items = state.items.filter((i) => i.sku !== action.payload.sku);
        } else {
          target.quantity = Math.floor(action.payload.quantity);
        }
        state.draftUuid = createDraftUuid();
      }
    },
    syncDisplayedPrices(
      state,
      action: PayloadAction<Array<{ sku: string; effectiveUnitPrice: number }>>
    ) {
      for (const upd of action.payload) {
        const target = state.items.find((i) => i.sku === upd.sku);
        if (target) {
          target.displayedUnitPrice = upd.effectiveUnitPrice;
        }
      }
    },
    removeCartItem(state, action: PayloadAction<string>) {
      state.items = state.items.filter((i) => i.sku !== action.payload);
      state.draftUuid = createDraftUuid();
    },
    setCartNotes(state, action: PayloadAction<string>) {
      state.notes = action.payload;
    },
    clearCart(state) {
      state.items = [];
      state.notes = "";
      state.draftUuid = createDraftUuid();
    },
  },
});

export const {
  setDealershipId,
  addCartItem,
  updateCartItemQuantity,
  syncDisplayedPrices,
  removeCartItem,
  setCartNotes,
  clearCart,
} = orderCartSlice.actions;

export default orderCartSlice.reducer;
