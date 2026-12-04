import {z} from "zod";
export const CONTACT_TOPICS=[
 {id:"sales",label:"General sales & product questions"},
 {id:"migration",label:"Switching from another rental software"},
 {id:"enterprise",label:"Enterprise & larger teams"},
 {id:"founding",label:"Founding customer offer"},
 {id:"support",label:"Existing account & technical support"},
 {id:"other",label:"Other inquiry"},
] as const;
export const contactSchema=z.object({
 requestId:z.string().uuid(),
 name:z.string().trim().min(2).max(100),
 business:z.string().trim().max(150).optional().default(""),
 email:z.string().trim().email().max(254).transform(v=>v.toLowerCase()),
 topic:z.enum(["sales","migration","enterprise","founding","support","other"]),
 message:z.string().trim().min(10).max(4000),
 website:z.string().max(200).optional().default(""),
}).strict();
export function contactTopicLabel(value:string){return CONTACT_TOPICS.find(t=>t.id===value)?.label||"Other inquiry"}
export function isPlatformContactRequest(request:Request,config:Record<string,string|undefined>=process.env){
 // Middleware establishes these headers from sanitized path/host routing.
 if(request.headers.get("x-tenant-slug")||request.headers.get("x-tenant-domain"))return false;
 const host=request.headers.get("host")||"";
 const root=config.NEXT_PUBLIC_ROOT_DOMAIN||"localhost:3000";
 if(host!==root&&host!=="www."+root)return false;
 const origin=request.headers.get("origin");
 if(!origin)return true;
 try{const u=new URL(origin);return u.origin===origin&&u.host===host&&["http:","https:"].includes(u.protocol)}catch{return false}
}
