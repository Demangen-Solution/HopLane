export const MAX_DURATION_SECONDS = 15;
export const MAX_AUDIO_BYTES = 256 * 1024;
// ADTS AAC only: calculate duration from audio frame headers, not a client claim.
const rates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
export function validateAudio(bytes: Uint8Array): number {
  if (bytes.length < 8 || bytes.length > MAX_AUDIO_BYTES) throw new Error("Invalid audio size.");
  let offset = 0, duration = 0;
  while (offset < bytes.length) {
    if (offset + 7 > bytes.length || bytes[offset] !== 255 || (bytes[offset + 1] & 0xf6) !== 0xf0) throw new Error("Invalid AAC frame.");
    const headerLength = (bytes[offset + 1] & 1) ? 7 : 9;
    const rate = rates[(bytes[offset + 2] >> 2) & 15];
    const channels = ((bytes[offset + 2] & 1) << 2) | ((bytes[offset + 3] >> 6) & 3);
    const length = ((bytes[offset + 3] & 3) << 11) | (bytes[offset + 4] << 3) | (bytes[offset + 5] >> 5);
    if (!rate || channels !== 1 || length <= headerLength || offset + length > bytes.length) throw new Error("Invalid AAC frame.");
    duration += 1024 * (1 + (bytes[offset + 6] & 3)) / rate;
    if (duration > MAX_DURATION_SECONDS) throw new Error("Audio too long.");
    offset += length;
  }
  return duration;
}
export function base64Audio(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
export function parseAudioTranscript(data: unknown): string {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid transcript.");
  const record = data as Record<string, unknown>;
  if (Object.keys(record).length !== 1 || typeof record.transcript !== "string") throw new Error("Invalid transcript.");
  const text = record.transcript.trim();
  if (!text || text.length > 250 || /[\u0000-\u001f\u007f]/.test(text)) throw new Error("Invalid transcript.");
  return text;
}
