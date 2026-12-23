import test from "node:test";
import assert from "node:assert/strict";
import { findSharedJourneys, nextSharedStep, sharedTotals } from "../src/sharedTransport/catalogue.ts";

test("fixture requires exact confirmed endpoint; never guesses or reverses route",()=>{
  assert.deepEqual(findSharedJourneys("Lyari","Lasbela","all"),[]);
  assert.deepEqual(findSharedJourneys("Lasbela","Lyari Machi Market","all"),[]);
  assert.deepEqual(findSharedJourneys("Lyari Machi Market","Landhi","all"),[]);
});
test("demo returns explicitly synthetic Chingchi and shared-rickshaw guidance",()=>{
  const routes=findSharedJourneys(" lyari   machi market ","LASBELA","all");
  assert.equal(routes.length,4);
  for(const route of routes){
    assert.equal(route.source,"synthetic-demo");
    assert.equal(route.legs.length,5);
    for(let i=1;i<route.legs.length;i++) assert.equal(route.legs[i-1].to,route.legs[i].from);
  }
  assert.deepEqual(sharedTotals(routes[0]),{farePkr:90,minutes:43,walkMetres:400,transfers:1});
});
test("mode preference and manual step completion do not call booking or Smart Stop",()=>{
  for(const mode of ["chingchi","shared-rickshaw"] as const){
    const [route,...extra]=findSharedJourneys("Lyari Machi Market","Lasbela",mode);
    assert.equal(extra.length,0);
    assert.ok(route.legs.every(leg=>leg.kind==="walk"||leg.mode===mode));
    let step=0;
    for(let i=0;i<8;i++) step=nextSharedStep(step,route);
    assert.equal(step,route.legs.length);
    assert.throws(()=>nextSharedStep(-1,route),/Invalid/);
  }
});
