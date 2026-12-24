import { useEffect, useSyncExternalStore } from "react";
import { offlineStorage } from "../offline/storage";
import { readTrip } from "./trip";
import type { Trip } from "./trip";
const key = "hoplane:trip:v1";
let trip: Trip | null = null, loaded = false;
const listeners = new Set<() => void>();
function publish(next: Trip | null) {
  trip = next;
  listeners.forEach((tell) => tell());
}
/** The trip lives on this phone only, so it survives a restart without internet. */
export function setTrip(next: Trip | null) {
  loaded = true;
  publish(next);
  const saved = next ? offlineStorage.setItem(key, JSON.stringify(next)) : offlineStorage.removeItem(key);
  // A full or blocked store costs only the restart, not the trip on screen.
  void saved.catch(() => {});
}
async function load() {
  if (loaded) return;
  loaded = true;
  const saved = await offlineStorage.getItem(key).catch(() => null);
  if (!trip) publish(readTrip(saved));
}
export function useTrip() {
  useEffect(() => void load(), []);
  const current = useSyncExternalStore((tell) => { listeners.add(tell); return () => listeners.delete(tell); }, () => trip, () => null);
  return current;
}
