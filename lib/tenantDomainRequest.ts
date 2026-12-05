// Domain requests are support intake, never a routing assignment.
export const HOSTED_RENTAL_ROOT = "partyrentalcrm.com";
export const DOMAIN_REQUEST_PREFIX = "Domain connection: ";
export function hostedRentalHostname(slug:string) {
  return slug + "." + HOSTED_RENTAL_ROOT;
}
export function normalizeRequestedDomain(value:unknown):string|null {
  if(typeof value!=="string")return null;
  let host=value.trim().toLowerCase();
  if(!host)return null;
  if(host.startsWith("https://"))host=host.slice(8);
  else if(host.startsWith("http://"))host=host.slice(7);
  host=host.replace(/\/$/,"").replace(/\.$/,"");
  if(host.length>253||!host.includes(".")||!host.split(".").every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)))return null;
  if(!/^[a-z]{2,63}$/.test(host.split(".").at(-1)||""))return null;
  const blocked=[HOSTED_RENTAL_ROOT,"railway.app","railway.internal","localhost","local","internal","invalid","test"];
  if(blocked.some(root=>host===root||host.endsWith("."+root)))return null;
  // No URL paths, credentials, wildcard or IP; no lookup or DNS mutation.
  return host;
}
export function domainRequestSubject(domain:string) {
  return DOMAIN_REQUEST_PREFIX+domain;
}
export function domainRequestBody(domain:string) {
  return "I would like to connect "+domain+" to my rental website. Please confirm domain ownership and provide the correct DNS and HTTPS setup instructions. This is a request only; do not switch my existing website or email records without confirmation.";
}
