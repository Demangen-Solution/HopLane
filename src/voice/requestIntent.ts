import {
  validateIntent,
  validateTranscript,
} from "../../supabase/functions/_shared/voiceIntent.ts";
import type { ExtractedIntent } from "../../supabase/functions/_shared/voiceIntent.ts";

export async function requestVoiceIntent(
  config: { supabaseUrl: string; publicKey: string; userAccessToken: string },
  transcript: string,
  transport = fetch,
): Promise<ExtractedIntent> {
  const clean = validateTranscript(transcript);
  if (!config.supabaseUrl || !config.publicKey || !config.userAccessToken)
    throw new Error("Sign-in and voice service configuration required.");
  const url = new URL(config.supabaseUrl);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error("Invalid service URL.");
  const res = await transport(url.origin + "/functions/v1/voice-intent", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: config.publicKey,
      Authorization: "Bearer " + config.userAccessToken,
    },
    body: JSON.stringify({ transcript: clean }),
    signal: AbortSignal.timeout(30000),
    redirect: "error",
  });
  if (!res.ok)
    throw new Error(
      "Voice extraction unavailable. Type the destination instead.",
    );
  const data = await res.json();
  if (data.requiresConfirmation !== true)
    throw new Error("Invalid voice response.");
  return validateIntent(data.intent, clean);
}
