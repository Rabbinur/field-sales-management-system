import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export interface CustomOrderDraftState {
  dealershipId: string;
  draftUuid: string;
}

function createDraftUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `cus-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const initialState: CustomOrderDraftState = {
  dealershipId: "",
  draftUuid: createDraftUuid(),
};

const customOrderDraftSlice = createSlice({
  name: "customOrderDraft",
  initialState,
  reducers: {
    setCustomOrderDealershipId(state, action: PayloadAction<string>) {
      state.dealershipId = action.payload;
      state.draftUuid = createDraftUuid();
    },
    resetCustomOrderDraft(state) {
      state.draftUuid = createDraftUuid();
    },
  },
});

export const { setCustomOrderDealershipId, resetCustomOrderDraft } =
  customOrderDraftSlice.actions;

export default customOrderDraftSlice.reducer;
