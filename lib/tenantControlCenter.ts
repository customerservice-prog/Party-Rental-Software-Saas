import {knownPlanCode,setupProgress} from "./adminReadiness";
export type TenantControlRecord={
 id:string;name:string;slug:string;status:string;planTier:string;trialEndsAt:Date|null;createdAt:Date;contactEmail:string|null;contactPhone:string|null;customDomain:string|null;
 website:{publishedAt:Date|null}|null;
 subscription:{status:string;planTier:string;billingInterval:string;currentPeriodEnd:Date|null}|null;
 _count:{users:number;items:number;customers:number;orders:number};
 users:{lastLoginAt:Date|null;forcePasswordReset:boolean}[];
};
export function tenantControlState(row:TenantControlRecord,now=Date.now()){
 const setup=setupProgress(row),subscription=row.subscription?.status||"no record",plan=knownPlanCode(row.subscription?.planTier||row.planTier);
 const suspended=row.status==="suspended",billingReview=["past_due","unpaid","trial_ended","canceled"].includes(subscription);
 const trialDays=subscription==="trialing"&&row.trialEndsAt?Math.ceil((row.trialEndsAt.getTime()-now)/86400000):null;
 const expiredTrial=trialDays!==null&&row.trialEndsAt!.getTime()<=now,trialSoon=trialDays!==null&&!expiredTrial&&trialDays<=7;
 const ownerMissing=row.users.length===0,ownerReady=row.users.some(u=>!u.forcePasswordReset),lastOwnerLogin=row.users.reduce<Date|null>((last,u)=>u.lastLoginAt&&(!last||u.lastLoginAt>last)?u.lastLoginAt:last,null);
 const needsSetup=setup.percent<100;
 const review=suspended||billingReview||expiredTrial||trialSoon||!ownerReady;
 const next=suspended?"Review account suspension":ownerMissing?"Assign an active owner":!ownerReady?"Owner must change temporary password":billingReview||expiredTrial?"Review subscription record":trialSoon?"Contact owner about trial":needsSetup?setup.next:"Core milestones recorded";
 return {...setup,subscription,plan,suspended,billingReview,expiredTrial,trialSoon,trialDays,ownerMissing,ownerReady,lastOwnerLogin,needsSetup,review,next};
}
export const CONTROL_FILTERS=["all","review","setup","trial","suspended","ready"] as const;
export type ControlFilter=typeof CONTROL_FILTERS[number];
export function matchesControlFilter(state:ReturnType<typeof tenantControlState>,filter:ControlFilter){
 return filter==="all"||filter==="review"&&state.review||filter==="setup"&&state.needsSetup||filter==="trial"&&state.subscription==="trialing"||filter==="suspended"&&state.suspended||filter==="ready"&&!state.needsSetup&&!state.review;
}
