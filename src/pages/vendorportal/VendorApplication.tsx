import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button, Descriptions, Result, Spin } from "../../ui";
import AuthShell from "../../components/authentication/AuthShell";
import { getAccount, logout } from "../../api/auth";
import { vendorPortalApi, type VendorDetail } from "../../api/admin";
import { PORTALS } from "../../config/portals";

/** Where an applicant lands while their store is waiting for (or was refused) approval. */
export default function VendorApplication() {
  const navigate = useNavigate();
  const [vendor, setVendor] = useState<VendorDetail | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    getAccount()
      .then(async (me) => {
        if (me.role === "vendor") { navigate("/login/vendor", { replace: true }); return; }
        setVendor(await vendorPortalApi.myApplication());
      })
      .catch(() => navigate("/vendor/apply", { replace: true }))
      .finally(() => setLoading(false));
  }, []);

  const status = vendor?.status;
  return (
    <AuthShell portal={PORTALS.vendor} eyebrow="Seller application" title={vendor?.storeName ?? "Your application"} description="We'll email you as soon as a decision is made."
      footer={<p className="auth-portal-switch"><button type="button" className="auth-text-button" onClick={async () => { await logout(); navigate("/login/vendor"); }}>Sign out</button></p>}>
      {loading || !vendor ? <Spin /> : (
        <>
          {status === "pending" && <Result status="info" title="Under review" subTitle="Our team is checking your store details. We will email you as soon as a decision is made." />}
          {status === "approved" && <Result status="success" title="Approved — welcome aboard!" subTitle="Sign in again to open your Seller Hub." extra={<Button type="primary" onClick={async () => { await logout(); navigate("/login/vendor"); }}>Go to Seller Hub</Button>} />}
          {status === "rejected" && <Result status="warning" title="Application not approved" subTitle={vendor.statusReason || "Contact support if you would like the decision reviewed."} extra={<Link to="/">Back</Link>} />}
          {status === "suspended" && <Result status="error" title="Store suspended" subTitle={vendor.statusReason || "Contact support for details."} />}
          <Descriptions size="small" column={1} bordered items={[
            { label: "Store", children: vendor.storeName }, { label: "Contact", children: `${vendor.contactEmail} · ${vendor.contactPhone}` },
            { label: "Pickup", children: [vendor.address?.line1, vendor.address?.city, vendor.address?.state, vendor.address?.postalCode].filter(Boolean).join(", ") },
            { label: "Applied", children: new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(vendor.createdAt)) },
          ]} />
        </>
      )}
    </AuthShell>
  );
}
