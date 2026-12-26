import { Platform } from "react-native";
import Constants from "expo-constants";
import { supabase } from "../auth/client";
import { clean } from "./clean";
const seen = new Set<string>();
/** Sends an unexpected error to the admin overview. Each error goes once per open app, at most five in all. */
export function reportError(error: unknown) {
  const { message, stack } = error instanceof Error ? error : { message: String(error), stack: undefined };
  const text = clean(message || "Unknown error", 300);
  if (!supabase || seen.has(text) || seen.size >= 5) return;
  seen.add(text);
  void Promise.resolve(
    supabase.rpc("log_app_error", {
      p_message: text,
      p_stack: stack ? clean(stack, 1500) : null,
      // The path only: a family link keeps its secret after the #.
      p_screen: Platform.OS === "web" ? window.location.pathname : null,
      p_platform: Platform.OS,
      p_version: Constants.expoConfig?.version ?? null,
    }),
  ).catch(() => {});
}
type Handler = (error: unknown, fatal?: boolean) => void;
declare const ErrorUtils: { getGlobalHandler(): Handler; setGlobalHandler(handler: Handler): void } | undefined;
let watching = false;
export function watchErrors() {
  if (watching) return;
  watching = true;
  if (Platform.OS === "web") {
    if (typeof window === "undefined") return;
    window.addEventListener("error", (event) => { if (event.error) reportError(event.error); });
    window.addEventListener("unhandledrejection", (event) => reportError(event.reason));
  } else if (typeof ErrorUtils !== "undefined") {
    const before = ErrorUtils.getGlobalHandler();
    ErrorUtils.setGlobalHandler((error, fatal) => {
      reportError(error);
      before(error, fatal);
    });
  }
}
