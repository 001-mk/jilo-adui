
import React from "react";
import ReactDOM from "react-dom/client";

import "@fontsource-variable/inter";
import "./index.css";
import { Provider } from "react-redux";
import { store } from "./redux/store";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { isTransientError } from "./api/auth";

const isClientError = (error: unknown) => { const s = (error as { response?: { status?: number } })?.response?.status; return !!s && s >= 400 && s < 500; };

// Any successful change (approval, moderation, shipping…) can move the sidebar badge counts, so refresh them.
const queryClient: QueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000, gcTime: 5 * 60_000, refetchOnWindowFocus: false,
      // Busy server / network blips are worth retrying with backoff; 4xx answers will not change.
      retry: (failures, error) => failures < (isTransientError(error) ? 3 : 1) && !isClientError(error),
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    },
  },
  mutationCache: new MutationCache({ onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["nav-counts"] }); } }),
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Provider store={store}>
      <QueryClientProvider client={queryClient}><App /></QueryClientProvider>
    </Provider>
  </React.StrictMode>
);
