import type {PermissionCode} from "./permissions";
export type TenantNavAccess={owner:boolean;permissions:readonly string[]};
const permissionByPath:Record<string,PermissionCode>={
 "/dashboard/orders/new":"orders.manage","/dashboard/orders":"orders.view","/dashboard/scheduling":"orders.view","/dashboard/operations":"orders.view",
 "/dashboard/dispatch":"drivers.manage","/dashboard/deliveries":"drivers.view","/dashboard/deliveries/packing-list":"drivers.view","/dashboard/deliveries/print-invoices":"orders.view","/dashboard/deliveries/print-contracts":"orders.view","/dashboard/deliveries/product-status-report":"inventory.view","/dashboard/deliveries/product-attention-report":"inventory.view","/dashboard/deliveries/truck-tracker":"drivers.view",
 "/dashboard/warehouse":"inventory.manage","/dashboard/returns":"inventory.manage","/dashboard/inventory":"inventory.view","/dashboard/inventory/new":"inventory.manage","/dashboard/inventory/packages":"inventory.view","/dashboard/inventory/bulk-pricing":"inventory.manage","/dashboard/categories":"inventory.view",
 "/dashboard/customers":"customers.view","/dashboard/customers/new":"customers.manage","/dashboard/do-not-rent":"do_not_rent.manage","/dashboard/inquiries":"customers.view","/dashboard/rainchecks":"customers.manage","/dashboard/coupons":"coupons.manage",
 "/dashboard/website":"pages.manage","/dashboard/pages":"pages.manage","/dashboard/reports":"reports.view","/dashboard/reports/overview":"reports.view","/dashboard/analytics":"reports.view",
 "/dashboard/marketing":"customers.message","/dashboard/marketing/campaigns":"customers.message","/dashboard/marketing/audiences":"customers.message","/dashboard/automations":"customers.message",
 "/dashboard/tasks":"orders.view","/dashboard/workforce":"staff.manage",
};
const always=new Set(["/dashboard","/dashboard/training","/dashboard/sessions","/dashboard/help"]);
// Visibility is only a navigation aid. Server route authorization is unchanged.
export function tenantToolVisible(href:string,access:TenantNavAccess,ownerOnly=false){
 if(!href.startsWith("/dashboard"))return false;
 if(access.owner)return true;
 if(ownerOnly)return false;
 const path=href.split(/[?#]/)[0];
 if(path==="/dashboard/orders/new")return ["orders.manage","inventory.view"].every(code=>access.permissions.includes(code))&&(href.includes("mode=price")||access.permissions.includes("customers.view"));
 if(path==="/dashboard/reports/order-review")return ["reports.view","orders.view"].every(code=>access.permissions.includes(code));
 if(path==="/dashboard/operations")return ["orders.view","inventory.view","drivers.view","customers.view","reports.view","do_not_rent.manage"].every(code=>access.permissions.includes(code));
 return always.has(path)||Boolean(permissionByPath[path]&&access.permissions.includes(permissionByPath[path]));
}
