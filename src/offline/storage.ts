// Expo's platform resolver uses storage.native/web; this is a safe unsupported-platform fallback.
import type { Storage } from "./cache";
const unavailable = async (): Promise<never> => {
  throw Error("Offline storage unsupported on this platform");
};
export const offlineStorage: Storage = {
  getItem: unavailable,
  setItem: unavailable,
  removeItem: unavailable,
};
