import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { AuthUser } from "../types/auth";

const auth_slice = createSlice({
  name: "auth_slice",
  initialState: { value: {} as AuthUser },
  reducers: {
    LOAD_AUTH_DATAS: (state, action: PayloadAction<AuthUser>) => {
      state.value = action.payload;
    },
  },
});

export const { LOAD_AUTH_DATAS } = auth_slice.actions;

export default auth_slice.reducer;
