import type { SharedJourney, SharedPreference } from "./catalogue";
import { parseVerifiedJourneys } from "./verified.ts";
import type { Storage } from "../offline/cache";
const KEY="hoplane:shared:verified:v1";
const maxAge=24*60*60*1000;
export function createSharedCache(storage: Storage) {
  const read=async(origin:string,destination:string,mode:SharedPreference,now=Date.now())=>{
    try{
      const raw=await storage.getItem(KEY);
      if(!raw||raw.length>150_000)return [];
      const cached=JSON.parse(raw);
      if(!Number.isFinite(cached.fetchedAt)||cached.fetchedAt>now||now-cached.fetchedAt>maxAge)return [];
      return parseVerifiedJourneys(cached.rows,origin,destination,mode,now);
    }catch{return [];}
  };
  return {
    read,
    /** `query` is the search that produced these rows. An empty answer removes
     * the saved route only when it was for that same search (now withdrawn). */
    async save(journeys: SharedJourney[], now=Date.now(), query?: {origin:string;destination:string;mode:SharedPreference}) {
      if (!journeys.length && query && !(await read(query.origin,query.destination,query.mode,now)).length) return;
      if (!journeys.length || journeys.some(j=>j.source!=="verified-static")) {await storage.removeItem(KEY);return;}
      const rows=journeys.map(j=>({id:j.id,origin:j.origin,destination:j.destination,source_url:j.sourceUrl,verified_at:j.verifiedAt,expires_at:j.expiresAt,legs:j.legs}));
      const raw=JSON.stringify({fetchedAt:now,rows});
      if(raw.length>150_000){await storage.removeItem(KEY);return;}
      await storage.setItem(KEY,raw);
    }
  };
}
