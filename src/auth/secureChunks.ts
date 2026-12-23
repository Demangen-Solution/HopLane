import type { SessionStorage } from "./storage";
type KeyValue = SessionStorage;
type Manifest = { version: 1; generation: string; count: number };
const MAX_CHUNKS = 64;
const keyFor = (key: string, generation: string, index: number) =>
  `${key}.${generation}.${index}`;
function manifest(value: string | null): Manifest | null {
  if (value === null) return null;
  const parsed = JSON.parse(value);
  if (
    parsed.version !== 1 ||
    !/^[a-z0-9]+$/.test(parsed.generation) ||
    !Number.isInteger(parsed.count) ||
    parsed.count < 1 ||
    parsed.count > MAX_CHUNKS
  )
    throw Error("Invalid secure session manifest");
  return parsed;
}
export function chunkedSecureStorage(storage: KeyValue): SessionStorage {
  let sequence = 0;
  const removeChunks = async (key: string, old: Manifest | null) => {
    if (!old) return;
    await Promise.all(
      Array.from({ length: old.count }, (_, i) =>
        storage.removeItem(keyFor(key, old.generation, i)),
      ),
    );
  };
  return {
    async getItem(key) {
      const old = manifest(await storage.getItem(key));
      if (!old) return null;
      const parts = await Promise.all(
        Array.from({ length: old.count }, (_, i) =>
          storage.getItem(keyFor(key, old.generation, i)),
        ),
      );
      if (parts.some((part) => part === null))
        throw Error("Incomplete secure session");
      return decodeURIComponent(parts.join(""));
    },
    async setItem(key, value) {
      const old = manifest(await storage.getItem(key));
      // Base64-heavy JWTs normally ASCII. Keep chunks small for native APIs.
      const encoded = encodeURIComponent(value);
      const parts = encoded.match(/.{1,1000}/g) ?? [""];
      if (parts.length > MAX_CHUNKS)
        throw Error("Session exceeds secure storage capacity");
      const generation = Date.now().toString(36) + (++sequence).toString(36);
      const next: Manifest = { version: 1, generation, count: parts.length };
      try {
        for (let i = 0; i < parts.length; i++)
          await storage.setItem(keyFor(key, generation, i), parts[i]);
        await storage.setItem(key, JSON.stringify(next));
      } catch (error) {
        await removeChunks(key, next).catch(() => {});
        throw error;
      }
      await removeChunks(key, old).catch(() => {});
    },
    async removeItem(key) {
      const old = manifest(await storage.getItem(key));
      await storage.removeItem(key);
      await removeChunks(key, old);
    },
  };
}
