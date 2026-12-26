import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import type { AuthUser, UserRole } from "../types/auth";

const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim().replace(/["']/g, "").replace(/\/$/, "") || "http://localhost:4000/api/v1";
export const API_BASE = configuredBase.endsWith("/api/v1") ? configuredBase : `${configuredBase}/api/v1`;

export const authClient = axios.create({ baseURL: API_BASE, withCredentials: true, timeout: 15_000 });
let csrfToken: string | null = null;
let csrfRequest: Promise<string> | null = null;

const getCsrf = async () => {
  if (csrfToken) return csrfToken;
  // One request at a time: parallel mutations on first load share the same token.
  csrfRequest ??= authClient.get<{ csrfToken: string }>("/auth/csrf").then(({ data }) => (csrfToken = data.csrfToken)).finally(() => { csrfRequest = null; });
  return csrfRequest;
};

const SAFE_METHODS = new Set(["get", "head", "options"]);
// Endpoints that must never trigger a token refresh (they are the refresh flow, or run before a session exists).
const NO_REFRESH = ["/auth/csrf", "/auth/refresh", "/auth/login", "/auth/register", "/auth/verify-email", "/auth/logout", "/auth/forgot-password", "/auth/reset-password"];

authClient.interceptors.request.use(async (config) => {
  if (!SAFE_METHODS.has((config.method || "get").toLowerCase())) config.headers.set("x-csrf-token", await getCsrf());
  return config;
});

/** Fired on `window` when the API refuses to refresh the session (signed out elsewhere, expired, revoked). */
export const SESSION_EXPIRED_EVENT = "auth:session-expired";

type RetryConfig = InternalAxiosRequestConfig & { _retriedAuth?: boolean; _retriedCsrf?: boolean };
let refreshing: Promise<void> | null = null;
const refreshSession = () => (refreshing ??= authClient.post("/auth/refresh").then(() => undefined).catch((error) => {
  // Notify once per refresh, even when several requests were waiting for it.
  if (error?.response?.status === 401) {
    csrfToken = null;
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }
  throw error;
}).finally(() => { refreshing = null; }));

authClient.interceptors.response.use(undefined, async (error: AxiosError<{ message?: string | string[] }>) => {
  const config = error.config as RetryConfig | undefined;
  const status = error.response?.status;
  if (!config || config.signal?.aborted) throw error;
  const message = String(error.response?.data?.message ?? "");
  // The CSRF cookie was replaced (new login, cleared cookies): fetch a fresh token and replay once.
  if (status === 403 && /csrf/i.test(message) && !config._retriedCsrf) {
    csrfToken = null;
    config._retriedCsrf = true;
    return authClient(config);
  }
  // Access tokens are short-lived; the refresh cookie silently issues a new pair.
  if (status === 401 && !config._retriedAuth && !NO_REFRESH.some((path) => config.url?.startsWith(path))) {
    config._retriedAuth = true;
    await refreshSession();
    return authClient(config);
  }
  throw error;
});

const turnstile = (token?: string) => (token ? { headers: { "cf-turnstile-response": token } } : undefined);
export const apiGet = async <T>(url: string, params?: Record<string, unknown>) => (await authClient.get<T>(url, { params })).data;
export const apiPost = async <T>(url: string, data?: unknown) => (await authClient.post<T>(url, data)).data;
export const apiPatch = async <T>(url: string, data?: unknown) => (await authClient.patch<T>(url, data)).data;
export const apiPut = async <T>(url: string, data?: unknown) => (await authClient.put<T>(url, data)).data;
export const apiDelete = async <T = void>(url: string) => (await authClient.delete<T>(url)).data;

type BackendRole = "super_admin" | "admin" | "support" | "vendor" | "customer";
export type BackendUser = { id: string; email: string; firstName?: string; lastName?: string; role: BackendRole; avatarUrl?: string | null; mfaEnabledAt?: string | null; permissions?: string[]; staffRole?: AuthUser["staffRole"]; store?: AuthUser["store"] };
export type LoginResult = { user?: BackendUser; mfaRequired?: true; mfaToken?: string };

const roleMap: Partial<Record<BackendRole, UserRole>> = { super_admin: "superadmin", admin: "admin", support: "staff", vendor: "vendor" };
/** Panel role for an API role; customers (including sellers awaiting approval) have none. */
export const panelRole = (role: BackendRole): UserRole | null => Object.prototype.hasOwnProperty.call(roleMap, role) ? roleMap[role] ?? null : null;
class NoPanelAccessError extends Error {}

export function requiresSignIn(error: unknown) {
  const status = (error as AxiosError)?.response?.status;
  return error instanceof NoPanelAccessError || status === 401 || status === 403;
}

export const normalizeUser = (user: BackendUser): AuthUser => { const role = panelRole(user.role); if (!role) throw new NoPanelAccessError("This account does not have access to the admin portal."); return { _id: user.id, email: user.email, avatarUrl: user.avatarUrl ?? null, name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email, role, mfaEnabled: Boolean(user.mfaEnabledAt), permissions: user.permissions ?? [], staffRole: user.staffRole ?? null, store: user.store ?? null }; };

export const login = async (email: string, password: string, turnstileToken?: string) => (await authClient.post<LoginResult>("/auth/login", { email, password }, turnstile(turnstileToken))).data;
export const completeMfaLogin = async (mfaToken: string, code: string) => apiPost<{ user: BackendUser }>("/auth/login/mfa", { mfaToken, code });
export const getCurrentUser = async (signal?: AbortSignal) => normalizeUser((await authClient.get<BackendUser>("/auth/me", { signal })).data);
/** The signed-in account as the API returns it, whatever its role. */
export const getAccount = async () => apiGet<BackendUser & { emailVerifiedAt?: string | null }>("/auth/me");
export const register = async (data: { email: string; password: string; firstName: string; lastName?: string; phone?: string }, turnstileToken?: string) => (await authClient.post<{ user: BackendUser }>("/auth/register", data, turnstile(turnstileToken))).data;
export const resendVerification = async () => apiPost<void>("/auth/resend-verification");
export const forgotPassword = async (email: string, turnstileToken?: string) => (await authClient.post<{ message: string }>("/auth/forgot-password", { email }, turnstile(turnstileToken))).data;
export const resetPassword = async (token: string, password: string) => apiPost<void>("/auth/reset-password", { token, password });
export const logout = async () => { try { await apiPost<void>("/auth/logout"); } finally { csrfToken = null; } };

/** Worth retrying: no response (network/timeout) or the API said it is temporarily busy. */
export const isTransientError = (error: unknown) => {
  const status = (error as AxiosError)?.response?.status;
  return status === undefined || status === 502 || status === 503 || status === 504;
};

/** The API's request id for an error, for support/log lookups. */
export const getRequestId = (error: unknown) =>
  ((error as AxiosError<{ requestId?: string }>)?.response?.data?.requestId ?? (error as AxiosError)?.response?.headers?.["x-request-id"]) as string | undefined;

export const getAuthError = (error: unknown) => {
  const message = (error as AxiosError<{ message?: string | string[] }>)?.response?.data?.message;
  return Array.isArray(message) ? message[0] : message || (error instanceof Error ? error.message : "Unable to complete this request.");
};
export const verifyEmail = async (token: string) => apiPost<void>("/auth/verify-email", { token });
