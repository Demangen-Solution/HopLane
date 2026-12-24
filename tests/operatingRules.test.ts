import { test } from "node:test";
import assert from "node:assert/strict";
import { parseOperatingRules } from "../src/admin/operatingRules.ts";
const now=Date.parse("2026-12-23T10:00:00Z");
const valid={route:"00000000-0000-0000-0000-000000000001",from:"09:00",to:"21:00",days:"0,1,2,3,4,5,6",wait:"5",source:"https://example.test/fixture",verified:new Date(now-60_000).toISOString(),expires:new Date(now+3600_000).toISOString()};
test("verified operating window form preserves server fields",()=>assert.deepEqual(parseOperatingRules(valid,now).p_days,[0,1,2,3,4,5,6]));
test("a closing time before the opening time means the next day",()=>assert.equal(parseOperatingRules({...valid,from:"18:00",to:"01:00"},now).p_to,"01:00"));
test("schedule rejects empty windows, duplicate days, stale or unverified evidence",()=>{for(const change of [{to:"09:00"},{days:"1,1"},{wait:""},{source:"http://example.test"},{expires:new Date(now-1).toISOString()}])assert.throws(()=>parseOperatingRules({...valid,...change},now));});
