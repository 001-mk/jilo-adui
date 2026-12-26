/* global __BUILD_TIME__ */
import { APP_NAME } from "./app";

/** Details about this deployment, shown in the sidebar footer and the "About this workspace" panel. */
export const PROJECT = {
  name: APP_NAME,
  environment: import.meta.env.MODE === "production" ? "Production" : import.meta.env.MODE === "development" ? "Development" : import.meta.env.MODE,
  isProduction: import.meta.env.PROD,
  apiUrl: (import.meta.env.VITE_API_BASE_URL || "").replace(/["']/g, "").replace(/\/+$/, ""),
  storefrontUrl: (import.meta.env.VITE_STOREFRONT_URL || "").replace(/\/+$/, ""),
  builtAt: typeof __BUILD_TIME__ === "string" ? __BUILD_TIME__ : "",
};
