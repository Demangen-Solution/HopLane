import { createAudioHandler } from "./handler.ts";
declare const Deno:{env:{get(name:string):string|undefined};serve(handler:(req:Request)=>Promise<Response>):void};
const get = (name:string) => Deno.env.get(name) || "";
Deno.serve(createAudioHandler({supabaseUrl:get("SUPABASE_URL"),supabaseKey:get("SUPABASE_ANON_KEY"),geminiKey:get("GEMINI_API_KEY"),geminiAudioModel:get("GEMINI_AUDIO_MODEL")}));
