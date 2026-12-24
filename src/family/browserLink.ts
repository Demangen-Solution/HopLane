import { fragmentToken } from "./share.ts";

// Deliberately volatile: one pending token, consumed by the family viewer,
// never persisted or put into router params/history state.
let pending: string | null = null;
const listeners = new Set<(token: string | null) => void>();

export function scrubFamilyLink(
  location: Pick<Location, "pathname" | "hash" | "search">,
  history: Pick<History, "replaceState">,
): { token: string | null } | null {
  if (!/^\/family\/?$/.test(location.pathname) || (!location.hash && !location.search)) return null;
  const token = fragmentToken(location.hash);
  // Queries are not accepted as credentials. Clear them rather than leave
  // malformed/accidentally exposed values or hash variants in the address bar.
  history.replaceState(null, "", location.pathname);
  return { token };
}

function captureBrowserLink() {
  const captured = scrubFamilyLink(window.location, window.history);
  if (!captured) {
    if (!/^\/family\/?$/.test(window.location.pathname)) pending = null;
    return;
  }
  if (!listeners.size) pending = captured.token;
  else {
    pending = null;
    for (const notify of listeners) notify(captured.token);
  }
}

// Entry imports this module before the router. Native and SSR have no browser
// history; importing this file there cannot capture any location.
if (typeof window !== "undefined" && typeof window.location?.pathname === "string" && typeof window.history?.replaceState === "function" && typeof window.addEventListener === "function") {
  captureBrowserLink();
  // A fresh private fragment pasted in the *same* viewer tab need not reload.
  // Register before Expo Router so it only sees the scrubbed URL.
  window.addEventListener("popstate", captureBrowserLink);
  window.addEventListener("hashchange", captureBrowserLink);
}

export function consumeFamilyLink(): string | null {
  const token = pending;
  pending = null;
  return token;
}

export function subscribeFamilyLinks(notify: (token: string | null) => void): () => void {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
}
