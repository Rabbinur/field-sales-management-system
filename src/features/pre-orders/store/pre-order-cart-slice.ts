import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export interface PreOrderCartItem {
  sku: string;
  productName: string;
  unit: string;
  requestedQuantity: number;
  unitPrice: number;
  currency: string;
}

export interface PreOrderCartState {
  dealershipId: string;
  items: PreOrderCartItem[];
  notes: string;
  expectedAvailabilityDate: string;
  draftUuid: string;
}

function newDraftUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pre-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const initialState: PreOrderCartState = {
  dealershipId: "",
  items: [],
  notes: "",
  expectedAvailabilityDate: "",
  draftUuid: newDraftUuid(),
};

const preOrderCartSlice = createSlice({
  name: "preOrderCart",
  initialState,
  reducers: {
    setPreOrderDealershipId(state, action: PayloadAction<string>) {
      state.dealershipId = action.payload;
      state.draftUuid = newDraftUuid();
    },
    addPreOrderItem(state, action: PayloadAction<PreOrderCartItem>) {
      const incoming = action.payload;
      const existing = state.items.find((i) => i.sku === incoming.sku);
      if (existing) {
        existing.requestedQuantity += incoming.requestedQuantity;
      } else {
        state.items.push(incoming);
      }
      state.draftUuid = newDraftUuid();
    },
    updatePreOrderItemQty(
      state,
      action: PayloadAction<{ sku: string; requestedQuantity: number }>
    ) {
      const target = state.items.find((i) => i.sku === action.payload.sku);
      if (target) {
        if (action.payload.requestedQuantity <= 0) {
          state.items = state.items.filter((i) => i.sku !== action.payload.sku);
        } else {
          target.requestedQuantity = Math.floor(action.payload.requestedQuantity);
        }
        state.draftUuid = newDraftUuid();
      }
    },
    removePreOrderItem(state, action: PayloadAction<string>) {
      state.items = state.items.filter((i) => i.sku !== action.payload);
      state.draftUuid = newDraftUuid();
    },
    setPreOrderNotes(state, action: PayloadAction<string>) {
      state.notes = action.payload;
    },
    setExpectedAvailabilityDate(state, action: PayloadAction<string>) {
      state.expectedAvailabilityDate = action.payload;
    },
    clearPreOrderCart(state) {
      state.items = [];
      state.notes = "";
      state.expectedAvailabilityDate = "";
      state.draftUuid = newDraftUuid();
    },
  },
});

export const {
  setPreOrderDealershipId,
  addPreOrderItem,
  updatePreOrderItemQty,
  removePreOrderItem,
  setPreOrderNotes,
  setExpectedAvailabilityDate,
  clearPreOrderCart,
} = preOrderCartSlice.actions;

export default preOrderCartSlice.reducer;
