import "react-native-url-polyfill/auto";
import { createClient, processLock } from "@supabase/supabase-js";
import { parsePublicConfig } from "./validation";
import { memorySessionStorage, sessionStorage } from "./storage";
const config = parsePublicConfig(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
);
export const supabase = config
  ? createClient(config.url, config.key, {
      auth: {
        storage: sessionStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        lock: processLock,
      },
    })
  : null;
/** Holds the short session that a password reset opens, apart from the app's own. */
export const createRecoveryClient = () =>
  config &&
  createClient(config.url, config.key, {
    auth: { storage: memorySessionStorage(), storageKey: "hoplane-recovery", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
export const authConfigured = supabase !== null;
