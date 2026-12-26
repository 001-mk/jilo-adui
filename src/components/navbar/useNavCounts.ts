import { useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi, vendorApi } from "../../api/admin";
import { marketplaceApi, type AdminDashboard, type VendorDashboard } from "../../api/marketplace";
import { aiAdminApi, chatApi, questionsApi, returnsApi } from "../../api/commerce";
import type { BadgeKey } from "../../config/navigation";
import type { UserRole } from "../../types/auth";

const total = (p: Promise<{ total: number }>) => p.then((r) => r.total).catch(() => null);

/**
 * Work waiting for this role, refreshed every two minutes. Shared by the sidebar badges and the
 * dashboard queue tiles (same query key), so it is fetched once. Staff counts come from the
 * dashboard summary (the same cached query the dashboard page uses for 30 days), so opening the
 * panel costs one API call instead of five.
 */
export function useNavCounts(role?: UserRole) {
  const client = useQueryClient();
  // Same key/fetch as the dashboard page's 30-day view, so the two share one request.
  const summary = (vendor: boolean) => client.fetchQuery({ queryKey: ["dashboard", role, 30], queryFn: () => marketplaceApi.dashboard(vendor, 30), staleTime: 30_000 });
  return useQuery({
    queryKey: ["nav-counts", role],
    enabled: Boolean(role),
    refetchInterval: 120_000,
    staleTime: 60_000,
    queryFn: async (): Promise<Partial<Record<BadgeKey, number | null>>> => {
      if (role === "vendor") {
        const [dashboard, productsRejected, returnsWaiting, questionsWaiting, messagesUnread] = await Promise.all([
          summary(true).then((d) => (d as VendorDashboard).ordersToFulfil).catch(() => null),
          total(vendorApi.products.list({ status: "rejected", limit: 1 })),
          returnsApi.vendor.stats().then((s) => s.requested).catch(() => null),
          questionsApi.vendor.unanswered().then((r) => r.count).catch(() => null),
          chatApi.unread().then((r) => r.conversations).catch(() => null),
        ]);
        return { ordersToFulfil: dashboard, productsRejected, returnsWaiting, questionsWaiting, messagesUnread };
      }
      // A failure here (e.g. API busy) propagates so React Query retries with backoff instead of fanning out.
      const admin = (await summary(false)) as AdminDashboard;
      // Disputes and refunds someone must settle by hand.
      const [returnsWaiting, flagsOpen] = await Promise.all([
        returnsApi.admin.stats().then((s) => s.escalated + s.refundDue).catch(() => null),
        aiAdminApi.flagCount().then((r) => r.count).catch(() => null),
      ]);
      if (admin.queues) return { ...admin.queues, returnsWaiting, flagsOpen };
      // Older API without `queues`: fall back to one count request per queue.
      const [enquiriesNew, commentsPending, productsPending, vendorsPending] = await Promise.all([
        total(adminApi.enquiries.list({ status: "new", limit: 1 })),
        total(adminApi.comments.list({ status: "pending", limit: 1 })),
        total(adminApi.products.list({ status: "pending_review", limit: 1 })),
        total(marketplaceApi.vendors({ status: "pending", limit: 1 })),
      ]);
      return { enquiriesNew, commentsPending, productsPending, vendorsPending, returnsWaiting, flagsOpen };
    },
  });
}
