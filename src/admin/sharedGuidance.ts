import {parseVerifiedJourneys} from "../sharedTransport/verified.ts";
export function parseSharedPublish(v:Record<string,string>,now=Date.now()){
  const origin=v.origin?.trim(),destination=v.destination?.trim(),source=v.source?.trim(),expires=v.expires?.trim(),id=v.id?.trim();
  if(!origin||!destination||origin===destination||!source||!expires)throw Error("Origin, destination, source and expiry are required.");
  if(id&&!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))throw Error("Existing guidance ID must be a UUID.");
  let raw:unknown;try{raw=JSON.parse(v.legs??"");}catch{throw Error("Enter leg details as valid JSON.");}
  const valid=parseVerifiedJourneys([{id:id||"draft",origin,destination,source_url:source,verified_at:new Date(now).toISOString(),expires_at:expires,legs:raw}],origin,destination,"all",now)[0];
  if(!valid)throw Error("Each leg must connect exactly, with verified fare/time/stops evidence and future expiry at most 90 days.");
  return {p_origin:origin,p_destination:destination,p_legs:valid.legs,p_source_url:valid.sourceUrl,p_expires_at:expires,p_id:id||null};
}
