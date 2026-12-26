import { vendorPortalApi } from "../../api/admin";
import { CouponManager } from "../coupons/Coupons";

export default function StoreCoupons() {
  return <CouponManager api={vendorPortalApi.coupons} scope="store" canManage copy={{ kicker: "Seller Hub", title: "Store coupons", description: "Discount codes that apply only to your products. You fund the discount; your earnings are reduced by it." }} />;
}
