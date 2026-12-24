import test from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../supabase/functions/voice-intent/handler.ts";
import { createAudioHandler } from "../supabase/functions/voice-transcribe/handler.ts";
const config={provider:"openrouter",supabaseUrl:"https://project.test",supabaseKey:"public",openrouterKey:"mock-secret",openrouterModel:"example/test-model",allowedOrigins:[]};
const intent={destinationText:"Landhi",budgetPkr:null,budgetEvidence:null,maxMinutes:null,timeEvidence:null,preference:null,preferenceEvidence:null};
const post=()=>new Request("https://project.test",{method:"POST",headers:{Authorization:"Bearer user-jwt","Content-Type":"application/json"},body:JSON.stringify({transcript:"Landhi jaana hai"})});
const response=(value:unknown=intent)=>Response.json({choices:[{finish_reason:"stop",message:{role:"assistant",content:JSON.stringify(value)}}]});
test("OpenRouter uses explicit structured-output model, no session data, and passenger confirmation",async()=>{
  let called=0;
  const h=createHandler(config,async(url,init)=>{
    called++;
    if(String(url).endsWith("/auth/v1/user"))return Response.json({id:"uid123"});
    assert.equal(String(url),"https://openrouter.ai/api/v1/chat/completions");
    assert.equal(new Headers(init?.headers).get("Authorization"),"Bearer mock-secret");
    assert.equal(init?.redirect,"error");
    const body=JSON.parse(String(init?.body));assert.equal(body.model,config.openrouterModel);assert.equal(body.response_format.json_schema.strict,true);
    assert.deepEqual(body.provider,{require_parameters:true,data_collection:"deny",allow_fallbacks:false});
    assert(!String(init?.body).includes("uid123"));assert(!String(init?.body).includes("user-jwt"));assert(!String(init?.body).includes("mock-secret"));
    return response();
  });
  const result=await h(post());assert.equal(called,2);assert.equal(result.status,200);
  assert.deepEqual(await result.json(),{intent,requiresConfirmation:true});
});
test("OpenRouter rejects ungrounded, incomplete, refusal or provider errors and never falls back",async()=>{
 for(const out of [response({...intent,destinationText:"Airport"}),Response.json({choices:[{finish_reason:"length",message:{role:"assistant",content:"{}"}}]}),Response.json({choices:[{finish_reason:"stop",message:{role:"assistant",content:JSON.stringify(intent),refusal:"no"}}]}),new Response(null,{status:429})]){
  let calls=0;const h=createHandler(config,async(url)=>{calls++;return String(url).endsWith("/auth/v1/user")?Response.json({id:"uid123"}):out;});
  assert.equal((await h(post())).status,502);assert.equal(calls,2);
 }
 for(const c of [{...config,openrouterKey:""},{...config,openrouterModel:"openrouter/auto"},{...config,openrouterModel:"https://evil.test"}]){
   let calls=0;const h=createHandler(c,async()=>{calls++;throw Error("unexpected");});
   assert.equal((await h(post())).status,503);assert.equal(calls,0);
 }
});
const aac=Uint8Array.from([255,241,96,64,1,31,252,90]);
function recording(consent="confirmed"){return new Request("https://project.test",{method:"POST",headers:{"Content-Type":"audio/aac","X-Recording-Consent":consent,Authorization:"Bearer user-jwt"},body:aac});}
test("OpenRouter STT sends remuxed M4A only after auth and recording consent, validates transcript",async()=>{
 let calls=0;
 const h=createAudioHandler(config,async(url,init)=>{
  if(String(url).endsWith("/auth/v1/user"))return Response.json({id:"uid123"});
  calls++;assert.equal(String(url),"https://openrouter.ai/api/v1/audio/transcriptions");assert.equal(init?.redirect,"error");
  const body=JSON.parse(String(init?.body));assert.equal(body.model,config.openrouterModel);assert.equal(body.input_audio.format,"m4a");
  assert.equal(atob(body.input_audio.data).slice(4,8),"ftyp");assert.deepEqual(body.provider,{data_collection:"deny"});
  assert(!String(init?.body).includes("uid123"));assert(!String(init?.body).includes("user-jwt"));
  assert.equal(new Headers(init?.headers).get("Authorization"),"Bearer mock-secret");return Response.json({text:"Landhi"});
 });
 assert.equal((await h(recording(""))).status,400);assert.equal(calls,0);
 const good=await h(recording());assert.equal(good.status,200);assert.deepEqual(await good.json(),{transcript:"Landhi",requiresConfirmation:true});assert.equal(calls,1);
 const fail=createAudioHandler(config,async(url)=>String(url).endsWith("/auth/v1/user")?Response.json({id:"uid123"}):Response.json({text:""}));
 assert.equal((await fail(recording())).status,502);
});
