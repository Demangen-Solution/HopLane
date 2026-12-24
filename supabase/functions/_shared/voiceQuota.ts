/** Shared allowance across every function isolate, checked as the signed-in
 * person. Anything but a clear yes stops the call before a paid provider. */
export async function voiceQuota(
  config: { supabaseUrl: string; supabaseKey: string },
  token: string,
  kind: "intent" | "audio",
  transport: typeof fetch,
): Promise<"ok" | "limited" | "unavailable"> {
  try {
    const response = await transport(
      config.supabaseUrl.replace(/\/$/, "") +
        "/rest/v1/rpc/consume_voice_quota",
      {
        method: "POST",
        headers: {
          Authorization: token,
          apikey: config.supabaseKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ p_kind: kind }),
        signal: AbortSignal.timeout(8000),
        redirect: "error",
      },
    );
    if (!response.ok) return "unavailable";
    const allowed = await response.json();
    return allowed === true
      ? "ok"
      : allowed === false
        ? "limited"
        : "unavailable";
  } catch {
    return "unavailable";
  }
}
