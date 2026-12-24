import { memorySessionStorage } from "./storage.ts";
import type { SessionStorage } from "./storage.ts";
// The app needs an account, so a refresh must not sign the person out. The browser keeps the
// session until they sign out. Where storage is blocked it lasts as long as the open page.
function browserSessionStorage(): SessionStorage {
  try {
    const store = window.localStorage;
    store.setItem("hoplane:check", "1");
    store.removeItem("hoplane:check");
    return {
      getItem: async (key) => store.getItem(key),
      setItem: async (key, value) => store.setItem(key, value),
      removeItem: async (key) => store.removeItem(key),
    };
  } catch {
    return memorySessionStorage();
  }
}
export { memorySessionStorage };
export const sessionStorage = browserSessionStorage();
