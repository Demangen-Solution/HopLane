import { createHandler } from "./handler.ts";
// Separate declaration keeps the app's TypeScript check independent of Deno.
declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response>): void;
};
const get = (key: string) => Deno.env.get(key) || "";
Deno.serve(
  createHandler({
    supabaseUrl: get("SUPABASE_URL"),
    supabaseKey: get("SUPABASE_ANON_KEY"),
    provider: get("AI_PROVIDER") || "openai",
    openaiKey: get("OPENAI_API_KEY"),
    openaiModel: get("OPENAI_INTENT_MODEL"),
    openrouterKey: get("OPENROUTER_API_KEY"),
    openrouterModel: get("OPENROUTER_INTENT_MODEL"),
    groqKey: get("GROQ_API_KEY"),
    groqModel: get("GROQ_INTENT_MODEL") || "openai/gpt-oss-120b",
    geminiKey: get("GEMINI_API_KEY"),
    geminiModel: get("GEMINI_MODEL"),
    allowedOrigins: get("VOICE_ALLOWED_ORIGINS")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  }),
);
