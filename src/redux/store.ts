import { configureStore } from "@reduxjs/toolkit";
import auth_slice from "./auth.slice";

export const store = configureStore({
  reducer: { auth_slice },
});

export type AppDispatch = typeof store.dispatch;
