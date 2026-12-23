import test from "node:test";
import assert from "node:assert/strict";
import { parseVerifiedJourneys } from "../src/sharedTransport/verified.ts";
const now = Date.parse("2026-01-01T00:00:00Z");
const row = {
  id:"r1",origin:"Place A",destination:"Place B",
  verified_at:"2025-12-31T00:00:00Z",expires_at:"2026-01-31T00:00:00Z",source_url:"https://example.test/verified-static",
  legs:[{kind:"ride",mode:"chingchi",from:"Place A",to:"Place B",stops:["Point"],farePkr:40,minutes:10,sourceUrl:"https://example.test/ride"}]
};
const parse=(x:unknown)=>parseVerifiedJourneys(x,"Place A","Place B","all",now);
test("verified guidance parses exact matches only and keeps source",()=>{
  const [result]=parse([row]);assert.equal(result.source,"verified-static");assert.equal(result.sourceUrl,row.source_url);
  assert.equal(result.legs[0].kind,"ride");assert.equal(parseVerifiedJourneys([row],"Place A","Place C","all",now).length,0);
  assert.equal(parseVerifiedJourneys([row],"Place A","Place B","shared-rickshaw",now).length,0);
});
test("empty, missing, expired, future, malformed, unsupported records fail closed",()=>{
  for(const candidate of [null,[],[{}],[{...row,expires_at:null}],[{...row,expires_at:"2025-12-31"}],[{...row,verified_at:null}],[{...row,verified_at:"2026-02-01"}],[{...row,source_url:"http://example.test"}],[{...row,legs:[]}],[{...row,legs:[{...row.legs[0],mode:"bus"}]}]]){
    assert.deepEqual(parse(candidate),[]);
  }
});
