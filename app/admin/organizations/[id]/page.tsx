import {requirePlatformAdmin,getPlatformAdminAccess} from "@/lib/admin";
import {platformAllows} from "@/lib/platformCapabilities";
import OrganizationDetailWorkspace from "./OrganizationDetailWorkspace";
export default async function AdminOrganizationDetailPage(){
 const session=await requirePlatformAdmin("organizations");
 const role=await getPlatformAdminAccess((session.user as {id:string}).id);
 return <OrganizationDetailWorkspace role={role!} canManage={!!role&&platformAllows(role,"platform")} canSupport={!!role&&platformAllows(role,"support")} canBill={!!role&&platformAllows(role,"billing")}/>;
}
