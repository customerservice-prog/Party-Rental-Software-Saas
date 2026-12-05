// Direct assignments are additive. Removing one never overrides a plan/global grant.
export function flagTargets(value:unknown):string[]{return Array.isArray(value)?value.filter((v):v is string=>typeof v==="string"):[]}
export function setDirectTenantGrant(value:unknown,organizationId:string,enabled:boolean){
 const targets=flagTargets(value);
 return enabled?[...new Set([...targets,organizationId])]:targets.filter(v=>v!==organizationId);
}
export function tenantFlagState(flag:{enabledGlobally:boolean;planTiers:unknown;organizationIds:unknown},organizationId:string,planTier:string){
 const direct=flagTargets(flag.organizationIds).includes(organizationId),plan=flagTargets(flag.planTiers).includes(planTier),global=flag.enabledGlobally;
 return {direct,plan,global,enabled:direct||plan||global};
}
