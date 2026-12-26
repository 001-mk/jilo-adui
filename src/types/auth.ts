
export type UserRole = "superadmin" | "admin" | "staff" | "vendor";
export interface AuthUser { _id?: string; name?: string; email?: string; avatarUrl?: string | null; role?: UserRole; vendorId?: string; permissions?: string[]; mfaEnabled?: boolean; staffRole?: { id: string; name: string } | null; store?: { vendorId: string; role: "owner" | "manager" | "catalog" | "fulfilment" } | null; }
export interface RootState { auth_slice: { value: AuthUser }; }
