import { apiGet, apiPatch, apiPost } from "./auth";
export type Page<T> = { items: T[]; total: number; page: number; limit: number; totalPages: number };
export type VendorStatus = "pending" | "approved" | "rejected" | "suspended";
export interface Vendor { id: string; storeName: string; slug: string; contactEmail: string; contactPhone: string; logoUrl?: string; status: VendorStatus; statusReason?: string; commissionRate: number; createdAt: string; address?: { city?: string; state?: string; country?: string } }
export interface StaffUser { id: string; email: string; firstName: string; lastName?: string; role: "support" | "admin" | "super_admin"; status: "active" | "suspended" | "deleted"; lastLoginAt?: string; createdAt: string }
export interface AdminDashboard { periodDays: number; orders: number; gmv: number; ordersByStatus: Record<string, number>; customers: number; newCustomers: number; vendors: { active: number; pendingApproval: number }; productsPendingReview: number; queues?: { vendorsPending: number; productsPending: number; enquiriesNew: number; commentsPending: number }; topVendors: { vendorId: string; storeName: string; sales: number; commission: number }[]; recentOrders: { id: string; orderNumber: string; status: string; paymentStatus: string; grandTotal: number; createdAt: string }[] }
export interface VendorDashboard { periodDays: number; orders: number; sales: number; earnings: number; ordersByStatus: Record<string, number>; ordersToFulfil: number; productsByStatus: Record<string, number>; lowStock: unknown[]; balance: { available?: number; pending?: number } | number }
export interface FinanceSummary { period: { from: string; to: string }; orders: { count: number; gmv: number; codGmv: number }; onlinePaymentsCaptured: number; refunds: { processed: number; pending: number; failedCount: number }; delivered: { count: number; sales: number; commission: number; platformDiscounts: number; vendorEarnings: number; netRevenue: number }; payouts: { paid: number; inProgress: number; failedCount: number }; vendorPayablesNow: number }

export const marketplaceApi = {
  dashboard: (vendor: boolean, days = 30) => apiGet<AdminDashboard | VendorDashboard>(vendor ? "/vendor/dashboard" : "/admin/dashboard", { days }),
  vendors: (params: Record<string, unknown>) => apiGet<Page<Vendor>>("/admin/vendors", params),
  approveVendor: (id: string) => apiPatch<Vendor>(`/admin/vendors/${id}/approve`),
  rejectVendor: (id: string, reason: string) => apiPatch<Vendor>(`/admin/vendors/${id}/reject`, { reason }),
  suspendVendor: (id: string, reason: string) => apiPatch<Vendor>(`/admin/vendors/${id}/suspend`, { reason }),
  setCommission: (id: string, commissionRate: number) => apiPatch<Vendor>(`/admin/vendors/${id}/commission`, { commissionRate }),
  staff: (params: Record<string, unknown>) => apiGet<Page<StaffUser>>("/admin/users", params),
  createStaff: (data: { email: string; firstName: string; lastName?: string; role: "support" | "admin" | "super_admin"; password: string }) => apiPost<StaffUser>("/admin/users/staff", data),
  setUserStatus: (id: string, status: "active" | "suspended") => apiPatch<StaffUser>(`/admin/users/${id}/status`, { status }),
  financeSummary: (params?: Record<string, unknown>) => apiGet<FinanceSummary>("/admin/finance/summary", params),
  payouts: (params: Record<string, unknown>) => apiGet<Page<Record<string, unknown>>>("/admin/finance/payouts", params),
};
