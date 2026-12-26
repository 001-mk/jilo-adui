import { useSelector } from "react-redux";
import type { RootState } from "../types/auth";

const EMPTY: string[] = [];
/** The signed-in account's permissions (platform ones for staff, store.* for sellers), from /auth/me. */
export const usePermissions = () => useSelector((s: RootState) => s.auth_slice.value.permissions ?? EMPTY);
/** True when the account has any one of the given permissions. The API enforces the same rule. */
export const useCan = (...perms: string[]) => { const mine = usePermissions(); return perms.some((p) => mine.includes(p)); };
/** @deprecated Pass the permission the page needs. Kept for pages that only change platform data. */
export const useCanManage = (perm = "products.moderate") => useCan(perm);
/** Moderating reviews, comments and questions. */
export const useCanModerate = () => useCan("content.moderate");
export const useIsVendor = () => useSelector((s: RootState) => s.auth_slice.value.role) === "vendor";

/** Rupee input for amounts the API stores in paise. */
export const toPaise = (rupees?: number | null) => (rupees === undefined || rupees === null ? undefined : Math.round(rupees * 100));
export const toRupees = (paise?: number | null) => (paise === undefined || paise === null ? undefined : paise / 100);
