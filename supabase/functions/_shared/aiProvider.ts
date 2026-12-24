export type AiProviderConfig = {
  provider: string;
  geminiKey?: string;
  geminiModel?: string;
  openaiKey?: string;
  openaiModel?: string;
  openrouterKey?: string;
  openrouterModel?: string;
};
export function providerConfigured(config: AiProviderConfig): boolean {
  if (config.provider === "openai") return !!config.openaiKey && /^[A-Za-z0-9._:-]{1,100}$/.test(config.openaiModel || "");
  if (config.provider === "openrouter") return !!config.openrouterKey && /^[A-Za-z0-9._-]+\/[A-Za-z0-9._:-]{1,150}$/.test(config.openrouterModel || "") && config.openrouterModel !== "openrouter/auto";
  if (config.provider === "gemini") return !!config.geminiKey && /^gemini-[A-Za-z0-9.-]+$/.test(config.geminiModel || "");
  return false;
}
