import {NextResponse} from "next/server";
import {Prisma} from "@prisma/client";
import {prisma} from "@/lib/prisma";
import {contactSchema,isPlatformContactRequest} from "@/lib/contactInquiry";
const reply=(data:unknown,status=200,headers?:Record<string,string>)=>NextResponse.json(data,{status,headers});
const MAX_BYTES=24000;
export async function POST(request:Request){
 if(!isPlatformContactRequest(request))return reply({error:"Open Contact on the Party Rental CRM platform."},403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return reply({error:"Submit the contact form as JSON."},415);
 if(Number(request.headers.get("content-length")||0)>MAX_BYTES)return reply({error:"The message is too long."},413);
 let raw:unknown;
 try{
  const reader=request.body?.getReader();if(!reader)return reply({error:"Enter your inquiry."},400);
  const decoder=new TextDecoder("utf-8",{fatal:true});let bytes=0,text="";
  while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_BYTES){await reader.cancel();return reply({error:"The message is too long."},413)}text+=decoder.decode(value,{stream:true})}
  text+=decoder.decode();raw=JSON.parse(text);
 }catch{return reply({error:"Enter a valid inquiry."},400)}
 const parsed=contactSchema.safeParse(raw);
 if(!parsed.success)return reply({error:"Enter a valid name, email, topic and message (10–4,000 characters)."},400);
 const {requestId,name,business,email,topic,message,website}=parsed.data;
 if(website)return reply({error:"The form could not be accepted. Review the fields and try again."},400);
 try{
  const result=await prisma.$transaction(async tx=>{
   // Serialize the low-volume public submission gate across instances.
   await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))',"platform-contact-submit");
   const existing=await tx.platformContactInquiry.findUnique({where:{id:requestId}});
   if(existing)return existing.name===name&&existing.email===email&&existing.business===(business||null)&&existing.topic===topic&&existing.message===message?"saved":"conflict";
   const since=new Date(Date.now()-60*60*1000);
   const [perEmail,total]=await Promise.all([tx.platformContactInquiry.count({where:{email,createdAt:{gte:since}}}),tx.platformContactInquiry.count({where:{createdAt:{gte:since}}})]);
   if(perEmail>=3||total>=60)return "limited";
   await tx.platformContactInquiry.create({data:{id:requestId,name,business:business||null,email,topic,message,status:"new"}});
   return "saved";
  },{isolationLevel:Prisma.TransactionIsolationLevel.ReadCommitted,timeout:8000});
  if(result==="limited")return reply({error:"The inquiry limit has been reached. Please try again later."},429,{"Retry-After":"3600"});
  if(result==="conflict")return reply({error:"This form has already been used for a different inquiry. Start a new inquiry."},409);
  return reply({received:true},201);
 }catch(error){
  console.error("Platform inquiry storage failed",error instanceof Error?error.name:"Unknown error");
  return reply({error:"We could not confirm receipt. Please try again without closing this form."},503);
 }
}
