import type { Storage } from "./cache";
function getStore() {
  if (typeof window === "undefined" || !window.localStorage)
    throw Error("Web storage unavailable");
  return window.localStorage;
}
// Errors are explicit: blocked or full storage is not falsely reported as persisted.
export const offlineStorage: Storage = {
  async getItem(key) {
    return getStore().getItem(key);
  },
  async setItem(key, value) {
    getStore().setItem(key, value);
  },
  async removeItem(key) {
    getStore().removeItem(key);
  },
};
