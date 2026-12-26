export const APP_NAME = import.meta.env.VITE_APP_NAME?.trim() || "Admin Portal";
export const APP_INITIAL = APP_NAME.charAt(0).toUpperCase();
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() || "";
