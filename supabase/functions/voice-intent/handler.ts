import {
  instruction,
  outputSchema,
  validateIntent,
  validateTranscript,
} from "../_shared/voiceIntent.ts";

import { voiceQuota } from "../_shared/voiceQuota.ts";
import { logFailure, providerConfigured, providerError, type AiProviderConfig } from "../_shared/aiProvider.ts";

export type Config = AiProviderConfig & {
  supabaseUrl: string;
  supabaseKey: string;
  allowedOrigins: string[];
};

type Transport = typeof fetch;
const maxBodyBytes = 8192;
const cap = 5;
const windowMs = 60_000;
export function createHandler(
  config: Config,
  transport: Transport = fetch,
  now = Date.now,
) {
  // Cheap per-isolate guard in front of the shared database allowance.
  const requests = new Map<string, { count: number; expires: number }>();
  function allowed(userId: string): boolean {
    const current = now();
    for (const [id, entry] of requests)
      if (entry.expires <= current) requests.delete(id);
    const previous = requests.get(userId);
    if (previous) {
      if (previous.count >= cap) return false;
      previous.count++;
    } else {
      if (requests.size >= 1000) return false;
      requests.set(userId, { count: 1, expires: current + windowMs });
    }
    return true;
  }
  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get("Origin");
    const cors = new Headers({
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      Vary: "Origin",
    });
    if (origin && config.allowedOrigins.includes(origin)) {
      cors.set("Access-Control-Allow-Origin", origin);
      cors.set(
        "Access-Control-Allow-Headers",
        "authorization, apikey, content-type",
      );
      cors.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    }
    const reply = (status: number, data: object) =>
      new Response(JSON.stringify(data), { status, headers: cors });
    if (origin && !config.allowedOrigins.includes(origin))
      return reply(403, { error: "Origin not allowed." });
    if (req.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST")
      return reply(405, { error: "Method not allowed." });
    if (
      !config.supabaseUrl ||
      !config.supabaseKey ||
      !providerConfigured(config)
    )
      return reply(503, { error: "Voice extraction is not configured." });
    if (
      !req.headers
        .get("Content-Type")
        ?.toLowerCase()
        .startsWith("application/json")
    )
      return reply(415, { error: "JSON body required." });
    const token = req.headers.get("Authorization");
    if (!token || !/^Bearer [^\s]+$/.test(token) || token.length > 8192)
      return reply(401, { error: "Sign-in required." });
    let transcript: string;
    try {
      const reader = req.body?.getReader();
      if (!reader) return reply(400, { error: "Transcript required." });
      let bytes = 0;
      let body = "";
      const decoder = new TextDecoder("utf-8", { fatal: true });
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > maxBodyBytes) {
          await reader.cancel();
          return reply(413, { error: "Request too large." });
        }
        body += decoder.decode(chunk.value, { stream: true });
      }
      body += decoder.decode();
      const parsed = JSON.parse(body);
      if (
        !parsed ||
        typeof parsed !== "object" ||
        Array.isArray(parsed) ||
        Object.keys(parsed).length !== 1 ||
        !Object.prototype.hasOwnProperty.call(parsed, "transcript")
      )
        throw new Error("Invalid body");
      transcript = validateTranscript(parsed.transcript);
    } catch {
      return reply(400, { error: "Invalid transcript." });
    }
    try {
      const auth = await transport(
        config.supabaseUrl.replace(/\/$/, "") + "/auth/v1/user",
        {
          headers: { Authorization: token, apikey: config.supabaseKey },
          signal: AbortSignal.timeout(8000),
          redirect: "error",
        },
      );
      if (!auth.ok) return reply(401, { error: "Sign-in required." });
      const user = await auth.json();
      if (
        !user ||
        typeof user.id !== "string" ||
        !/^[a-zA-Z0-9-]{1,100}$/.test(user.id)
      )
        return reply(401, { error: "Sign-in required." });
      if (!allowed(user.id))
        return reply(429, { error: "Please try again later." });
      const quota = await voiceQuota(config, token, "intent", transport);
      if (quota === "limited")
        return reply(429, { error: "Please try again later." });
      if (quota !== "ok")
        return reply(503, {
          error: "Voice extraction unavailable. Enter destination manually.",
        });
      // Only the transcript is sent to the configured AI provider.
      // Never forward user token, account information or location metadata.
      if (config.provider === "openrouter" || config.provider === "groq") {
        const groq = config.provider === "groq";
        const result = await transport(groq ? "https://api.groq.com/openai/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {"Content-Type":"application/json", Authorization:"Bearer "+(groq ? config.groqKey : config.openrouterKey)},
          redirect:"error", signal:AbortSignal.timeout(20000),
          body:JSON.stringify({
            model:groq ? config.groqModel : config.openrouterModel,
            messages:[{role:"system",content:instruction},{role:"user",content:JSON.stringify({transcript})}],
            response_format:{type:"json_schema",json_schema:{name:"travel_intent",strict:true,schema:outputSchema}},
            stream:false,
            // Reasoning models spend this allowance on thinking before they answer.
            ...(groq
              ? {max_completion_tokens:2048}
              : {max_tokens:2048,provider:{require_parameters:true,data_collection:"deny",allow_fallbacks:false}}),
          }),
        });
        if (!result.ok) throw await providerError(config.provider, result);
        const data=await result.json();
        if (!Array.isArray(data?.choices) || data.choices.length!==1) throw new Error("Unexpected output.");
        const choice=data.choices[0];
        if (choice?.finish_reason!=="stop" || choice?.message?.role!=="assistant" ||
            choice.message.refusal || choice.message.tool_calls?.length || typeof choice.message.content!=="string")
          throw new Error("Incomplete or unexpected output.");
        const intent=validateIntent(JSON.parse(choice.message.content),transcript);
        return reply(200,{intent,requiresConfirmation:true});
      }
      if (config.provider === "openai") {
        const result = await transport("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: {"Content-Type":"application/json", Authorization:"Bearer "+config.openaiKey},
          redirect:"error", signal:AbortSignal.timeout(12000),
          body:JSON.stringify({
            model:config.openaiModel,store:false,
            instructions:instruction,
            input:[{role:"user",content:JSON.stringify({transcript})}],
            text:{format:{type:"json_schema",name:"travel_intent",strict:true,schema:outputSchema}},
            max_output_tokens:512,
          }),
        });
        if (!result.ok) throw await providerError(config.provider, result);
        const data = await result.json();
        if (data?.status !== "completed" || !Array.isArray(data.output)) throw new Error("Incomplete output.");
        const parts = data.output.filter((item:{type?:unknown;role?:unknown})=>item.type==="message"&&item.role==="assistant").flatMap((item:{status?:unknown;content?:unknown})=>{
          if(item.status!=="completed"||!Array.isArray(item.content))throw new Error("Incomplete message.");
          return item.content;
        });
        if(parts.length!==1||parts[0]?.type!=="output_text"||typeof parts[0].text!=="string")throw new Error("Unexpected output.");
        const intent=validateIntent(JSON.parse(parts[0].text),transcript);
        return reply(200,{intent,requiresConfirmation:true});
      }
      const result = await transport(
        "https://generativelanguage.googleapis.com/v1beta/models/" +
          config.geminiModel +
          ":generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": config.geminiKey!,
          },
          signal: AbortSignal.timeout(12000),
          redirect: "error",
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: instruction }] },
            contents: [
              {
                role: "user",
                parts: [{ text: JSON.stringify({ transcript }) }],
              },
            ],
            generationConfig: {
              responseMimeType: "application/json",
              responseJsonSchema: outputSchema,
              maxOutputTokens: 512,
            },
          }),
        },
      );
      if (!result.ok) throw await providerError(config.provider, result);
      const data = await result.json();
      const candidate = data?.candidates?.[0];
      if (candidate?.finishReason !== "STOP")
        throw new Error("Incomplete output.");
      const text = candidate.content?.parts
        ?.filter((part: { text?: unknown; thought?: boolean }) => !part.thought)
        .map((part: { text?: unknown }) =>
          typeof part.text === "string" ? part.text : "",
        )
        .join("");
      const intent = validateIntent(JSON.parse(text), transcript);
      return reply(200, { intent, requiresConfirmation: true });
    } catch (error) {
      logFailure("voice-intent", error);
      return reply(502, {
        error: "Voice extraction unavailable. Enter destination manually.",
      });
    }
  };
}
