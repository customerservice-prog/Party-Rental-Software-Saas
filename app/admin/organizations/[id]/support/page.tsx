import {requirePlatformAdmin,getPlatformAdminAccess} from "@/lib/admin";
import SupportWorkspace from "./SupportWorkspace";
export default async function TenantSupportPage({params:paramsPromise}:{params:Promise<{id:string}>}){
 const session=await requirePlatformAdmin("support"),role=await getPlatformAdminAccess((session.user as {id:string}).id);
 const params=await paramsPromise;if(!role)return null;
 return <SupportWorkspace key={params.id} organizationId={params.id} role={role}/>;
}
