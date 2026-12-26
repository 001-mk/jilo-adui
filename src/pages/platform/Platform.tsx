import { useQuery } from "@tanstack/react-query";
import { Alert, Descriptions, Skeleton, Tag } from "../../ui";
import { FiCheckCircle, FiCloud, FiCreditCard, FiLock } from "react-icons/fi";
import { money, opsApi } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { PageHero } from "../../components/ui";

const yesNo = (on: boolean, good = true) => <Tag color={on === good ? "green" : "red"}>{on ? "On" : "Off"}</Tag>;
const ready = (on: boolean) => <Tag color={on ? "green" : "orange"}>{on ? "Configured" : "Not configured"}</Tag>;

/** Read-only view of the server's configuration. Values come from the API environment and change only on redeploy. */
export default function Platform() {
  const query = useQuery({ queryKey: ["platform"], queryFn: opsApi.platform });
  const p = query.data;
  const integrationsReady = p ? [p.integrations.email, p.integrations.razorpay, p.integrations.razorpayWebhook, p.integrations.razorpayX, p.integrations.storage].filter(Boolean).length : 0;
  const securityReady = p ? [p.security.mfaRequiredForMoney, p.security.turnstileEnabled, p.security.cloudflareOnly].filter(Boolean).length : 0;
  return (
    <div className="modern-page operations-page platform-page">
      <PageHero kicker="Super admin" title="Platform settings" description="How the marketplace is configured right now. These values are set in the API environment (.env) and take effect after a restart." />
      {query.isError && <Alert className="page-alert" type="error" showIcon message={getAuthError(query.error)} />}
      {query.isLoading || !p ? <Skeleton active paragraph={{ rows: 12 }} /> : (
        <div style={{ display: "grid", gap: 17 }}>
          <section className="catalog-summary-grid"><article><span><FiCheckCircle /></span><div><small>Environment</small><strong className="config-word">{p.environment}</strong><em>{p.appName}</em></div></article><article><span><FiLock /></span><div><small>Security controls</small><strong>{securityReady}/3</strong><em>Recommended controls enabled</em></div></article><article><span><FiCloud /></span><div><small>Integrations ready</small><strong>{integrationsReady}/5</strong><em>External services configured</em></div></article><article><span><FiCreditCard /></span><div><small>Default commission</small><strong>{p.commerce.defaultCommissionRate}%</strong><em>{p.commerce.currency} marketplace</em></div></article></section>
          {p.environment === "production" && !p.security.mfaRequiredForMoney && <Alert type="warning" showIcon message="Finance actions do not require two-factor authentication. Set MFA_REQUIRED_FOR_MONEY=true." />}
          {!p.integrations.razorpay && <Alert type="warning" showIcon message="Online payments are not configured (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET). Only cash on delivery works." />}
          <article className="panel"><div className="panel-heading"><div><span>Commerce</span><h3>Pricing, orders & payouts</h3></div></div>
            <Descriptions bordered size="small" column={{ xs: 1, md: 2 }} items={[
              { label: "Currency", children: p.commerce.currency }, { label: "Prices include tax", children: yesNo(p.commerce.pricesIncludeTax) },
              { label: "Flat shipping fee", children: p.commerce.shippingFlatFee ? money(p.commerce.shippingFlatFee) : "Free" }, { label: "Free shipping from", children: p.commerce.freeShippingThreshold ? money(p.commerce.freeShippingThreshold) : "—" },
              { label: "Default commission", children: `${p.commerce.defaultCommissionRate}%` }, { label: "Products need approval", children: yesNo(p.commerce.productRequiresApproval) },
              { label: "Unpaid orders expire after", children: `${p.commerce.paymentTimeoutMinutes} minutes` }, { label: "Earnings hold period", children: `${p.commerce.payoutHoldDays} days` },
              { label: "Minimum payout", children: money(p.commerce.payoutMinAmount) },
            ]} />
          </article>
          <article className="panel"><div className="panel-heading"><div><span>Security</span><h3>Sign-in & sessions</h3></div></div>
            <Descriptions bordered size="small" column={{ xs: 1, md: 2 }} items={[
              { label: "Access token lifetime", children: `${p.security.accessTokenMinutes} minutes` }, { label: "Session lifetime", children: `${p.security.refreshTokenDays} days` },
              { label: "Lockout after", children: `${p.security.loginMaxAttempts} failed attempts` }, { label: "Lockout duration", children: `${p.security.loginLockMinutes} minutes` },
              { label: "2FA required for money", children: yesNo(p.security.mfaRequiredForMoney) }, { label: "Bot protection (Turnstile)", children: yesNo(p.security.turnstileEnabled) },
              { label: "Cloudflare-only traffic", children: yesNo(p.security.cloudflareOnly) }, { label: "Allowed web origins", children: p.corsOrigins.join(", ") || "—" },
            ]} />
          </article>
          <article className="panel"><div className="panel-heading"><div><span>Integrations</span><h3>Connected services</h3></div></div>
            <Descriptions bordered size="small" column={{ xs: 1, md: 2 }} items={[
              { label: "Email (Resend)", children: ready(p.integrations.email) }, { label: "Sender", children: p.integrations.emailFrom || "—" },
              { label: "Razorpay payments", children: ready(p.integrations.razorpay) }, { label: "Razorpay webhook", children: ready(p.integrations.razorpayWebhook) },
              { label: "RazorpayX payouts", children: ready(p.integrations.razorpayX) }, { label: "Courier", children: p.integrations.courier === "shiprocket" ? "Shiprocket" : "Manual (sellers enter tracking)" },
              { label: "Image storage (R2)", children: ready(p.integrations.storage) }, { label: "Admin alert emails", children: p.integrations.adminAlertEmails.join(", ") || "—" },
            ]} />
          </article>
          <article className="panel"><div className="panel-heading"><div><span>Deployment</span><h3>Environment</h3></div></div>
            <Descriptions bordered size="small" column={{ xs: 1, md: 2 }} items={[{ label: "App name", children: p.appName }, { label: "Environment", children: <Tag>{p.environment}</Tag> }, { label: "Storefront URL", children: p.webAppUrl }, { label: "Max upload", children: `${Math.round(p.uploadMaxBytes / 1024 / 1024)} MB` }]} />
          </article>
        </div>
      )}
    </div>
  );
}
