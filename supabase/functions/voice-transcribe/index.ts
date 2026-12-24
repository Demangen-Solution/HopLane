import { createAudioHandler } from "./handler.ts";
declare const Deno:{env:{get(name:string):string|undefined};serve(handler:(req:Request)=>Promise<Response>):void};
const get = (name:string) => Deno.env.get(name) || "";
Deno.serve(createAudioHandler({supabaseUrl:get("SUPABASE_URL"),supabaseKey:get("SUPABASE_ANON_KEY"),provider:get("AI_PROVIDER")||"openai",openaiKey:get("OPENAI_API_KEY"),openaiModel:get("OPENAI_AUDIO_MODEL"),openrouterKey:get("OPENROUTER_API_KEY"),openrouterModel:get("OPENROUTER_AUDIO_MODEL"),groqKey:get("GROQ_API_KEY"),groqModel:get("GROQ_AUDIO_MODEL")||"whisper-large-v3",geminiKey:get("GEMINI_API_KEY"),geminiModel:get("GEMINI_AUDIO_MODEL")}));
