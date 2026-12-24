import { createHandler as intent } from "../../supabase/functions/voice-intent/handler.ts";
import { createAudioHandler as audio } from "../../supabase/functions/voice-transcribe/handler.ts";
/** Answers the shared allowance check, so provider tests see provider calls only. */
const withQuota =
  (transport: typeof fetch): typeof fetch =>
  async (url, init) =>
    String(url).endsWith("/rest/v1/rpc/consume_voice_quota")
      ? Response.json(true)
      : transport(url, init);
export const createHandler: typeof intent = (config, transport = fetch, now) =>
  intent(config, withQuota(transport), now);
export const createAudioHandler: typeof audio = (config, transport = fetch, now) =>
  audio(config, withQuota(transport), now);
