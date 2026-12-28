import { useEffect, useSyncExternalStore } from "react";
import { offlineStorage } from "../offline/storage";
import { startPoints } from "../rewards/points";
import type { BusTrip } from "./planTrips";
import { reportBoarding, startWait, stopWait } from "./busTimes";
import { board, cancel, readTrip, startTrip, waitHere } from "./trip";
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
/** Points need the server's clock from the start. The trip itself never waits for it. */
function register() {
  if (trip?.status !== "active" || trip.pointsId) return;
  const { plan } = trip;
  void startPoints(plan.rides[0].from, plan.rides[plan.rides.length - 1].to)
    .then((pointsId) => {
      if (pointsId && trip?.plan === plan) setTrip({ ...trip, pointsId });
    })
    .catch(() => {});
}
export function beginTrip(plan: BusTrip) {
  setTrip(startTrip(plan));
  register();
}
export function beginWait() {
  if (!trip || trip.wait || trip.aboard) return;
  const since = Date.now(), ride = trip.plan.rides[trip.ride];
  setTrip(waitHere(trip, since));
  void startWait(ride)
    .then((id) => {
      if (!id) return;
      // They may have boarded or cancelled before the answer came.
      if (trip?.wait?.since === since) setTrip({ ...trip, wait: { since, id } });
      else stopWait(id);
    })
    .catch(() => {});
}
export function boardNow() {
  if (!trip || trip.status !== "active" || trip.aboard) return;
  reportBoarding(trip.plan.rides[trip.ride], trip.wait?.id);
  setTrip(board(trip));
}
export function cancelTrip() {
  if (!trip) return;
  if (trip.wait?.id) stopWait(trip.wait.id);
  setTrip(cancel(trip));
}
async function load() {
  if (loaded) return;
  loaded = true;
  const saved = await offlineStorage.getItem(key).catch(() => null);
  if (trip) return;
  publish(readTrip(saved));
  // The app may have closed, or been offline, before the server heard about this trip.
  register();
}
export function useTrip() {
  useEffect(() => void load(), []);
  const current = useSyncExternalStore((tell) => { listeners.add(tell); return () => listeners.delete(tell); }, () => trip, () => null);
  return current;
}
