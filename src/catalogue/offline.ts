import {parseCatalogue,type Catalogue} from "./planner.ts";
import type {Storage} from "../offline/cache";
const KEY="hoplane:bus:verified-catalogue:v1";
const DAY=24*3600_000;
export function createBusCatalogueCache(storage:Storage){
  return {
    async save(c:Catalogue){
      if(!c.routes.length){await storage.removeItem(KEY);return;}
      const raw=JSON.stringify(c);if(raw.length>500_000){await storage.removeItem(KEY);return;}
      await storage.setItem(KEY,raw);
    },
    async read(now=Date.now()){
      try{const raw=await storage.getItem(KEY);if(!raw||raw.length>500_000)return null;return parseCatalogue(JSON.parse(raw),now,DAY);}
      catch{return null;}
    }
  };
}
