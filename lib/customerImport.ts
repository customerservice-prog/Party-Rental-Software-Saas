export const MAX_IMPORT_ROWS=500;
export const MAX_CSV_LENGTH=1_000_000;
export const CUSTOMER_CSV_TEMPLATE="First Name,Last Name,Email,Phone,Address,City,State,ZIP\n";
export type CustomerData={firstName:string;lastName:string;email:string;phone:string|null;address:string|null;city:string|null;state:string|null;zip:string|null};
export type ImportRow={row:number;name:string;email:string;status:"ready"|"duplicate"|"invalid";reason:string;customer:CustomerData|null};
export type ImportPlan={rows:ImportRow[];ready:number;duplicates:number;invalid:number};
const aliases:Record<string,keyof CustomerData>={
 "first name":"firstName","firstname":"firstName","given name":"firstName","last name":"lastName","lastname":"lastName","surname":"lastName","family name":"lastName",
 "email":"email","email address":"email","e mail":"email","e mail address":"email",
 "phone":"phone","phone number":"phone","mobile phone":"phone","telephone":"phone",
 "address":"address","street address":"address","billing address":"address","city":"city","state":"state","province":"state","zip":"zip","zip code":"zip","postal code":"zip"
};
const emailKey=(value:string)=>value.trim().toLowerCase();
const normalizeHeader=(value:string)=>value.trim().toLowerCase().replace(/[_-]+/g," ").replace(/\s+/g," ");
export function parseCustomerCsv(text:string){
 if(!text.trim()||text.length>MAX_CSV_LENGTH||text.includes("\0"))throw Error("Choose a nonempty text CSV no larger than 1 MB.");
 const source=text.replace(/^\uFEFF/,""),records:{record:number;cells:string[]}[]=[];
 let row:string[]=[],value="",quoted=false,closed=false,record=1;
 function field(){row.push(value);value="";closed=false}
 function finish(){field();if(row.some(v=>v.trim()!==""))records.push({record,cells:row});row=[];record++;if(records.length>MAX_IMPORT_ROWS+1)throw Error("Use at most 500 customer records per file.")}
 for(let i=0;i<source.length;i++){
  const ch=source[i];
  if(quoted){if(ch==='"'){if(source[i+1]==='"'){value+='"';i++}else{quoted=false;closed=true}}else value+=ch;continue}
  if(ch===","){field();continue}
  if(ch==="\r"||ch==="\n"){if(ch==="\r"&&source[i+1]==="\n")i++;finish();continue}
  if(closed){if(ch===" "||ch==="\t")continue;throw Error("Unexpected text after a quoted field in record "+record+".")}
  if(ch==='"'){if(value!=="")throw Error("Unexpected quote in record "+record+".");quoted=true;continue}
  value+=ch;
 }
 if(quoted)throw Error("Unclosed quoted field in record "+record+".");
 if(row.length||value.length||closed)finish();
 if(!records.length)throw Error("Empty CSV.");
 return records;
}
export function buildImportPlan(csv:string,existing:Iterable<string>):ImportPlan{
 const records=parseCustomerCsv(csv),header=records[0].cells.map(normalizeHeader),positions:Partial<Record<keyof CustomerData,number>>={};
 header.forEach((h,i)=>{if(!Object.hasOwn(aliases,h))return;const key=aliases[h];if(positions[key]!==undefined)throw Error("Duplicate column: "+h);positions[key]=i});
 for(const key of ["firstName","lastName","email"] as const)if(positions[key]===undefined)throw Error("Required columns: First Name, Last Name, Email.");
 if(records.length<2)throw Error("No customer records found.");
 const seen=new Set(Array.from(existing,emailKey).filter(Boolean)),rows:ImportRow[]=[];
 for(const entry of records.slice(1)){
  const read=(key:keyof CustomerData)=>positions[key]===undefined?"":(entry.cells[positions[key]!]||"").trim();
  const firstName=read("firstName"),lastName=read("lastName"),email=emailKey(read("email"));
  const info={row:entry.record,name:(firstName+" "+lastName).trim().slice(0,201),email:email.slice(0,254)};
  let reason="";
  if(entry.cells.length!==header.length)reason="Column count does not match the header.";
  else if(!firstName||!lastName||firstName.length>100||lastName.length>100)reason="First and last names are required (maximum 100 characters each).";
  else if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))reason="A valid email address is required.";
  else if(/[\u0000-\u001f\u007f]/.test(firstName+lastName+email))reason="Invalid control characters.";
  const customer:CustomerData={firstName,lastName,email,phone:read("phone")||null,address:read("address")||null,city:read("city")||null,state:read("state")||null,zip:read("zip")||null};
  if(!reason&&(["phone","address","city","state","zip"] as const).some(k=>(customer[k]?.length||0)>(k==="address"?500:k==="phone"?50:k==="zip"?32:100)))reason="A contact field is too long.";
  if(reason){rows.push({...info,status:"invalid",reason,customer:null});continue}
  if(seen.has(email)){rows.push({...info,status:"duplicate",reason:"Email already exists in this company or earlier in this file.",customer:null});continue}
  seen.add(email);rows.push({...info,status:"ready",reason:"New customer",customer});
 }
 return {rows,ready:rows.filter(r=>r.status==="ready").length,duplicates:rows.filter(r=>r.status==="duplicate").length,invalid:rows.filter(r=>r.status==="invalid").length};
}
