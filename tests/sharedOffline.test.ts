import {test} from "node:test";import assert from "node:assert/strict";import {createSharedCache} from "../src/sharedTransport/offline.ts";import type {SharedJourney} from "../src/sharedTransport/catalogue";
const now=Date.parse("2026-12-23T10:00:00Z"),j:SharedJourney={id:"verified-test",origin:"A",destination:"B",source:"verified-static",sourceUrl:"https://example.test/source",verifiedAt:new Date(now-60_000).toISOString(),expiresAt:new Date(now+120_000).toISOString(),legs:[{kind:"ride",mode:"chingchi",from:"A",to:"B",stops:[],farePkr:10,minutes:5,sourceUrl:"https://example.test/ride"}]};
test("cache serves only exact unexpired verified public route and matching mode",async()=>{const map=new Map<string,string>();const c=createSharedCache({getItem:async k=>map.get(k)??null,setItem:async(k,v)=>{map.set(k,v)},removeItem:async k=>{map.delete(k)}});await c.save([j],now);assert.equal((await c.read("A","B","all",now+1000)).length,1);assert.deepEqual(await c.read("B","A","all",now+1000),[]);assert.deepEqual(await c.read("A","B","shared-rickshaw",now+1000),[]);assert.deepEqual(await c.read("A","B","all",now+120_000),[]);await c.save([],now);assert.equal(map.size,0);});
test("a different search with no match keeps the saved route; the same search withdraws it",async()=>{
  const map=new Map<string,string>();
  const c=createSharedCache({getItem:async k=>map.get(k)??null,setItem:async(k,v)=>{map.set(k,v)},removeItem:async k=>{map.delete(k)}});
  await c.save([j],now);
  await c.save([],now,{origin:"A",destination:"Nowhere",mode:"all"});
  await c.save([],now,{origin:"A",destination:"B",mode:"shared-rickshaw"});
  assert.equal((await c.read("A","B","all",now)).length,1);
  await c.save([],now,{origin:"A",destination:"B",mode:"all"});
  assert.equal(map.size,0);
});
