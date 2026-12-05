import { platformOrigins } from "@/lib/platformHosts";
// Explicit deployment origins support Railway TLS proxying without trusting
// client-supplied forwarded-host headers or arbitrary tenant domains.
export function isAdminRequestOriginAllowed(request:Request,config:Record<string,string|undefined>=process.env):boolean {
 const origin=request.headers.get('origin');if(!origin)return true;
 try{const parsed=new URL(origin);if(!['http:','https:'].includes(parsed.protocol)||parsed.origin!==origin)return false;
  if(new URL(request.url).origin===origin)return true;
  return platformOrigins(config).has(origin);
 }catch{return false;}
}
export const isAllowedAdminOrigin=isAdminRequestOriginAllowed;
