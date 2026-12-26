import * as SecureStore from "expo-secure-store";
export { memorySessionStorage } from "./storage.ts";
import { chunkedSecureStorage } from "./secureChunks";
const options = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};
export const sessionStorage = chunkedSecureStorage({
  getItem: (key) => SecureStore.getItemAsync(key, options),
  setItem: (key, value) => SecureStore.setItemAsync(key, value, options),
  removeItem: (key) => SecureStore.deleteItemAsync(key, options),
});
