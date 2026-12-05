import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requirePlatformAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";
import { TRIAL_DAYS } from "@/lib/plans";
import { buildDefaultSections } from "@/lib/websiteSections";
import { tenantSlugProblem } from "@/lib/tenantSlug";

const schema=z.object({
  businessName:z.string().min(2),
  slug:z.string().min(3).regex(/^[a-z0-9-]+$/),
  contactEmail:z.string().email(),
  ownerName:z.string().min(2),
  username:z.string().min(3),
  password:z.string().min(12),
  planTier:z.enum(["starter","growth","pro","enterprise"]).default("starter"),
  trialDays:z.number().int().min(0).max(365).default(TRIAL_DAYS),
  // On by default: a password typed by a platform administrator is temporary.
  // The administrator may switch it off only for an owner account they will use themselves (e.g. test tenants).
  requirePasswordChange:z.boolean().default(true),
});

const DEFAULT_ROLES=[
  {name:"Manager",slug:"manager",permissions:["orders.view","orders.manage","orders.export","customers.view","customers.manage","customers.message","inventory.view","inventory.manage","drivers.view","drivers.manage","reports.view","coupons.manage"]},
  {name:"Front Desk",slug:"front-desk",permissions:["orders.view","orders.manage","customers.view","customers.manage","customers.message","inventory.view"]},
  {name:"Driver",slug:"driver",permissions:["orders.view","drivers.view"]},
];

export async function POST(req:NextRequest){
  const session=await requirePlatformAdmin('platform');
  const body=await req.json().catch(()=>({}));
  const parsed=schema.safeParse(body);
  if(!parsed.success)return NextResponse.json({error:"Check the organization, owner, and password fields.",details:parsed.error.flatten()},{status:400});
  const data=parsed.data;
  const slugProblem=tenantSlugProblem(data.slug);if(slugProblem)return NextResponse.json({error:"Tenant subdomain: "+slugProblem},{status:400});
  if(await prisma.organization.findUnique({where:{slug:data.slug}}))return NextResponse.json({error:"That tenant subdomain is already in use."},{status:409});

  const passwordHash=await bcrypt.hash(data.password,12);
  const trialEndsAt=new Date();
  trialEndsAt.setDate(trialEndsAt.getDate()+data.trialDays);

  const organization=await prisma.organization.create({
    data:{
      name:data.businessName,
      slug:data.slug,
      contactEmail:data.contactEmail,
      planTier:data.planTier,
      status:data.trialDays>0?"trial":"active",
      trialEndsAt:data.trialDays>0?trialEndsAt:null,
      users:{create:{name:data.ownerName,username:data.username,password:passwordHash,role:"owner",isActive:true,forcePasswordReset:data.requirePasswordChange}},
      website:{create:{draftSections:JSON.stringify(buildDefaultSections({name:data.businessName}))}},
      subscription:{create:{planTier:data.planTier,status:data.trialDays>0?"trialing":"active"}},
      tenantRoles:{create:DEFAULT_ROLES.map(r=>({...r,isSystem:true}))},
    },
  });

  await prisma.auditLog.create({data:{
    organizationId:organization.id,
    action:"platform.tenant.created",
    performedBy:(session.user as any)?.id||"platform_admin",
    details:JSON.stringify({slug:organization.slug,planTier:data.planTier,trialDays:data.trialDays,owner:data.ownerName,requirePasswordChange:data.requirePasswordChange}),
  }});

  return NextResponse.json({success:true,organizationId:organization.id,slug:organization.slug},{status:201});
}
