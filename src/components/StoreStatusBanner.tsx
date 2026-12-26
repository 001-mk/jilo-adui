import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Alert } from "../ui";
import { vendorRequestsApi } from "../api/requests";

/** Seller Hub: a suspended store sees why, and where to appeal, on every page. */
export default function StoreStatusBanner() {
  const { pathname } = useLocation();
  const q = useQuery({ queryKey: ["store-status"], queryFn: vendorRequestsApi.storeStatus, staleTime: 60_000, retry: false });
  const s = q.data;
  if (!s || s.status === "approved" || pathname === "/requests") return null;
  return <Alert className="store-status-banner" type="error" showIcon message={`Your store is ${s.status}`}
    description={<span>{s.statusReason || "Your products are hidden from the shop."}{" "}
      {s.openAppeal ? `Your appeal ${s.openAppeal} is being reviewed.` : s.isOwner ? <Link to="/requests?new=suspension_appeal">Appeal this decision</Link> : "Ask the store owner to appeal."}</span>} />;
}
