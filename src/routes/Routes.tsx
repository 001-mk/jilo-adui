import { lazy, Suspense, type ComponentType } from "react";
import { Navigate, createBrowserRouter } from "react-router-dom";
import Layout from "../components/Layout";
import ErrorPage from "../pages/system/ErrorPage";
import LoadingScreen from "../components/LoadingScreen";

const load = (factory: () => Promise<{ default: ComponentType }>) => {
  const Component = lazy(factory);
  return <Suspense fallback={<LoadingScreen />}><Component /></Suspense>;
};
const page = (factory: () => Promise<{ default: ComponentType }>) => {
  const Component = lazy(factory);
  return <Suspense fallback={<LoadingScreen fullscreen />}><Component /></Suspense>;
};

export const router = createBrowserRouter([
  // Sign-in: pick a portal, then each role signs in on its own page.
  { path: "/", element: page(() => import("../components/authentication/PortalChooser")), errorElement: <ErrorPage /> },
  { path: "/login", element: <Navigate to="/" replace /> },
  { path: "/login/:portal", element: page(() => import("../components/authentication/Login")), errorElement: <ErrorPage /> },
  { path: "/forgot-password", element: page(() => import("../components/authentication/Recoverpasssword")) },
  { path: "/recover_password", element: <Navigate to="/forgot-password" replace /> },
  { path: "/reset-password", element: page(() => import("../components/authentication/ResetPassword")) },
  { path: "/verify-email", element: page(() => import("../components/authentication/VerifyEmail")) },
  // Seller onboarding (customer accounts, before the store is approved).
  { path: "/vendor/apply", element: page(() => import("../pages/vendorportal/VendorApply")) },
  { path: "/vendor/application", element: page(() => import("../pages/vendorportal/VendorApplication")) },
  {
    element: <Layout />,
    errorElement: <ErrorPage />,
    children: [
      { path: "dashboard", element: load(() => import("../pages/dashboard/Dashboard")) },
      // Marketplace
      { path: "vendors", element: load(() => import("../pages/management/Vendors")) },
      { path: "orders", element: load(() => import("../pages/orders/Orders")) },
      { path: "analytics", element: load(() => import("../pages/analytics/Analytics")) },
      { path: "commission", element: load(() => import("../pages/commission/Commission")) },
      { path: "moderation", element: load(() => import("../pages/moderation/Moderation")) },
      { path: "store/bulk", element: load(() => import("../pages/store/BulkTools")) },
      { path: "store/team", element: load(() => import("../pages/store/StoreTeam")) },
      { path: "returns", element: load(() => import("../pages/returns/Returns")) },
      { path: "questions", element: load(() => import("../pages/questions/Questions")) },
      { path: "messages", element: load(() => import("../pages/messages/Messages")) },
      { path: "users", element: load(() => import("../pages/users/Users")) },
      { path: "users/:id", element: load(() => import("../pages/users/UserDetails")) },
      { path: "finance", element: load(() => import("../pages/finance/Finance")) },
      { path: "transactions", element: load(() => import("../pages/transactions/Transactions")) },
      { path: "inventory", element: load(() => import("../pages/inventory/Inventory")) },
      { path: "delivery", element: load(() => import("../pages/delivery/LocalDelivery")) },
      { path: "reports", element: load(() => import("../pages/reports/Reports")) },
      { path: "site", element: load(() => import("../pages/site/SiteSettings")) },
      { path: "contact-page", element: load(() => import("../pages/site/ContactPage")) },
      { path: "system", element: load(() => import("../pages/system/SystemHealth")) },
      { path: "ai", element: load(() => import("../pages/ai/AiCenter")) },
      { path: "flash-sales", element: load(() => import("../pages/flash/FlashSales")) },
      { path: "sponsored", element: load(() => import("../pages/ads/Sponsored")) },
      // Catalog
      { path: "product/all_product", element: load(() => import("../pages/products/Products")) },
      { path: "product/product_reviews", element: load(() => import("../pages/reviews/Reviews")) },
      { path: "categories", element: load(() => import("../pages/categories/Categories")) },
      { path: "catalog/requests", element: load(() => import("../pages/catalog/CatalogRequests")) },
      { path: "catalog/brands", element: load(() => import("../pages/catalog/Brands")) },
      { path: "catalog/attributes", element: load(() => import("../pages/catalog/Attributes")) },
      { path: "catalog/history", element: load(() => import("../pages/catalog/History")) },
      { path: "catalog/my-requests", element: load(() => import("../pages/catalog/MyRequests")) },
      // Request center & support
      { path: "request-center", element: load(() => import("../pages/requests/RequestCenter")) },
      { path: "request-center/requests", element: load(() => import("../pages/requests/SellerRequests")) },
      { path: "requests", element: load(() => import("../pages/requests/MyRequests")) },
      { path: "support", element: load(() => import("../pages/support/SupportTickets")) },
      // Promotions & content
      { path: "coupons", element: load(() => import("../pages/coupons/Coupons")) },
      { path: "banners", element: load(() => import("../pages/banners/Banners")) },
      { path: "blogs/all_blogs", element: load(() => import("../pages/blogs/Blogs")) },
      { path: "blogs/blog_coments", element: load(() => import("../pages/comments/BlogComments")) },
      // Support
      { path: "enquiries", element: load(() => import("../pages/enquiries/Enquiries")) },
      { path: "email-suppressions", element: load(() => import("../pages/support/EmailSuppressions")) },
      // Platform (super admin)
      { path: "staff", element: load(() => import("../pages/management/Staff")) },
      { path: "audit-log", element: load(() => import("../pages/platform/AuditLog")) },
      { path: "platform", element: load(() => import("../pages/platform/Platform")) },
      // Seller Hub
      { path: "store/profile", element: load(() => import("../pages/store/StoreProfile")) },
      { path: "store/shop", element: load(() => import("../pages/store/ShopDesign")) },
      { path: "store/coupons", element: load(() => import("../pages/store/StoreCoupons")) },
      { path: "store/reviews", element: load(() => import("../pages/store/StoreReviews")) },
      { path: "store/earnings", element: load(() => import("../pages/store/Earnings")) },
      { path: "settings", element: load(() => import("../pages/settings/Settings")) },
    ],
  },
  // Old bookmarks from the previous admin panel.
  { path: "/categories/*", element: <Navigate to="/categories" replace /> },
  { path: "/notifications", element: <Navigate to="/enquiries" replace /> },
  { path: "/admin_users", element: <Navigate to="/staff" replace /> },
  { path: "/order_explore", element: <Navigate to="/orders" replace /> },
  { path: "/404", element: <ErrorPage status={404} /> },
  { path: "*", element: <Navigate to="/404" replace /> },
]);
