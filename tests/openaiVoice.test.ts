import test from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../supabase/functions/voice-intent/handler.ts";
import { createAudioHandler } from "../supabase/functions/voice-transcribe/handler.ts";
import { remuxAacToM4a } from "../supabase/functions/_shared/voiceM4a.ts";
const config={provider:"openai",supabaseUrl:"https://project.test",supabaseKey:"public",openaiKey:"mock-secret",openaiModel:"mock-configured-model",allowedOrigins:[]};
const suggestion={destinationText:"Landhi",budgetPkr:null,budgetEvidence:null,maxMinutes:null,timeEvidence:null,preference:null,preferenceEvidence:null};
const post=()=>new Request("https://project.test",{method:"POST",headers:{Authorization:"Bearer user-jwt","Content-Type":"application/json"},body:JSON.stringify({transcript:"Landhi jaana hai"})});
const response=(value:unknown=suggestion)=>Response.json({status:"completed",output:[{type:"message",role:"assistant",status:"completed",content:[{type:"output_text",text:JSON.stringify(value)}]}]});
test("OpenAI Responses structured request is authenticated, no user metadata, destination review required",async()=>{
  let called=0;
  const h=createHandler(config,async(url,init)=>{
    called++;
    if(String(url).endsWith("/auth/v1/user"))return Response.json({id:"uid123"});
    assert.equal(String(url),"https://api.openai.com/v1/responses");
    assert.equal(new Headers(init?.headers).get("Authorization"),"Bearer mock-secret");
    assert.equal(init?.redirect,"error");
    const body=JSON.parse(String(init?.body));assert.equal(body.store,false);assert.equal(body.text.format.type,"json_schema");assert.equal(body.text.format.strict,true);
    assert(!String(init?.body).includes("uid123"));assert(!String(init?.body).includes("user-jwt"));
    return response();
  });
  const result=await h(post());assert.equal(called,2);assert.equal(result.status,200);
  assert.deepEqual(await result.json(),{intent:suggestion,requiresConfirmation:true});
});
test("OpenAI rejects hallucination, refusal, incomplete or provider error; invalid auth/config never contacts provider",async()=>{
  for(const out of [
    response({...suggestion,destinationText:"Airport"}),
    Response.json({status:"completed",output:[{type:"message",role:"assistant",status:"completed",content:[{type:"refusal",refusal:"no"}]}]}),
    Response.json({status:"incomplete",output:[]}),new Response(null,{status:429})
  ]) {
    const h=createHandler(config,async(url)=>String(url).endsWith("/auth/v1/user")?Response.json({id:"uid123"}):out);
    assert.equal((await h(post())).status,502);
  }
  let calls=0;
  const rejected=createHandler(config,async()=>{calls++;return new Response(null,{status:401});});
  assert.equal((await rejected(post())).status,401);assert.equal(calls,1);
  const missing=createHandler({...config,openaiKey:""},async()=>{throw new Error("Should not call.");});
  assert.equal((await missing(post())).status,503);
  const badProvider=createHandler({...config,provider:"another"},async()=>{throw new Error("Should not call.");});
  assert.equal((await badProvider(post())).status,503);
});
// Synthetic AAC frame header only; real synthetic-audio remux was verified separately with ffprobe.
const aac=Uint8Array.from([255,241,96,64,1,31,252,90]);
function recording(clip=aac,consent="confirmed"){
  return new Request("https://project.test",{method:"POST",headers:{"Content-Type":"audio/aac","X-Recording-Consent":consent,Authorization:"Bearer user-jwt"},body:clip});
}
test("OpenAI multipart transcriptions uses M4A container, only authorized and confirmed; validates output",async()=>{
  let providers=0;
  const handler=createAudioHandler(config,async(url,init)=>{
    if(String(url).endsWith("/auth/v1/user"))return Response.json({id:"uid123"});
    providers++;assert.equal(String(url),"https://api.openai.com/v1/audio/transcriptions");assert.equal(init?.redirect,"error");
    const form=init?.body as FormData;assert(form instanceof FormData);
    assert.equal(form.get("model"),config.openaiModel);assert.equal(form.get("response_format"),"json");
    assert.deepEqual([...form.keys()].sort(),["file","model","response_format"]);
    const file=form.get("file") as File;assert.equal(file.name,"recording.m4a");assert.equal(file.type,"audio/mp4");
    const contents=new Uint8Array(await file.arrayBuffer());assert.equal(new TextDecoder().decode(contents.subarray(4,8)),"ftyp");
    assert.equal(new Headers(init?.headers).get("Authorization"),"Bearer mock-secret");
    return Response.json({text:"Landhi"});
  });
  assert.equal((await handler(recording(aac,""))).status,400);assert.equal(providers,0);
  const good=await handler(recording());assert.equal(good.status,200);assert.deepEqual(await good.json(),{transcript:"Landhi",requiresConfirmation:true});
  const unsupported=aac.slice();unsupported[2]&=63;assert.equal((await handler(recording(unsupported))).status,415);assert.equal(providers,1);
  const failure=createAudioHandler(config,async(url)=>String(url).endsWith("/auth/v1/user")?Response.json({id:"uid123"}):Response.json({text:""}));
  assert.equal((await failure(recording())).status,502);
});
test("ADTS remux rejects unsupported AAC profile, blocks and malformed frames",()=>{
  const bad=aac.slice(); bad[6]|=1;assert.throws(()=>remuxAacToM4a(bad));
  assert.throws(()=>remuxAacToM4a(new Uint8Array(8)));
  const out=remuxAacToM4a(aac);assert(out.length>aac.length);assert.equal(new TextDecoder().decode(out.subarray(4,8)),"ftyp");
});
