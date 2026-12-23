import test from "node:test";
import assert from "node:assert/strict";
import { validateAudio, MAX_AUDIO_BYTES } from "../supabase/functions/_shared/voiceAudio.ts";
import { createAudioHandler } from "../supabase/functions/voice-transcribe/handler.ts";
import { createNativeAudioSession, requestAudioTranscript } from "../src/voice/nativeAudio.ts";
// Synthetic ADTS framing only, not playable speech. Header: AAC LC, 16 kHz mono.
const frame = Uint8Array.from([255,241,96,64,1,31,252,90]);
function audio(frames=1) {
  const bytes = new Uint8Array(frames * frame.length);
  for(let i=0;i<frames;i++) bytes.set(frame,i*frame.length);
  return bytes;
}
const config = {provider:"gemini",supabaseUrl:"https://example.test",supabaseKey:"public",geminiKey:"secret",geminiModel:"gemini-test"};
function request(bytes=audio(),headers:Record<string,string>={}) {
  return new Request("https://example.test", {method:"POST",headers:{"Content-Type":"audio/aac","X-Recording-Consent":"confirmed","Authorization":"Bearer test",...headers},body:bytes});
}
const json = (data:object) => Response.json(data);
test("ADTS length, mono and duration validation",()=>{
  assert.equal(validateAudio(audio()),.064);
  assert.throws(()=>validateAudio(audio(235)),/too long/);
  assert.throws(()=>validateAudio(new Uint8Array(MAX_AUDIO_BYTES+1)),/size/);
  const broken=audio(); broken[3]=0;
  assert.throws(()=>validateAudio(broken),/frame/);
});
test("permission and explicit confirmation before sending; always delete clip",async()=>{
  const removed:string[]=[];
  let permitted=false, started=0, sent=0;
  const clip=audio();
  const session=createNativeAudioSession({
    requestPermission:async()=>permitted,start:async(max)=>{assert.equal(max,14);started++},
    stop:async()=>({uri:"cache://record.aac"}),size:async()=>clip.length,read:async()=>clip,
    remove:async(uri)=>{removed.push(uri)}
  });
  await session.start(); assert.equal(session.state,"idle"); assert.equal(started,0);
  permitted=true; await session.start(); await session.stop(); assert.equal(session.state,"review");
  await assert.rejects(session.send(false,async()=>{sent++;return "Landhi"}),/confirm/);
  assert.equal(sent,0);
  const text=await session.send(true,async()=>{sent++;return "Landhi"});
  assert.equal(text,"Landhi"); assert.equal(sent,1); assert.equal(session.state,"idle"); assert.equal(removed.length,1);
  assert.equal(clip.every(b=>b===0),true);
});
test("discard and failed transit remove the cache file",async()=>{
  let removed=0;
  const session=createNativeAudioSession({requestPermission:async()=>true,start:async()=>{},stop:async()=>({uri:"cache://test"}),size:async()=>8,read:async()=>audio(),remove:async()=>{removed++}});
  await session.start();await session.stop();await session.discard();
  assert.equal(removed,1); assert.equal(session.state,"idle");
  await session.start();await session.stop();await assert.rejects(session.send(true,async()=>{throw new Error("offline")}),/offline/);
  assert.equal(removed,2);assert.equal(session.state,"idle");
});
test("authenticated server transcribes bounded audio; no token/user metadata forwarded; rate limit",async()=>{
  let providerCalls=0;
  const handler=createAudioHandler(config,async(url,options)=>{
    assert.equal(options?.redirect,"error");
    if(String(url).endsWith("/auth/v1/user")) return json({id:"id-1"});
    providerCalls++;
    const body=JSON.parse(String(options?.body));
    assert.equal(body.contents[0].parts[0].inlineData.mimeType,"audio/aac");
    assert.ok(!String(options?.body).includes("id-1"));
    assert.ok(!String(options?.body).includes("Bearer test"));
    assert.equal((options?.headers as Record<string,string>)["x-goog-api-key"],"secret");
    return json({candidates:[{finishReason:"STOP",content:{parts:[{text:'{"transcript":"Landhi"}'}]}}]});
  });
  assert.equal((await handler(request(audio(),{"X-Recording-Consent":""}))).status,400);
  assert.equal((await handler(request(audio(),{Authorization:""}))).status,401);
  for(let i=0;i<3;i++){
    const response=await handler(request());assert.equal(response.status,200);assert.deepEqual(await response.json(),{transcript:"Landhi",requiresConfirmation:true});
  }
  assert.equal((await handler(request())).status,429);assert.equal(providerCalls,3);
});
test("provider not called for wrong MIME, malformed audio or unauthorized session",async()=>{
  let providerCalls=0;
  const handler=createAudioHandler(config,async(url)=>{
    if(String(url).endsWith("/auth/v1/user")) return json({id:"id-2"});
    providerCalls++;return json({});
  });
  assert.equal((await handler(request(audio(),{"Content-Type":"audio/mp4"}))).status,415);
  assert.equal((await handler(request(new Uint8Array(8)))).status,400);
  assert.equal((await handler(request(audio(),{"Origin":"https://external.test"}))).status,403);
  assert.equal(providerCalls,0);
  const rejected=createAudioHandler(config,async()=>new Response(null,{status:401}));
  assert.equal((await rejected(request())).status,401);
});
test("client rejects missing confirmation and sends only bounded binary audio",async()=>{
  const conf={supabaseUrl:"https://example.test",publicKey:"public",userAccessToken:"test"};
  const call=async()=>requestAudioTranscript(conf,audio(),async(url,options)=>{
    assert.ok(String(url).endsWith("/voice-transcribe"));
    assert.equal((options?.headers as Record<string,string>)["X-Recording-Consent"],"confirmed");
    assert.ok(options?.body instanceof Uint8Array);
    return json({transcript:"Landhi"});
  });
  await assert.rejects(call(),/confirmation|response/);
});
