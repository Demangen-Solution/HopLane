export type AiProviderConfig = {
  provider: string;
  geminiKey?: string;
  geminiModel?: string;
  openaiKey?: string;
  openaiModel?: string;
  openrouterKey?: string;
  openrouterModel?: string;
  groqKey?: string;
  groqModel?: string;
};
export function providerConfigured(config: AiProviderConfig): boolean {
  if (config.provider === "openai") return !!config.openaiKey && /^[A-Za-z0-9._:-]{1,100}$/.test(config.openaiModel || "");
  if (config.provider === "openrouter") return !!config.openrouterKey && /^[A-Za-z0-9._-]+\/[A-Za-z0-9._:-]{1,150}$/.test(config.openrouterModel || "") && config.openrouterModel !== "openrouter/auto";
  if (config.provider === "groq") return !!config.groqKey && /^[A-Za-z0-9._\/-]{1,150}$/.test(config.groqModel || "");
  if (config.provider === "gemini") return !!config.geminiKey && /^gemini-[A-Za-z0-9.-]+$/.test(config.geminiModel || "");
  return false;
}
/** Why a provider refused, for the server log only; people see a plain message. */
export async function providerError(provider: string, response: Response): Promise<Error> {
  let reason = "";
  try {
    const message = (await response.json())?.error?.message;
    if (typeof message === "string") reason = ": " + message.replace(/[\u0000-\u001f]/g, " ").replace(/g?sk[-_]\S+/g, "[key]").slice(0, 200);
  } catch { /* The status alone still tells what kind of failure it was. */ }
  return new Error(provider + " replied " + response.status + reason);
}
/** Never logs what the person said: a JSON error can quote the model's text. */
export function logFailure(name: string, error: unknown) {
  console.error(name + ":", error instanceof SyntaxError ? "output was not JSON" : error instanceof Error ? error.message : "failed");
}
